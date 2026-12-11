// server/__tests__/hiveDelete.test.ts
//
// Regression test for the hive delete cascade: before the fix, DELETE
// /api/hives/:id removed the hive and a few box tables but left inspections,
// concerns, media, sensors, tasks and queen records behind to resurface as
// "Unknown hive" rows on the next sync — and it toggled
// `PRAGMA foreign_keys = OFF` without a try/finally, disabling FK enforcement
// process-wide if it threw.
//
// This boots the real server against a throwaway database, seeds a full
// dependency graph for two hives, deletes one over HTTP, and asserts every
// dependent row is gone while the sentinel hive is untouched.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const SERVER_DIR = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const API_KEY = 'hive-delete-test-key-not-a-secret';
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
  workDir = mkdtempSync(join(tmpdir(), 'beetree-hivedelete-'));
  dbPath = join(workDir, 'beetree.db');
  const port = 4900 + Math.floor(Math.random() * 90);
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
}, BOOT_TIMEOUT_MS);

afterAll(() => {
  if (child?.pid) {
    try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ }
    try { child.kill('SIGTERM'); } catch { /* gone */ }
  }
  if (workDir) rmSync(workDir, { recursive: true, force: true });
});

function seedDb() {
  const db = new Database(dbPath);
  const now = new Date().toISOString();
  const insApiary = db.prepare(`INSERT INTO apiaries (id, entity_id, version, superseded_by, superseded_at, name)
    VALUES ('ap-row', 'ap-test', 1, NULL, NULL, 'Test Apiary')`);
  insApiary.run();
  const insHive = db.prepare(`INSERT INTO hives (id, entity_id, version, superseded_by, superseded_at,
    apiaryId, name, type, healthStatus, createdAt)
    VALUES (?, ?, 1, NULL, NULL, 'ap-test', ?, 'langstroth-10', 'good', ?)`);
  insHive.run('hive-row-a', 'hive-a', 'Target Hive', now);
  insHive.run('hive-row-b', 'hive-sentinel', 'Keep Me', now);

  const insInsp = db.prepare(`INSERT INTO inspections (id, entity_id, version, superseded_by, superseded_at, hiveId, date,
      queenPresent, queenCells, queenLayingPattern, eggsPresent, larvaePresent, cappedBrood, temperament,
      honeyStores, pollenStores, populationSize, hiveWeight, healthStatus, healthAutoCalculated, colonyDead, notes, photoUrls)
    VALUES (?, ?, 1, NULL, NULL, ?, ?, 1, 0, 'solid', 1, 1, 'yes', 'normal', 'medium', 'medium', 'strong', 60, 'good', 1, 0, '', '[]')`);
  insInsp.run('insp-row-a', 'insp-a', 'hive-a', now);
  insInsp.run('insp-row-b', 'insp-b', 'hive-sentinel', now);

  const insConcern = db.prepare(`INSERT INTO concerns (id, entity_id, version, superseded_by, superseded_at, inspectionId, type, count, note)
    VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, '')`);
  insConcern.run('concern-a', 'concern-a-e', 'insp-a', 'varroa mites', 9);
  insConcern.run('concern-b', 'concern-b-e', 'insp-b', 'varroa mites', 3);

  db.prepare(`INSERT INTO feeding_events (id, hiveId, date, feedType, amount) VALUES ('feed-a', 'hive-a', '2026-12-01', 'syrup-1:1', 500)`).run();
  db.prepare(`INSERT INTO feeding_events (id, hiveId, date, feedType, amount) VALUES ('feed-b', 'hive-sentinel', '2026-12-01', 'syrup-1:1', 500)`).run();

  db.prepare(`INSERT INTO sensors (id, entity_id, version, superseded_by, superseded_at, deviceId, name, model, hiveId)
    VALUES ('s-row-a', 'sensor-a', 1, NULL, NULL, 'devA', 'Sensor A', 'TH-Pro', 'hive-a')`).run();

  db.prepare(`INSERT INTO tasks (id, entity_id, version, superseded_by, superseded_at, apiaryId, hiveId, title, description, dueDate, completed, priority)
    VALUES ('task-row-a', 'task-a', 1, NULL, NULL, 'ap-test', 'hive-a', 'Feed', 'desc', ?, 0, 'high')`).run(now);

  db.prepare(`INSERT INTO queen_records (id, hiveId, date, queenColor, queenYear) VALUES ('queen-a', 'hive-a', ?, 'blue', 2026)`).run(now);

  db.prepare(`INSERT INTO boxes (id, entity_id, version, superseded_by, superseded_at, hiveId, type, "index")
    VALUES ('box-row-a', 'box-a', 1, NULL, NULL, 'hive-a', 'deep', 0)`).run();

  db.prepare(`INSERT INTO media_items (id, entity_id, version, superseded_by, superseded_at, hiveId, inspectionId, type, dataUrl, timestamp)
    VALUES ('media-row-a', 'media-a', 1, NULL, NULL, 'hive-a', 'insp-a', 'photo', 'data:image/jpeg;base64,xx', ?)`).run(now);

  db.close();
}

function countRows(sql: string, ...params: string[]): number {
  const db = new Database(dbPath, { readonly: true });
  const row = db.prepare(sql).get(...params) as { n: number };
  db.close();
  return row.n;
}

describe('DELETE /api/hives/:id', () => {
  it('cascades the whole dependency graph and leaves the sentinel hive intact', async () => {
    seedDb();

    const res = await fetch(`${base}/api/hives/hive-a`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${API_KEY}` },
    });
    expect(res.status).toBe(200);

    // Everything belonging to hive-a is gone
    expect(countRows(`SELECT COUNT(*) n FROM hives WHERE entity_id = 'hive-a'`)).toBe(0);
    expect(countRows(`SELECT COUNT(*) n FROM inspections WHERE hiveId = 'hive-a'`)).toBe(0);
    expect(countRows(`SELECT COUNT(*) n FROM concerns WHERE inspectionId = 'insp-a'`)).toBe(0);
    expect(countRows(`SELECT COUNT(*) n FROM feeding_events WHERE hiveId = 'hive-a'`)).toBe(0);
    expect(countRows(`SELECT COUNT(*) n FROM sensors WHERE hiveId = 'hive-a'`)).toBe(0);
    expect(countRows(`SELECT COUNT(*) n FROM tasks WHERE hiveId = 'hive-a'`)).toBe(0);
    expect(countRows(`SELECT COUNT(*) n FROM queen_records WHERE hiveId = 'hive-a'`)).toBe(0);
    expect(countRows(`SELECT COUNT(*) n FROM boxes WHERE hiveId = 'hive-a'`)).toBe(0);
    expect(countRows(`SELECT COUNT(*) n FROM media_items WHERE hiveId = 'hive-a' OR inspectionId = 'insp-a'`)).toBe(0);

    // The sentinel hive and everything attached to it survives
    expect(countRows(`SELECT COUNT(*) n FROM hives WHERE entity_id = 'hive-sentinel'`)).toBe(1);
    expect(countRows(`SELECT COUNT(*) n FROM inspections WHERE hiveId = 'hive-sentinel'`)).toBe(1);
    expect(countRows(`SELECT COUNT(*) n FROM concerns WHERE inspectionId = 'insp-b'`)).toBe(1);
    expect(countRows(`SELECT COUNT(*) n FROM feeding_events WHERE hiveId = 'hive-sentinel'`)).toBe(1);
  });
});
