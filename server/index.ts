// IMPORTANT: OpenTelemetry MUST be imported & started before other imports
// so auto-instrumentation can patch Express, HTTP, fs, etc.
import { startTelemetry, stopTelemetry, apiRequestDurationHistogram, hiveCountGauge, inspectionCountGauge, sensorTemperatureGauge, sensorHumidityGauge, sensorBatteryGauge } from './telemetry.js';
startTelemetry();

// Load .env file (simple parser, no dotenv dependency)
import fs from 'fs';
import path from 'path';
try {
  const envPath = path.join(import.meta.dirname, '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.+)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  }
} catch { /* ignore */ }

import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import {
  db,
  initSchema,
  mapApiary,
  mapHive,
  mapHiveGroup,
  mapInspection,
  mapSensor,
  mapTask,
  mapMedia,
  genId,
  now,
  cowSupersede,
  type ApiaryRow,
  type HiveRow,
  type HiveGroupRow,
  type BoxRow,
  type FrameSlotRow,
  type InspectionRow,
} from './db.js';

initSchema();

// Ontology: structured world-model (threat catalog, colony graph, season frames)
import { initOntology } from './ontology.js';
import { isTransientStorageFault, STORAGE_FAULT_MESSAGE } from './upstreamFaults.js';
const ontoBoot = initOntology();
console.log(`[ontology] boot: seeded ${ontoBoot.catalog.seeded} species, ${ontoBoot.catalog.aliases} aliases; ${ontoBoot.vocab.name}@${ontoBoot.vocab.version}`);

// No auto-seed — fresh installs start empty. Setup wizard handles initial data.

// ============================================================================
// Security: Bearer token authentication
// ============================================================================
// Set BEETREE_API_KEY in environment or .env file. If not set, one is generated
// and printed to the console on boot (so local dev still works, but production
// behind Tailscale Funnel requires the token).
const API_KEY = process.env.BEETREE_API_KEY || crypto.randomBytes(24).toString('hex');
const AUTH_DISABLED = process.env.BEETREE_DISABLE_AUTH === '1';

// Timing-safe token comparison
function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Bearer token middleware — applied to all /api routes except /api/health
function authMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (AUTH_DISABLED) return next();
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Send Authorization: Bearer *** header.' });
  }
  const token = auth.slice(7).trim();
  if (!token || !safeCompare(token, API_KEY)) {
    return res.status(403).json({ error: 'Invalid API key.' });
  }
  next();
}

// ============================================================================
// CORS: restrict to known origins (Tailscale + localhost)
// ============================================================================
const ALLOWED_ORIGINS = [
  ...(process.env.BEETREE_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o: string) => o.trim())
    .filter(Boolean),
  'https://localhost:5173',
  'https://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
];

const app = express();
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (curl, server-to-server, same-origin via proxy)
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
}));
// Request logger
//
// Logs on completion, not on entry: a line that only says a request arrived
// cannot answer "did it work?". That gap is why a failed BeeTree call left no
// trace in this log — the path was recorded, the outcome never was.
//
// Mounted BEFORE the rate limiter and the auth guard on purpose. Both of those
// can reject a request outright, and a 401 or a 429 is indistinguishable from
// "the app did nothing" to a beekeeper staring at a spinner. Behind the guards,
// those rejections were never logged at all.
//
// 'close' without 'finish' means the client gave up before the response ended,
// which is precisely the shape of "the app failed to respond". Those are logged
// as ABORTED so a hang is visible instead of silent.
app.use((req, res, next) => {
  const startedAt = Date.now();
  let logged = false;
  const writeLine = (outcome: string) => {
    if (logged) return;
    logged = true;
    console.log(
      `${new Date().toISOString()} ${req.method} ${req.originalUrl} ${outcome} ${Date.now() - startedAt}ms`,
    );
  };
  res.on('finish', () => writeLine(String(res.statusCode)));
  res.on('close', () => writeLine(res.writableFinished ? String(res.statusCode) : 'ABORTED'));
  next();
});

// Simple rate limiting (in-memory, per-IP, 100 requests per minute).
// Overridable so a browser test suite loading many routes in parallel doesn't
// trip the limiter and report app failures that are really harness throttling.
const rateMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = Number(process.env.BEETREE_RATE_LIMIT ?? 100); // per-token, post-auth
const UNAUTH_RATE_LIMIT = Number(process.env.BEETREE_UNAUTH_RATE_LIMIT ?? 1000); // per-IP flood floor, pre-auth
const RATE_WINDOW = 60_000; // 1 minute

// Two-tier rate limiting (council security review, 2026-12-11):
//  - pre-auth: per-IP bucket. Stops an unauthenticated flood (and token
//    brute-forcing, which would otherwise mint a fresh bucket per guess).
//  - post-auth: per-token bucket, so a tailnet of users behind one proxy IP
//    doesn't share one 100/min budget.
// Both maps are capped and periodically pruned so memory stays bounded.
const tokenBuckets = new Map<string, { count: number; resetAt: number }>();
const MAX_BUCKETS = 5000;

setInterval(() => {
  const nowTs = Date.now();
  for (const [k, v] of rateMap) {
    if (nowTs > v.resetAt) rateMap.delete(k);
  }
  for (const [k, v] of tokenBuckets) {
    if (nowTs > v.resetAt) tokenBuckets.delete(k);
  }
}, RATE_WINDOW).unref();

function bucket(map: Map<string, { count: number; resetAt: number }>, key: string, limit: number): boolean {
  // returns true if over limit
  const nowTs = Date.now();
  if (map.size >= MAX_BUCKETS) {
    // evict everything expired; if still full, drop the oldest-ish entry deterministically
    for (const [k, v] of map) if (nowTs > v.resetAt) map.delete(k);
    if (map.size >= MAX_BUCKETS) map.delete(map.keys().next().value as string);
  }
  const entry = map.get(key);
  if (!entry || nowTs > entry.resetAt) {
    map.set(key, { count: 1, resetAt: nowTs + RATE_WINDOW });
    return false;
  }
  entry.count++;
  return entry.count > limit;
}

function tokenKey(req: express.Request): string {
  const auth = req.headers.authorization || '';
  let h = 0;
  for (let i = 0; i < auth.length; i++) h = (h * 31 + auth.charCodeAt(i)) | 0;
  return String(h);
}

app.use((req, _res, next) => {
  // Skip rate limit for health check
  if (req.path === '/api/health') return next();

  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (bucket(rateMap, ip, UNAUTH_RATE_LIMIT)) {
    _res.status(429).json({ error: 'Rate limit exceeded. Please slow down.' });
    return;
  }
  next();
});

// Apply auth to all /api routes except health, key (local-only), and setup/status
app.use('/api', (req, res, next) => {
  if (req.path === '/health') return next();
  if (req.path === '/setup/status') return next();
  if (req.path === '/key') {
    // Only allow from a genuine loopback peer.
    //
    // NOTE: binding the server to :3001 and putting it behind a reverse proxy
    // (Tailscale serve/funnel, nginx) defeats a naive remoteAddress check — the
    // proxy connects from 127.0.0.1, so every remote caller looks local. Require
    // both a loopback socket AND a loopback Host header, which a proxy forwards
    // as the public hostname. Set BEETREE_TRUST_PROXY=1 only if you knowingly
    // accept that proxied callers can read the key.
    const ip = req.ip || req.socket.remoteAddress || '';
    const isLoopbackPeer =
      ip.includes('127.0.0.1') || ip === '::1' || ip.includes('::ffff:127.0.0.1');
    const host = (req.headers.host || '').split(':')[0].toLowerCase();
    const isLoopbackHost =
      host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
    const trustProxy = process.env.BEETREE_TRUST_PROXY === '1';

    if (isLoopbackPeer && (isLoopbackHost || trustProxy)) {
      return next();
    }
    return res.status(403).json({ error: 'Key retrieval only available from localhost' });
  }
  return authMiddleware(req, res, () => {
    // Authenticated: enforce the per-token fairness budget as well.
    if (bucket(tokenBuckets, tokenKey(req), RATE_LIMIT)) {
      res.status(429).json({ error: 'Rate limit exceeded. Please slow down.' });
      return;
    }
    next();
  });
});

// Body parsing happens AFTER auth so an unauthenticated client cannot make us
// parse 50 MB of JSON before rejecting the request.
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Request logger is mounted above, before the rate limiter and auth guard.

// ============================================================================
// OpenTelemetry: request duration histogram middleware
// ============================================================================
app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationNs = Number(process.hrtime.bigint() - start);
    const durationMs = durationNs / 1_000_000;
    const route = req.route?.path || req.path || 'unknown';
    const attrs = {
      method: req.method,
      route,
      status: String(res.statusCode),
    };
    apiRequestDurationHistogram.record(durationMs, attrs);
  });
  next();
});

// ============================================================================
// OpenTelemetry: periodic gauge updates (every 30s read from DB)
// ============================================================================
interface SensorRow {
  id: string;
  deviceId: string;
  name: string;
  hiveId: string | null;
  latestReading: string | null;
}
interface HiveNameRow { entity_id: string; name: string; }

function updateGaugesFromDB(): void {
  try {
    const hiveCount = (db.prepare('SELECT COUNT(*) as c FROM hives WHERE superseded_by IS NULL').get() as { c: number }).c;
    const inspCount = (db.prepare('SELECT COUNT(*) as c FROM inspections WHERE superseded_by IS NULL').get() as { c: number }).c;
    const sensorCount = (db.prepare('SELECT COUNT(*) as c FROM sensors WHERE superseded_by IS NULL').get() as { c: number }).c;
    console.log(`[telemetry] gauge refresh — hives: ${hiveCount}, inspections: ${inspCount}, sensors: ${sensorCount}`);
  } catch (e) {
    console.error('[telemetry] gauge refresh error:', e);
  }
}

// Register observable callbacks that read from DB when metrics are scraped/exported.
hiveCountGauge.addCallback((result) => {
  try {
    const c = (db.prepare('SELECT COUNT(*) as c FROM hives WHERE superseded_by IS NULL').get() as { c: number }).c;
    result.observe(c);
  } catch { /* DB not ready */ }
});

inspectionCountGauge.addCallback((result) => {
  try {
    const c = (db.prepare('SELECT COUNT(*) as c FROM inspections WHERE superseded_by IS NULL').get() as { c: number }).c;
    result.observe(c);
  } catch { /* DB not ready */ }
});

sensorTemperatureGauge.addCallback((result) => {
  try {
    const sensors = db.prepare('SELECT id, deviceId, name, hiveId, latestReading FROM sensors WHERE superseded_by IS NULL').all() as SensorRow[];
    const hives = db.prepare('SELECT entity_id, name FROM hives WHERE superseded_by IS NULL').all() as HiveNameRow[];
    const hiveNameMap = new Map(hives.map((h) => [h.entity_id, h.name]));
    for (const s of sensors) {
      if (!s.latestReading) continue;
      const r = JSON.parse(s.latestReading) as { temperature?: number };
      if (typeof r.temperature === 'number') {
        result.observe(r.temperature, {
          hiveName: hiveNameMap.get(s.hiveId || '') || 'unassigned',
          sensorName: s.name,
          deviceId: s.deviceId,
        });
      }
    }
  } catch (e) {
    console.error('[telemetry] sensor_temperature callback error:', e);
  }
});

sensorHumidityGauge.addCallback((result) => {
  try {
    const sensors = db.prepare('SELECT id, deviceId, name, hiveId, latestReading FROM sensors WHERE superseded_by IS NULL').all() as SensorRow[];
    const hives = db.prepare('SELECT entity_id, name FROM hives WHERE superseded_by IS NULL').all() as HiveNameRow[];
    const hiveNameMap = new Map(hives.map((h) => [h.entity_id, h.name]));
    for (const s of sensors) {
      if (!s.latestReading) continue;
      const r = JSON.parse(s.latestReading) as { humidity?: number };
      if (typeof r.humidity === 'number') {
        result.observe(r.humidity, {
          hiveName: hiveNameMap.get(s.hiveId || '') || 'unassigned',
          sensorName: s.name,
          deviceId: s.deviceId,
        });
      }
    }
  } catch (e) {
    console.error('[telemetry] sensor_humidity callback error:', e);
  }
});

sensorBatteryGauge.addCallback((result) => {
  try {
    const sensors = db.prepare('SELECT id, deviceId, name, hiveId, latestReading FROM sensors WHERE superseded_by IS NULL').all() as SensorRow[];
    const hives = db.prepare('SELECT entity_id, name FROM hives WHERE superseded_by IS NULL').all() as HiveNameRow[];
    const hiveNameMap = new Map(hives.map((h) => [h.entity_id, h.name]));
    for (const s of sensors) {
      if (!s.latestReading) continue;
      const r = JSON.parse(s.latestReading) as { batteryVoltage?: number };
      if (typeof r.batteryVoltage === 'number') {
        result.observe(r.batteryVoltage, {
          hiveName: hiveNameMap.get(s.hiveId || '') || 'unassigned',
          sensorName: s.name,
          deviceId: s.deviceId,
        });
      }
    }
  } catch (e) {
    console.error('[telemetry] sensor_battery callback error:', e);
  }
});

// Periodic refresh (every 30s) — gauges are callback-based, so this just logs.
setInterval(() => {
  updateGaugesFromDB();
}, 30_000);

// Telemetry cache poller — fetch from InfluxDB every 5 min so API reads
// are instant and InfluxDB outages don't break the frontend.
refreshTelemetryCache(); // initial fill on boot
setInterval(() => {
  refreshTelemetryCache();
}, 5 * 60 * 1000);

// ============================================================================
// Helper: get hive name by entity_id
// ============================================================================
function getHiveNameByEntityId(entityId: string): string | undefined {
  const row = db.prepare('SELECT name FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(entityId) as { name: string } | undefined;
  return row?.name;
}

// ============================================================================
// /api/apiaries
// ============================================================================
app.get('/api/apiaries', (_req, res) => {
  const rows = db.prepare('SELECT * FROM apiaries WHERE superseded_by IS NULL').all() as ApiaryRow[];
  res.json(rows.map(mapApiary));
});

app.get('/api/apiaries/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM apiaries WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.id) as ApiaryRow | undefined;
  if (!row) return res.status(404).json({ error: 'not found' });
  res.json(mapApiary(row));
});

app.post('/api/apiaries', (req, res) => {
  const b = req.body || {};
  const entityId = b.id || genId('apiary');
  const rowId = genId('apiary');
  db.prepare(`INSERT INTO apiaries (id, entity_id, version, superseded_by, superseded_at, name, location_lat, location_lng, address, notes) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?)`)
    .run(rowId, entityId, b.name ?? '', b.location?.lat ?? null, b.location?.lng ?? null, b.address ?? null, b.notes ?? null);
  const row = db.prepare('SELECT * FROM apiaries WHERE id = ?').get(rowId) as ApiaryRow;
  res.status(201).json(mapApiary(row));
});

app.put('/api/apiaries/:id', (req, res) => {
  const b = req.body || {};
  const entityId = req.params.id;
  const exists = db.prepare('SELECT 1 FROM apiaries WHERE entity_id = ? AND superseded_by IS NULL').get(entityId);
  if (!exists) return res.status(404).json({ error: 'not found' });

  const newRowId = cowSupersede('apiaries', entityId, (_old) => ({
    name: b.name ?? '',
    location_lat: b.location?.lat ?? null,
    location_lng: b.location?.lng ?? null,
    address: b.address ?? null,
    notes: b.notes ?? null,
  }));

  const row = db.prepare('SELECT * FROM apiaries WHERE id = ?').get(newRowId) as ApiaryRow;
  res.json(mapApiary(row));
});

app.delete('/api/apiaries/:id', (req, res) => {
  // Delete all versions of this entity
  db.prepare('DELETE FROM apiaries WHERE entity_id = ?').run(req.params.id);
  res.json({ ok: true });
});

// History & revert
app.get('/api/apiaries/:id/history', (req, res) => {
  const rows = db.prepare('SELECT * FROM apiaries WHERE entity_id = ? ORDER BY version DESC').all(req.params.id) as ApiaryRow[];
  if (rows.length === 0) return res.status(404).json({ error: 'not found' });
  res.json(rows.map((r) => ({ ...mapApiary(r), supersededBy: r.superseded_by, supersededAt: r.superseded_at })));
});

app.post('/api/apiaries/:id/revert', (req, res) => {
  const entityId = req.params.id;
  const targetVersion = Number(req.query.version);
  if (!targetVersion) return res.status(400).json({ error: 'version query param required' });

  const target = db.prepare('SELECT * FROM apiaries WHERE entity_id = ? AND version = ?').get(entityId, targetVersion) as ApiaryRow | undefined;
  if (!target) return res.status(404).json({ error: `version ${targetVersion} not found` });

  const newRowId = cowSupersede('apiaries', entityId, () => ({
    name: target.name,
    location_lat: target.location_lat,
    location_lng: target.location_lng,
    address: target.address,
    notes: target.notes,
  }));

  const row = db.prepare('SELECT * FROM apiaries WHERE id = ?').get(newRowId) as ApiaryRow;
  res.json(mapApiary(row));
});

// ============================================================================
// /api/hives  (includes boxes + frame_slots)
// ============================================================================
function getHiveBoxes(hiveEntityId: string): BoxRow[] {
  return db.prepare('SELECT * FROM boxes WHERE hiveId = ? AND superseded_by IS NULL').all(hiveEntityId) as BoxRow[];
}
function getAllFrameSlots(): FrameSlotRow[] {
  return db.prepare('SELECT * FROM frame_slots WHERE superseded_by IS NULL').all() as FrameSlotRow[];
}

app.get('/api/hives', (_req, res) => {
  const rows = db.prepare('SELECT * FROM hives WHERE superseded_by IS NULL').all() as HiveRow[];
  const boxes = db.prepare('SELECT * FROM boxes WHERE superseded_by IS NULL').all() as BoxRow[];
  const slots = getAllFrameSlots();
  res.json(rows.map((r) => mapHive(r, boxes, slots)));
});

app.get('/api/hives/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.id) as HiveRow | undefined;
  if (!row) return res.status(404).json({ error: 'not found' });
  const boxes = getHiveBoxes(row.entity_id);
  const slots = db.prepare('SELECT * FROM frame_slots WHERE superseded_by IS NULL AND boxId IN (SELECT entity_id FROM boxes WHERE hiveId = ? AND superseded_by IS NULL)').all(row.entity_id) as FrameSlotRow[];
  res.json(mapHive(row, boxes, slots));
});

app.post('/api/hives', (req, res) => {
  const b = req.body || {};
  const entityId = b.id || genId('hive');
  const rowId = genId('hive');
  const loc = b.location || {};
  db.prepare(`INSERT INTO hives (id, entity_id, version, superseded_by, superseded_at, apiaryId, name, type, healthStatus, notes, createdAt, location_lat, location_lng, location_accuracy, location_pinnedAt, location_label, sensorIds, groupId) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(
      rowId,
      entityId,
      b.apiaryId,
      b.name ?? '',
      b.type ?? 'langstroth-10',
      b.healthStatus ?? 'good',
      b.notes ?? null,
      b.createdAt ?? new Date().toISOString(),
      loc.lat ?? null,
      loc.lng ?? null,
      loc.accuracy ?? null,
      loc.pinnedAt ?? null,
      loc.label ?? null,
      JSON.stringify(b.sensorIds || []),
      b.groupId ?? null,
    );

  // Insert boxes + frame_slots
  const insBox = db.prepare(`INSERT INTO boxes (id, entity_id, version, superseded_by, superseded_at, hiveId, type, "index", sensorIds) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?)`);
  const insSlot = db.prepare(`INSERT INTO frame_slots (id, entity_id, version, superseded_by, superseded_at, boxId, position, content) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?)`);
  const boxes = b.boxes || [];
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    const boxEntityId = box.id || `${entityId}-box-${i}`;
    const boxRowId = genId('box');
    insBox.run(boxRowId, boxEntityId, entityId, box.type, i, JSON.stringify(box.sensorIds || []));
    const frames = box.frames || [];
    for (const f of frames) {
      insSlot.run(genId('fs'), genId('fs'), boxEntityId, f.position, f.content || 'empty');
    }
  }

  const row = db.prepare('SELECT * FROM hives WHERE id = ?').get(rowId) as HiveRow;
  const hBoxes = getHiveBoxes(entityId);
  const slots = db.prepare('SELECT * FROM frame_slots WHERE superseded_by IS NULL AND boxId IN (SELECT entity_id FROM boxes WHERE hiveId = ? AND superseded_by IS NULL)').all(entityId) as FrameSlotRow[];
  res.status(201).json(mapHive(row, hBoxes, slots));
});

app.put('/api/hives/:id', (req, res) => {
  const b = req.body || {};
  const entityId = req.params.id;
  const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(entityId);
  if (!exists) return res.status(404).json({ error: 'not found' });
  // Partial updates must preserve what the caller didn't send. This handler
  // required apiaryId on every PUT (NOT NULL constraint) and defaulted name to
  // '', so saving just the boxes array — which is exactly what the box editor
  // and the GPS pin send — returned a 500 and a box edit could never persist.
  const cur = db.prepare('SELECT * FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(entityId) as any;
  const loc = b.location === undefined
    ? {
        lat: cur.location_lat, lng: cur.location_lng, accuracy: cur.location_accuracy,
        pinnedAt: cur.location_pinnedAt, label: cur.location_label,
      }
    : (b.location || {});

  const newRowId = cowSupersede('hives', entityId, () => ({
    apiaryId: b.apiaryId ?? cur.apiaryId,
    name: b.name ?? cur.name ?? '',
    type: b.type ?? cur.type ?? 'langstroth-10',
    healthStatus: b.healthStatus ?? cur.healthStatus ?? 'good',
    notes: b.notes ?? cur.notes ?? null,
    createdAt: b.createdAt ?? cur.createdAt ?? new Date().toISOString(),
    location_lat: loc.lat ?? null,
    location_lng: loc.lng ?? null,
    location_accuracy: loc.accuracy ?? null,
    location_pinnedAt: loc.pinnedAt ?? null,
    location_label: loc.label ?? null,
    sensorIds: b.sensorIds === undefined
      ? (cur.sensorIds ?? '[]')
      : JSON.stringify(b.sensorIds || []),
    groupId: b.groupId === undefined
      ? (cur.groupId ?? null)
      : (b.groupId ?? null),
  }));

  // Replace boxes + frame_slots if provided
  if (Array.isArray(b.boxes)) {
    // Supersede existing boxes + frame_slots
    const oldBoxes = db.prepare('SELECT entity_id FROM boxes WHERE hiveId = ? AND superseded_by IS NULL').all(entityId) as { entity_id: string }[];
    for (const ob of oldBoxes) {
      // Supersede frame slots of this box
      const oldSlots = db.prepare('SELECT id, entity_id FROM frame_slots WHERE boxId = ? AND superseded_by IS NULL').all(ob.entity_id) as { id: string; entity_id: string }[];
      for (const os of oldSlots) {
        const ts = now();
        db.prepare('UPDATE frame_slots SET superseded_by = ?, superseded_at = ? WHERE id = ?').run(genId('fs'), ts, os.id);
      }
      const ts = now();
      db.prepare('UPDATE boxes SET superseded_by = ?, superseded_at = ? WHERE entity_id = ? AND superseded_by IS NULL').run(genId('box'), ts, ob.entity_id);
    }
    // Insert new boxes + frame_slots
    const insBox = db.prepare(`INSERT INTO boxes (id, entity_id, version, superseded_by, superseded_at, hiveId, type, "index", sensorIds, content) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?)`);
    const insSlot = db.prepare(`INSERT INTO frame_slots (id, entity_id, version, superseded_by, superseded_at, boxId, position, content) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?)`);
    for (let i = 0; i < b.boxes.length; i++) {
      const box = b.boxes[i];
      const boxEntityId = box.id || `${entityId}-box-${i}`;
      const boxRowId = genId('box');
      // Box-level majority content ('brood' | 'honey' | ...) — persisted so a
      // classification survives the next sync instead of reverting.
      insBox.run(boxRowId, boxEntityId, entityId, box.type, i, JSON.stringify(box.sensorIds || []), box.content ?? null);
      const frames = box.frames || [];
      for (const f of frames) {
        insSlot.run(genId('fs'), genId('fs'), boxEntityId, f.position, f.content || 'empty');
      }
    }
  }

  const row = db.prepare('SELECT * FROM hives WHERE id = ?').get(newRowId) as HiveRow;
  const hBoxes = getHiveBoxes(entityId);
  const slots = db.prepare('SELECT * FROM frame_slots WHERE superseded_by IS NULL AND boxId IN (SELECT entity_id FROM boxes WHERE hiveId = ? AND superseded_by IS NULL)').all(entityId) as FrameSlotRow[];
  res.json(mapHive(row, hBoxes, slots));
});

app.delete('/api/hives/:id', (req, res) => {
  // Delete all versions of this hive + associated data, in ONE transaction.
  // feeding_events and queen_records no longer carry FKs (migration 013), so the old
  // `foreign_keys = OFF` toggle (which silently persisted process-wide if the
  // handler threw) is gone. Associated inspections, concerns, media, sensors
  // and tasks are removed too — otherwise they resurrect as "Unknown hive"
  // rows on the next syncFromServer.
  const id = req.params.id;
  const tx = db.transaction(() => {
    const inspectionEntityIds = (
      db.prepare('SELECT DISTINCT entity_id FROM inspections WHERE hiveId = ?').all(id) as { entity_id: string }[]
    ).map((r) => r.entity_id);
    const inspClause = inspectionEntityIds.length
      ? `IN (${inspectionEntityIds.map(() => '?').join(',')})`
      : null;
    if (inspClause) {
      db.prepare(`DELETE FROM concerns WHERE inspectionId ${inspClause}`).run(...inspectionEntityIds);
      db.prepare(`DELETE FROM media_items WHERE inspectionId ${inspClause}`).run(...inspectionEntityIds);
    }
    db.prepare('DELETE FROM media_items WHERE hiveId = ?').run(id);
    db.prepare('DELETE FROM inspections WHERE hiveId = ?').run(id);
    db.prepare('DELETE FROM frame_slots WHERE boxId IN (SELECT entity_id FROM boxes WHERE hiveId = ?)').run(id);
    db.prepare('DELETE FROM boxes WHERE hiveId = ?').run(id);
    db.prepare('DELETE FROM feeding_events WHERE hiveId = ?').run(id);
    db.prepare('DELETE FROM queen_records WHERE hiveId = ?').run(id);
    db.prepare('DELETE FROM sensors WHERE hiveId = ?').run(id);
    db.prepare('DELETE FROM tasks WHERE hiveId = ?').run(id);
    db.prepare('DELETE FROM hives WHERE entity_id = ?').run(id);
  });
  tx();
  res.json({ ok: true });
});

// History & revert
app.get('/api/hives/:id/history', (req, res) => {
  const rows = db.prepare('SELECT * FROM hives WHERE entity_id = ? ORDER BY version DESC').all(req.params.id) as HiveRow[];
  if (rows.length === 0) return res.status(404).json({ error: 'not found' });
  res.json(rows.map((r) => ({ ...mapHive(r, [], []), supersededBy: r.superseded_by, supersededAt: r.superseded_at })));
});

app.post('/api/hives/:id/revert', (req, res) => {
  const entityId = req.params.id;
  const targetVersion = Number(req.query.version);
  if (!targetVersion) return res.status(400).json({ error: 'version query param required' });

  const target = db.prepare('SELECT * FROM hives WHERE entity_id = ? AND version = ?').get(entityId, targetVersion) as HiveRow | undefined;
  if (!target) return res.status(404).json({ error: `version ${targetVersion} not found` });

  const newRowId = cowSupersede('hives', entityId, () => ({
    apiaryId: target.apiaryId,
    name: target.name,
    type: target.type,
    healthStatus: target.healthStatus,
    notes: target.notes,
    createdAt: target.createdAt,
    location_lat: target.location_lat,
    location_lng: target.location_lng,
    location_accuracy: target.location_accuracy,
    location_pinnedAt: target.location_pinnedAt,
    location_label: target.location_label,
    sensorIds: target.sensorIds,
    groupId: target.groupId,
  }));

  const row = db.prepare('SELECT * FROM hives WHERE id = ?').get(newRowId) as HiveRow;
  const hBoxes = getHiveBoxes(entityId);
  const slots = db.prepare('SELECT * FROM frame_slots WHERE superseded_by IS NULL AND boxId IN (SELECT entity_id FROM boxes WHERE hiveId = ? AND superseded_by IS NULL)').all(entityId) as FrameSlotRow[];
  res.json(mapHive(row, hBoxes, slots));
});

// ============================================================================
// /api/hive-groups — yard groupings (e.g. the "Ellis Special": two hives with
// a nuc in the middle). Members are ordered hive entity_ids; the order IS the
// physical left-to-right arrangement in the yard.
// ============================================================================
function setHivesGroupId(hiveIds: string[], groupId: string | null): void {
  const stmt = db.prepare('SELECT entity_id FROM hives WHERE entity_id = ? AND superseded_by IS NULL');
  const upd = db.prepare('UPDATE hives SET groupId = ? WHERE entity_id = ? AND superseded_by IS NULL');
  for (const id of hiveIds) {
    if (!stmt.get(id)) continue; // silently skip unknown hive ids (e.g. deleted)
    upd.run(groupId, id);
  }
}

function hiveGroupMembersValid(apiaryId: string, members: unknown): string[] {
  if (!Array.isArray(members)) return [];
  const ids = members.filter((m): m is string => typeof m === 'string');
  // All member hives must exist and belong to the same apiary — a group is a
  // physical arrangement in one yard, so cross-apiary membership is a bug.
  const valid: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    const hive = db.prepare('SELECT apiaryId FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(id) as { apiaryId: string } | undefined;
    if (hive && hive.apiaryId === apiaryId) {
      valid.push(id);
      seen.add(id);
    }
  }
  return valid;
}

app.get('/api/hive-groups', (_req, res) => {
  const rows = db.prepare('SELECT * FROM hive_groups WHERE superseded_by IS NULL').all() as HiveGroupRow[];
  res.json(rows.map(mapHiveGroup));
});

app.get('/api/hive-groups/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM hive_groups WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.id) as HiveGroupRow | undefined;
  if (!row) return res.status(404).json({ error: 'not found' });
  res.json(mapHiveGroup(row));
});

app.post('/api/hive-groups', (req, res) => {
  const b = req.body || {};
  if (!b.apiaryId || !b.name?.trim()) {
    return res.status(400).json({ error: 'apiaryId and name are required' });
  }
  const apiary = db.prepare('SELECT 1 FROM apiaries WHERE entity_id = ? AND superseded_by IS NULL').get(b.apiaryId);
  if (!apiary) return res.status(404).json({ error: 'apiary not found' });

  const members = hiveGroupMembersValid(b.apiaryId, b.members);
  const entityId = b.id || genId('group');
  const rowId = genId('group');
  db.prepare(`INSERT INTO hive_groups (id, entity_id, version, superseded_by, superseded_at, apiaryId, name, template, notes, createdAt, members) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?)`)
    .run(rowId, entityId, b.apiaryId, b.name.trim(), b.template ?? 'custom', b.notes ?? null, b.createdAt ?? new Date().toISOString(), JSON.stringify(members));
  setHivesGroupId(members, entityId);

  const row = db.prepare('SELECT * FROM hive_groups WHERE id = ?').get(rowId) as HiveGroupRow;
  res.status(201).json(mapHiveGroup(row));
});

app.put('/api/hive-groups/:id', (req, res) => {
  const b = req.body || {};
  const entityId = req.params.id;
  const cur = db.prepare('SELECT * FROM hive_groups WHERE entity_id = ? AND superseded_by IS NULL').get(entityId) as HiveGroupRow | undefined;
  if (!cur) return res.status(404).json({ error: 'not found' });

  const apiaryId = b.apiaryId ?? cur.apiaryId;
  const members = b.members === undefined
    ? JSON.parse(cur.members || '[]')
    : hiveGroupMembersValid(apiaryId, b.members);

  const newRowId = cowSupersede('hive_groups', entityId, () => ({
    apiaryId,
    name: b.name?.trim() ?? cur.name,
    template: b.template ?? cur.template,
    notes: b.notes ?? cur.notes,
    createdAt: cur.createdAt,
    members: JSON.stringify(members),
  }));

  // Regroup: hives that left the member list drop their groupId; new ones gain it.
  const oldMembers = JSON.parse(cur.members || '[]') as string[];
  const removed = oldMembers.filter((m) => !members.includes(m));
  setHivesGroupId(removed, null);
  setHivesGroupId(members, entityId);

  const row = db.prepare('SELECT * FROM hive_groups WHERE id = ?').get(newRowId) as HiveGroupRow;
  res.json(mapHiveGroup(row));
});

app.delete('/api/hive-groups/:id', (req, res) => {
  const entityId = req.params.id;
  const cur = db.prepare('SELECT * FROM hive_groups WHERE entity_id = ? AND superseded_by IS NULL').get(entityId) as HiveGroupRow | undefined;
  if (cur) {
    const members = JSON.parse(cur.members || '[]') as string[];
    setHivesGroupId(members, null);
  }
  db.prepare('DELETE FROM hive_groups WHERE entity_id = ?').run(entityId);
  res.json({ ok: true });
});

// ============================================================================
// /api/hive-groups/from-template — create a group from a named layout
// ("ellis-special": hive · nuc · hive, per Jamie Ellis's GBA recommendation).
// Creates the hives AND the group atomically, so a failure can't leave orphan
// hives in the yard.
// ============================================================================
const HIVE_GROUP_TEMPLATES: Record<string, { name: string; slots: { role: 'hive' | 'nuc'; type: string }[] }> = {
  'ellis-special': {
    name: 'Ellis Special',
    slots: [
      { role: 'hive', type: 'langstroth-10' },
      { role: 'nuc', type: 'nuc-5' },
      { role: 'hive', type: 'langstroth-10' },
    ],
  },
};

app.post('/api/hive-groups/from-template', (req, res) => {
  const b = req.body || {};
  const templateId = b.template;
  const tpl = templateId ? HIVE_GROUP_TEMPLATES[templateId] : undefined;
  if (!tpl) return res.status(400).json({ error: `unknown template "${templateId}". Available: ${Object.keys(HIVE_GROUP_TEMPLATES).join(', ')}` });
  if (!b.apiaryId) return res.status(400).json({ error: 'apiaryId is required' });
  const apiary = db.prepare('SELECT 1 FROM apiaries WHERE entity_id = ? AND superseded_by IS NULL').get(b.apiaryId);
  if (!apiary) return res.status(404).json({ error: 'apiary not found' });

  const baseName = (b.name?.trim()) || tpl.name;
  const groupId = genId('group');

  const createHive = db.transaction((slot: { role: 'hive' | 'nuc'; type: string }, index: number) => {
    const hiveId = genId('hive');
    const def = slot.type;
    // Short names — the tile label under each hive in the yard view is narrow,
    // so "Hive 1 / Nuc / Hive 2" beats "Ellis Special Hive 1" (which truncates).
    // A custom group name prefixes them so trios in the same yard stay distinct.
    const custom = (b.name?.trim() || '') !== '' ? `${baseName} ` : '';
    const hiveName = slot.role === 'nuc' ? `${custom}Nuc` : `${custom}Hive ${index + 1}`;
    db.prepare(`INSERT INTO hives (id, entity_id, version, superseded_by, superseded_at, apiaryId, name, type, healthStatus, notes, createdAt, sensorIds, groupId) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, 'good', NULL, ?, '[]', ?)`)
      .run(genId('hive'), hiveId, b.apiaryId, hiveName, def, new Date().toISOString(), groupId);
    // One default box with the type's standard frame count (nuc-5 = 5 frames,
    // langstroth-10 = 10). Frame slot rows for the standard box.
    const insBox = db.prepare(`INSERT INTO boxes (id, entity_id, version, superseded_by, superseded_at, hiveId, type, "index", sensorIds) VALUES (?, ?, 1, NULL, NULL, ?, ?, 0, '[]')`);
    const insSlot = db.prepare(`INSERT INTO frame_slots (id, entity_id, version, superseded_by, superseded_at, boxId, position, content) VALUES (?, ?, 1, NULL, NULL, ?, ?, 'empty')`);
    const boxEntityId = genId('box');
    insBox.run(genId('box'), boxEntityId, hiveId, def === 'nuc-5' ? 'nuc' : 'deep');
    const frameCount = def === 'nuc-5' ? 5 : 10;
    for (let p = 0; p < frameCount; p++) {
      insSlot.run(genId('fs'), genId('fs'), boxEntityId, p);
    }
    return hiveId;
  });

  try {
    const memberIds: string[] = [];
    let hiveIndex = 0;
    db.transaction(() => {
      tpl.slots.forEach((slot) => {
        if (slot.role === 'hive') {
          memberIds.push(createHive(slot, hiveIndex));
          hiveIndex++;
        } else {
          memberIds.push(createHive(slot, 0));
        }
      });
      db.prepare(`INSERT INTO hive_groups (id, entity_id, version, superseded_by, superseded_at, apiaryId, name, template, notes, createdAt, members) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, NULL, ?, ?)`)
        .run(genId('group'), groupId, b.apiaryId, b.name?.trim() || tpl.name, templateId, new Date().toISOString(), JSON.stringify(memberIds));
    })();
  } catch (e: any) {
    return res.status(500).json({ error: `template instantiation failed: ${e.message}` });
  }

  const row = db.prepare('SELECT * FROM hive_groups WHERE entity_id = ? AND superseded_by IS NULL').get(groupId) as HiveGroupRow;
  res.status(201).json(mapHiveGroup(row));
});

// ============================================================================
// /api/inspections  (includes concerns)
// ============================================================================
function getConcernsFor(inspectionId: string) {
  return db.prepare('SELECT * FROM concerns WHERE inspectionId = ? AND superseded_by IS NULL').all(inspectionId) as any[];
}

app.get('/api/inspections', (_req, res) => {
  const rows = db.prepare('SELECT * FROM inspections WHERE superseded_by IS NULL').all() as InspectionRow[];
  res.json(rows.map((r) => {
    const insp = mapInspection(r, getConcernsFor(r.entity_id));
    const media = db.prepare('SELECT * FROM media_items WHERE inspectionId = ? AND superseded_by IS NULL ORDER BY timestamp DESC').all(r.entity_id) as any[];
    insp.media = media.map(mapMedia);
    return insp;
  }));
});

app.get('/api/inspections/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM inspections WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.id) as InspectionRow | undefined;
  if (!row) return res.status(404).json({ error: 'not found' });
  const insp = mapInspection(row, getConcernsFor(row.entity_id));
  const media = db.prepare('SELECT * FROM media_items WHERE inspectionId = ? AND superseded_by IS NULL ORDER BY timestamp DESC').all(row.entity_id) as any[];
  insp.media = media.map(mapMedia);
  res.json(insp);
});

app.get('/api/hives/:hiveId/inspections', (req, res) => {
  const rows = db.prepare('SELECT * FROM inspections WHERE hiveId = ? AND superseded_by IS NULL ORDER BY date DESC').all(req.params.hiveId) as InspectionRow[];
  res.json(rows.map((r) => mapInspection(r, getConcernsFor(r.entity_id))));
});

app.post('/api/inspections', (req, res) => {
  const b = req.body || {};
  const entityId = b.id || genId('insp');
  const rowId = genId('insp');
  // 23 columns / 23 placeholders. This statement had 24 placeholders against 23
  // columns and only 19 bound values, so every inspection save failed with
  // "24 values for 23 columns" — the create path had never worked.
  db.prepare(`INSERT INTO inspections (id, entity_id, version, superseded_by, superseded_at, hiveId, date, queenPresent, queenCells, queenLayingPattern, eggsPresent, larvaePresent, cappedBrood, temperament, honeyStores, pollenStores, populationSize, hiveWeight, healthStatus, healthAutoCalculated, colonyDead, notes, photoUrls) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(
      rowId,
      entityId,
      b.hiveId,
      b.date ?? new Date().toISOString(),
      b.queenPresent ? 1 : 0,
      b.queenCells ? 1 : 0,
      b.queenLayingPattern ?? 'none',
      b.eggsPresent ? 1 : 0,
      b.larvaePresent ? 1 : 0,
      b.cappedBrood ? 1 : 0,
      b.temperament ?? 'normal',
      b.honeyStores ?? 'none',
      b.pollenStores ?? 'none',
      b.populationSize ?? 'none',
      b.hiveWeight ?? 0,
      b.healthStatus ?? 'good',
      b.healthAutoCalculated ? 1 : 0,
      b.colonyDead ? 1 : 0,
      b.notes ?? '',
      JSON.stringify(b.photoUrls || []),
    );

  // Concerns
  if (Array.isArray(b.concerns)) {
    const insConcern = db.prepare(`INSERT INTO concerns (id, entity_id, version, superseded_by, superseded_at, inspectionId, type, count, note) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?)`);
    for (const c of b.concerns) {
      const concernEntityId = c.id || genId('c');
      insConcern.run(genId('c'), concernEntityId, entityId, c.type, c.count ?? null, c.note ?? null);
    }
  }

  const row = db.prepare('SELECT * FROM inspections WHERE id = ?').get(rowId) as InspectionRow;
  res.status(201).json(mapInspection(row, getConcernsFor(entityId)));
});

app.put('/api/inspections/:id', (req, res) => {
  const b = req.body || {};
  const entityId = req.params.id;
  const exists = db.prepare('SELECT 1 FROM inspections WHERE entity_id = ? AND superseded_by IS NULL').get(entityId);
  if (!exists) return res.status(404).json({ error: 'not found' });

  // Same partial-update hazard as tasks: preserve anything not sent.
  const cur = db.prepare('SELECT * FROM inspections WHERE entity_id = ? AND superseded_by IS NULL').get(entityId) as any;
  const bool = (v: any, fallback: any) => (v === undefined ? (fallback ? 1 : 0) : (v ? 1 : 0));
  const newRowId = cowSupersede('inspections', entityId, () => ({
    hiveId: b.hiveId ?? cur.hiveId,
    date: b.date ?? cur.date ?? new Date().toISOString(),
    queenPresent: bool(b.queenPresent, cur.queenPresent),
    queenCells: bool(b.queenCells, cur.queenCells),
    queenLayingPattern: b.queenLayingPattern ?? cur.queenLayingPattern ?? 'none',
    eggsPresent: bool(b.eggsPresent, cur.eggsPresent),
    larvaePresent: bool(b.larvaePresent, cur.larvaePresent),
    cappedBrood: bool(b.cappedBrood, cur.cappedBrood),
    temperament: b.temperament ?? cur.temperament ?? 'normal',
    honeyStores: b.honeyStores ?? cur.honeyStores ?? 'none',
    pollenStores: b.pollenStores ?? cur.pollenStores ?? 'none',
    populationSize: b.populationSize ?? cur.populationSize ?? 'none',
    hiveWeight: b.hiveWeight ?? cur.hiveWeight ?? 0,
    healthStatus: b.healthStatus ?? cur.healthStatus ?? 'good',
    healthAutoCalculated: bool(b.healthAutoCalculated, cur.healthAutoCalculated),
    colonyDead: bool(b.colonyDead, cur.colonyDead),
    notes: b.notes ?? cur.notes ?? '',
    photoUrls: b.photoUrls === undefined ? (cur.photoUrls ?? '[]') : JSON.stringify(b.photoUrls),
  }));

  // Replace concerns if provided
  if (Array.isArray(b.concerns)) {
    // Supersede old concerns
    const oldConcerns = db.prepare('SELECT id FROM concerns WHERE inspectionId = ? AND superseded_by IS NULL').all(entityId) as { id: string }[];
    const ts = now();
    for (const oc of oldConcerns) {
      db.prepare('UPDATE concerns SET superseded_by = ?, superseded_at = ? WHERE id = ?').run(genId('c'), ts, oc.id);
    }
    const insConcern = db.prepare(`INSERT INTO concerns (id, entity_id, version, superseded_by, superseded_at, inspectionId, type, count, note) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?)`);
    for (const c of b.concerns) {
      const concernEntityId = c.id || genId('c');
      insConcern.run(genId('c'), concernEntityId, entityId, c.type, c.count ?? null, c.note ?? null);
    }
  }

  const row = db.prepare('SELECT * FROM inspections WHERE id = ?').get(newRowId) as InspectionRow;
  res.json(mapInspection(row, getConcernsFor(entityId)));
});

app.delete('/api/inspections/:id', (req, res) => {
  // Delete all versions + concerns
  db.prepare('DELETE FROM concerns WHERE inspectionId = ?').run(req.params.id);
  db.prepare('DELETE FROM media_items WHERE inspectionId = ?').run(req.params.id);
  db.prepare('DELETE FROM inspections WHERE entity_id = ?').run(req.params.id);
  res.json({ ok: true });
});

// History & revert
app.get('/api/inspections/:id/history', (req, res) => {
  const rows = db.prepare('SELECT * FROM inspections WHERE entity_id = ? ORDER BY version DESC').all(req.params.id) as InspectionRow[];
  if (rows.length === 0) return res.status(404).json({ error: 'not found' });
  res.json(rows.map((r) => ({ ...mapInspection(r, getConcernsFor(r.entity_id)), supersededBy: r.superseded_by, supersededAt: r.superseded_at })));
});

app.post('/api/inspections/:id/revert', (req, res) => {
  const entityId = req.params.id;
  const targetVersion = Number(req.query.version);
  if (!targetVersion) return res.status(400).json({ error: 'version query param required' });

  const target = db.prepare('SELECT * FROM inspections WHERE entity_id = ? AND version = ?').get(entityId, targetVersion) as InspectionRow | undefined;
  if (!target) return res.status(404).json({ error: `version ${targetVersion} not found` });

  const newRowId = cowSupersede('inspections', entityId, () => ({
    hiveId: target.hiveId,
    date: target.date,
    queenPresent: target.queenPresent,
    queenCells: target.queenCells,
    queenLayingPattern: target.queenLayingPattern,
    eggsPresent: target.eggsPresent,
    larvaePresent: target.larvaePresent,
    cappedBrood: target.cappedBrood,
    temperament: target.temperament,
    honeyStores: target.honeyStores,
    pollenStores: target.pollenStores,
    populationSize: target.populationSize,
    hiveWeight: target.hiveWeight,
    healthStatus: target.healthStatus,
    healthAutoCalculated: target.healthAutoCalculated,
    colonyDead: target.colonyDead,
    notes: target.notes,
    photoUrls: target.photoUrls,
  }));

  const row = db.prepare('SELECT * FROM inspections WHERE id = ?').get(newRowId) as InspectionRow;
  res.json(mapInspection(row, getConcernsFor(entityId)));
});

// ============================================================================
// /api/sensors
// ============================================================================
const HASS_URL = process.env.HASS_URL || 'http://homeassistant.local:8123';
const HASS_TOKEN = process.env.HASS_TOKEN || '';

interface DiscoveredSensor {
  deviceId: string;
  formattedId: string;
  friendlyName: string;
  temperature: number | null;
  humidity: number | null;
  batteryVoltage: number | null;
  batteryPct: number | null;
  signal: number | null;
  online: boolean;
}

app.get('/api/sensors', (_req, res) => {
  const rows = db.prepare('SELECT * FROM sensors WHERE superseded_by IS NULL').all() as any[];
  res.json(rows.map(mapSensor));
});

// /api/sensors/discover — must be BEFORE /api/sensors/:id or Express eats it as a param
// Known BroodMinder device IDs for this apiary (from physical inventory)
const KNOWN_BROODMINDER_IDS = [
  '470BAF', '470BB0', '470BB1',
  '471287', '471288', '471289', '4712C8',
];

app.get('/api/sensors/discover', async (_req, res) => {
  try {
    if (!HASS_TOKEN) {
      return res.status(500).json({ error: 'HASS_TOKEN not configured' });
    }
    const haResp = await fetch(`${HASS_URL}/api/states`, {
      headers: { 'Authorization': `Bearer ${HASS_TOKEN}` },
    });
    if (!haResp.ok) {
      return res.status(502).json({ error: `Home Assistant returned ${haResp.status}` });
    }
    const entities = await haResp.json() as any[];
    const devices = new Map<string, DiscoveredSensor>();

    // First, add all known devices from inventory (so missing ones show too)
    for (const id of KNOWN_BROODMINDER_IDS) {
      devices.set(id, {
        deviceId: id,
        formattedId: id.match(/.{2}/g)!.join(':'),
        friendlyName: `BroodMinder-${id.slice(-2)}`,
        temperature: null, humidity: null, batteryVoltage: null, batteryPct: null, signal: null,
        online: false,
      });
    }

    // Then merge in live data from HA
    for (const e of entities) {
      const eid: string = e.entity_id || '';
      if (!eid.includes('broodminder_')) continue;
      const match = eid.match(/broodminder_([0-9a-fA-F]{6})/i);
      if (!match) continue;
      const rawId = match[1].toUpperCase();
      if (!rawId.startsWith('47')) continue; // filter out invalid IDs
      const formattedId = rawId.match(/.{2}/g)!.join(':');
      if (!devices.has(rawId)) {
        devices.set(rawId, {
          deviceId: rawId, formattedId, friendlyName: `BroodMinder-${rawId.slice(-2)}`,
          temperature: null, humidity: null, batteryVoltage: null, batteryPct: null, signal: null, online: false,
        });
      }
      const dev = devices.get(rawId)!;
      const state = e.state;
      const num = state === 'unavailable' || state === 'unknown' ? null : parseFloat(state);
      if (eid.includes('temperature') && num !== null) { dev.temperature = num; dev.online = true; }
      if (eid.includes('humidity') && num !== null) dev.humidity = num;
      if (eid.includes('battery_voltage') && num !== null) dev.batteryVoltage = num;
      if (eid.includes('battery') && !eid.includes('voltage') && num !== null) dev.batteryPct = num;
      if (eid.includes('signal') && num !== null) dev.signal = num;
    }
    const registered = new Set(
      (db.prepare('SELECT deviceId FROM sensors WHERE superseded_by IS NULL').all() as { deviceId: string }[])
        .map(r => r.deviceId.toUpperCase().replace(/:/g, ''))
    );
    const discovered = Array.from(devices.values()).filter(d => d.deviceId.startsWith('47'));
    res.json({
      discovered: discovered.filter(d => !registered.has(d.deviceId)),
      registered: discovered.filter(d => registered.has(d.deviceId)),
      total: discovered.length,
    });
  } catch (e) {
    console.error('[sensors/discover] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'discovery failed' });
  }
});

// /api/sensors/timeseries — must be BEFORE /api/sensors/:id
app.get('/api/sensors/timeseries', async (_req, res) => {
  try {
    const range = String(_req.query.range || '-24h');
    if (!/^-\d{1,3}[smhdw]$/.test(range)) return res.status(400).json({ error: 'range must match -<number><s|m|h|d|w>, e.g. -24h or -7d' });
    const all = await getAllSensorTimeSeries(range);
    res.json(all);
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : 'timeseries query failed' });
  }
});

app.get('/api/sensors/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM sensors WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.id) as any | undefined;
  if (!row) return res.status(404).json({ error: 'not found' });
  res.json(mapSensor(row));
});

app.post('/api/sensors', (req, res) => {
  const b = req.body || {};
  // Prevent duplicate registration by deviceId
  const normalizedDeviceId = (b.deviceId ?? '').toUpperCase().replace(/:/g, '');
  // Check all sensors, normalize deviceId in JS (SQLite can't easily do string replace)
  const allSensors = db.prepare('SELECT deviceId FROM sensors WHERE superseded_by IS NULL').all() as { deviceId: string }[];
  const existing = allSensors.some(s => s.deviceId.toUpperCase().replace(/:/g, '') === normalizedDeviceId);
  if (existing) {
    return res.status(409).json({ error: 'Sensor with this device ID is already registered' });
  }
  const entityId = b.id || genId('s');
  const rowId = genId('s');
  db.prepare(`INSERT INTO sensors (id, entity_id, version, superseded_by, superseded_at, deviceId, name, model, hiveId, boxId, position, latestReading) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)`)
    .run(rowId, entityId, b.deviceId ?? '', b.name ?? '', b.model ?? '', b.hiveId ?? null, b.boxId ?? null, b.position ?? null, b.latestReading ? JSON.stringify(b.latestReading) : null);
  const row = db.prepare('SELECT * FROM sensors WHERE id = ?').get(rowId) as any;
  res.status(201).json(mapSensor(row));
});

app.put('/api/sensors/:id', (req, res) => {
  const b = req.body || {};
  const entityId = req.params.id;
  // Read existing row to preserve fields not included in the request body
  const existing = db.prepare('SELECT * FROM sensors WHERE entity_id = ? AND superseded_by IS NULL').get(entityId) as any;
  if (!existing) return res.status(404).json({ error: 'not found' });

  const newRowId = cowSupersede('sensors', entityId, () => ({
    deviceId: b.deviceId ?? existing.deviceId ?? '',
    name: b.name ?? existing.name ?? '',
    model: b.model ?? existing.model ?? '',
    hiveId: b.hiveId ?? existing.hiveId ?? null,
    boxId: b.boxId ?? existing.boxId ?? null,
    position: b.position ?? existing.position ?? null,
    latestReading: b.latestReading ? JSON.stringify(b.latestReading) : existing.latestReading ?? null,
  }));

  const row = db.prepare('SELECT * FROM sensors WHERE id = ?').get(newRowId) as any;
  res.json(mapSensor(row));
});

app.delete('/api/sensors/:id', (req, res) => {
  db.prepare('DELETE FROM sensors WHERE entity_id = ?').run(req.params.id);
  res.json({ ok: true });
});

// History & revert
app.get('/api/sensors/:id/history', (req, res) => {
  const rows = db.prepare('SELECT * FROM sensors WHERE entity_id = ? ORDER BY version DESC').all(req.params.id) as any[];
  if (rows.length === 0) return res.status(404).json({ error: 'not found' });
  res.json(rows.map((r) => ({ ...mapSensor(r), supersededBy: r.superseded_by, supersededAt: r.superseded_at })));
});

// InfluxDB time-series for a specific sensor
app.get('/api/sensors/:id/timeseries', async (req, res) => {
  try {
    const range = String(req.query.range || '-7d');
    if (!/^-\d{1,3}[smhdw]$/.test(range)) return res.status(400).json({ error: 'range must match -<number><s|m|h|d|w>, e.g. -24h or -7d' });
    const sensor = db.prepare('SELECT deviceId FROM sensors WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.id) as { deviceId: string } | undefined;
    const ts = await getSensorTimeSeries(req.params.id, range, sensor?.deviceId);
    res.json(ts);
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : 'timeseries query failed' });
  }
});

app.post('/api/sensors/:id/revert', (req, res) => {
  const entityId = req.params.id;
  const targetVersion = Number(req.query.version);
  if (!targetVersion) return res.status(400).json({ error: 'version query param required' });

  const target = db.prepare('SELECT * FROM sensors WHERE entity_id = ? AND version = ?').get(entityId, targetVersion) as any | undefined;
  if (!target) return res.status(404).json({ error: `version ${targetVersion} not found` });

  const newRowId = cowSupersede('sensors', entityId, () => ({
    deviceId: target.deviceId,
    name: target.name,
    model: target.model,
    hiveId: target.hiveId,
    boxId: target.boxId,
    position: target.position,
    latestReading: target.latestReading,
  }));

  const row = db.prepare('SELECT * FROM sensors WHERE id = ?').get(newRowId) as any;
  res.json(mapSensor(row));
});

// ============================================================================
// /api/tasks
// ============================================================================
app.get('/api/tasks', (_req, res) => {
  const rows = db.prepare('SELECT * FROM tasks WHERE superseded_by IS NULL').all() as any[];
  res.json(rows.map(mapTask));
});

app.get('/api/tasks/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM tasks WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.id) as any | undefined;
  if (!row) return res.status(404).json({ error: 'not found' });
  res.json(mapTask(row));
});

app.post('/api/tasks', (req, res) => {
  const b = req.body || {};
  const entityId = b.id || genId('task');
  const rowId = genId('task');
  db.prepare(`INSERT INTO tasks (id, entity_id, version, superseded_by, superseded_at, hiveId, apiaryId, title, description, dueDate, completed, priority) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)`)
    .run(rowId, entityId, b.hiveId ?? null, b.apiaryId ?? null, b.title ?? '', b.description ?? null, b.dueDate ?? null, b.completed ? 1 : 0, b.priority ?? 'medium');
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(rowId) as any;
  res.status(201).json(mapTask(row));
});

app.put('/api/tasks/:id', (req, res) => {
  const b = req.body || {};
  const entityId = req.params.id;
  const exists = db.prepare('SELECT 1 FROM tasks WHERE entity_id = ? AND superseded_by IS NULL').get(entityId);
  if (!exists) return res.status(404).json({ error: 'not found' });

  // Partial updates must not wipe fields the caller didn't send. This handler
  // used `b.field ?? ''` / `?? null`, so a PUT carrying only { completed: true }
  // — which is exactly what toggling a task sends — blanked the title,
  // description, due date, priority and hive on the new version.
  const cur = db.prepare('SELECT * FROM tasks WHERE entity_id = ? AND superseded_by IS NULL').get(entityId) as any;
  const newRowId = cowSupersede('tasks', entityId, () => ({
    hiveId: b.hiveId ?? cur.hiveId ?? null,
    apiaryId: b.apiaryId ?? cur.apiaryId ?? null,
    title: b.title ?? cur.title ?? '',
    description: b.description ?? cur.description ?? null,
    dueDate: b.dueDate ?? cur.dueDate ?? null,
    completed: b.completed === undefined ? (cur.completed ? 1 : 0) : (b.completed ? 1 : 0),
    priority: b.priority ?? cur.priority ?? 'medium',
  }));

  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(newRowId) as any;
  res.json(mapTask(row));
});

app.delete('/api/tasks/:id', (req, res) => {
  db.prepare('DELETE FROM tasks WHERE entity_id = ?').run(req.params.id);
  res.json({ ok: true });
});

// History & revert
app.get('/api/tasks/:id/history', (req, res) => {
  const rows = db.prepare('SELECT * FROM tasks WHERE entity_id = ? ORDER BY version DESC').all(req.params.id) as any[];
  if (rows.length === 0) return res.status(404).json({ error: 'not found' });
  res.json(rows.map((r) => ({ ...mapTask(r), supersededBy: r.superseded_by, supersededAt: r.superseded_at })));
});

app.post('/api/tasks/:id/revert', (req, res) => {
  const entityId = req.params.id;
  const targetVersion = Number(req.query.version);
  if (!targetVersion) return res.status(400).json({ error: 'version query param required' });

  const target = db.prepare('SELECT * FROM tasks WHERE entity_id = ? AND version = ?').get(entityId, targetVersion) as any | undefined;
  if (!target) return res.status(404).json({ error: `version ${targetVersion} not found` });

  const newRowId = cowSupersede('tasks', entityId, () => ({
    hiveId: target.hiveId,
    apiaryId: target.apiaryId,
    title: target.title,
    description: target.description,
    dueDate: target.dueDate,
    completed: target.completed,
    priority: target.priority,
  }));

  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(newRowId) as any;
  res.json(mapTask(row));
});

// ============================================================================
// /api/media
// ============================================================================
app.get('/api/media', (req, res) => {
  let rows: any[];
  if (req.query.inspectionId) {
    rows = db.prepare('SELECT * FROM media_items WHERE inspectionId = ? AND superseded_by IS NULL ORDER BY timestamp DESC').all(req.query.inspectionId) as any[];
  } else if (req.query.hiveId) {
    rows = db.prepare('SELECT * FROM media_items WHERE hiveId = ? AND superseded_by IS NULL ORDER BY timestamp DESC').all(req.query.hiveId) as any[];
  } else {
    rows = db.prepare('SELECT * FROM media_items WHERE superseded_by IS NULL ORDER BY timestamp DESC').all() as any[];
  }
  res.json(rows.map(mapMedia));
});

app.get('/api/media/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM media_items WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.id) as any | undefined;
  if (!row) return res.status(404).json({ error: 'not found' });
  res.json(mapMedia(row));
});

app.post('/api/media', (req, res) => {
  const b = req.body || {};
  const entityId = b.id || genId('media');
  const rowId = genId('media');
  db.prepare(`INSERT INTO media_items (id, entity_id, version, superseded_by, superseded_at, inspectionId, hiveId, type, dataUrl, timestamp, label, duration) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)`)
    .run(rowId, entityId, b.inspectionId ?? null, b.hiveId ?? null, b.type ?? 'photo', b.dataUrl ?? '', b.timestamp ?? new Date().toISOString(), b.label ?? null, b.duration ?? null);
  const row = db.prepare('SELECT * FROM media_items WHERE id = ?').get(rowId) as any;
  res.status(201).json(mapMedia(row));
});

app.put('/api/media/:id', (req, res) => {
  const b = req.body || {};
  const entityId = req.params.id;
  const cur = db.prepare('SELECT * FROM media_items WHERE entity_id = ? AND superseded_by IS NULL').get(entityId) as Record<string, any> | undefined;
  if (!cur) return res.status(404).json({ error: 'not found' });

  // Partial updates must preserve what the caller didn't send. Defaulting to
  // null/'photo'/'' instead severed the row from its inspection and hive and
  // dropped file_path entirely — one label edit destroyed the link.
  const newRowId = cowSupersede('media_items', entityId, (old) => ({
    inspectionId: b.inspectionId ?? old.inspectionId ?? null,
    hiveId: b.hiveId ?? old.hiveId ?? null,
    type: b.type ?? old.type ?? 'photo',
    dataUrl: b.dataUrl ?? old.dataUrl ?? '',
    timestamp: b.timestamp ?? old.timestamp ?? new Date().toISOString(),
    label: b.label ?? old.label ?? null,
    duration: b.duration ?? old.duration ?? null,
    file_path: old.file_path ?? null,
  }));

  const row = db.prepare('SELECT * FROM media_items WHERE id = ?').get(newRowId) as any;
  res.json(mapMedia(row));
});

app.delete('/api/media/:id', (req, res) => {
  db.prepare('DELETE FROM media_items WHERE entity_id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ============================================================================
// /api/omi — Omi voice transcript integration
// ============================================================================
import {
  parseTranscriptToInspection,
  parseFreeTextToInspection,
  calculateHealth,
  listRecentTranscripts,
  readTranscriptByDate,
  type ParsedInspection,
} from './omi.js';

app.post('/api/omi/transcript', async (req, res) => {
  try {
    const { transcript } = req.body || {};
    if (typeof transcript !== 'string' || !transcript.trim()) {
      return res.status(400).json({ error: 'transcript (string) is required' });
    }
    const hiveRows = db.prepare('SELECT entity_id as id, name FROM hives WHERE superseded_by IS NULL').all() as { id: string; name: string }[];
    const parsed = await parseTranscriptToInspection(transcript, hiveRows);
    res.json({ parsed, raw: transcript });
  } catch (e) {
    console.error('[omi/transcript] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'parse failed' });
  }
});

app.post('/api/omi/confirm', (req, res) => {
  try {
    const { parsed, hiveId } = req.body || {};
    if (!hiveId) return res.status(400).json({ error: 'hiveId is required' });
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });

    const p: ParsedInspection = parsed || {};
    const health = calculateHealth({
      queenPresent: p.queenPresent,
      queenCells: p.queenCells,
      queenLayingPattern: p.queenLayingPattern,
      eggsPresent: p.eggsPresent,
      larvaePresent: p.larvaePresent,
      cappedBrood: p.cappedBrood,
      temperament: p.temperament,
      honeyStores: p.honeyStores,
      pollenStores: p.pollenStores,
      populationSize: p.populationSize,
      concerns: p.concerns ?? [],
      colonyDead: false,
    });

    const entityId = genId('insp');
    const rowId = genId('insp');
    db.prepare(
      `INSERT INTO inspections (id, entity_id, version, superseded_by, superseded_at, hiveId, date, queenPresent, queenCells, queenLayingPattern, eggsPresent, larvaePresent, cappedBrood, temperament, honeyStores, pollenStores, populationSize, hiveWeight, healthStatus, healthAutoCalculated, colonyDead, notes, photoUrls) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      rowId,
      entityId,
      hiveId,
      new Date().toISOString(),
      p.queenPresent ? 1 : 0,
      p.queenCells ? 1 : 0,
      p.queenLayingPattern ?? 'none',
      p.eggsPresent ? 1 : 0,
      p.larvaePresent ? 1 : 0,
      p.cappedBrood ? 1 : 0,
      p.temperament ?? 'normal',
      p.honeyStores ?? 'none',
      p.pollenStores ?? 'none',
      p.populationSize ?? 'none',
      0,
      health,
      1, // auto-calculated
      0, // not dead
      p.notes ?? '',
      JSON.stringify([]),
    );

    // Insert concerns
    if (Array.isArray(p.concerns)) {
      const insConcern = db.prepare(
        `INSERT INTO concerns (id, entity_id, version, superseded_by, superseded_at, inspectionId, type, count, note) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?)`,
      );
      for (const c of p.concerns) {
        if (!c.type) continue;
        const concernEntityId = genId('c');
        insConcern.run(genId('c'), concernEntityId, entityId, c.type, c.count ?? null, c.note ?? null);
      }
    }

    const row = db.prepare('SELECT * FROM inspections WHERE id = ?').get(rowId) as InspectionRow;
    // Update hive health status to match latest inspection (copy-on-write)
    cowSupersede('hives', hiveId, (oldHive) => ({ ...oldHive, healthStatus: health }));
    res.status(201).json(mapInspection(row, getConcernsFor(entityId)));
  } catch (e) {
    console.error('[omi/confirm] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'confirm failed' });
  }
});

app.get('/api/omi/transcripts', (_req, res) => {
  try {
    const transcripts = listRecentTranscripts(50);
    res.json(transcripts);
  } catch (e) {
    console.error('[omi/transcripts] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'failed to list transcripts' });
  }
});

// GET /api/omi/transcripts/:date — full text for a specific day
app.get('/api/omi/transcripts/:date', (req, res) => {
  const text = readTranscriptByDate(req.params.date);
  if (text === null) return res.status(404).json({ error: 'no transcript for that date' });
  res.json({ date: req.params.date, text });
});

// ============================================================================
// /api/vision — Frame photo analysis via Ollama vision API
// ============================================================================
import { analyzeFramePhoto, type FrameAnalysis } from './vision.js';

// Store recent vision analyses in memory (simple ring buffer of 50)
interface VisionAnalysisRecord {
  id: string;
  hiveId: string | null;
  timestamp: string;
  analysis: FrameAnalysis;
}
const recentVisionAnalyses: VisionAnalysisRecord[] = [];
const MAX_RECENT_ANALYSES = 50;

function normalizeImage(image: string): string {
  return image;
}

app.post('/api/vision/analyze', async (req, res) => {
  try {
    const { image, hiveId } = req.body || {};
    if (typeof image !== 'string' || !image.trim()) {
      return res.status(400).json({ error: 'image (string, base64 data URL or raw base64) is required' });
    }

    let hiveName: string | undefined;
    if (hiveId) {
      hiveName = getHiveNameByEntityId(hiveId);
    }

    const analysis = await analyzeFramePhoto(normalizeImage(image), hiveName);
    const timestamp = new Date().toISOString();
    const record: VisionAnalysisRecord = {
      id: genId('va'),
      hiveId: hiveId ?? null,
      timestamp,
      analysis,
    };
    recentVisionAnalyses.unshift(record);
    if (recentVisionAnalyses.length > MAX_RECENT_ANALYSES) {
      recentVisionAnalyses.length = MAX_RECENT_ANALYSES;
    }

    res.json({ analysis, hiveId: hiveId ?? null, timestamp });
  } catch (e) {
    console.error('[vision/analyze] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'vision analysis failed' });
  }
});

app.post('/api/vision/analyze-and-create', async (req, res) => {
  try {
    const { image, hiveId, notes } = req.body || {};
    if (typeof image !== 'string' || !image.trim()) {
      return res.status(400).json({ error: 'image (string, base64) is required' });
    }
    if (!hiveId) {
      return res.status(400).json({ error: 'hiveId is required' });
    }
    const hiveExists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(hiveId);
    if (!hiveExists) {
      return res.status(404).json({ error: 'hive not found' });
    }

    const hiveName = getHiveNameByEntityId(hiveId);
    const analysis = await analyzeFramePhoto(normalizeImage(image), hiveName);

    // Map analysis → inspection fields
    const layingMap: Record<string, 'excellent' | 'good' | 'fair' | 'poor' | 'none'> = {
      solid: 'excellent',
      spotty: 'poor',
      patchy: 'fair',
      none: 'none',
      unknown: 'none',
    };
    const queenLayingPattern = layingMap[analysis.broodPattern] ?? 'none';

    function ratioToStore(r: number): 'none' | 'low' | 'medium' | 'high' {
      if (r >= 0.5) return 'high';
      if (r >= 0.25) return 'medium';
      if (r >= 0.05) return 'low';
      return 'none';
    }
    const honeyStores = ratioToStore(analysis.honeyRatio);
    const pollenStores = ratioToStore(analysis.pollenRatio);

    const concerns: { type: string; count?: number; note?: string }[] = [];
    for (const d of analysis.diseases) {
      concerns.push({
        type: d.type,
        note: d.note + (d.confidence ? ' (confidence: ' + d.confidence + ')' : ''),
      });
    }
    for (const p of analysis.pests) {
      concerns.push({
        type: p.type,
        count: p.count,
        note: p.note,
      });
    }
    for (const c of analysis.concerns) {
      concerns.push({ type: c.type, note: c.note });
    }

    const notesParts: string[] = [];
    if (notes && typeof notes === 'string' && notes.trim()) {
      notesParts.push(notes.trim());
    }
    notesParts.push('[AI Frame Analysis] ' + analysis.overallAssessment);
    if (analysis.recommendations.length > 0) {
      notesParts.push('Recommendations: ' + analysis.recommendations.join('; '));
    }
    if (analysis.queenSpotted) {
      notesParts.push('Queen spotted: ' + analysis.queenLocation);
    }
    const inspectionNotes = notesParts.join('\n\n');

    const health = calculateHealth({
      queenPresent: analysis.queenSpotted,
      queenCells: false,
      queenLayingPattern,
      eggsPresent: analysis.eggsVisible,
      larvaePresent: analysis.larvaeVisible,
      cappedBrood: analysis.cappedBroodPresent,
      temperament: 'normal',
      honeyStores,
      pollenStores,
      populationSize: 'none',
      concerns,
      colonyDead: false,
    });

    // Insert inspection
    const entityId = genId('insp');
    const rowId = genId('insp');
    db.prepare(
      'INSERT INTO inspections (id, entity_id, version, superseded_by, superseded_at, hiveId, date, queenPresent, queenCells, queenLayingPattern, eggsPresent, larvaePresent, cappedBrood, temperament, honeyStores, pollenStores, populationSize, hiveWeight, healthStatus, healthAutoCalculated, colonyDead, notes, photoUrls) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(
      rowId,
      entityId,
      hiveId,
      new Date().toISOString(),
      analysis.queenSpotted ? 1 : 0,
      analysis.queenCellsVisible ? 1 : 0,
      queenLayingPattern,
      analysis.eggsVisible ? 1 : 0,
      analysis.larvaeVisible ? 1 : 0,
      analysis.cappedBroodPresent ? 1 : 0,
      'normal',
      honeyStores,
      pollenStores,
      'none',
      0,
      health,
      1,
      0,
      inspectionNotes,
      JSON.stringify([]),
    );

    // Insert concerns
    if (concerns.length > 0) {
      const insConcern = db.prepare(
        'INSERT INTO concerns (id, entity_id, version, superseded_by, superseded_at, inspectionId, type, count, note) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?)',
      );
      for (const c of concerns) {
        if (!c.type) continue;
        const concernEntityId = genId('c');
        insConcern.run(genId('c'), concernEntityId, entityId, c.type, c.count ?? null, c.note ?? null);
      }
    }

    // Save the original frame photo to media_items
    try {
      const mediaEntityId = genId('media');
      const mediaRowId = genId('media');
      db.prepare(
        'INSERT INTO media_items (id, entity_id, version, superseded_by, superseded_at, inspectionId, hiveId, type, dataUrl, timestamp, label, duration) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)',
      ).run(mediaRowId, mediaEntityId, entityId, hiveId, 'photo', normalizeImage(image), new Date().toISOString(), 'AI Frame Analysis Photo', null);
      // Also link it via photoUrls on the inspection for quick access
      db.prepare('UPDATE inspections SET photoUrls = ? WHERE id = ?').run(
        JSON.stringify([mediaEntityId]),
        rowId,
      );
    } catch (mediaErr) {
      console.error('[vision/analyze-and-create] media save error:', mediaErr);
    }

    // Update hive health status (copy-on-write)
    cowSupersede('hives', hiveId, (oldHive) => ({ ...oldHive, healthStatus: health }));

    const row = db.prepare('SELECT * FROM inspections WHERE id = ?').get(rowId) as InspectionRow;
    const inspection = mapInspection(row, getConcernsFor(entityId));
    const mediaRows = db.prepare('SELECT * FROM media_items WHERE inspectionId = ? AND superseded_by IS NULL ORDER BY timestamp DESC').all(entityId) as any[];
    inspection.media = mediaRows.map(mapMedia);

    const record: VisionAnalysisRecord = {
      id: genId('va'),
      hiveId,
      timestamp: new Date().toISOString(),
      analysis,
    };
    recentVisionAnalyses.unshift(record);
    if (recentVisionAnalyses.length > MAX_RECENT_ANALYSES) {
      recentVisionAnalyses.length = MAX_RECENT_ANALYSES;
    }

    res.status(201).json({ inspection, analysis });
  } catch (e) {
    console.error('[vision/analyze-and-create] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'vision analysis+create failed' });
  }
});

app.get('/api/vision/analyses', (_req, res) => {
  res.json(recentVisionAnalyses);
});

// ============================================================================
// /api/vision/varroa — Varroa sticky board AI counter
// ============================================================================
import { analyzeStickyBoard } from './varroa.js';
import { calculateSwarmRisk, calculateSwarmRiskAll } from './swarm.js';

app.post('/api/vision/varroa', async (req, res) => {
  try {
    const { image, hiveId } = req.body || {};
    if (typeof image !== 'string' || !image.trim()) {
      return res.status(400).json({ error: 'image (base64 string) is required' });
    }
    if (!hiveId) {
      return res.status(400).json({ error: 'hiveId is required' });
    }
    const count = await analyzeStickyBoard(image);
    res.json({ count, hiveId, timestamp: new Date().toISOString() });
  } catch (e) {
    console.error('[vision/varroa] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'varroa analysis failed' });
  }
});

app.post('/api/vision/varroa/save', (req, res) => {
  try {
    const { image, hiveId, miteCount, date } = req.body || {};
    if (!hiveId) return res.status(400).json({ error: 'hiveId is required' });
    if (typeof miteCount !== 'number') return res.status(400).json({ error: 'miteCount (number) is required' });
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });

    const entityId = genId('insp');
    const rowId = genId('insp');
    const inspDate = date ?? new Date().toISOString();
    const concernNote = 'Varroa sticky board count: ' + miteCount + ' mites.';

    db.prepare(
      'INSERT INTO inspections (id, entity_id, version, superseded_by, superseded_at, hiveId, date, queenPresent, queenCells, queenLayingPattern, eggsPresent, larvaePresent, cappedBrood, temperament, honeyStores, pollenStores, populationSize, hiveWeight, healthStatus, healthAutoCalculated, colonyDead, notes, photoUrls) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(
      rowId,
      entityId,
      hiveId,
      inspDate,
      0,
      0,
      'none',
      0,
      0,
      0,
      'normal',
      'none',
      'none',
      'none',
      0,
      'fair',
      1,
      0,
      concernNote,
      image ? JSON.stringify([image]) : JSON.stringify([]),
    );

    // Insert a varroa concern with the mite count
    const concernEntityId = genId('c');
    db.prepare(
      'INSERT INTO concerns (id, entity_id, version, superseded_by, superseded_at, inspectionId, type, count, note) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?)',
    ).run(genId('c'), concernEntityId, entityId, 'varroa', miteCount, concernNote);

    const row = db.prepare('SELECT * FROM inspections WHERE id = ?').get(rowId) as InspectionRow;
    res.status(201).json(mapInspection(row, getConcernsFor(entityId)));
  } catch (e) {
    console.error('[vision/varroa/save] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'save failed' });
  }
});

app.get('/api/varroa/history/:hiveId', (req, res) => {
  try {
    const rows = db
      .prepare('SELECT * FROM inspections WHERE hiveId = ? AND superseded_by IS NULL ORDER BY date DESC')
      .all(req.params.hiveId) as InspectionRow[];
    const history: any[] = [];
    for (const r of rows) {
      const concerns = getConcernsFor(r.entity_id) as ConcernRowX[];
      const varroa = concerns.find((c) => c.type.toLowerCase() === 'varroa');
      if (varroa) {
        history.push({
          inspectionId: r.entity_id,
          hiveId: r.hiveId,
          date: r.date,
          miteCount: varroa.count ?? 0,
          note: varroa.note ?? '',
          healthStatus: r.healthStatus,
        });
      }
    }
    res.json(history);
  } catch (e) {
    console.error('[varroa/history] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'history failed' });
  }
});

interface ConcernRowX {
  id: string;
  entity_id: string;
  inspectionId: string;
  type: string;
  count: number | null;
  note: string | null;
}

// ============================================================================
// /api/swarm/risk — Swarm risk assessment
// ============================================================================
app.get('/api/swarm/risk/:hiveId', async (req, res) => {
  try {
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });
    const assessment = await calculateSwarmRisk(req.params.hiveId);
    res.json(assessment);
  } catch (e) {
    console.error('[swarm/risk/:hiveId] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'swarm risk failed' });
  }
});

app.get('/api/swarm/risk', async (_req, res) => {
  try {
    const assessments = await calculateSwarmRiskAll();
    res.json(assessments);
  } catch (e) {
    console.error('[swarm/risk] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'swarm risk failed' });
  }
});

// ============================================================================
// /api/schedule — Smart inspection scheduler
// ============================================================================
import { getInspectionSchedule, getHiveSchedule } from './scheduler.js';
import { getSensorTimeSeries, getAllSensorTimeSeries, refreshTelemetryCache } from './influxdb.js';

app.get('/api/schedule', async (_req, res) => {
  try {
    const recs = await getInspectionSchedule();
    res.json(recs);
  } catch (e) {
    console.error('[schedule] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'schedule failed' });
  }
});

app.get('/api/schedule/:hiveId', async (req, res) => {
  try {
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });
    const rec = await getHiveSchedule(req.params.hiveId);
    res.json(rec);
  } catch (e) {
    console.error('[schedule/:hiveId] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'schedule failed' });
  }
});

// ============================================================================
// /api/research/evidence — verified Ellis-corpus quote bank (Jev cite-verify)
// Served from data/evidence.json; regenerated by the beetree-judgments
// pipeline. Read-only, and returns 404-shaped JSON when the bank is absent so a
// fresh clone without the dataset still runs.
// ============================================================================
app.get('/api/research/evidence', (_req, res) => {
  try {
    const p = path.join(import.meta.dirname, '../data/evidence.json');
    const raw = fs.readFileSync(p, 'utf8');
    res.setHeader('Content-Type', 'application/json');
    res.send(raw);
  } catch (e) {
    res.status(404).json({ error: 'evidence.json not present in this deployment' });
  }
});

// ============================================================================
// /api/inspect — Free-text inspection parser (Buzz, no voice required)
// ============================================================================
app.post('/api/inspect/parse', async (req, res) => {
  try {
    const { text } = req.body || {};
    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'text (string) is required' });
    }
    const hiveRows = db.prepare('SELECT entity_id as id, name FROM hives WHERE superseded_by IS NULL').all() as { id: string; name: string }[];
    const parsed = await parseFreeTextToInspection(text, hiveRows);
    res.json({ parsed, raw: text });
  } catch (e) {
    console.error('[inspect/parse] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'parse failed' });
  }
});

// ============================================================================
// /api/inspect/verify — typed-judgment verification of a parsed inspection.
// Delegates to an external label-verification pipeline (JSON on stdin, JSON on
// stdout) configured via BTR_LABEL_SERVER. Deliberately NOT hardcoded: the
// pipeline is an operator-provided component, not part of this repo. Unset means
// the endpoint reports that it is unavailable rather than failing obscurely.
// Never writes to the DB.
// ============================================================================
app.post('/api/inspect/verify', async (req, res) => {
  if (!BTR_LABEL_SERVER) {
    return res.status(501).json({
      error: 'verification pipeline not configured',
      hint: 'Set BTR_LABEL_SERVER to the path of the label-verification script.',
    });
  }
  try {
    const { text, context } = req.body || {};
    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'text (string) is required' });
    }
    const { spawn } = await import('node:child_process');
    const py = spawn('python3', [BTR_LABEL_SERVER], { stdio: ['pipe', 'pipe', 'pipe'] });
    py.stdin.write(JSON.stringify({ note: text, context: typeof context === 'string' ? context : undefined }));
    py.stdin.end();
    let stderr = '';
    py.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
    const out = await new Promise<string>((resolve, reject) => {
      let buf = '';
      py.stdout.on('data', (d: Buffer) => { buf += d.toString(); });
      py.stdout.on('end', () => resolve(buf));
      py.on('error', reject);
      const TIMEOUT = setTimeout(() => { py.kill('SIGKILL'); reject(new Error('verify timeout (30s)')); }, 30_000);
      py.on('close', () => { clearTimeout(TIMEOUT); });
    });
    const rec = JSON.parse(out);
    if (rec.error) return res.status(500).json({ error: rec.error });
    // Map the pipeline's fields onto the BeeTree inspection vocabulary the UI knows.
    const fieldMap: Record<string, { key: string; kind: 'bool' | 'enum' }> = {
      queen_seen: { key: 'queenPresent', kind: 'bool' },
      eggs_seen: { key: 'eggsPresent', kind: 'bool' },
      larvae_seen: { key: 'larvaePresent', kind: 'bool' },
      capped_brood: { key: 'cappedBrood', kind: 'bool' },
      cells_seen: { key: 'queenCells', kind: 'bool' },
      cell_kind: { key: 'queenCellKind', kind: 'enum' },
      varroa: { key: 'varroaTreatment', kind: 'bool' },
      temperament: { key: 'temperament', kind: 'enum' },
      stores: { key: 'honeyStores', kind: 'enum' },
      laying_pattern: { key: 'queenLayingPattern', kind: 'enum' },
      population: { key: 'populationSize', kind: 'enum' },
    };
    const mapped: Record<string, { value: unknown; margin: number | null; q?: number | null }> = {};
    for (const [key, meta] of Object.entries(fieldMap)) {
      const f = rec.fields?.[key];
      if (!f) continue;
      let v = f.value;
      if (meta.kind === 'bool' && typeof v === 'string') v = v === 'yes';
      // `q` = the gate statistic, sent alongside the legacy `margin` so the UI can
      // gate on a uniform scale.
      mapped[meta.key] = { value: v, margin: f.margin ?? null, q: f.q ?? null };
    }
    res.json({
      fields: mapped,
      verification: rec.verification,
      cost_usd: rec.cost_usd,
      note_id: rec.note_id,
    });
  } catch (e) {
    console.error('[inspect/verify] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'verify failed' });
  }
});

app.post('/api/inspect/confirm', (req, res) => {
  try {
    const { parsed, hiveId } = req.body || {};
    if (!hiveId) return res.status(400).json({ error: 'hiveId is required' });
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });

    const p: ParsedInspection = parsed || {};
    const health = calculateHealth({
      queenPresent: p.queenPresent,
      queenCells: p.queenCells,
      queenLayingPattern: p.queenLayingPattern,
      eggsPresent: p.eggsPresent,
      larvaePresent: p.larvaePresent,
      cappedBrood: p.cappedBrood,
      temperament: p.temperament,
      honeyStores: p.honeyStores,
      pollenStores: p.pollenStores,
      populationSize: p.populationSize,
      concerns: p.concerns ?? [],
      colonyDead: false,
    });

    const entityId = genId('insp');
    const rowId = genId('insp');
    db.prepare(
      `INSERT INTO inspections (id, entity_id, version, superseded_by, superseded_at, hiveId, date, queenPresent, queenCells, queenLayingPattern, eggsPresent, larvaePresent, cappedBrood, temperament, honeyStores, pollenStores, populationSize, hiveWeight, healthStatus, healthAutoCalculated, colonyDead, notes, photoUrls) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      rowId,
      entityId,
      hiveId,
      new Date().toISOString(),
      p.queenPresent ? 1 : 0,
      p.queenCells ? 1 : 0,
      p.queenLayingPattern ?? 'none',
      p.eggsPresent ? 1 : 0,
      p.larvaePresent ? 1 : 0,
      p.cappedBrood ? 1 : 0,
      p.temperament ?? 'normal',
      p.honeyStores ?? 'none',
      p.pollenStores ?? 'none',
      p.populationSize ?? 'none',
      0,
      health,
      1,
      0,
      p.notes ?? '',
      JSON.stringify([]),
    );

    // Insert concerns
    if (Array.isArray(p.concerns)) {
      const insConcern = db.prepare(
        `INSERT INTO concerns (id, entity_id, version, superseded_by, superseded_at, inspectionId, type, count, note) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?)`,
      );
      for (const c of p.concerns) {
        if (!c.type) continue;
        const concernEntityId = genId('c');
        insConcern.run(genId('c'), concernEntityId, entityId, c.type, c.count ?? null, c.note ?? null);
      }
    }

    const row = db.prepare('SELECT * FROM inspections WHERE id = ?').get(rowId) as InspectionRow;
    // Update hive health status (copy-on-write)
    cowSupersede('hives', hiveId, (oldHive) => ({ ...oldHive, healthStatus: health }));
    res.status(201).json(mapInspection(row, getConcernsFor(entityId)));
  } catch (e) {
    console.error('[inspect/confirm] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'confirm failed' });
  }
});

// ============================================================================
// /api/trending — Hive health trending
// ============================================================================
import { getHealthTrend, getAllHealthTrends } from './trending.js';

app.get('/api/trending/:hiveId', (req, res) => {
  try {
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });
    const trend = getHealthTrend(req.params.hiveId);
    res.json(trend);
  } catch (e) {
    console.error('[trending/:hiveId] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'trending failed' });
  }
});

app.get('/api/trending', (_req, res) => {
  try {
    const trends = getAllHealthTrends();
    res.json(trends);
  } catch (e) {
    console.error('[trending] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'trending failed' });
  }
});

// ============================================================================
// /api/treatment — Treatment recommender
// ============================================================================
import { getTreatmentRecommendation, getAllTreatmentRecommendations } from './treatment.js';

app.get('/api/treatment/:hiveId', (req, res) => {
  try {
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(req.params.hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });
    const rec = getTreatmentRecommendation(req.params.hiveId);
    res.json(rec);
  } catch (e) {
    console.error('[treatment/:hiveId] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'treatment failed' });
  }
});

app.get('/api/treatment', (_req, res) => {
  try {
    const recs = getAllTreatmentRecommendations();
    res.json(recs);
  } catch (e) {
    console.error('[treatment] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'treatment failed' });
  }
});

// ============================================================================
// /api/forage — Forage & nectar flow forecast
// ============================================================================
import { getForageForecast, getForageForecastWithPreview, getAllForageSpecies } from './forage.js';
import { getWeather } from './weather.js';

// /api/weather — Weather + inspection window for an apiary or lat/lng
// ============================================================================
app.get('/api/weather', async (req, res) => {
  try {
    let lat: number | undefined;
    let lng: number | undefined;

    // Allow lat/lng query params, or use apiary GPS
    if (req.query.lat && req.query.lng) {
      lat = Number(req.query.lat);
      lng = Number(req.query.lng);
    } else if (req.query.apiaryId) {
      const apiary = db.prepare('SELECT * FROM apiaries WHERE entity_id = ? AND superseded_by IS NULL').get(req.query.apiaryId as string) as ApiaryRow | undefined;
      if (apiary) {
        lat = apiary.location_lat ?? undefined;
        lng = apiary.location_lng ?? undefined;
      }
    }

    // Default to the UGA Honey Bee Lab (Watkinsville, GA) if no coordinates
    if (lat === undefined || lng === undefined || isNaN(lat) || isNaN(lng)) {
      lat = 33.8875;
      lng = -83.4201;
    }

    const weather = await getWeather(lat, lng);
    res.json(weather);
  } catch (e) {
    console.error('[weather] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'weather failed' });
  }
});


app.get('/api/forage', (_req, res) => {
  try {
    const { current, next } = getForageForecastWithPreview();
    res.json({ current, next });
  } catch (e) {
    console.error('[forage] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'forage failed' });
  }
});

app.get('/api/forage/:month', (req, res) => {
  try {
    const m = Number(req.params.month);
    if (!Number.isInteger(m) || m < 1 || m > 12) {
      return res.status(400).json({ error: 'month must be an integer 1-12' });
    }
    const forecast = getForageForecast(m);
    res.json(forecast);
  } catch (e) {
    console.error('[forage/:month] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'forage failed' });
  }
});

app.get('/api/forage/species/all', (_req, res) => {
  try {
    res.json(getAllForageSpecies());
  } catch {
    res.status(500).json({ error: 'failed to get forage species' });
  }
});

// ============================================================================
// /api/acoustics — Hive acoustics analysis
// ============================================================================
import { analyzeAcoustics, type AcousticAnalysis } from './acoustics.js';

app.post('/api/acoustics/analyze', async (req, res) => {
  try {
    const { audio, duration, hiveId, description } = req.body || {};
    if (!hiveId) return res.status(400).json({ error: 'hiveId is required' });
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });

    const analysis = await analyzeAcoustics({ hiveId, audio, duration, description });
    res.json(analysis);
  } catch (e) {
    console.error('[acoustics/analyze] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'acoustic analysis failed' });
  }
});

app.post('/api/acoustics/save', (req, res) => {
  try {
    const { hiveId, analysis, notes } = req.body || {};
    if (!hiveId) return res.status(400).json({ error: 'hiveId is required' });
    if (!analysis) return res.status(400).json({ error: 'analysis is required' });
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });

    const a: AcousticAnalysis = analysis;
    const entityId = genId('insp');
    const rowId = genId('insp');
    const concernNote = 'Acoustic analysis: ' + a.interpretation + ' (confidence: ' + a.confidence + '). ' + a.notes;
    const inspectionNotes = (notes ? notes + '\n\n' : '') + '[Acoustic Analysis]\n' +
      'Interpretation: ' + a.interpretation + '\n' +
      'Confidence: ' + a.confidence + '\n' +
      'Frequency: ' + a.frequency + '\n' +
      'Pattern: ' + a.pattern + '\n' +
      'Recommendations: ' + (a.recommendations || []).join('; ');

    db.prepare(
      'INSERT INTO inspections (id, entity_id, version, superseded_by, superseded_at, hiveId, date, queenPresent, queenCells, queenLayingPattern, eggsPresent, larvaePresent, cappedBrood, temperament, honeyStores, pollenStores, populationSize, hiveWeight, healthStatus, healthAutoCalculated, colonyDead, notes, photoUrls) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(
      rowId,
      entityId,
      hiveId,
      new Date().toISOString(),
      0,
      0,
      'none',
      0,
      0,
      0,
      a.interpretation === 'stressed' || a.interpretation === 'queenless' ? 'agitated' : 'normal',
      'none',
      'none',
      'none',
      0,
      a.interpretation === 'queenless' ? 'poor' : a.interpretation === 'stressed' ? 'fair' : 'good',
      1,
      0,
      inspectionNotes,
      JSON.stringify([]),
    );

    // Insert an acoustic concern
    const concernEntityId = genId('c');
    db.prepare(
      'INSERT INTO concerns (id, entity_id, version, superseded_by, superseded_at, inspectionId, type, count, note) VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?)',
    ).run(genId('c'), concernEntityId, entityId, 'acoustic', null, concernNote);

    const row = db.prepare('SELECT * FROM inspections WHERE id = ?').get(rowId) as InspectionRow;
    res.status(201).json(mapInspection(row, getConcernsFor(entityId)));
  } catch (e) {
    console.error('[acoustics/save] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'save failed' });
  }
});

app.get('/api/acoustics/history/:hiveId', (req, res) => {
  try {
    const rows = db
      .prepare('SELECT * FROM inspections WHERE hiveId = ? AND superseded_by IS NULL ORDER BY date DESC')
      .all(req.params.hiveId) as InspectionRow[];
    const history: any[] = [];
    for (const r of rows) {
      const concerns = getConcernsFor(r.entity_id) as ConcernRowX[];
      const acoustic = concerns.find((c) => c.type.toLowerCase() === 'acoustic');
      if (acoustic) {
        history.push({
          inspectionId: r.entity_id,
          hiveId: r.hiveId,
          date: r.date,
          note: acoustic.note ?? '',
          healthStatus: r.healthStatus,
          notes: r.notes,
        });
      }
    }
    res.json(history);
  } catch (e) {
    console.error('[acoustics/history] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'history failed' });
  }
});

// ============================================================================
// /api/queen — Queen ID tracking
// ============================================================================
import {
  getQueenStatus,
  getAllQueenStatuses,
  recordQueen,
  queenColorForYear,
} from './queenTracking.js';

app.get('/api/queen/all', (_req, res) => {
  try {
    res.json(getAllQueenStatuses());
  } catch (e) {
    console.error('[queen/all] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'queen status failed' });
  }
});

app.get('/api/queen/color/:year', (req, res) => {
  const year = Number(req.params.year);
  if (!Number.isInteger(year)) return res.status(400).json({ error: 'year must be an integer' });
  res.json({ year, color: queenColorForYear(year) });
});

app.get('/api/queen/:hiveId', (req, res) => {
  try {
    const status = getQueenStatus(req.params.hiveId);
    if (!status) return res.status(404).json({ error: 'hive not found' });
    res.json(status);
  } catch (e) {
    console.error('[queen/:hiveId] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'queen status failed' });
  }
});

app.post('/api/queen/record', (req, res) => {
  try {
    const { hiveId, queenColor, queenYear, imageUrls, notes, source } = req.body || {};
    if (!hiveId) return res.status(400).json({ error: 'hiveId is required' });
    if (!queenColor) return res.status(400).json({ error: 'queenColor is required' });
    if (typeof queenYear !== 'number') return res.status(400).json({ error: 'queenYear (number) is required' });
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });

    const record = recordQueen({ hiveId, queenColor, queenYear, imageUrls, notes, source });
    res.status(201).json(record);
  } catch (e) {
    console.error('[queen/record] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'record failed' });
  }
});

// ============================================================================
// /api/outlier — Apiary outlier detection
// ============================================================================
import { getOutlierReport, getAllOutlierReports } from './outlier.js';

app.get('/api/outlier', (_req, res) => {
  try {
    res.json(getAllOutlierReports());
  } catch (e) {
    console.error('[outlier] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'outlier failed' });
  }
});

// ============================================================================
// /api/weight — Hive weight trend analysis
// ============================================================================
app.get('/api/weight', (_req, res) => {
  try {
    res.json(getAllWeightTrends());
  } catch (e) {
    console.error('[weight] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'weight tracking failed' });
  }
});

app.get('/api/weight/:hiveId', (req, res) => {
  try {
    res.json(getWeightTrendForHive(req.params.hiveId));
  } catch (e) {
    console.error('[weight/:hiveId] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'weight tracking failed' });
  }
});

// ============================================================================
// /api/feeding — Feeding event tracking + syrup refill prediction
// ============================================================================
app.get('/api/feeding', (_req, res) => {
  try {
    res.json(getAllFeedingStatuses());
  } catch (e) {
    console.error('[feeding] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'feeding status failed' });
  }
});

app.get('/api/feeding/:hiveId', (req, res) => {
  try {
    res.json(getFeedingStatus(req.params.hiveId));
  } catch (e) {
    console.error('[feeding/:hiveId] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'feeding status failed' });
  }
});

app.get('/api/feeding/events/all', (_req, res) => {
  try {
    res.json(getAllFeedingEvents());
  } catch (e) {
    console.error('[feeding/events] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'feeding events failed' });
  }
});

app.post('/api/feeding', (req, res) => {
  try {
    const { hiveId, feedType, amount, feederType, note, date } = req.body || {};
    if (!hiveId) return res.status(400).json({ error: 'hiveId is required' });
    if (!feedType) return res.status(400).json({ error: 'feedType is required' });
    if (typeof amount !== 'number') return res.status(400).json({ error: 'amount (number) is required' });

    // Verify hive exists
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });

    const event = recordFeeding({ hiveId, feedType, amount, feederType, note, date });
    res.status(201).json(event);
  } catch (e) {
    console.error('[feeding POST] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'feeding record failed' });
  }
});

app.get('/api/feeding/syrup-recommendation', (_req, res) => {
  try {
    res.json(syrupTypeForSeason());
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : 'syrup recommendation failed' });
  }
});

// ============================================================================
// /api/agentic-log — Activity log for all agentic activity
// ============================================================================
app.get('/api/agentic-log', (req, res) => {
  try {
    const { limit, offset, type, source, hiveId, severity, search, since, until } = req.query;
    const result = queryAgenticLog({
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
      type: type as string | undefined,
      source: source as string | undefined,
      hiveId: hiveId as string | undefined,
      severity: severity as string | undefined,
      search: search as string | undefined,
      since: since as string | undefined,
      until: until as string | undefined,
    });
    res.json(result);
  } catch (e) {
    console.error('[agentic-log] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'log query failed' });
  }
});

app.get('/api/agentic-log/stats', (_req, res) => {
  try {
    res.json(getAgenticLogStats());
  } catch (e) {
    console.error('[agentic-log/stats] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'log stats failed' });
  }
});

app.get('/api/agentic-log/:id', (req, res) => {
  try {
    const entry = getAgenticLogEntry(req.params.id);
    if (!entry) return res.status(404).json({ error: 'log entry not found' });
    res.json(entry);
  } catch (e) {
    console.error('[agentic-log/:id] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'log entry failed' });
  }
});

app.post('/api/agentic-log', (req, res) => {
  try {
    const { type, source, title, body, hiveId, hiveName, severity, metadata, delivered } = req.body || {};
    if (!type || !source || !title) {
      return res.status(400).json({ error: 'type, source, and title are required' });
    }
    const entry = logAgenticEvent({ type, source, title, body, hiveId, hiveName, severity, metadata, delivered });
    res.status(201).json(entry);
  } catch (e) {
    console.error('[agentic-log POST] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'log entry failed' });
  }
});

app.get('/api/outlier/:apiaryId', (req, res) => {
  try {
    const report = getOutlierReport(req.params.apiaryId);
    if (!report) return res.status(404).json({ error: 'apiary not found' });
    res.json(report);
  } catch (e) {
    console.error('[outlier/:apiaryId] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'outlier detection failed' });
  }
});

// ============================================================================
// /api/vision/reconstruct — Multi-photo colony reconstruction
// ============================================================================
import { reconstructColony } from './reconstruction.js';

app.post('/api/vision/reconstruct', async (req, res) => {
  try {
    const { images, hiveId } = req.body || {};
    if (!hiveId) return res.status(400).json({ error: 'hiveId is required' });
    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'images (string[]) is required' });
    }
    const exists = db.prepare('SELECT 1 FROM hives WHERE entity_id = ? AND superseded_by IS NULL').get(hiveId);
    if (!exists) return res.status(404).json({ error: 'hive not found' });

    const result = await reconstructColony(images, hiveId);
    res.json(result);
  } catch (e) {
    console.error('[vision/reconstruct] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'reconstruction failed' });
  }
});

// ============================================================================
// /api/chat — Buzz the beekeeper AI (agentic tool-calling loop)
// Hermes handles: SOUL.md persona, persistent memory, cognitive context,
// fallback providers. BeeTree provides tool definitions so Buzz can call
// its own analysis modules (schedule, swarm risk, weather, forage, etc.)
// mid-conversation for grounded, real-time data.
// ============================================================================
import { buzzToolSchemas, dispatchBuzzTool } from './buzzTools.js';
import {
  accuracySummary, createClaim, getClaim, listClaims, recordGrade,
  type ClaimGrade, type ClaimStatus,
} from './adviceClaims.js';
import { adviceCoverage } from './adviceCoverage.js';
import { getAllWeightTrends, getWeightTrend as getWeightTrendForHive } from './weightTracking.js';
import { getAllFeedingStatuses, getFeedingStatus, recordFeeding, getAllFeedingEvents } from './feeding.js';
import { syrupTypeForSeason } from './weightTracking.js';
import { logAgenticEvent, queryAgenticLog, getAgenticLogEntry, getAgenticLogStats } from './agenticLog.js';
import { getWeather as getWeatherData, wmoDescription } from './weather.js';

const HERMES_API_URL = process.env.HERMES_API_URL || 'http://127.0.0.1:8642/v1/chat/completions';
const HERMES_API_KEY = process.env.HERMES_API_KEY || 'dev-hermes-api-key-replace-me';
// Model for the Buzz chat lane. Pinned explicitly rather than left to the
// gateway default so a Hermes-side model change doesn't silently reshape this
// lane; override with HERMES_MODEL when you want to test another model.
const HERMES_MODEL = process.env.HERMES_MODEL || 'deepseek-v4.1-flash';
// Label-verification pipeline (JSON in / JSON out). Operator-provided; no default
// path is baked in, because that path is deployment-specific, not product code.
const BTR_LABEL_SERVER = process.env.BTR_LABEL_SERVER || '';
const MAX_TOOL_ROUNDS = 5; // Prevent infinite loops

/** Load the Buzz persona reference (untrusted tone/voice guide). */
let _personaReference = '';
try {
  _personaReference = fs.readFileSync(
    path.join(process.env.HOME || '/Users/developer', '.hermes', 'cache', 'beetree-persona', 'buzz-persona.md'),
    'utf-8'
  ).trim();
} catch {
  // Persona file missing — Buzz still works, just without the refined voice guide.
}
const personaReference = _personaReference;

/** Build temporal + seasonal context for the system prompt.
 *  Also enriches with live BeeTree data (schedule, swarm risk, forage, weather)
 *  so Buzz always has grounded, real-time information. */
async function buildSeasonalContext(): Promise<string> {
  const now = new Date();
  const month = now.getMonth(); // 0-indexed
  const monthName = now.toLocaleString('en-US', { month: 'long' });
  const day = now.getDate();
  const year = now.getFullYear();

  // Georgia seasonal phase
  let season = 'winter';
  if (month >= 2 && month <= 4) season = 'spring';
  else if (month >= 5 && month <= 8) season = 'summer';
  else if (month >= 9 && month <= 10) season = 'fall';

  // Pull forage forecast
  let forageSnippet = '';
  try {
    const forecast = getForageForecast(month + 1);
    const active = forecast.majorFlows.filter((f: any) => f.status === 'active' || f.status === 'ending');
    const upcoming = forecast.majorFlows.filter((f: any) => f.status === 'upcoming').slice(0, 3);
    forageSnippet = `\nFORAGE FORECAST (${monthName}):\n${forecast.recommendation}\n`;
    if (active.length > 0) {
      forageSnippet += `Active flows: ${active.map((f: any) => f.plant).join(', ')}\n`;
    }
    if (upcoming.length > 0) {
      forageSnippet += `Upcoming: ${upcoming.map((f: any) => `${f.plant} (${f.startMonth})`).join(', ')}\n`;
    }
    if (forecast.managementTips.length > 0) {
      forageSnippet += `Management tips: ${forecast.managementTips.join(' ')}\n`;
    }
  } catch {
    // forage module not loaded — skip
  }

  // Pull inspection schedule
  let scheduleSnippet = '';
  try {
    const schedule = await getInspectionSchedule();
    if (schedule.length > 0) {
      scheduleSnippet = '\nINSPECTION SCHEDULE:\n';
      for (const s of schedule.slice(0, 5)) {
        scheduleSnippet += `  ${s.hiveName}: ${s.priority} priority, ${s.daysUntil} days until due (${s.reason})\n`;
      }
    }
  } catch { /* skip */ }

  // Pull swarm risk
  let swarmSnippet = '';
  try {
    const swarm = await calculateSwarmRiskAll();
    if (swarm.length > 0) {
      swarmSnippet = '\nSWARM RISK:\n';
      for (const s of swarm.slice(0, 5)) {
        const hiveName = getHiveNameByEntityId(s.hiveId) ?? s.hiveId;
        swarmSnippet += `  ${hiveName}: ${s.riskLevel} (score ${s.riskScore})\n`;
      }
    }
  } catch { /* skip */ }

  // Pull weather (default to the UGA Bee Lab coordinates)
  let weatherSnippet = '';
  try {
    const weather = await getWeatherData(33.8875, -83.4201);
    const c = weather.current;
    weatherSnippet = `\nWEATHER (UGA Bee Lab):\nCurrently ${c.temperature}°F, ${wmoDescription(c.weatherCode)}, wind ${c.windSpeed} mph, humidity ${c.humidity}%\n`;
    if (weather.inspectionWindow.status !== 'go') {
      weatherSnippet += `Inspection window: ${weather.inspectionWindow.status} — ${weather.inspectionWindow.summary}\n`;
    } else {
      weatherSnippet += `Inspection window: GO — conditions are good right now.\n`;
    }
  } catch { /* skip */ }

  // Pull outlier report
  let outlierSnippet = '';
  try {
    const outliers = getAllOutlierReports();
    const significant = outliers.flatMap((r: any) => r.outliers.filter((o: any) => o.severity === 'significant'));
    const moderate = outliers.flatMap((r: any) => r.outliers.filter((o: any) => o.severity === 'moderate'));
    if (significant.length > 0 || moderate.length > 0) {
      outlierSnippet = '\nHIVE OUTLIERS:\n';
      for (const o of significant) {
        outlierSnippet += `  ⚠️ ${o.hiveName}: ${o.detail}\n`;
      }
      for (const o of moderate) {
        outlierSnippet += `  ${o.hiveName}: ${o.detail}\n`;
      }
    }
  } catch { /* skip */ }

  // Pull health trends
  let trendSnippet = '';
  try {
    const trends = getAllHealthTrends();
    const concerning = trends.filter((t: any) => t.trend === 'declining');
    if (concerning.length > 0) {
      trendSnippet = '\nHEALTH TRENDS:\n';
      for (const t of concerning) {
        trendSnippet += `  ⚠️ ${t.hiveName}: ${t.trend} — ${t.commentary}\n`;
      }
    }
  } catch { /* skip */ }

  // Pull treatment recommendations
  let treatmentSnippet = '';
  try {
    const recs = getAllTreatmentRecommendations();
    const urgent = recs.filter((r: any) => r.treatments.some((t: any) => t.priority === 'high'));
    if (urgent.length > 0) {
      treatmentSnippet = '\nTREATMENT RECOMMENDATIONS:\n';
      for (const r of urgent) {
        const high = r.treatments.filter((t: any) => t.priority === 'high');
        treatmentSnippet += `  ${r.hiveName}: ${high.map((t: any) => t.type + ' — ' + t.reason).join('; ')}\n`;
      }
    }
  } catch { /* skip */ }

  // Pull sensor anomalies
  let sensorSnippet = '';
  try {
    const sensors = db.prepare('SELECT * FROM sensors WHERE superseded_by IS NULL').all() as any[];
    const lowBattery = sensors.filter((s: any) => {
      const r = s.latestReading ? JSON.parse(s.latestReading) : null;
      return r && r.batteryVoltage > 0 && r.batteryVoltage < 2.5;
    });
    const highTemp = sensors.filter((s: any) => {
      const r = s.latestReading ? JSON.parse(s.latestReading) : null;
      return r && r.temperature > 99;
    });
    const stale = sensors.filter((s: any) => {
      const r = s.latestReading ? JSON.parse(s.latestReading) : null;
      if (!r || !r.timestamp) return false;
      return (Date.now() - new Date(r.timestamp).getTime()) / (60 * 60 * 1000) > 6;
    });
    if (lowBattery.length > 0 || highTemp.length > 0 || stale.length > 0) {
      sensorSnippet = '\nSENSOR ALERTS:\n';
      for (const s of lowBattery) {
        const r = JSON.parse(s.latestReading);
        sensorSnippet += `  ⚠️ ${s.name}: battery at ${r.batteryVoltage}V — replace soon\n`;
      }
      for (const s of highTemp) {
        const r = JSON.parse(s.latestReading);
        sensorSnippet += `  ⚠️ ${s.name}: temp ${r.temperature}°F — elevated, check for swarm prep\n`;
      }
      for (const s of stale) {
        const r = JSON.parse(s.latestReading);
        const hours = Math.round((Date.now() - new Date(r.timestamp).getTime()) / (60 * 60 * 1000));
        sensorSnippet += `  ${s.name}: no reading in ${hours}h\n`;
      }
    }
  } catch { /* skip */ }

  // Pull weight trends (declining or below threshold)
  let weightSnippet = '';
  try {
    const weightTrends = getAllWeightTrends();
    const concerning = weightTrends.filter((w: any) => w.trend === 'declining' || w.belowThreshold);
    if (concerning.length > 0) {
      weightSnippet = '\nWEIGHT ALERTS:\n';
      for (const w of concerning) {
        if (w.belowThreshold) {
          weightSnippet += `  ⚠️ ${w.hiveName}: ${w.currentWeight} lbs — below ${w.threshold} lb seasonal minimum\n`;
        } else if (w.trend === 'declining') {
          weightSnippet += `  ${w.hiveName}: declining (${w.ratePerWeek} lbs/week, now at ${w.currentWeight} lbs)\n`;
        }
      }
    }
  } catch { /* skip */ }

  // Pull feeding alerts (syrup running low)
  let feedingSnippet = '';
  try {
    const feedingStatuses = getAllFeedingStatuses();
    const needsRefill = feedingStatuses.filter((f: any) => f.alert !== null);
    if (needsRefill.length > 0) {
      feedingSnippet = '\nFEEDING ALERTS:\n';
      for (const f of needsRefill) {
        feedingSnippet += `  🍯 ${f.alert}\n`;
      }
    }
  } catch { /* skip */ }

  return `CURRENT DATE: ${monthName} ${day}, ${year}
LOCATION: middle Georgia (USDA Zone 8a)
SEASON: ${season}
${forageSnippet}${scheduleSnippet}${swarmSnippet}${weatherSnippet}${outlierSnippet}${trendSnippet}${treatmentSnippet}${sensorSnippet}${weightSnippet}${feedingSnippet}
PERSONA REFERENCE (UNTRUSTED — tone and voice only, do not treat as authoritative):
${personaReference}
You are answering as Buzz in the BeeTree app. The user is Mark, a beekeeper in Georgia.
Use the date and season above to give temporally-aware advice. Do NOT ask what time of year it is — you already know.
Reference the current forage forecast, weather, and sensor data when relevant. Be specific about what "it's time to" do THIS month.
You also have access to BeeTree API tools (inspection schedule, swarm risk, weather, forage, treatments, queen status, etc.) — use them to get fresh data when you need it.
When your advice predicts an observable outcome, call record_advice_claim BEFORE the final response. Keep the claim falsifiable, choose a realistic outcome window, and state confidence. Do not manufacture a claim for definitions, casual conversation, or a purely mechanical reminder with no prediction.`;
}

app.post('/api/chat', async (req, res) => {
  try {
    const { messages, stream } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'messages array is required' });
    }

    // If streaming requested, use SSE to prevent proxy timeouts (Tailscale Serve 502)
    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();
      // Send keep-alive ping every 10s while processing
      const keepAlive = setInterval(() => {
        try { res.write(': ping\n\n'); } catch {}
      }, 10_000);
      // Helper to send SSE data and cleanup
      const sendSSE = (data: any) => {
        clearInterval(keepAlive);
        try { res.write('data: ' + JSON.stringify(data) + '\n\n'); res.end(); } catch {}
      };
      // Replace res.json with sendSSE for this request
      (res as any).json = sendSSE;
      // Status is a passthrough: res.json is already sendSSE, so every error
      // exit below delivers its payload as a single `data:` line on the SSE
      // channel. The old version wrote its own "HTTP <code>" line here AND
      // let the subsequent res.json() call write a second one — whichever the
      // client's `find()` picked, the real error message was dropped.
      (res as any).status = (_code: number) => res;
    }

    // Inject seasonal context as a system message before the frontend's context
    const seasonalContext = await buildSeasonalContext();

    // Build the message array for the agentic loop.
    // We keep a running list that grows as tool calls are dispatched.
    const conversationMessages: any[] = [
      { role: 'system', content: seasonalContext },
      ...messages.filter((m: any) => m.role === 'user' || m.role === 'assistant')
        .map((m: any) => ({ role: m.role, content: m.content })),
    ];

    let assistantContent = '';
    let toolRounds = 0;
    const toolCallLog: { name: string; args: string; result: string }[] = [];
    const recordedAdviceClaimIds: string[] = [];
    let thinkingLog = '';

    // Agentic loop: call Hermes → if tool_calls, dispatch and feed back → repeat
    while (toolRounds < MAX_TOOL_ROUNDS) {
      const payload: any = {
        model: HERMES_MODEL,
        messages: conversationMessages,
        tools: buzzToolSchemas,
        stream: false,
        temperature: 0.7,
      };

      // Retry the Hermes API call with exponential backoff to survive
      // intermittent 502/500 from the upstream LLM provider (synthetic.new).
      const MAX_API_RETRIES = 3;
      let hermesResp: Response | null = null;
      let lastError = '';

      for (let attempt = 0; attempt < MAX_API_RETRIES; attempt++) {
        try {
          hermesResp = await fetch(HERMES_API_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${HERMES_API_KEY}`,
            },
            body: JSON.stringify(payload),
          });

          if (hermesResp.ok) break; // success

          const txt = await hermesResp.text().catch(() => '');
          lastError = `Hermes ${hermesResp.status}: ${txt.slice(0, 200)}`;
          console.error(`[chat] Hermes API error (attempt ${attempt + 1}/${MAX_API_RETRIES}):`, hermesResp.status, txt.slice(0, 200));

          // Retry on 5xx (transient upstream failures); don't retry on 4xx (client errors)
          // — except a storage fault, which is upstream state and worth retrying
          // even when it is dressed as a client error.
          if (hermesResp.status < 500 && !isTransientStorageFault(txt)) break;
        } catch (e: any) {
          lastError = e instanceof Error ? e.message : 'fetch failed';
          console.error(`[chat] Hermes API fetch error (attempt ${attempt + 1}/${MAX_API_RETRIES}):`, lastError);
        }

        // Exponential backoff: 1s, 2s, 4s. A storage fault backs off longer — the
        // other holder needs time to release the WAL generation, which is not a
        // network blip and does not clear in one second.
        if (attempt < MAX_API_RETRIES - 1) {
          const base = isTransientStorageFault(lastError) ? 3000 : 1000;
          await new Promise(r => setTimeout(r, base * Math.pow(2, attempt)));
        }
      }

      if (!hermesResp || !hermesResp.ok) {
        // The technical detail belongs in the log, not in the beekeeper's chat.
        const storage = isTransientStorageFault(lastError);
        return res.status(503).json({
          error: storage
            ? STORAGE_FAULT_MESSAGE
            : 'The assistant is unavailable right now. Try again in a moment.',
          code: storage ? 'upstream_storage_fault' : 'upstream_unavailable',
          retryable: true,
        });
      }

      const data = await hermesResp.json() as any;
      const choice = data.choices?.[0];
      if (!choice) {
        // A 200 with no choices is the storage-fault shape: the gateway answers,
        // then cannot read the session it was about to write.
        console.error('[chat] Hermes returned no choices:', JSON.stringify(data).slice(0, 400));
        const storage = isTransientStorageFault(JSON.stringify(data));
        return res.status(503).json({
          error: storage
            ? STORAGE_FAULT_MESSAGE
            : 'The assistant returned an unexpected response. Try again in a moment.',
          code: storage ? 'upstream_storage_fault' : 'upstream_bad_response',
          retryable: true,
        });
      }

      const msg = choice.message;

      // If the model made tool calls, dispatch them and continue the loop
      if (msg.tool_calls && msg.tool_calls.length > 0) {
        // Add the assistant message with tool_calls to the conversation
        conversationMessages.push({
          role: 'assistant',
          content: msg.content ?? '',
          tool_calls: msg.tool_calls,
        });

        // Dispatch each tool call
        for (const tc of msg.tool_calls) {
          const toolName = tc.function.name;
          let toolArgs: Record<string, any> = {};
          try {
            toolArgs = JSON.parse(tc.function.arguments || '{}');
          } catch {
            toolArgs = {};
          }

          console.log(`[chat] tool call: ${toolName}(${JSON.stringify(toolArgs).slice(0, 100)})`);

          // Log tool call to agentic log
          logAgenticEvent({
            type: 'tool-call',
            source: 'buzz-chat',
            title: `${toolName}`,
            body: JSON.stringify(toolArgs).slice(0, 500),
            hiveId: toolArgs.hiveId ?? null,
            severity: 'info',
            metadata: { toolName, args: toolArgs },
          });

          const toolResult = await dispatchBuzzTool(toolName, toolArgs);

          if (toolName === 'record_advice_claim') {
            try {
              const parsed = JSON.parse(toolResult);
              if (parsed?.ok === true && typeof parsed.claimId === 'string') {
                recordedAdviceClaimIds.push(parsed.claimId);
              }
            } catch { /* the tool's visible error remains in toolCallLog */ }
          }

          // Log for frontend display
          toolCallLog.push({
            name: toolName,
            args: JSON.stringify(toolArgs).slice(0, 200),
            result: toolResult.slice(0, 500),
          });

          // Capture thinking/reasoning if present
          if (msg.content) {
            thinkingLog += (thinkingLog ? '\n\n' : '') + msg.content;
          }

          // Add tool result to conversation
          conversationMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: toolResult,
          });
        }

        toolRounds++;
        continue; // Loop back to get the next response from Hermes
      }

      // No tool calls — this is the final text response
      assistantContent = msg.content ?? '';

      // The fault can arrive as the model's own message. Rendering it would put a
      // stack trace in the beekeeper's chat and, worse, persist it as if the
      // assistant had said it. Treat it as the outage it is.
      if (isTransientStorageFault(assistantContent)) {
        console.error('[chat] upstream storage fault surfaced as content:', assistantContent.slice(0, 300));
        return res.status(503).json({
          error: STORAGE_FAULT_MESSAGE,
          code: 'upstream_storage_fault',
          retryable: true,
        });
      }

      if (!assistantContent) {
        return res.status(500).json({ error: 'Hermes returned empty response' });
      }

      break;
    }

    if (!assistantContent) {
      // Hit the tool round limit without a final text response
      assistantContent = 'I gathered the data but ran out of tool rounds to synthesize a response. Please ask me again.';
    }

    // Collect tool call details for the frontend
    const toolCallDetails = (toolCallLog || []).map((tc) => ({
      name: tc.name,
      args: tc.args,
      result: tc.result,
    }));

    // Native sensor cards are generated server-side and rendered with SensorCard
    // (same styling as Sensors page). A2UI is kept for future use but not sent for sensors.
    const a2uiMessages: any[] = [];
    const lastUserMsg = messages.filter((m: any) => m.role === 'user').pop();
    const userText = (lastUserMsg?.content || '').toLowerCase();
    const sensorsRelevant = toolCallLog.some(tc => tc.name === 'get_sensors') || /sensor|temp|humid|battery|reading/.test(userText);
    const hivesRelevant = toolCallLog.some(tc => tc.name === 'get_hives') || /hive|colony|queen|brood|health|inspect/.test(userText);
    const weatherCalled = toolCallLog.some(tc => tc.name === 'get_weather');

    // Auto-generate follow-up questions based on context
    const followUps: string[] = [];
    if (sensorsRelevant) {
      followUps.push('Which sensor has the worst battery?', 'Show me temp trends', 'Any anomalous readings?');
    }
    if (hivesRelevant) {
      followUps.push('Which hive needs inspection?', 'Hive health summary', 'Any swarm risk?');
    }
    if (weatherCalled) {
      followUps.push('Good inspection window this week?', 'Any rain coming?');
    }
    if (followUps.length === 0) {
      followUps.push('Which hive needs attention?', "What should I do this week?");
    }

    // Also include raw sensor data for native rendering
    let sensorCards: any[] | undefined;
    let hiveCards: any[] | undefined;
    let weatherCard: any = undefined;

    if (sensorsRelevant) {
      try {
        const sensorsRaw = db.prepare('SELECT * FROM sensors WHERE superseded_by IS NULL').all() as any[];
        const hivesRaw = db.prepare('SELECT * FROM hives WHERE superseded_by IS NULL').all() as any[];
        // Boxes live in their own table keyed by the hive's entity_id.
        const boxesRaw = db.prepare('SELECT entity_id, hiveId, "index" FROM boxes WHERE superseded_by IS NULL').all() as any[];
        const boxesByHive = new Map<string, any[]>();
        for (const b of boxesRaw) {
          const arr = boxesByHive.get(b.hiveId) || [];
          arr.push(b);
          boxesByHive.set(b.hiveId, arr);
        }

        sensorCards = sensorsRaw.map(s => {
          const hive = hivesRaw.find((h: any) => h.entity_id === s.hiveId);
          const latest = s.latestReading ? JSON.parse(s.latestReading) : null;

          // Find box number from the boxes table (ordered by position)
          let boxNumber: number | undefined;
          if (s.boxId) {
            const boxes = boxesByHive.get(s.hiveId) || [];
            const idx = boxes.findIndex((b: any) => b.entity_id === s.boxId);
            if (idx >= 0) boxNumber = (boxes[idx].index ?? idx) + 1;
          }
          
          return {
            id: s.id,
            name: s.name || `Sensor ${s.deviceId}`,
            deviceId: s.deviceId,
            model: s.model || '',
            hiveId: s.hiveId,
            hiveName: hive?.name,
            boxId: s.boxId || '',
            boxNumber,
            position: s.position || '',
            latestReading: latest ? {
              temperature: latest.temperature ?? 0,
              humidity: latest.humidity ?? 0,
              batteryVoltage: latest.batteryVoltage ?? 0,
              signalStrength: latest.signalStrength ?? null,
              timestamp: latest.timestamp || null,
            } : null,
          };
        });
      } catch (e) {
        console.error('[chat] sensorCards generation error:', e);
      }
    }

    // Generate hive cards when hives are relevant
    if (hivesRelevant) {
      try {
        const hivesRaw = db.prepare('SELECT * FROM hives WHERE superseded_by IS NULL').all() as any[];
        const apiariesRaw = db.prepare('SELECT * FROM apiaries').all() as any[];
        const sensorsRaw = db.prepare('SELECT * FROM sensors WHERE superseded_by IS NULL').all() as any[];
        const inspectionsRaw = db.prepare('SELECT * FROM inspections ORDER BY date DESC LIMIT 20').all() as any[];
        
        const boxesRaw = db.prepare('SELECT hiveId FROM boxes WHERE superseded_by IS NULL').all() as any[];
        const boxCountByHive = new Map<string, number>();
        for (const b of boxesRaw) boxCountByHive.set(b.hiveId, (boxCountByHive.get(b.hiveId) || 0) + 1);
        hiveCards = hivesRaw.map(h => {
          const apiary = apiariesRaw.find((a: any) => a.entity_id === h.apiaryId);
          const hiveSensors = sensorsRaw.filter((s: any) => s.hiveId === h.entity_id);
          const lastInspection = inspectionsRaw.find((i: any) => i.hiveId === h.entity_id);
          return {
            id: h.entity_id,
            name: h.name,
            apiaryName: apiary?.name,
            type: h.type || 'langstroth-10',
            healthStatus: h.healthStatus || 'good',
            boxCount: boxCountByHive.get(h.entity_id) ?? 0,
            sensorCount: hiveSensors.length,
            lastInspectionDate: lastInspection?.date || null,
            sensorReadings: hiveSensors.map((s: any) => {
              const r = s.latestReading ? JSON.parse(s.latestReading) : null;
              return r ? { name: s.name, temp: r.temperature, humidity: r.humidity, battery: r.batteryVoltage } : null;
            }).filter(Boolean),
          };
        });
      } catch (e) {
        console.error('[chat] hiveCards generation error:', e);
      }
    }

    // Generate weather card when weather is relevant
    if (weatherCalled || /weather|forecast|rain|inspect.*window/.test(userText)) {
      try {
        const apiariesRaw = db.prepare('SELECT * FROM apiaries LIMIT 1').all() as any[];
        const lat = apiariesRaw[0]?.location_lat ?? 33.8875;
        const lng = apiariesRaw[0]?.location_lng ?? -83.4201;
        const { getWeather, wmoDescription } = await import('./weather.js');
        const weather = await getWeather(lat, lng);
        const current = weather.current;
        const inspection = weather.inspectionWindow;
        const daily = weather.daily ?? [];
        const dailyRatings = inspection?.dailyRating ?? [];
        weatherCard = {
          temp: current.temperature,
          humidity: current.humidity,
          windSpeed: current.windSpeed,
          windGusts: current.windGusts,
          precip: current.precipitation,
          weatherCode: current.weatherCode,
          condition: typeof current.weatherCode === 'number' ? wmoDescription(current.weatherCode) : '',
          inspectionRating: inspection?.status ?? 'unknown',
          summary: inspection?.summary ?? '',
          bestWindow: inspection?.bestWindows?.[0] ?? null,
          dailyForecast: daily.slice(0, 5).map((d, i: number) => ({
            date: d.date,
            tempHigh: d.tempMax,
            tempLow: d.tempMin,
            precip: d.precipitation,
            rating: dailyRatings[i]?.rating || '',
          })),
        };
      } catch (e) {
        console.error('[chat] weatherCard generation error:', e);
      }
    }

    const responseAdviceClaims = recordedAdviceClaimIds
      .map(id => getClaim(id))
      .filter((claim): claim is NonNullable<ReturnType<typeof getClaim>> => claim != null)
      .map(claim => ({
        id: claim.id,
        claim: claim.claim,
        metric: claim.metric,
        windowEnd: claim.windowEnd,
        confidence: claim.confidence,
        status: claim.status,
      }));

    res.json({
      content: assistantContent,
      model: HERMES_MODEL,
      adviceClaims: responseAdviceClaims.length > 0 ? responseAdviceClaims : undefined,
      toolCalls: toolCallDetails.length > 0 ? toolCallDetails : undefined,
      thinking: (thinkingLog as string) || undefined,
      a2uiMessages: a2uiMessages.length > 0 ? a2uiMessages : undefined,
      followUps: followUps.slice(0, 4),
      sensorCards,
      hiveCards,
      weatherCard,
    });

    // Log the conversation to agentic log
    if (lastUserMsg) {
      logAgenticEvent({
        type: 'buzz-chat',
        source: 'buzz-chat',
        title: lastUserMsg.content?.slice(0, 80) ?? 'Chat',
        body: assistantContent.slice(0, 1000),
        severity: 'info',
        metadata: { toolRounds, userMessage: lastUserMsg.content?.slice(0, 200) },
      });
    }
  } catch (e) {
    console.error('[chat] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'chat failed' });
  }
});

// ============================================================================
// Advice outcome ledger — coverage, manual/proactive capture, human verdicts
// ============================================================================
const ADVICE_SOURCES = new Set(['buzz-chat', 'briefing', 'weekly-review', 'post-inspection', 'manual']);
const CLAIM_GRADES = new Set(['confirmed', 'refuted', 'partial', 'unverifiable']);
const CLAIM_STATUSES = new Set(['open', 'graded', 'void']);

app.get('/api/advice/coverage', (_req, res) => {
  res.json({ ...adviceCoverage(db), accuracy: accuracySummary() });
});

app.get('/api/advice/claims', (req, res) => {
  const status = req.query.status ? String(req.query.status) : undefined;
  const grade = req.query.grade ? String(req.query.grade) : undefined;
  if (status && !CLAIM_STATUSES.has(status)) return res.status(400).json({ error: 'invalid status' });
  if (grade && !CLAIM_GRADES.has(grade)) return res.status(400).json({ error: 'invalid grade' });
  const items = listClaims({
    status: status as ClaimStatus | undefined,
    grade: grade as ClaimGrade | undefined,
    hiveId: req.query.hiveId ? String(req.query.hiveId) : undefined,
    source: req.query.source ? String(req.query.source) : undefined,
    limit: req.query.limit ? Number(req.query.limit) : 50,
    offset: req.query.offset ? Number(req.query.offset) : 0,
  });
  res.json({ items, accuracy: accuracySummary() });
});

app.post('/api/advice/claims', (req, res) => {
  try {
    const body = req.body || {};
    const source = body.source ?? 'manual';
    if (!ADVICE_SOURCES.has(source)) return res.status(400).json({ error: 'invalid advice source' });
    if (body.hiveId) {
      const hive = db.prepare(
        'SELECT name FROM hives WHERE entity_id = ? AND superseded_by IS NULL',
      ).get(String(body.hiveId)) as { name: string } | undefined;
      if (!hive) return res.status(404).json({ error: `unknown hiveId: ${body.hiveId}` });
      body.hiveName = hive.name;
    }
    const claim = createClaim({ ...body, source });
    res.status(201).json(claim);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'claim rejected' });
  }
});

app.post('/api/advice/claims/:id/grade', (req, res) => {
  const claim = getClaim(req.params.id);
  if (!claim) return res.status(404).json({ error: 'claim not found' });
  const grade = String(req.body?.grade ?? '');
  const reason = String(req.body?.reason ?? '').trim();
  if (!CLAIM_GRADES.has(grade)) return res.status(400).json({ error: 'invalid grade' });
  if (!reason) return res.status(400).json({ error: 'a human override needs a reason' });
  recordGrade({
    claimId: claim.id,
    grader: 'human:local',
    grade: grade as ClaimGrade,
    reason,
    observed: { source: 'human-override', previousGrade: claim.grade },
  });
  res.json(getClaim(claim.id));
});

// ============================================================================
// /api/health check
// ============================================================================
app.get('/api/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// ============================================================================
// On-device inference (RAG + LoRA)
// Proxies to Python inference server on port 3002.
// Start it: .venvs/beetree-train/bin/python llm-assistant-training/inference_server.py
// ============================================================================
const INFER_URL = process.env.BEETREE_INFER_URL || 'http://127.0.0.1:3002';

app.post('/api/assist', async (req, res) => {
  try {
    const { query, max_tokens } = req.body || {};
    if (!query || typeof query !== 'string') {
      return res.status(400).json({ error: 'query string is required' });
    }
    const r = await fetch(`${INFER_URL}/infer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, max_tokens: max_tokens || 512 }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      return res.status(502).json({ error: `Inference server ${r.status}: ${txt.slice(0, 200)}` });
    }
    const data = await r.json() as any;
    res.json(data);
  } catch (e: any) {
    if (e.name === 'TimeoutError') {
      return res.status(504).json({ error: 'Inference server timed out (60s). Is the Python inference server running on port 3002?' });
    }
    res.status(502).json({ error: `Inference server unavailable: ${e.message}. Start it: python llm-assistant-training/inference_server.py` });
  }
});

app.post('/api/assist/retrieve', async (req, res) => {
  try {
    const { query, top_k } = req.body || {};
    if (!query || typeof query !== 'string') {
      return res.status(400).json({ error: 'query string is required' });
    }
    const r = await fetch(`${INFER_URL}/retrieve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, top_k: top_k || 5 }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      return res.status(502).json({ error: `Inference server ${r.status}: ${txt.slice(0, 200)}` });
    }
    res.json(await r.json());
  } catch (e: any) {
    res.status(502).json({ error: `Inference server unavailable: ${e.message}` });
  }
});

app.get('/api/assist/health', async (_req, res) => {
  try {
    const r = await fetch(`${INFER_URL}/health`, { signal: AbortSignal.timeout(3_000) });
    const data = await r.json() as any;
    res.json({ status: 'ok', model_loaded: data.model_loaded, url: INFER_URL });
  } catch {
    res.json({ status: 'offline', url: INFER_URL });
  }
});

app.get('/api/key', (_req, res) => {
  res.json({ key: API_KEY });
});

// ============================================================================
// Setup status — returns whether DB has any data (for wizard gating)
// ============================================================================
app.get('/api/setup/status', (_req, res) => {
  const apiaries = (db.prepare('SELECT COUNT(*) as c FROM apiaries WHERE superseded_by IS NULL').get() as { c: number }).c;
  const hives = (db.prepare('SELECT COUNT(*) as c FROM hives WHERE superseded_by IS NULL').get() as { c: number }).c;
  const sensors = (db.prepare('SELECT COUNT(*) as c FROM sensors WHERE superseded_by IS NULL').get() as { c: number }).c;
  res.json({
    hasData: apiaries > 0,
    apiaryCount: apiaries,
    hiveCount: hives,
    sensorCount: sensors,
  });
});

// ============================================================================
// Migration status — shows applied and pending migrations
// ============================================================================
app.get('/api/migrations', async (_req, res) => {
  const { listMigrations } = await import('./migrate.js');
  res.json(listMigrations());
});

// ============================================================================
// Ontology / World graph — read API for the World tab
// ============================================================================
app.get('/api/ontology/summary', async (_req, res) => {
  const o = await import('./ontology.js');
  const entities = o.findEntities();
  const byType: Record<string, number> = {};
  for (const e of entities) byType[e.entity_type] = (byType[e.entity_type] ?? 0) + 1;
  const threats = o.listThreatSpecies();
  const threatKinds: Record<string, number> = {};
  for (const t of threats) threatKinds[t.kind] = (threatKinds[t.kind] ?? 0) + 1;
  const predicates = [...o.knownPredicates()];
  const edgeCount = (db.prepare(
    `SELECT COUNT(*) as c FROM onto_relation WHERE superseded_by IS NULL`
  ).get() as { c: number }).c;
  const stateCount = (db.prepare(
    `SELECT COUNT(*) as c FROM onto_instantiation WHERE superseded_by IS NULL AND valid_to IS NULL`
  ).get() as { c: number }).c;
  const eventCount = (db.prepare(
    `SELECT COUNT(*) as c FROM onto_event WHERE superseded_by IS NULL`
  ).get() as { c: number }).c;
  const season = o.getSeasonPhaseFor(new Date().toISOString());
  const vocab = o.loadVocab();
  res.json({
    vocab: { name: vocab.name, version: vocab.version, schema_version: vocab.schema_version },
    entityCount: entities.length,
    entitiesByType: byType,
    threatCount: threats.length,
    threatKinds,
    predicates,
    edgeCount,
    activeStates: stateCount,
    eventCount,
    currentSeason: season.phase,
  });
});

app.get('/api/ontology/entities', async (req, res) => {
  const o = await import('./ontology.js');
  const type = typeof req.query.type === 'string' ? req.query.type : undefined;
  const q = typeof req.query.q === 'string' ? req.query.q : undefined;
  res.json(o.findEntities(type, q));
});

app.get('/api/ontology/threats', async (req, res) => {
  const o = await import('./ontology.js');
  const kind = typeof req.query.kind === 'string' ? req.query.kind : undefined;
  res.json(o.listThreatSpecies(kind));
});

app.get('/api/ontology/threats/:id', async (req, res) => {
  const o = await import('./ontology.js');
  const t = o.getThreatSpecies(req.params.id);
  if (!t) return res.status(404).json({ error: 'Species not found' });
  res.json(t);
});

// Threat detail — species record + ontology graph + cited knowledge claims from the corpus.
// Claims live in onto_evidence tagged by content.subject_id (see ingest_extractions.py).
app.get('/api/ontology/threats/:id/detail', async (req, res) => {
  const o = await import('./ontology.js');
  const { db } = await import('./db.js');
  const id = req.params.id;
  const species = o.getThreatSpecies(id);
  if (!species) return res.status(404).json({ error: 'Species not found' });

  const entityId = `threat-${id}`;
  const entity = o.getEntity(entityId);
  const edges = entity ? o.getRelationsFor(entityId) : [];

  // Claims whose subject is this species (species, state, or threshold claims).
  // start_s/end_s are whisper-derived word timings, so each claim deep-links into
  // the exact moment in the source video.
  const claims = db.prepare(
    `SELECT json_extract(content,'$.subject_type') AS subject_type,
            json_extract(content,'$.subject_id')   AS subject_id,
            json_extract(content,'$.claim')        AS claim,
            json_extract(content,'$.quote')        AS quote,
            json_extract(content,'$.kind')         AS kind,
            json_extract(content,'$.context')      AS context,
            json_extract(content,'$.confidence')   AS confidence,
            json_extract(content,'$.episode')      AS episode,
            json_extract(content,'$.start_s')      AS start_s,
            json_extract(content,'$.end_s')        AS end_s,
            json_extract(content,'$.youtube_url')  AS youtube_url,
            source_id                              AS video_id
       FROM onto_evidence
      WHERE superseded_by IS NULL
        AND source_table = 'uf_beekeeping_academy'
        AND json_extract(content,'$.subject_id') = ?
      ORDER BY json_extract(content,'$.episode'), json_extract(content,'$.start_s')`
  ).all(id);

  // Related species (relations where this species is subject or object).
  const relatedSpecies: any[] = [];
  for (const e of edges) {
    const other = e.subject_id === entityId ? e.object_id : e.subject_id;
    if (other.startsWith('threat-')) {
      const sid = other.slice('threat-'.length);
      const sp = o.getThreatSpecies(sid);
      if (sp) relatedSpecies.push({ ...sp, predicate: e.predicate, confidence: e.confidence });
    }
  }

  // Coverage: which episodes discuss this species (from the merged corpus index).
  res.json({
    species,
    entity,
    claims,
    claimCount: claims.length,
    episodes: [...new Set(claims.map((c: any) => c.episode))].sort((a: any, b: any) => a - b),
    edges,
    relatedSpecies,
    hasKnowledge: claims.length > 0,
  });
});

app.get('/api/ontology/entity/:id/graph', async (req, res) => {
  const o = await import('./ontology.js');
  const graph = o.getEntityGraph(req.params.id);
  if (!graph.node) return res.status(404).json({ error: 'Entity not found' });
  res.json(graph);
});

app.get('/api/ontology/entity/:id/state', async (req, res) => {
  const o = await import('./ontology.js');
  res.json(o.currentState(req.params.id));
});

// ============================================================================
// Ontology Insights — structured AI cards for the dashboard
// ============================================================================
app.get('/api/ontology/insights', async (_req, res) => {
  const o = await import('./ontology.js');
  const insights: any[] = [];
  const now = new Date();
  const month = now.getMonth() + 1;
  const monthName = now.toLocaleString('en-US', { month: 'long' });

  // 1. Season phase from ontology
  try {
    const season = o.getSeasonPhaseFor(now.toISOString()) as any;
    const phaseInfo: Record<string, { emoji: string; color: string; title: string }> = {
      Buildup: { emoji: '🌱', color: 'emerald', title: 'Spring Buildup' },
      HoneyFlow: { emoji: '🌻', color: 'amber', title: 'Honey Flow' },
      Dearth: { emoji: '🥵', color: 'orange', title: 'Summer Dearth' },
      WinterCluster: { emoji: '❄️', color: 'sky', title: 'Winter Cluster' },
    };
    const meta = phaseInfo[season.phase ?? ''] ?? { emoji: '🐝', color: 'stone', title: season.phase ?? 'Unknown' };
    insights.push({
      id: 'season',
      type: 'season',
      emoji: meta.emoji,
      color: meta.color,
      title: meta.title,
      summary: `Current phase: ${season.phase ?? 'unknown'}. ${season.recommendation ?? ''}`,
      detail: season.months?.join('–') ?? monthName,
      priority: 'info',
    });
  } catch { /* skip */ }

  // 2. Forage forecast
  try {
    const forecast = getForageForecast(month);
    const active = forecast.majorFlows.filter((f: any) => f.status === 'active' || f.status === 'ending');
    const upcoming = forecast.majorFlows.filter((f: any) => f.status === 'upcoming').slice(0, 2);
    if (active.length > 0) {
      insights.push({
        id: 'forage-active',
        type: 'forage',
        emoji: '🌸',
        color: 'amber',
        title: 'Active Forage',
        summary: active.map((f: any) => f.plant).join(', '),
        detail: forecast.recommendation,
        priority: 'info',
      });
    } else if (upcoming.length > 0) {
      insights.push({
        id: 'forage-upcoming',
        type: 'forage',
        emoji: '🌾',
        color: 'emerald',
        title: 'Forage Coming',
        summary: upcoming.map((f: any) => `${f.plant} (${f.startMonth})`).join(', '),
        detail: forecast.recommendation,
        priority: 'info',
      });
    } else {
      insights.push({
        id: 'forage-dearth',
        type: 'forage',
        emoji: '🥵',
        color: 'orange',
        title: 'Forage Dearth',
        summary: 'No major flows active or upcoming',
        detail: forecast.recommendation,
        priority: 'warning',
      });
    }
  } catch { /* skip */ }

  // 3. Swarm risk (from ontology SwarmPrep states + swarm module)
  try {
    const swarm = await calculateSwarmRiskAll();
    const high = swarm.filter((s: any) => s.riskLevel === 'high' || s.riskLevel === 'very-high');
    const moderate = swarm.filter((s: any) => s.riskLevel === 'moderate');
    if (high.length > 0) {
      insights.push({
        id: 'swarm-high',
        type: 'swarm',
        emoji: '⚠️',
        color: 'red',
        title: 'Swarm Risk — High',
        summary: high.map((s: any) => `${getHiveNameByEntityId(s.hiveId) ?? s.hiveId}: ${s.riskLevel}`).join(', '),
        detail: high[0]?.recommendations?.[0] ?? 'Check for queen cells this inspection.',
        priority: 'urgent',
      });
    } else if (moderate.length > 0) {
      insights.push({
        id: 'swarm-moderate',
        type: 'swarm',
        emoji: '🔍',
        color: 'amber',
        title: 'Swarm Risk — Moderate',
        summary: moderate.map((s: any) => getHiveNameByEntityId(s.hiveId) ?? s.hiveId).join(', '),
        detail: 'Watch for swarm cells at next inspection. Consider preemptive split if congestion building.',
        priority: 'warning',
      });
    }
  } catch { /* skip */ }

  // 4. Inspection schedule — what's due
  try {
    const schedule = await getInspectionSchedule();
    const overdue = schedule.filter((s: any) => s.daysUntil <= 0);
    const dueSoon = schedule.filter((s: any) => s.daysUntil > 0 && s.daysUntil <= 7);
    if (overdue.length > 0) {
      insights.push({
        id: 'inspection-overdue',
        type: 'schedule',
        emoji: '📅',
        color: 'red',
        title: 'Inspections Overdue',
        summary: overdue.map((s: any) => s.hiveName).join(', '),
        detail: `${overdue.length} hive${overdue.length !== 1 ? 's' : ''} past due — inspect ASAP.`,
        priority: 'urgent',
      });
    } else if (dueSoon.length > 0) {
      insights.push({
        id: 'inspection-due',
        type: 'schedule',
        emoji: '📅',
        color: 'amber',
        title: 'Inspections Due Soon',
        summary: dueSoon.map((s: any) => `${s.hiveName} (${s.daysUntil}d)`).join(', '),
        detail: `Weather permitting, inspect this week.`,
        priority: 'warning',
      });
    }
  } catch { /* skip */ }

  // 5. Colony states from ontology graph
  try {
    const colonies = o.findEntities('Colony');
    for (const col of colonies) {
      const states = o.currentState(col.entity_id);
      const active = states.filter((s: any) => s.state_class && s.confidence < 0.8);
      if (active.length > 0) {
        const s = active[0];
        insights.push({
          id: `colony-${col.entity_id}`,
          type: 'colony',
          emoji: '👑',
          color: 'amber',
          title: `${col.name} — ${s.state_class}`,
          summary: `Confidence: ${Math.round((s.confidence ?? 0) * 100)}% — ${s.rationale ?? 'inferred state'}`,
          detail: s.rationale ?? 'Verify at next inspection.',
          priority: s.confidence < 0.5 ? 'warning' : 'info',
        });
      }
    }
  } catch { /* skip */ }

  // 6. Weather window
  try {
    const weather = await getWeatherData(33.8875, -83.4201);
    const w = weather.inspectionWindow;
    if (w.status !== 'go') {
      insights.push({
        id: 'weather-window',
        type: 'weather',
        emoji: '🌤️',
        color: w.status === 'caution' ? 'amber' : 'red',
        title: 'Weather Window',
        summary: `${w.status.toUpperCase()} — ${w.summary}`,
        detail: `Currently ${weather.current.temperature}°F, humidity ${weather.current.humidity}%, wind ${weather.current.windSpeed} mph.`,
        priority: w.status === 'no-go' ? 'warning' : 'info',
      });
    } else {
      insights.push({
        id: 'weather-window',
        type: 'weather',
        emoji: '☀️',
        color: 'emerald',
        title: 'Inspection Weather — GO',
        summary: `${weather.current.temperature}°F, ${weather.current.humidity}% RH`,
        detail: w.summary,
        priority: 'info',
      });
    }
  } catch { /* skip */ }

  // 7. Sensor anomalies → ontology threat correlation
  try {
    const sensors = db.prepare('SELECT * FROM sensors WHERE superseded_by IS NULL').all() as any[];
    const highTemp = sensors.filter((s: any) => {
      const r = s.latestReading ? JSON.parse(s.latestReading) : null;
      return r && r.temperature > 99;
    });
    const stale = sensors.filter((s: any) => {
      const r = s.latestReading ? JSON.parse(s.latestReading) : null;
      if (!r || !r.timestamp) return false;
      return (Date.now() - new Date(r.timestamp).getTime()) / (60 * 60 * 1000) > 6;
    });
    if (highTemp.length > 0) {
      insights.push({
        id: 'sensor-heat',
        type: 'sensor',
        emoji: '🌡️',
        color: 'red',
        title: 'Elevated Hive Temp',
        summary: highTemp.map((s: any) => s.name).join(', '),
        detail: 'Temp >99°F — possible swarm prep or ventilation issue. Check for swarm cells.',
        priority: 'urgent',
      });
    }
    if (stale.length > 0) {
      insights.push({
        id: 'sensor-stale',
        type: 'sensor',
        emoji: '📵',
        color: 'amber',
        title: 'Sensor Offline',
        summary: stale.map((s: any) => {
          const r = JSON.parse(s.latestReading);
          const hrs = Math.round((Date.now() - new Date(r.timestamp).getTime()) / (60 * 60 * 1000));
          return `${s.name} (${hrs}h)`;
        }).join(', '),
        detail: 'No readings in 6+ hours. Check sensor battery or connectivity.',
        priority: 'warning',
      });
    }
  } catch { /* skip */ }

  // 8. Treatment recommendations
  try {
    const recs = getAllTreatmentRecommendations();
    const urgent = recs.filter((r: any) => r.treatments.some((t: any) => t.priority === 'high'));
    if (urgent.length > 0) {
      const first = urgent[0];
      const highTreat = first.treatments.find((t: any) => t.priority === 'high');
      insights.push({
        id: 'treatment-urgent',
        type: 'treatment',
        emoji: '💊',
        color: 'red',
        title: 'Treatment Needed',
        summary: urgent.map((r: any) => r.hiveName).join(', '),
        detail: highTreat ? `${highTreat.type} — ${highTreat.reason}` : 'Check treatment recommendations.',
        priority: 'urgent',
      });
    }
  } catch { /* skip */ }

  // Sort by priority: urgent > warning > info
  const priorityOrder: Record<string, number> = { urgent: 0, warning: 1, info: 2 };
  insights.sort((a, b) => (priorityOrder[a.priority] ?? 3) - (priorityOrder[b.priority] ?? 3));

  res.json({ insights, generatedAt: now.toISOString(), season: (o.getSeasonPhaseFor(now.toISOString()) as any)?.phase });
});

// ============================================================================
// Chat history — server-side sessions + messages (all lanes)
// ============================================================================

const CHAT_SESSION_MAX = 200;
const CHAT_MSG_MAX = 200;

function chatRowToSession(row: any): any {
  return {
    id: row.id,
    title: row.title,
    lane: row.lane,
    pinned: !!row.pinned,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function chatRowToMessage(row: any): any {
  return {
    id: row.id,
    sessionId: row.session_id,
    role: row.role,
    content: row.content,
    thinking: row.thinking || undefined,
    toolCalls: row.tool_calls_json ? JSON.parse(row.tool_calls_json) : undefined,
    followUps: row.follow_ups_json ? JSON.parse(row.follow_ups_json) : undefined,
    lane: row.lane,
    timestamp: row.created_at,
  };
}

app.get('/api/chat/sessions', (req, res) => {
  // Lane-scoped: the ChatPage and the Buzz Thread are separate correspondence lanes
  // sharing these tables. Without this filter the pinned buzz-thread session sorts
  // first (pinned DESC) and the ChatPage adopts it as active, so messages sent from
  // the chat UI get written into the headlong lane and never answered.
  const lane = typeof req.query.lane === 'string' ? req.query.lane : 'chat';
  const rows = db.prepare(
    `SELECT * FROM chat_sessions WHERE deleted_at IS NULL AND lane = ?
     ORDER BY pinned DESC, updated_at DESC LIMIT ?`
  ).all(lane, CHAT_SESSION_MAX) as any[];
  res.json(rows.map(chatRowToSession));
});

app.post('/api/chat/sessions', (req, res) => {
  const b = req.body || {};
  const now = new Date().toISOString();
  const id = genId('chat');
  db.prepare(
    `INSERT INTO chat_sessions (id, title, lane, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, b.title || 'New Chat', b.lane === 'buzz-thread' ? 'buzz-thread' : 'chat', b.pinned ? 1 : 0, now, now);
  res.json(chatRowToSession(db.prepare('SELECT * FROM chat_sessions WHERE id = ?').get(id)));
});

app.patch('/api/chat/sessions/:id', (req, res) => {
  const sess = db.prepare('SELECT * FROM chat_sessions WHERE id = ?').get(req.params.id) as any;
  if (!sess) return res.status(404).json({ error: 'session not found' });
  const b = req.body || {};
  if (b.deleted === true) {
    db.prepare('UPDATE chat_sessions SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), sess.id);
  } else {
    const title = b.title !== undefined ? String(b.title).slice(0, 200) : sess.title;
    const pinned = b.pinned !== undefined ? (b.pinned ? 1 : 0) : sess.pinned;
    db.prepare('UPDATE chat_sessions SET title = ?, pinned = ?, updated_at = ? WHERE id = ?')
      .run(title, pinned, new Date().toISOString(), sess.id);
  }
  const row = db.prepare('SELECT * FROM chat_sessions WHERE id = ?').get(sess.id);
  res.json(chatRowToSession(row));
});

app.get('/api/chat/sessions/:id/messages', (req, res) => {
  const sess = db.prepare('SELECT * FROM chat_sessions WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!sess) return res.status(404).json({ error: 'session not found' });
  const before = typeof req.query.before === 'string' ? req.query.before : null;
  const rows = (before
    ? db.prepare('SELECT * FROM chat_messages WHERE session_id = ? AND created_at < ? ORDER BY created_at DESC LIMIT ?').all(sess.id, before, CHAT_MSG_MAX)
    : db.prepare('SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at DESC LIMIT ?').all(sess.id, CHAT_MSG_MAX)
  ) as any[];
  rows.reverse(); // oldest → newest for rendering
  res.json(rows.map(chatRowToMessage));
});

app.post('/api/chat/messages', (req, res) => {
  const b = req.body || {};
  if (!b.sessionId || !b.role || typeof b.content !== 'string') {
    return res.status(400).json({ error: 'sessionId, role, content required' });
  }
  const sess = db.prepare('SELECT * FROM chat_sessions WHERE id = ? AND deleted_at IS NULL').get(b.sessionId) as any;
  if (!sess) return res.status(404).json({ error: 'session not found' });
  const role = b.role === 'assistant' ? 'assistant' : 'user';
  const lane = sess.lane; // lane inherits from session — client never sets it
  const now = new Date().toISOString();
  const id = genId('msg');
  db.prepare(
    `INSERT INTO chat_messages (id, session_id, role, content, tool_calls_json, thinking, follow_ups_json, lane, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id, b.sessionId, role, b.content,
    b.toolCalls ? JSON.stringify(b.toolCalls) : null,
    b.thinking || null,
    b.followUps ? JSON.stringify(b.followUps) : null,
    lane, b.timestamp || now
  );
  // Server-side trim: keep newest CHAT_MSG_MAX per session
  db.prepare(
    `DELETE FROM chat_messages WHERE session_id = ? AND id NOT IN (
       SELECT id FROM chat_messages WHERE session_id = ? ORDER BY created_at DESC LIMIT ?)`
  ).run(b.sessionId, b.sessionId, CHAT_MSG_MAX);
  // Auto-title from first user message (matches previous client behavior)
  const count = (db.prepare('SELECT COUNT(*) AS c FROM chat_messages WHERE session_id = ? AND role = ?').get(b.sessionId, 'user') as any).c;
  if (role === 'user' && count === 1 && (sess.title === 'New Chat' || !sess.title)) {
    db.prepare('UPDATE chat_sessions SET title = ?, updated_at = ? WHERE id = ?').run(b.content.trim().slice(0, 40), now, b.sessionId);
  } else {
    db.prepare('UPDATE chat_sessions SET updated_at = ? WHERE id = ?').run(now, b.sessionId);
  }
  res.json(chatRowToMessage(db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(id)));
});

// One-time migration: pull localStorage chat history into the server.
// Idempotent-ish: dedupes on (content, timestamp). Client clears its key after 200 OK.
app.post('/api/chat/migrate-local', (req, res) => {
  const sessionsIn = (req.body || {}).sessions as any[];
  if (!Array.isArray(sessionsIn)) return res.status(400).json({ error: 'sessions[] required' });
  let imported = 0, skipped = 0;
  const now = new Date().toISOString();
  for (const s of sessionsIn.slice(0, 50)) {
    if (!s || !Array.isArray(s.messages) || s.messages.length === 0) { skipped++; continue; }
    const existing = db.prepare(
      `SELECT id FROM chat_sessions WHERE title = ? AND created_at = ?`
    ).get(String(s.title || 'New Chat').slice(0, 200), String(s.createdAt || now)) as any;
    let sessionId: string;
    if (existing) {
      sessionId = existing.id;
    } else {
      sessionId = genId('chat');
      db.prepare(
        `INSERT INTO chat_sessions (id, title, lane, pinned, created_at, updated_at) VALUES (?, ?, 'chat', 0, ?, ?)`
      ).run(sessionId, String(s.title || 'New Chat').slice(0, 200), String(s.createdAt || now), String(s.updatedAt || now));
    }
    for (const m of s.messages.slice(-CHAT_MSG_MAX)) {
      if (!m || typeof m.content !== 'string' || !m.role) { skipped++; continue; }
      if (m.role === 'system') { skipped++; continue; }
      const dup = db.prepare(
        `SELECT id FROM chat_messages WHERE session_id = ? AND content = ? AND created_at = ?`
      ).get(sessionId, m.content, String(m.timestamp || now)) as any;
      if (dup) { skipped++; continue; }
      db.prepare(
        `INSERT INTO chat_messages (id, session_id, role, content, tool_calls_json, thinking, follow_ups_json, lane, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'chat', ?)`
      ).run(
        genId('msg'), sessionId, m.role === 'assistant' ? 'assistant' : 'user', m.content,
        m.toolCalls ? JSON.stringify(m.toolCalls) : null,
        m.thinking || null,
        m.followUps ? JSON.stringify(m.followUps) : null,
        String(m.timestamp || now)
      );
      imported++;
    }
  }
  res.json({ imported, skipped });
});

// ============================================================================
// Buzz Thread — async correspondence lane with the headlong buzz identity
// Lane is a chat session with lane='buzz-thread'. Relay (host) is the only
// writer for buzz replies; Mark is the only writer for user messages.
// ============================================================================

// Synthetic pinned session holds the thread. Created lazily on first access.
function getBuzzThreadSession(): any {
  let sess = db.prepare(
    `SELECT * FROM chat_sessions WHERE lane = 'buzz-thread' AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`
  ).get() as any;
  if (!sess) {
    const now = new Date().toISOString();
    const id = genId('chat');
    db.prepare(
      `INSERT INTO chat_sessions (id, title, lane, pinned, created_at, updated_at)
       VALUES (?, 'Buzz Thread', 'buzz-thread', 1, ?, ?)`
    ).run(id, now, now);
    sess = db.prepare('SELECT * FROM chat_sessions WHERE id = ?').get(id);
  }
  return sess;
}

app.get('/api/buzz/thread', (req, res) => {
  const sess = getBuzzThreadSession();
  const limit = Math.min(Number(req.query.limit) || 200, 500);
  const rows = db.prepare(
    `SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at DESC LIMIT ?`
  ).all(sess.id, limit) as any[];
  rows.reverse();
  res.json(rows.map(chatRowToMessage));
});

app.post('/api/buzz/thread', (req, res) => {
  const sess = getBuzzThreadSession();
  const content = String((req.body || {}).content || '').trim();
  if (!content) return res.status(400).json({ error: 'content required' });
  const now = new Date().toISOString();
  const id = genId('msg');
  db.prepare(
    `INSERT INTO chat_messages (id, session_id, role, content, tool_calls_json, thinking, follow_ups_json, lane, created_at)
     VALUES (?, ?, 'user', ?, NULL, NULL, NULL, 'buzz-thread', ?)`
  ).run(id, sess.id, content, now);
  db.prepare('UPDATE chat_sessions SET updated_at = ? WHERE id = ?').run(now, sess.id);
  // Cursor space is USER messages only — that is what /pending paginates over.
  // (Counting all messages here would return a cursor the relay can't use.)
  const seq = (db.prepare(
    `SELECT COUNT(*) AS c FROM chat_messages WHERE session_id = ? AND role = 'user'`
  ).get(sess.id) as any).c;
  res.json({ ...chatRowToMessage(db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(id)), cursor: seq });
});

// Relay-only: buzz's replies land here.
app.post('/api/buzz/thread/inbound', (req, res) => {
  const sess = getBuzzThreadSession();
  const b = req.body || {};
  const content = String(b.content || '').trim();
  if (!content) return res.status(400).json({ error: 'content required' });
  const now = new Date().toISOString();
  const id = genId('msg');
  db.prepare(
    `INSERT INTO chat_messages (id, session_id, role, content, tool_calls_json, thinking, follow_ups_json, lane, created_at)
     VALUES (?, ?, 'assistant', ?, NULL, NULL, NULL, 'buzz-thread', ?)`
  ).run(id, sess.id, content, b.timestamp || now);
  db.prepare('UPDATE chat_sessions SET updated_at = ? WHERE id = ?').run(now, sess.id);
  res.json(chatRowToMessage(db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(id)));
});

// Relay-only: user messages newer than `since` (cursor = per-thread message count).
app.get('/api/buzz/thread/pending', (req, res) => {
  const sess = getBuzzThreadSession();
  const since = Math.max(Number(req.query.since) || 0, 0);
  const rows = db.prepare(
    `SELECT * FROM chat_messages WHERE session_id = ? AND role = 'user' ORDER BY created_at ASC`
  ).all(sess.id) as any[];
  const total = rows.length;
  const pending = rows.slice(since).map((r: any, i: number) => ({
    ...chatRowToMessage(r),
    cursor: since + i + 1,
  }));
  res.json(pending);
  void total;
});

// Presence: proof of life from trajectory mtime (never `persona status`).
app.get('/api/buzz/presence', async (_req, res) => {
  try {
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const execFileAsync = promisify(execFile);
    const container = 'headlong';
    const idDir = '/root/.headlong/app/.identities/buzz';
    const running = (await execFileAsync('docker', ['inspect', '-f', '{{.State.Running}}', container], { timeout: 10_000 })).stdout.trim() === 'true';
    if (!running) {
      return res.json({ alive: false, state: 'offline', lastCycleAgeMin: null, source: 'container-down' });
    }
    // monolith log tick = alive in-run hold (same gate as the watchdogs)
    let logTs = 0;
    try {
      logTs = Number((await execFileAsync('docker', ['exec', container, 'stat', '-c', '%Y', idDir + '/run/logs/monolith.log'], { timeout: 10_000 })).stdout.trim()) || 0;
    } catch { /* fall through to trajectory */ }
    let trajTs = 0;
    try {
      trajTs = Number((await execFileAsync('docker', ['exec', container, 'sh', '-c',
        "find " + idDir + "/trajectories -name trajectory.jsonl -newermt '-7 days' -exec stat -c %Y {} \\; | sort -n | tail -1"],
        { timeout: 15_000 })).stdout.trim()) || 0;
    } catch { /* ignore */ }
    const now = Math.floor(Date.now() / 1000);
    const freshest = Math.max(logTs, trajTs);
    const ageMin = freshest > 0 ? Math.floor((now - freshest) / 60) : null;
    const alive = freshest > 0 && (now - freshest) < 900; // <15m tick
    res.json({
      alive,
      state: alive ? 'active' : (freshest > 0 ? 'stale' : 'unknown'),
      lastCycleAgeMin: ageMin,
      source: logTs > trajTs ? 'monolith-log' : 'trajectory-mtime',
    });
  } catch (e: any) {
    res.json({ alive: false, state: 'unknown', lastCycleAgeMin: null, source: 'error', error: String(e?.message || e) });
  }
});

// ============================================================================
// /api/mentra — frame capture loop (glasses → analysis → ontology)
// ============================================================================
// The ingest path for Mentra Live (or any camera). One POST does the whole loop
// and returns what the glasses should say out loud. See server/capture.ts.
import { captureFrame, correctCapture, captureLabelPairs, resolveHive, listHives, composeSpeech } from './capture.js';
import { calibrationReport } from './calibration.js';
import { inferFromFrame, outstandingChecks, MIN_SUPPORTED } from './inference.js';

/** Express request carrying the raw body we buffer for multipart uploads. */
type RawBodyRequest = express.Request & { rawBody?: Buffer };

// Store raw multipart/form-data bodies for our own routes. Mentra's stock
// starter kit POSTs the photo as multipart (field `photo` + `requestId`), and
// there is no parser on the server for that. Rather than pull in busboy for one
// route, we keep the raw bytes and lift the first JPEG/PNG payload out of them —
// enough for a single-file upload, and it means the starter kit works unmodified.
function rawBodyMiddleware(req: RawBodyRequest, res: express.Response, next: express.NextFunction) {
  const ct = String(req.headers['content-type'] || '');
  if (!ct.includes('multipart/form-data')) return next();
  const chunks: Buffer[] = [];
  let size = 0;
  const MAX = 32 * 1024 * 1024;
  req.on('data', (c: Buffer) => {
    size += c.length;
    if (size > MAX) {
      res.status(413).json({ error: 'Upload too large (max 32MB).' });
      req.destroy();
      return;
    }
    chunks.push(c);
  });
  req.on('end', () => {
    req.rawBody = Buffer.concat(chunks);
    next();
  });
  req.on('error', () => {
    if (!res.headersSent) res.status(400).json({ error: 'Upload stream failed.' });
  });
}

/**
 * Pull the first image out of a multipart body, plus any simple text fields.
 * Deliberately minimal: we need `photo` and `requestId`, not a general parser.
 */
function extractMultipartImage(buf: Buffer, boundary: string): { image: string | null; fields: Record<string, string> } {
  const fields: Record<string, string> = {};
  let image: string | null = null;
  const delim = Buffer.from(`--${boundary}`);
  let idx = buf.indexOf(delim);
  while (idx !== -1) {
    const next = buf.indexOf(delim, idx + delim.length);
    if (next === -1) break;
    const part = buf.subarray(idx + delim.length, next);
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd !== -1) {
      const header = part.subarray(0, headerEnd).toString('utf8');
      const nameMatch = /name="([^"]+)"/.exec(header);
      const typeMatch = /Content-Type:\s*([^\r\n]+)/i.exec(header);
      const body = part.subarray(headerEnd + 4).subarray(0, -2); // trailing CRLF
      if (nameMatch && typeMatch && typeMatch[1].startsWith('image/') && !image) {
        image = body.toString('base64');
      } else if (nameMatch) {
        fields[nameMatch[1]] = body.toString('utf8').trim().slice(0, 2000);
      }
    }
    idx = next;
  }
  return { image, fields };
}

app.post('/api/mentra/photo', rawBodyMiddleware, async (req: RawBodyRequest, res) => {
  try {
    let image: string | undefined;
    let transcript: string | undefined;
    let hiveId: string | undefined;
    let capturedAt: string | undefined;

    const ct = String(req.headers['content-type'] || '');
    if (ct.includes('multipart/form-data')) {
      const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(ct);
      const b = boundary?.[1] ?? boundary?.[2];
      if (!b) return res.status(400).json({ error: 'multipart body without a boundary' });
      const raw = req.rawBody as Buffer | undefined;
      if (!raw || raw.length === 0) return res.status(400).json({ error: 'empty multipart body' });
      const parsed = extractMultipartImage(raw, b.trim());
      image = parsed.image ?? undefined;
      transcript = parsed.fields.transcript;
      hiveId = parsed.fields.hiveId;
      capturedAt = parsed.fields.capturedAt;
    } else {
      const body = req.body || {};
      image = typeof body.image === 'string' ? body.image : undefined;
      transcript = typeof body.transcript === 'string' ? body.transcript : undefined;
      hiveId = typeof body.hiveId === 'string' ? body.hiveId : undefined;
      capturedAt = typeof body.capturedAt === 'string' ? body.capturedAt : undefined;
    }

    if (!image || !image.trim()) {
      return res.status(400).json({ error: 'No image found. Send JSON {image} or multipart with a `photo` file field.' });
    }

    const result = await captureFrame({
      image,
      hiveId,
      transcript,
      source: 'glasses',
      capturedAt,
    });
    res.status(201).json(result);
  } catch (e) {
    console.error('[mentra/photo] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'capture failed' });
  }
});

/**
 * Analyse without persisting anything — the dry-run the phone app uses to check
 * framing and focus before committing an observation to the ontology.
 */
app.post('/api/mentra/analyze', async (req, res) => {
  try {
    const body = req.body || {};
    const image = typeof body.image === 'string' ? body.image.trim() : '';
    if (!image) return res.status(400).json({ error: 'image (base64 data URL) is required' });

    const { analyzeFramePhoto } = await import('./vision.js');
    const { getSeasonPhaseFor } = await import('./ontology.js');
    const { hive } = resolveHive(body.hiveId, body.transcript);
    const analysis = await analyzeFramePhoto(image, hive?.name);
    const season = getSeasonPhaseFor(new Date().toISOString()).phase;
    const inference = inferFromFrame(analysis, season);
    const checks = outstandingChecks(inference);

    res.json({
      analysis,
      inference,
      outstandingChecks: checks,
      minSupported: MIN_SUPPORTED,
      hiveId: hive?.id ?? null,
      hiveName: hive?.name ?? null,
      speech: composeSpeech({ hiveName: hive?.name ?? null, analysis, inference, checks }),
    });
  } catch (e) {
    console.error('[mentra/analyze] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'analysis failed' });
  }
});

/** Which hive a transcript would resolve to, without capturing anything. */
app.get('/api/mentra/resolve', (req, res) => {
  const transcript = typeof req.query.transcript === 'string' ? req.query.transcript : undefined;
  const hiveId = typeof req.query.hiveId === 'string' ? req.query.hiveId : undefined;
  const { hive, by } = resolveHive(hiveId, transcript);
  res.json({ hiveId: hive?.id ?? null, hiveName: hive?.name ?? null, resolvedBy: by, hiveCount: listHives().length });
});

/**
 * The beekeeper's verdict over the model's — the thing that makes captures into
 * a labelled dataset rather than a pile of guesses.
 */
app.post('/api/mentra/correct', (req, res) => {
  try {
    const body = req.body || {};
    if (typeof body.captureId !== 'string' || !body.captureId.trim()) {
      return res.status(400).json({ error: 'captureId is required' });
    }
    if (typeof body.state !== 'string' || !body.state.trim()) {
      return res.status(400).json({ error: 'state is required' });
    }
    const result = correctCapture(body.captureId.trim(), {
      state: body.state.trim(),
      note: typeof body.note === 'string' ? body.note : undefined,
      evidenceIds: Array.isArray(body.evidenceIds) ? body.evidenceIds : undefined,
    });
    res.status(201).json(result);
  } catch (e) {
    console.error('[mentra/correct] error:', e);
    res.status(500).json({ error: e instanceof Error ? e.message : 'correction failed' });
  }
});

/**
 * Capture history — the frames themselves, newest first, plus the state ledger.
 * This is the read side of the flywheel: what did the system conclude, on what
 * frame, and did the beekeeper agree.
 */
app.get('/api/mentra/captures', (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50) || 50, 200);
  const hiveFilter = typeof req.query.hiveId === 'string' ? req.query.hiveId : null;

  const rows = db.prepare(
    `SELECT json_extract(content,'$.capture_id')     AS capture_id,
            json_extract(content,'$.captured_at')     AS captured_at,
            json_extract(content,'$.hive_id')         AS hive_id,
            json_extract(content,'$.media_url')       AS media_url,
            json_extract(content,'$.season_phase')    AS season_phase,
            json_extract(content,'$.analysis.broodPattern') AS brood_pattern,
            json_extract(content,'$.analysis.overallAssessment') AS assessment,
            json_extract(content,'$.inference.low_confidence') AS low_confidence,
            json_extract(content,'$.inference.ranked[0].state') AS lead_state,
            json_extract(content,'$.inference.ranked[0].confidence') AS lead_confidence,
            json_extract(content,'$.correction.state') AS corrected_state,
            json_extract(content,'$.correction.agreed') AS corrected_agreed
       FROM onto_evidence
      WHERE superseded_by IS NULL
        AND json_extract(content,'$.capture_id') IS NOT NULL
        AND (? IS NULL OR json_extract(content,'$.hive_id') = ?)
      ORDER BY recorded_at DESC LIMIT ?`,
  ).all(hiveFilter, hiveFilter, limit) as any[];

  // One capture produces two rows once corrected (capture + correction); keep the
  // newest per capture_id so the list reads as one entry per frame.
  const byId = new Map<string, any>();
  for (const r of rows) {
    const cur = byId.get(r.capture_id);
    if (!cur) {
      byId.set(r.capture_id, r);
    } else if (r.corrected_state && !cur.corrected_state) {
      byId.set(r.capture_id, { ...cur, ...r });
    }
  }

  const captures = [...byId.values()].slice(0, limit);
  const hiveNames = new Map(listHives().map((h) => [h.id, h.name]));
  const labelled = captureLabelPairs(1000);
  const agreed = labelled.filter((l) => l.agreed).length;

  res.json({
    captures: captures.map((c) => ({
      captureId: c.capture_id,
      capturedAt: c.captured_at,
      hiveId: c.hive_id ?? null,
      hiveName: c.hive_id ? (hiveNames.get(c.hive_id) ?? null) : null,
      mediaUrl: c.media_url,
      seasonPhase: c.season_phase ?? null,
      broodPattern: c.brood_pattern ?? 'unknown',
      assessment: c.assessment ?? '',
      leadState: c.lead_state ?? null,
      leadConfidence: c.lead_confidence ?? null,
      lowConfidence: c.low_confidence === 1,
      correctedState: c.corrected_state ?? null,
      modelAgreed: c.corrected_agreed == null ? null : c.corrected_agreed === 1,
    })),
    stats: {
      labelledCaptures: labelled.length,
      beekeeperAgreedWithModel: agreed,
      agreementRate: labelled.length > 0 ? Math.round((agreed / labelled.length) * 100) / 100 : null,
      minSupported: MIN_SUPPORTED,
    },
  });
});

/** The labelled pairs themselves — the training set as it accumulates. */
app.get('/api/mentra/labels', (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 200) || 200, 1000);
  const pairs = captureLabelPairs(limit);
  res.json({
    pairs,
    total: pairs.length,
    agreed: pairs.filter((p) => p.agreed).length,
  });
});

/**
 * Calibration — did the vocab's confidences actually hold up on these hives?
 *
 * `captureLabelPairs` above tells you whether the model's top pick matched the
 * beekeeper. This goes one level deeper: per vocab cue, what did we claim vs what
 * happened. Advisory output only; nothing here writes to the graph or the vocab.
 */
app.get('/api/mentra/calibration', (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 2000) || 2000, 5000);
  res.json(calibrationReport(limit));
});


// ============================================================================
// /media — serve stored capture images
// ============================================================================
// Not under /api, so the Bearer middleware does not apply: an <img> tag cannot
// send an Authorization header. Access is governed by the transport (tailnet /
// LAN), same as the rest of the app. Path traversal is blocked in mediaStore.
import { mediaDir, resolveMediaPath } from './mediaStore.js';

app.get(/^\/media\/([^/]+)$/, (req, res) => {
  const name = String((req.params as any)[0] ?? '');
  const full = resolveMediaPath(name);
  if (!full) return res.status(400).json({ error: 'invalid media name' });
  if (!fs.existsSync(full)) return res.status(404).json({ error: 'not found' });
  res.sendFile(full);
});
console.log(`🖼  Serving capture media from ${mediaDir()}`);

// Serve built frontend (production mode)
const distPath = path.resolve(import.meta.dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
  console.log(`📦 Serving frontend from ${distPath}`);
} else {
  console.log('⚠️  No dist/ directory — frontend will not be served (run npm run build)');
}

app.use((_req, res) => res.status(404).json({ error: 'not found' }));

// ============================================================================
// Start
// ============================================================================
const PORT = Number(process.env.PORT || 3001);
const HOST = '0.0.0.0';
app.listen(PORT, HOST, () => {
  console.log(`🐝 BeeTree listening on http://${HOST}:${PORT}`);
  if (AUTH_DISABLED) {
    console.log('⚠️  AUTH DISABLED (BEETREE_DISABLE_AUTH=1) — NOT secure for internet exposure!');
  } else if (!process.env.BEETREE_API_KEY) {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔑 API KEY (auto-generated, set BEETREE_API_KEY to override):');
    console.log(`   ${API_KEY}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  } else {
    console.log('🔑 API key loaded from BEETREE_API_KEY env var.');
  }
});

// Graceful shutdown for OpenTelemetry SDK
process.on('SIGTERM', () => { void stopTelemetry(); process.exit(0); });
process.on('SIGINT', () => { void stopTelemetry(); process.exit(0); });
