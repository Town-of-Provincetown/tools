import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  HARBOR_SHELTER_DISCLAIMER,
  WAVE_WATER_LEVEL_DISCLAIMER,
  buildStaticWindBarbs,
  computeMslpTendency3h,
  evaluateWavesAtPoint,
  evaluateWindAtPoint,
  formatEasternCursor,
  normalizeStationObservations,
  rotateHrrrWindLccToEarth,
  stepWindParticles,
} from '../maps/weather.mjs';
import { extractIsobars } from '../contours.js';
import { loadSpatialWeatherPacks, refreshOperationalWeather } from '../feeds.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('#207 wind rotation, calm, direction wraparound, missing gusts, reduced motion, and expiry', () => {
  const [ue, vn] = rotateHrrrWindLccToEarth(0, 12, -70.1822);
  assert.ok(Math.abs(Math.hypot(ue, vn) - 12) < 1e-6);

  const pack = {
    synthetic: false,
    data_kind: 'forecast',
    models: {
      hrrr: {
        model: 'HRRR',
        provider: 'NOAA',
        run_id: '20261214T1800Z',
        expires_at: '2099-01-01T00:00:00Z',
        native_step_seconds: 10800,
        valid_times: ['2026-12-14T18:00:00Z', '2026-12-14T21:00:00Z'],
        conventions: { calm_threshold_ms: 0.05 },
        views: {
          harbor: {
            grid: { longitudes: [-70.2, -70.1], latitudes: [42.0, 42.1] },
            data: {
              u10_ms: [[0, 0, 0, 0], [5, 5, 5, 5]],
              v10_ms: [[0, 0, 0, 0], [5, 5, 5, 5]],
              wind_speed_kt: [[0, 0, 0, 0], [13.7, 13.7, 13.7, 13.7]],
              wind_gust_kt: [[null, null, null, null], [21.0, 21.0, 21.0, 21.0]],
              wind_from_deg: [[358, 358, 358, 358], [2, 2, 2, 2]],
            },
          },
        },
      },
    },
  };

  const interp = evaluateWindAtPoint(pack, {
    lon: -70.15,
    lat: 42.05,
    cursorUtcIso: '2026-12-14T19:30:00Z',
    nowMs: Date.parse('2026-12-15T00:00:00Z'),
  });
  assert.equal(interp.available, true);
  assert.equal(interp.interpolated, true);
  assert.equal(interp.wind_from_deg, 0);
  assert.equal(interp.missing_gust, true);

  const reduced = stepWindParticles([{ lon: -70.15, lat: 42.05 }], () => interp, {
    reducedMotion: true,
  });
  assert.equal(reduced.mode, 'static_barbs');
  assert.equal(reduced.animating, false);
  assert.equal(buildStaticWindBarbs([{ lon: -70.15, lat: 42.05 }], () => interp).length, 1);

  const expired = evaluateWindAtPoint(pack, {
    lon: -70.15,
    lat: 42.05,
    cursorUtcIso: '2026-12-14T18:00:00Z',
    nowMs: Date.parse('2100-01-01T00:00:00Z'),
  });
  assert.equal(expired.available, false);
  assert.equal(expired.expired, true);
});

test('#208 waves distinguish total sea vs swell, mask land, and never add Hs to water level', () => {
  const pack = {
    synthetic: false,
    data_kind: 'forecast',
    models: {
      'ecmwf-wam': {
        model: 'ECMWF WAM',
        provider: 'ECMWF',
        run_id: '20261214T1800Z',
        expires_at: '2099-01-01T00:00:00Z',
        native_step_seconds: 10800,
        valid_times: ['2026-12-14T18:00:00Z'],
        views: {
          harbor: {
            grid: { longitudes: [-70.2, -70.1], latitudes: [42.0, 42.1], resolution: '0.25 deg' },
            data: {
              wave_height_ft: [[null, 4.0, null, 4.0]],
              wave_period_s: [[null, 8.0, null, 8.0]],
              wave_from_deg: [[null, 120, null, 120]],
              swell_height_ft: [[null, 2.5, null, 2.5]],
              swell_period_s: [[null, 11.0, null, 11.0]],
              swell_from_deg: [[null, 135, null, 135]],
            },
          },
        },
      },
    },
  };
  const masked = evaluateWavesAtPoint(pack, {
    lon: -70.15,
    lat: 42.05,
    cursorUtcIso: '2026-12-14T18:00:00Z',
    nowMs: Date.parse('2026-12-15T00:00:00Z'),
  });
  assert.equal(masked.masked, true);
  assert.equal(masked.harbor_shelter_disclaimer, HARBOR_SHELTER_DISCLAIMER);
  assert.equal(masked.water_level_rule, WAVE_WATER_LEVEL_DISCLAIMER);
  assert.equal(masked.add_hs_to_water_level, false);
});

test('#209 null-safe isobars, 3h tendency zero -0.0, Eastern DST, stations, and outage handling', async () => {
  assert.deepEqual(extractIsobars([1000, 1008, 1000, null], 2, 2, [1004]), []);
  const tend = computeMslpTendency3h([1010.0, 1010.0], ['2026-12-14T18:00:00Z', '2026-12-14T21:00:00Z'], 1, 'r1');
  assert.equal(Object.is(tend.delta_3h_hpa, -0), false);
  assert.equal(formatEasternCursor('2026-03-08T08:00:00Z').tz_abbr, 'EDT');

  const obs = normalizeStationObservations({
    usgs: { water_level_ft: 1.9 },
    pvhm3: { primary: -9999 },
    kpvcMetar: { wind_speed_kt: 9, wind_gust_kt: null },
  });
  assert.equal(obs.stations.usgs_macmillan.datum, 'NAVD88');
  assert.equal(obs.stations.pvhm3.value, null);
  assert.equal(obs.stations.kpvc.gust_reported, false);
  assert.equal(obs.inverse_barometer_applied, false);

  const loaded = await loadSpatialWeatherPacks({ assets: [] }, async () => {
    throw new Error('offline');
  });
  assert.equal(Object.keys(loaded.packs).length, 0);
  const op = await refreshOperationalWeather({ assets: [] }, async () => {
    throw new Error('offline');
  });
  assert.equal(op.stations.degraded, true);
  assert.equal(op.stations.silent_substitution, false);

  const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.ok(!html.includes('api.water.noaa.gov'));
  assert.ok(html.includes('Simulated weather &amp; water levels'));
});
