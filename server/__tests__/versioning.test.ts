import { describe, it, expect } from 'vitest';
import { db, cowSupersede, genId } from '../db.js';

// Copy-on-write versioning, tested against the REAL cowSupersede from
// server/db.ts (previously this file re-implemented it inline, which meant it
// could never catch a bug in the real one — e.g. the reserved-column collision
// when callers spread the old row into the new-row object).
//
// Runs against the per-worker throwaway DB (see setup-test-db.ts), which runs
// the real migration chain, so the hives table here has the real constraints.

function insertHive(entityId: string, name: string) {
  const id = genId('hive');
  db.prepare(
    `INSERT INTO hives (id, entity_id, version, superseded_by, superseded_at,
       apiaryId, name, type, healthStatus, sensorIds, createdAt)
     VALUES (?, ?, 1, NULL, NULL, 'apiary-test', ?, 'langstroth', 'healthy', '[]', ?)`,
  ).run(id, entityId, name, new Date().toISOString());
  return id;
}

function current(entityId: string) {
  return db
    .prepare('SELECT * FROM hives WHERE entity_id = ? AND superseded_by IS NULL')
    .get(entityId) as any;
}

describe('copy-on-write versioning (real cowSupersede)', () => {
  it('creates v2 on update and supersedes v1', () => {
    const entityId = genId('hive');
    insertHive(entityId, 'Riverside');

    cowSupersede('hives', entityId, (old: any) => ({ ...old, healthStatus: 'good' }));

    const cur = current(entityId);
    expect(cur.version).toBe(2);
    expect(cur.healthStatus).toBe('good');
    const old = db
      .prepare('SELECT * FROM hives WHERE entity_id = ? AND superseded_by IS NOT NULL')
      .all(entityId) as any[];
    expect(old).toHaveLength(1);
    expect(old[0].version).toBe(1);
    expect(old[0].superseded_by).toBe(cur.id);
  });

  it('tolerates callers spreading the whole old row (reserved keys are stripped)', () => {
    const entityId = genId('hive');
    insertHive(entityId, 'Spread Test');

    // Exactly what /api/omi/confirm and /api/vision/analyze-and-create do.
    const newId = cowSupersede('hives', entityId, (old: any) => ({
      ...old,
      healthStatus: 'fair',
    }));

    const cur = current(entityId);
    expect(cur.id).toBe(newId);
    expect(cur.version).toBe(2);
    expect(cur.name).toBe('Spread Test');
    expect(cur.healthStatus).toBe('fair');
  });

  it('returns full history ordered by version', () => {
    const entityId = genId('hive');
    insertHive(entityId, 'History');
    cowSupersede('hives', entityId, (old: any) => ({ ...old, healthStatus: 'good' }));
    cowSupersede('hives', entityId, (old: any) => ({ ...old, healthStatus: 'fair' }));

    const history = db
      .prepare('SELECT version, superseded_by FROM hives WHERE entity_id = ? ORDER BY version DESC')
      .all(entityId) as any[];
    expect(history.map((r) => r.version)).toEqual([3, 2, 1]);
    expect(history[0].superseded_by).toBeNull();
    expect(history[1].superseded_by).not.toBeNull();
    expect(history[2].superseded_by).not.toBeNull();
  });

  it('reverts to a previous version by creating a new version with the old data', () => {
    const entityId = genId('hive');
    insertHive(entityId, 'Original Name');

    cowSupersede('hives', entityId, (old: any) => ({ ...old, name: 'Renamed' }));

    const v1 = db
      .prepare('SELECT * FROM hives WHERE entity_id = ? AND version = 1')
      .get(entityId) as any;
    cowSupersede('hives', entityId, (old: any) => ({ ...old, name: v1.name }));

    const cur = current(entityId);
    expect(cur.version).toBe(3);
    expect(cur.name).toBe('Original Name');
  });

  it('throws when the entity does not exist', () => {
    expect(() => cowSupersede('hives', 'no-such-hive', () => ({}))).toThrow(/Entity not found/);
  });

  it('feeding_events accepts inserts with foreign_keys ON', () => {
    // Regression: feeding_events referenced hives(entity_id), which is only a
    // partial unique index, so every insert failed with "foreign key mismatch".
    // Migration 013 drops that FK; this proves the fix on a migrated DB.
    db.prepare(
      `INSERT INTO feeding_events (id, hiveId, date, feedType, amount) VALUES (?, ?, date('now'), 'syrup-1:1', 500)`,
    ).run(genId('feed'), 'hive-entity-does-not-matter');
    const row = db.prepare('SELECT * FROM feeding_events WHERE hiveId = ?').get('hive-entity-does-not-matter') as any;
    expect(row.feedType).toBe('syrup-1:1');
  });

  it('queen_records accepts inserts with foreign_keys ON', () => {
    // Regression: queen_records referenced hives(id) while callers pass entity_id.
    db.prepare(
      `INSERT INTO queen_records (id, hiveId, date, queenColor, queenYear) VALUES (?, ?, date('now'), 'blue', 2026)`,
    ).run(genId('queen'), 'hive-entity-does-not-matter');
    const row = db.prepare('SELECT * FROM queen_records WHERE hiveId = ?').get('hive-entity-does-not-matter') as any;
    expect(row.queenColor).toBe('blue');
  });
});
