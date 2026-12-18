// Migration 013 regression: rebuilding feeding_events / queen_records to drop
// unsatisfiable FKs must preserve existing rows and produce FK-free tables.
// The general suite runs every migration on a fresh DB, which never sees the
// old FK-laden shape — this test builds that shape by hand and upgrades it.

import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3';
import { up } from '../migrations/013_drop_unsatisfiable_fks.js';

function buildLegacyDb(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE hives (
      id TEXT PRIMARY KEY,
      entity_id TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      superseded_by TEXT,
      superseded_at TEXT,
      apiaryId TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      healthStatus TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
    CREATE UNIQUE INDEX idx_hives_current_unique ON hives (entity_id) WHERE superseded_by IS NULL;

    CREATE TABLE feeding_events (
      id TEXT PRIMARY KEY,
      hiveId TEXT NOT NULL,
      date TEXT NOT NULL,
      feedType TEXT NOT NULL,
      amount REAL NOT NULL,
      feederType TEXT NOT NULL DEFAULT 'apimaye-inner-cover',
      note TEXT DEFAULT '',
      refillState TEXT DEFAULT NULL,
      remainingAmount REAL DEFAULT NULL,
      daysSinceFill INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (hiveId) REFERENCES hives(entity_id) ON DELETE CASCADE
    );

    CREATE TABLE queen_records (
      id TEXT PRIMARY KEY,
      hiveId TEXT NOT NULL,
      date TEXT NOT NULL,
      queenColor TEXT NOT NULL,
      queenYear INTEGER NOT NULL,
      imageUrls TEXT DEFAULT '[]',
      notes TEXT DEFAULT '',
      source TEXT NOT NULL DEFAULT 'marked',
      FOREIGN KEY (hiveId) REFERENCES hives(id) ON DELETE CASCADE
    );
  `);
  return db;
}

describe('migration 013 (drop unsatisfiable FKs)', () => {
  it('preserves rows and removes the FK constraints', () => {
    const db = buildLegacyDb();
    // Insert with FKs disabled — the old FK would have rejected these anyway
    // (that was the bug), but the point of the migration is that the data
    // already sitting in a legacy DB survives the rebuild.
    db.pragma('foreign_keys = OFF');
    db.prepare(`INSERT INTO feeding_events (id, hiveId, date, feedType, amount) VALUES ('f1', 'hive-x', '2026-12-01', 'syrup-1:1', 500)`).run();
    db.prepare(`INSERT INTO queen_records (id, hiveId, date, queenColor, queenYear) VALUES ('q1', 'hive-x', '2026-12-01', 'blue', 2026)`).run();
    db.pragma('foreign_keys = ON');

    up(db);

    expect(db.prepare('SELECT COUNT(*) n FROM feeding_events WHERE id = ?').get('f1')).toEqual({ n: 1 });
    expect(db.prepare('SELECT COUNT(*) n FROM queen_records WHERE id = ?').get('q1')).toEqual({ n: 1 });

    // No foreign keys left on either table
    expect(db.prepare('PRAGMA foreign_key_list(feeding_events)').all()).toHaveLength(0);
    expect(db.prepare('PRAGMA foreign_key_list(queen_records)').all()).toHaveLength(0);

    // And inserts now succeed with FK enforcement on — the original failure mode
    db.prepare(`INSERT INTO feeding_events (id, hiveId, date, feedType, amount) VALUES ('f2', 'hive-x', '2026-12-02', 'syrup-2:1', 100)`).run();
    db.prepare(`INSERT INTO queen_records (id, hiveId, date, queenColor, queenYear) VALUES ('q2', 'hive-x', '2026-12-02', 'green', 2026)`).run();
  });

  it('creates queen_records from scratch when it does not exist', () => {
    const db = new Database(':memory:');
    db.exec(`CREATE TABLE feeding_events (
      id TEXT PRIMARY KEY, hiveId TEXT NOT NULL, date TEXT NOT NULL, feedType TEXT NOT NULL,
      amount REAL NOT NULL, feederType TEXT NOT NULL DEFAULT 'apimaye-inner-cover', note TEXT DEFAULT '',
      refillState TEXT DEFAULT NULL, remainingAmount REAL DEFAULT NULL, daysSinceFill INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    up(db);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='queen_records'").get()).toBeTruthy();
    expect(db.prepare('PRAGMA foreign_key_list(queen_records)').all()).toHaveLength(0);
  });
});
