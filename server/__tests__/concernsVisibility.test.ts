// Regression: concerns were written with inspectionId = the inspection's
// entity_id, but treatment/swarm/scheduler/outlier used to query by the
// inspection's per-version row id — so every consumer silently saw zero
// concerns. These tests pin the entity_id join across all four consumers.

import { describe, it, expect, beforeAll } from 'vitest';
import { db, genId } from '../db.js';
import { getTreatmentRecommendation } from '../treatment.js';
import { calculateSwarmRisk } from '../swarm.js';
import { getHiveSchedule } from '../scheduler.js';
import { getOutlierReport } from '../outlier.js';

const APIARY = 'test-apiary-concerns';
const HIVE = 'test-hive-concerns';
const INSP_EID = 'test-insp-concerns-1';

function seed() {
  db.prepare(
    `INSERT INTO apiaries (id, entity_id, version, superseded_by, superseded_at, name, location_lat, location_lng, address, notes)
     VALUES (?, ?, 1, NULL, NULL, 'Test Yard', 33.9, -83.4, 'addr', '')`,
  ).run(genId('apiary'), APIARY);

  db.prepare(
    `INSERT INTO hives (id, entity_id, version, superseded_by, superseded_at,
       apiaryId, name, type, healthStatus, sensorIds, createdAt)
     VALUES (?, ?, 1, NULL, NULL, ?, 'Test Hive', 'langstroth-10', 'good', '[]', ?)`,
  ).run(genId('hive'), HIVE, APIARY, new Date().toISOString());

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO inspections (id, entity_id, version, superseded_by, superseded_at, hiveId, date,
       queenPresent, queenCells, queenLayingPattern, eggsPresent, larvaePresent, cappedBrood,
       temperament, honeyStores, pollenStores, populationSize, hiveWeight, healthStatus,
       healthAutoCalculated, colonyDead, notes, photoUrls)
     VALUES (?, ?, 1, NULL, NULL, ?, ?, 1, 1, 'solid', 1, 1, 'yes', 'normal', 'medium', 'medium', 'strong', 60, 'fair', 1, 0, '', '[]')`,
  ).run(genId('insp'), INSP_EID, HIVE, now);

  const insConcern = db.prepare(
    `INSERT INTO concerns (id, entity_id, version, superseded_by, superseded_at, inspectionId, type, count, note)
     VALUES (?, ?, 1, NULL, NULL, ?, ?, ?, ?)`,
  );
  insConcern.run(genId('c'), genId('c'), INSP_EID, 'varroa mites', 12, 'sticky boards loaded');
  insConcern.run(genId('c'), genId('c'), INSP_EID, 'queen cell', 4, 'sealed cells on frame 3');
}

beforeAll(seed);

describe('concerns are visible to every consumer (entity_id join)', () => {
  it('treatment recommends varroa treatment and warns on high count', () => {
    const rec = getTreatmentRecommendation(HIVE);
    expect(rec.treatments.length).toBeGreaterThan(0);
    expect(rec.warnings.some((w) => w.toLowerCase().includes('varroa'))).toBe(true);
  });

  it('swarm risk sees the queen-cell concern count', async () => {
    const risk = await calculateSwarmRisk(HIVE);
    const cellFactor = risk.factors.find((f) => /queen cell/i.test(f.factor));
    expect(cellFactor).toBeDefined();
    expect(cellFactor!.detail).toMatch(/Multiple queen cells/);
  });

  it('scheduler records active concerns in the reason', async () => {
    const rec = await getHiveSchedule(HIVE);
    expect(rec.reason).toMatch(/Active concerns/i);
  });

  it('outlier report counts the concerns toward the apiary average', () => {
    const report = getOutlierReport(APIARY);
    expect(report).not.toBeNull();
    expect(report!.apiaryAverage.concerns).toBeGreaterThan(0);
  });
});

describe('scheduler swarm risk uses the hive entity_id', () => {
  // Regression: buildRecommendation called calculateSwarmRisk(hive.id) with the
  // per-version row id, so the swarm-risk query matched no inspections and every
  // hive reported the no-history score. The schedule's swarm score must equal
  // the score computed directly from the hive's entity_id.
  it('reports the same swarm score as a direct entity_id calculation', async () => {
    const rec = await getHiveSchedule(HIVE);
    const direct = await calculateSwarmRisk(HIVE);
    const factor = rec.factors.find((f) => /swarm risk/i.test(f.factor));
    expect(factor).toBeDefined();
    expect(factor!.detail).toContain(String(direct.riskScore));
    expect(factor!.detail).not.toMatch(/unable to calculate/i);
  });
});
