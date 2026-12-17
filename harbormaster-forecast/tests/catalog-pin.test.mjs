import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  FALLBACK_CATALOG_PIN,
  evalTideSurge,
  evalWind,
  loadCatalogPin,
} from '../catalog.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pinPath = path.join(rootDir, 'catalog-pin.json');
const indexPath = path.join(rootDir, 'index.html');

test('catalog-pin.json pins v1.0.0 and 2026-12-14.1 for all 6 wind records + verified 5.462 ft datum + flood_grids', () => {
  const pin = JSON.parse(fs.readFileSync(pinPath, 'utf8'));
  assert.equal(pin.schema_version, 1);
  assert.equal(pin.consumer, 'wind');
  assert.equal(pin.release_version, 'v1.0.0');
  assert.equal(pin.canonical_edition, '2026-12-14.1');
  assert.equal(pin.synthetic, true);
  assert.equal(pin.simulation.synthetic, true);
  assert.equal(pin.simulation.live_weather_active, false);
  assert.equal(pin.spatial.local_datum_offset_ft, 5.462);
  assert.equal(pin.spatial.datum_station, 'NOAA NWPS PVHM3 / CO-OPS 8446121');
  assert.equal(pin.spatial.datum_epoch, '1983-2001');
  assert.deepEqual(
    pin.reads.map((r) => r.id),
    [
      'property.buildings',
      'infrastructure.roads',
      'flood.reach',
      'demo.wind-field',
      'demo.tide-surge',
      'demo.extra-water',
    ],
  );
  for (const r of pin.reads) {
    assert.equal(r.edition, '2026-12-14.1');
  }
  assert.ok(pin.flood_grids && typeof pin.flood_grids === 'object');
  for (const [id, rel] of [
    ['flood.reach-core', 'maps/flood/reach_core.bin'],
    ['flood.reach-town', 'maps/flood/reach_town.bin'],
    ['flood.dem-core', 'maps/flood/dem_core.bin'],
    ['flood.dem-town', 'maps/flood/dem_town.bin'],
  ]) {
    const entry = pin.flood_grids[id];
    assert.equal(entry.edition, '2026-12-16.8');
    const bytes = fs.readFileSync(path.join(rootDir, rel));
    assert.equal(bytes.length, 393216);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), entry.sha256);
  }
  assert.deepEqual(pin, FALLBACK_CATALOG_PIN);
});

test('before/after parity: synthetic wind(t, m, p) and sample(t) curves', () => {
  const p = { x: 1000, z: -500 };
  const w = evalWind(10.75, 'ECMWF', p, FALLBACK_CATALOG_PIN.simulation.models);
  assert.equal(typeof w.speed, 'number');
  assert.equal(typeof w.deg, 'number');
  assert.ok(w.speed >= 1);

  const sLow = evalTideSurge(4.5);
  const sHigh = evalTideSurge(10.75);
  assert.ok(sLow.height < 1.0);
  assert.ok(Math.abs(sHigh.height - 10.0) < 1e-6);
  assert.ok(Math.abs(sHigh.total - (sHigh.height + sHigh.surge)) < 1e-9);
});

test('offline fallback, synthetic label, and embedded local-data.js removal verified', async () => {
  const fallback = await loadCatalogPin(async () => {
    throw new Error('offline');
  });
  assert.equal(fallback.source, 'inline-fallback');
  assert.equal(fallback.pin.synthetic, true);

  const html = fs.readFileSync(indexPath, 'utf8');
  const app = fs.readFileSync(path.join(rootDir, 'app.js'), 'utf8');
  assert.equal(fs.existsSync(path.join(rootDir, 'local-data.js')), false);
  assert.equal(app.includes('local-data.js'), false);
  assert.ok(app.includes("from './catalog.mjs'"));
  assert.ok(app.includes("from './maps/flood.mjs'"));
  assert.ok(html.includes('Simulated weather &amp; water levels'));
  assert.ok(!html.includes('api.water.noaa.gov'));
});
