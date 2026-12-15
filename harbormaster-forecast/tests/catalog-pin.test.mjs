import test from 'node:test';
import assert from 'node:assert/strict';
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
const pinPath = path.resolve(__dirname, '../catalog-pin.json');
const indexPath = path.resolve(__dirname, '../index.html');

test('catalog-pin.json pins v1.0.0 and 2026-12-14.1 for all 6 wind records', () => {
  const pin = JSON.parse(fs.readFileSync(pinPath, 'utf8'));
  assert.equal(pin.schema_version, 1);
  assert.equal(pin.consumer, 'wind');
  assert.equal(pin.release_version, 'v1.0.0');
  assert.equal(pin.canonical_edition, '2026-12-14.1');
  assert.equal(pin.synthetic, true);
  assert.equal(pin.simulation.synthetic, true);
  assert.equal(pin.simulation.live_weather_active, false);
  assert.deepEqual(
    pin.reads.map(r => r.id),
    [
      'property.buildings',
      'infrastructure.roads',
      'flood.reach',
      'demo.wind-field',
      'demo.tide-surge',
      'demo.extra-water',
    ]
  );
  for (const r of pin.reads) {
    assert.equal(r.edition, '2026-12-14.1');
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

test('offline fallback, synthetic label, and embedded snapshot preserved', async () => {
  const fallback = await loadCatalogPin(async () => {
    throw new Error('offline');
  });
  assert.equal(fallback.source, 'inline-fallback');
  assert.equal(fallback.pin.synthetic, true);

  const html = fs.readFileSync(indexPath, 'utf8');
  const app = fs.readFileSync(path.resolve(__dirname, '../app.js'), 'utf8');
  const geography = fs.readFileSync(path.resolve(__dirname, '../local-data.js'), 'utf8');
  assert.ok(app.includes("from './catalog.mjs'"));
  assert.ok(html.includes('Simulated weather &amp; water levels'));
  assert.ok(geography.includes("PAYLOAD_B64 = 'H4sI"));
  assert.ok(!html.includes('api.water.noaa.gov'));
});
