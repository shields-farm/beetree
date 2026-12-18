// Migration 013 — drop two foreign keys that can never be satisfied.
//
// feeding_events.hiveId -> hives(entity_id): after migration 008, hives(entity_id)
// is only a PARTIAL unique index (WHERE superseded_by IS NULL), and SQLite does not
// accept a partial index as a foreign-key parent key. Every insert therefore failed
// with "foreign key mismatch" on a fresh database.
//
// queen_records.hiveId -> hives(id): the column stores the hive's stable entity_id
// (see routes passing hiveId=entity_id and SEED data), not the per-version row id,
// so the FK never matched either.
//
// Neither table had working enforcement. Dropping the constraint keeps current
// behavior; existence of the hive is validated in the routes/services instead.

import type Database from 'better-sqlite3';

const FEEDING_COLS = `id, hiveId, date, feedType, amount, feederType, note,
  refillState, remainingAmount, daysSinceFill, created_at`;

const QUEEN_COLS = `id, hiveId, date, queenColor, queenYear, imageUrls, notes, source`;

function tableExists(db: Database.Database, name: string): boolean {
  const row = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(name);
  return row !== undefined;
}

export function up(db: Database.Database) {
  // Note: no foreign_keys pragma flipping — nothing references these tables, and the
  // migration runner wraps us in a transaction where the pragma would be a no-op anyway.

  // feeding_events
  if (tableExists(db, 'feeding_events')) {
    db.exec(`
      CREATE TABLE feeding_events_new (
        id              TEXT PRIMARY KEY,
        hiveId          TEXT NOT NULL,
        date            TEXT NOT NULL,
        feedType        TEXT NOT NULL,
        amount          REAL NOT NULL,
        feederType      TEXT NOT NULL DEFAULT 'apimaye-inner-cover',
        note            TEXT DEFAULT '',
        refillState     TEXT DEFAULT NULL,
        remainingAmount REAL DEFAULT NULL,
        daysSinceFill   INTEGER DEFAULT NULL,
        created_at      TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO feeding_events_new (${FEEDING_COLS}) SELECT ${FEEDING_COLS} FROM feeding_events;
      DROP TABLE feeding_events;
      ALTER TABLE feeding_events_new RENAME TO feeding_events;
      CREATE INDEX IF NOT EXISTS idx_feeding_hive ON feeding_events(hiveId);
      CREATE INDEX IF NOT EXISTS idx_feeding_date ON feeding_events(date);
    `);
  }

  // queen_records (may not exist yet on fresh installs — create it directly)
  if (tableExists(db, 'queen_records')) {
    db.exec(`
      CREATE TABLE queen_records_new (
        id          TEXT PRIMARY KEY,
        hiveId      TEXT NOT NULL,
        date        TEXT NOT NULL,
        queenColor  TEXT NOT NULL,
        queenYear   INTEGER NOT NULL,
        imageUrls   TEXT DEFAULT '[]',
        notes       TEXT DEFAULT '',
        source      TEXT NOT NULL DEFAULT 'marked'
      );
      INSERT INTO queen_records_new (${QUEEN_COLS}) SELECT ${QUEEN_COLS} FROM queen_records;
      DROP TABLE queen_records;
      ALTER TABLE queen_records_new RENAME TO queen_records;
    `);
  } else {
    db.exec(`
      CREATE TABLE IF NOT EXISTS queen_records (
        id          TEXT PRIMARY KEY,
        hiveId      TEXT NOT NULL,
        date        TEXT NOT NULL,
        queenColor  TEXT NOT NULL,
        queenYear   INTEGER NOT NULL,
        imageUrls   TEXT DEFAULT '[]',
        notes       TEXT DEFAULT '',
        source      TEXT NOT NULL DEFAULT 'marked'
      );
    `);
  }
}

