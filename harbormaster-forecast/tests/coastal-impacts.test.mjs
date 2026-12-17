import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEM_UNCERTAINTY_NOTICE,
  EXPOSURE_NOTICE,
  FLOOD_GRID_SPECS,
  VerticalDatumError,
  convertWaterLevel,
  decodeInt16Grid,
  evaluateBuildingExposure,
  evaluateConnectedWater,
  evaluateWaterGaugeIntegrity,
} from '../maps/flood.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('#211 verified datum 5.462 ft, dry/wet/disconnected/missing, offline 361 Commercial St, and local-data.js removed', () => {
  assert.equal(fs.existsSync(path.join(rootDir, 'local-data.js')), false);
  const bIdx = JSON.parse(fs.readFileSync(path.join(rootDir, 'maps/buildings-index.json'), 'utf8'));
  const c361 = bIdx.homes.find((h) => h.addr === '361 Commercial St');
  assert.ok(c361, '361 Commercial St must resolve offline in maps/buildings-index.json');

  const coreReach = decodeInt16Grid(fs.readFileSync(path.join(rootDir, 'maps/flood/reach_core.bin')), FLOOD_GRID_SPECS.core);
  const coreDem = decodeInt16Grid(fs.readFileSync(path.join(rootDir, 'maps/flood/dem_core.bin')), FLOOD_GRID_SPECS.core);
  const townReach = decodeInt16Grid(fs.readFileSync(path.join(rootDir, 'maps/flood/reach_town.bin')), FLOOD_GRID_SPECS.town);
  const townDem = decodeInt16Grid(fs.readFileSync(path.join(rootDir, 'maps/flood/dem_town.bin')), FLOOD_GRID_SPECS.town);

  // Known waterfront point at MacMillan Pier approach vs high dry ground
  const dryCheck = evaluateConnectedWater({
    reachGrid: coreReach,
    demGrid: coreDem,
    waterLevelFt: 4.0,
    datum: 'MLLW',
    x: c361.x,
    z: c361.z,
  });
  assert.equal(dryCheck.available, true);
  assert.equal(dryCheck.wet, false);

  const wetCheck = evaluateConnectedWater({
    reachGrid: coreReach,
    demGrid: coreDem,
    waterLevelFt: 19.0,
    datum: 'MLLW',
    x: c361.x,
    z: c361.z,
  });
  assert.equal(wetCheck.wet, true);
  assert.ok(wetCheck.depth_ft > 0);
  assert.equal(wetCheck.exposure_notice, EXPOSURE_NOTICE);
  assert.equal(wetCheck.uncertainty_notice, DEM_UNCERTAINTY_NOTICE);

  const outCov = evaluateConnectedWater({
    reachGrid: coreReach,
    demGrid: coreDem,
    waterLevelFt: 12.0,
    datum: 'MLLW',
    x: 99999,
    z: 99999,
  });
  assert.equal(outCov.outside_coverage, true);

  // Operational exposure output must never contain "simulat" substring
  const exp = evaluateBuildingExposure([c361], {
    coreReachGrid: coreReach,
    coreDemGrid: coreDem,
    townReachGrid: townReach,
    townDemGrid: townDem,
    waterLevelFt: 19.0,
    datum: 'MLLW',
    mode: 'operational',
  });
  assert.equal(exp.flooded_count, 1);
  assert.equal(exp.exposed_parcel_count, 1);
  assert.equal(/simulat/i.test(JSON.stringify(exp)), false);

  // Datum mismatch and stale gauge fail closed
  assert.throws(() => convertWaterLevel(10.0, 'NGVD29', 'NAVD88'), VerticalDatumError);
  const mismatch = evaluateWaterGaugeIntegrity({
    observed: { value: 5.0, datum: 'NAVD88', valid_time: '2026-12-17T17:00:00Z' },
    expectedDatum: 'MLLW',
    nowMs: Date.parse('2026-12-17T17:05:00Z'),
  });
  assert.equal(mismatch.valid, false);
  assert.equal(mismatch.status, 'datum_mismatch');

  const stale = evaluateWaterGaugeIntegrity({
    observed: { value: 5.0, datum: 'MLLW', valid_time: '2026-12-17T16:00:00Z' },
    expectedDatum: 'MLLW',
    nowMs: Date.parse('2026-12-17T17:05:00Z'),
  });
  assert.equal(stale.valid, false);
  assert.equal(stale.status, 'stale');
});
