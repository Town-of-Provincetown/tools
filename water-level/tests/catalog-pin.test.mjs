import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DAY_MS,
  FALLBACK_CATALOG_PIN,
  buildCoopsPredictionsUrl,
  getLayoutConfig,
  loadCatalogPin,
  parseCoopsPredictions,
  parseNwpsStageflow,
} from '../catalog.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pinPath = path.resolve(__dirname, '../catalog-pin.json');
const indexPath = path.resolve(__dirname, '../index.html');

test('catalog-pin.json pins v1.0.0 and 2026-12-14.1 for all 4 water records', () => {
  const pin = JSON.parse(fs.readFileSync(pinPath, 'utf8'));
  assert.equal(pin.schema_version, 1);
  assert.equal(pin.consumer, 'water');
  assert.equal(pin.release_version, 'v1.0.0');
  assert.equal(pin.canonical_edition, '2026-12-14.1');
  assert.deepEqual(
    pin.reads.map(r => r.id),
    ['water.observed', 'water.forecast', 'water.astronomical', 'water.station-pvhm3']
  );
  for (const r of pin.reads) {
    assert.equal(r.edition, '2026-12-14.1');
  }
  assert.equal(pin.station.nwps_lid, 'PVHM3');
  assert.equal(pin.station.coops_station_id, '8446121');
  assert.equal(pin.station.datum, 'MLLW');
  assert.equal(pin.time.source_basis, 'UTC');
  assert.equal(pin.time.display_timezone, 'America/New_York');
  assert.deepEqual(pin, FALLBACK_CATALOG_PIN);
});

test('before/after parity: URL construction and NWPS + CO-OPS parsing', () => {
  const now = Date.UTC(2026, 11, 14, 18, 0, 0);
  const tEnd = now + FALLBACK_CATALOG_PIN.services.astronomical_horizon_days * DAY_MS;
  const url = buildCoopsPredictionsUrl(FALLBACK_CATALOG_PIN, now, tEnd);
  assert.ok(url.startsWith('https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?'));
  assert.ok(url.includes('station=8446121'));
  assert.ok(url.includes('datum=MLLW'));
  assert.ok(url.includes('time_zone=gmt'));
  assert.ok(url.includes('begin_date=20261214'));
  assert.ok(url.includes('end_date=20261225'));

  const gauge = {
    flood: {
      categories: {
        action: { stage: 11.5 },
        minor: { stage: 13.0 },
        moderate: { stage: 14.0 },
        major: { stage: 15.0 },
      },
    },
  };
  const stageflow = {
    observed: {
      data: [
        { validTime: '2026-12-14T17:54:00Z', primary: 8.42, secondary: -999 },
        { validTime: '2026-12-14T18:00:00Z', primary: -999, secondary: -999 },
      ],
    },
    forecast: {
      issuedTime: '2026-12-14T15:00:00Z',
      data: [
        { validTime: '2026-12-14T19:00:00Z', primary: 9.1, secondary: -999 },
      ],
    },
  };
  const parsed = parseNwpsStageflow(gauge, stageflow, FALLBACK_CATALOG_PIN, now);
  assert.deepEqual(parsed.obs, [[Date.UTC(2026, 11, 14, 17, 54, 0), 8.42]]);
  assert.deepEqual(parsed.fc, [[Date.UTC(2026, 11, 14, 19, 0, 0), 9.1]]);
  assert.deepEqual(parsed.cats, { action: 11.5, minor: 13, moderate: 14, major: 15 });
  assert.equal(parsed.obsStale, false);
  assert.equal(parsed.fcStale, false);

  const preds = parseCoopsPredictions(
    {
      predictions: [
        { t: '2026-12-14 17:54', v: '7.0' },
        { t: '2026-12-14 18:06', v: '7.5' },
        { t: '2026-12-14 18:12', v: 'bad' },
      ],
    },
    now,
    tEnd
  );
  assert.deepEqual(preds, [[Date.UTC(2026, 11, 14, 18, 6, 0), 7.5]]);
});

test('stale and missing NOAA response handling', () => {
  const now = Date.UTC(2026, 11, 14, 22, 0, 0);
  const stageflow = {
    observed: {
      data: [{ validTime: '2026-12-14T21:00:00Z', primary: 5.0 }],
    },
    forecast: {
      issuedTime: '2026-12-14T14:00:00Z',
      data: [],
    },
  };
  const parsed = parseNwpsStageflow({}, stageflow, FALLBACK_CATALOG_PIN, now);
  assert.equal(parsed.obsStale, true);
  assert.equal(parsed.fcStale, true);
  assert.deepEqual(parsed.fc, []);

  const empty = parseNwpsStageflow(null, null, FALLBACK_CATALOG_PIN, now);
  assert.deepEqual(empty.obs, []);
  assert.equal(empty.obsStale, true);
});

test('embedded narrow view config preserves <520px layout', () => {
  assert.deepEqual(getLayoutConfig(380), {
    narrow: true,
    marginRight: 8,
    showRightCategoryLabels: false,
  });
  assert.deepEqual(getLayoutConfig(800), {
    narrow: false,
    marginRight: 74,
    showRightCategoryLabels: true,
  });
});

test('catalog-pin.json failure falls back safely and index.html wires catalog.mjs', async () => {
  const fallback = await loadCatalogPin(async () => {
    throw new Error('offline');
  });
  assert.equal(fallback.source, 'inline-fallback');
  assert.equal(fallback.pin.release_version, 'v1.0.0');

  const loaded = await loadCatalogPin(async () => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(pinPath, 'utf8')),
  }));
  assert.equal(loaded.source, 'catalog-pin.json');
  assert.equal(loaded.pin.canonical_edition, '2026-12-14.1');

  const html = fs.readFileSync(indexPath, 'utf8');
  assert.ok(html.includes("from './catalog.mjs'"));
  assert.ok(!html.includes("const API='https://api.water.noaa.gov"));
});
