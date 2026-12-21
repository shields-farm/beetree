// server/__tests__/mediaPutPreservesFields.test.ts
//
// Regression: PUT /api/media/:id built its replacement row from the request
// body alone, coalescing every omitted field to null/'photo'/''. A partial
// update (renaming a label) therefore nulled inspectionId and hiveId, wiped the
// data URL, and dropped file_path — severing the media row from its inspection
// and hive. The hive handler immediately above it read the current row and fell
// back to it; media did not.
//
// This boots the real server against a throwaway database, seeds one media row,
// PUTs only a label, and asserts everything else survived.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const SERVER_DIR = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const API_KEY = 'media-put-test-key-not-a-secret';
const BOOT_TIMEOUT_MS = 90_000;

let child: ChildProcess | undefined;
let base = '';
let workDir = '';
let dbPath = '';
let output = '';

async function waitForHealth(url: string): Promise<void> {
  const deadline = Date.now() + BOOT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child?.exitCode !== null && child?.exitCode !== undefined) {
      throw new Error(`server exited with code ${child.exitCode} before listening\n--- output ---\n${output.slice(-3000)}`);
    }
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server never became healthy\n--- output ---\n${output.slice(-3000)}`);
}

beforeAll(async () => {
  workDir = mkdtempSync(join(tmpdir(), 'beetree-mediaput-'));
  dbPath = join(workDir, 'beetree.db');
  const port = 5000 + Math.floor(Math.random() * 400);
  base = `http://127.0.0.1:${port}`;
  child = spawn('npm', ['start'], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      PORT: String(port),
      BEETREE_DB: dbPath,
      BEETREE_MEDIA_DIR: join(workDir, 'media'),
      BEETREE_API_KEY: API_KEY,
      BEETREE_RATE_LIMIT: '100000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  child.stdout?.on('data', (d) => { output += String(d); });
  child.stderr?.on('data', (d) => { output += String(d); });
  await waitForHealth(base);

  const db = new Database(dbPath);
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO apiaries (id, entity_id, version, superseded_by, superseded_at, name)
    VALUES ('ap-row', 'ap-test', 1, NULL, NULL, 'Test Apiary')`).run();
  db.prepare(`INSERT INTO hives (id, entity_id, version, superseded_by, superseded_at,
      apiaryId, name, type, healthStatus, createdAt)
    VALUES ('hive-row', 'hive-test', 1, NULL, NULL, 'ap-test', 'Test Hive', 'langstroth-10', 'good', ?)`).run(now);
  db.prepare(`INSERT INTO inspections (id, entity_id, version, superseded_by, superseded_at, hiveId, date,
      queenPresent, queenCells, queenLayingPattern, eggsPresent, larvaePresent, cappedBrood, temperament,
      honeyStores, pollenStores, populationSize, hiveWeight, healthStatus, healthAutoCalculated, colonyDead, notes, photoUrls)
    VALUES ('insp-row', 'insp-test', 1, NULL, NULL, 'hive-test', ?, 1, 0, 'solid', 1, 1, 'yes', 'normal',
      'medium', 'medium', 'strong', 60, 'good', 1, 0, '', '[]')`).run(now);
  db.prepare(`INSERT INTO media_items
      (id, entity_id, version, superseded_by, superseded_at, inspectionId, hiveId, type, dataUrl, timestamp, label, duration, file_path)
    VALUES ('media-row', 'media-test', 1, NULL, NULL, 'insp-test', 'hive-test', 'photo',
      'data:image/jpeg;base64,AAAA', ?, 'original label', 12.5, '/media/frame-01.jpg')`).run(now);
  db.close();
}, BOOT_TIMEOUT_MS);

afterAll(() => {
  if (child?.pid) {
    try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ }
    try { child.kill('SIGTERM'); } catch { /* gone */ }
  }
  if (workDir) rmSync(workDir, { recursive: true, force: true });
});

describe('PUT /api/media/:id', () => {
  it('preserves omitted fields instead of nulling them', async () => {
    const res = await fetch(`${base}/api/media/media-test`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'renamed label' }),
    });
    expect(res.status).toBe(200);

    const db = new Database(dbPath, { readonly: true });
    const row = db.prepare('SELECT * FROM media_items WHERE entity_id = ? AND superseded_by IS NULL')
      .get('media-test') as Record<string, any>;
    db.close();

    expect(row.version).toBe(2);
    expect(row.label).toBe('renamed label');
    expect(row.inspectionId).toBe('insp-test');
    expect(row.hiveId).toBe('hive-test');
    expect(row.dataUrl).toBe('data:image/jpeg;base64,AAAA');
    expect(row.file_path).toBe('/media/frame-01.jpg');
    expect(row.duration).toBeCloseTo(12.5);
    expect(row.type).toBe('photo');
  });

  it('still applies an explicit field update', async () => {
    const res = await fetch(`${base}/api/media/media-test`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'second edit', duration: 30 }),
    });
    expect(res.status).toBe(200);

    const db = new Database(dbPath, { readonly: true });
    const row = db.prepare('SELECT * FROM media_items WHERE entity_id = ? AND superseded_by IS NULL')
      .get('media-test') as Record<string, any>;
    db.close();

    expect(row.version).toBe(3);
    expect(row.label).toBe('second edit');
    expect(row.duration).toBeCloseTo(30);
    expect(row.inspectionId).toBe('insp-test');
    expect(row.file_path).toBe('/media/frame-01.jpg');
  });

  it('404s for an unknown media id', async () => {
    const res = await fetch(`${base}/api/media/nope`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'x' }),
    });
    expect(res.status).toBe(404);
  });
});
