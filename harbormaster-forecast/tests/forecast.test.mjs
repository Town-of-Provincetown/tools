import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FALLBACK_CATALOG_PIN } from '../catalog.mjs';
import {
  COS0,
  LAT0,
  LON0,
  R_FT,
  formatLatLon,
  formatScaleBar,
  getPresetView,
  isInLocalDemCoverage,
  latLonToWorld,
  worldToLatLon,
} from '../geo.js';
import {
  LAND_MASK_METADATA,
  LAND_POLYGONS,
  isCatalogLand,
} from '../maps/land-mask.mjs';
import {
  DEFAULT_STYLE_ID,
  STYLE_IDS,
  buildStyle,
  decodeViewState,
  encodeViewState,
  epsg2249ToTownWorld,
  epsg2249ToWgs84,
  loadManifest,
  townWorldToEpsg2249,
  wgs84ToEpsg2249,
} from '../maps/index.mjs';
import { extractIsobars } from '../contours.js';
import {
  WAVE_COVERAGE_BOUNDS,
  createSimulatedProvider,
  formatPressureDelta,
  mbToInHg,
} from '../provider.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('geo.js: latLonToWorld and worldToLatLon round-trip within 0.001 deg', () => {
  const pts = [
    [LAT0, LON0],
    [41.88, -70.30], // Cape Cod Bay
    [42.36, -71.06], // Boston
    [40.71, -74.01], // New York
    [44.65, -63.58], // Halifax
  ];
  for (const [lat, lon] of pts) {
    const w = latLonToWorld(lat, lon);
    const back = worldToLatLon(w.x, w.z);
    assert.ok(Math.abs(back.lat - lat) < 0.001, `lat mismatch for ${lat}: ${back.lat}`);
    assert.ok(Math.abs(back.lon - lon) < 0.001, `lon mismatch for ${lon}: ${back.lon}`);
  }
});

test('geo.js: isInLocalDemCoverage and formatScaleBar', () => {
  assert.equal(isInLocalDemCoverage(0, 0), true);
  assert.equal(isInLocalDemCoverage(-19999, 9999), true);
  assert.equal(isInLocalDemCoverage(12000, 0), false);
  assert.equal(isInLocalDemCoverage(-20001, 0), false);

  const localBar = formatScaleBar(0.5);
  assert.ok(localBar.label.endsWith('ft'));

  const regView = getPresetView('north-atlantic', 900, 450);
  const regBar = formatScaleBar(regView.scale);
  assert.ok(regBar.label.endsWith('nm'));
});

test('maps/land-mask.mjs: catalog-derived polygons are simple CCW rings and classify Cape Cod accurately', () => {
  assert.equal(LAND_MASK_METADATA.sourceAsset, 'basemap.global');
  assert.equal(LAND_MASK_METADATA.manifestEdition, '2026-12-16.5');
  assert.equal(LAND_POLYGONS.length, LAND_MASK_METADATA.polygonCount);
  assert.ok(LAND_POLYGONS.length >= 20, 'Expected full catalog North Atlantic polygon set');

  const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const onSeg = (ax, ay, bx, by, px, py) =>
    Math.min(ax, bx) <= px + 1e-12 &&
    px <= Math.max(ax, bx) + 1e-12 &&
    Math.min(ay, by) <= py + 1e-12 &&
    py <= Math.max(ay, by) + 1e-12;
  const intersects = (a, b, c, d) => {
    const o1 = orient(a[0], a[1], b[0], b[1], c[0], c[1]);
    const o2 = orient(a[0], a[1], b[0], b[1], d[0], d[1]);
    const o3 = orient(c[0], c[1], d[0], d[1], a[0], a[1]);
    const o4 = orient(c[0], c[1], d[0], d[1], b[0], b[1]);
    if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
    if (Math.abs(o1) < 1e-12 && onSeg(a[0], a[1], b[0], b[1], c[0], c[1])) return true;
    if (Math.abs(o2) < 1e-12 && onSeg(a[0], a[1], b[0], b[1], d[0], d[1])) return true;
    if (Math.abs(o3) < 1e-12 && onSeg(c[0], c[1], d[0], d[1], a[0], a[1])) return true;
    if (Math.abs(o4) < 1e-12 && onSeg(c[0], c[1], d[0], d[1], b[0], b[1])) return true;
    return false;
  };

  for (const poly of LAND_POLYGONS) {
    const r = poly.ring;
    const n = r.length - 1;
    let signedArea = 0;
    for (let i = 0; i < n; i++) {
      signedArea += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1];
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        assert.equal(
          intersects(r[i], r[i + 1], r[j], r[j + 1]),
          false,
          `${poly.id} self-intersects between edges ${i} and ${j}`,
        );
      }
    }
    assert.ok(signedArea > 0, `${poly.id} must have positive CCW area`);
  }

  assert.equal(isCatalogLand(41.90, -70.30), false, 'Cape Cod Bay should be water');
  assert.equal(isCatalogLand(42.04, -70.18), false, 'Provincetown Harbor should be water');
  assert.equal(isCatalogLand(42.0485, -70.1844), false, 'MacMillan Pier end should be water');
  assert.equal(isCatalogLand(41.60, -70.75), false, 'Buzzards Bay should be water');
  assert.equal(isCatalogLand(41.50, -70.25), false, 'Nantucket Sound should be water');
  assert.equal(isCatalogLand(41.50, -68.50), false, 'Open Atlantic should be water');

  assert.equal(isCatalogLand(42.0525, -70.1840), true, '361 Commercial St should be land');
  assert.equal(isCatalogLand(42.20, -71.20), true, 'Mainland MA should be land');
  assert.equal(isCatalogLand(41.70, -70.20), true, 'Mid-Cape Cod should be land');
  assert.equal(isCatalogLand(41.58, -70.60), true, 'Falmouth should be land');
  assert.equal(isCatalogLand(41.74, -70.56), true, 'Bourne/Sandwich neck should be land');
  assert.equal(isCatalogLand(41.95, -70.70), true, 'Plymouth should be land');
  assert.equal(isCatalogLand(44.80, -63.60), true, 'Nova Scotia should be land');
});

test('maps/* pinned SHA-256 parity, catalog-pin.json === FALLBACK_CATALOG_PIN, and legacy coastlines removed', async () => {
  const pin = JSON.parse(fs.readFileSync(path.join(rootDir, 'catalog-pin.json'), 'utf8'));
  assert.deepEqual(pin, FALLBACK_CATALOG_PIN);
  assert.equal(pin.map_client.repository, 'Town-of-Provincetown/data-catalog');
  assert.match(pin.map_client.commit, /^[0-9a-f]{40}$/);
  assert.equal(pin.map_client.edition, '2026-12-16.8');

  const expectedFiles = [
    'maps/coords.mjs',
    'maps/resolver.mjs',
    'maps/styles.mjs',
    'maps/controls.mjs',
    'maps/index.mjs',
    'maps/manifest.json',
    'maps/land-mask.mjs',
    'maps/weather.mjs',
    'maps/flood.mjs',
    'maps/buildings-index.json',
  ];
  for (const rel of expectedFiles) {
    const entry = pin.modules[rel];
    assert.ok(entry && typeof entry.sha256 === 'string', `Missing pin entry for ${rel}`);
    const bytes = fs.readFileSync(path.join(rootDir, rel));
    const digest = crypto.createHash('sha256').update(bytes).digest('hex');
    assert.equal(digest, entry.sha256, `SHA-256 drift in ${rel}`);
    assert.equal(bytes.length, entry.bytes, `Byte size drift in ${rel}`);
  }

  // Legacy coastlines.js & embedded local-data.js must be removed; M6 weather.mjs & M7 flood.mjs vendored
  assert.equal(fs.existsSync(path.join(rootDir, 'coastlines.js')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'local-data.js')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'maps/weather.mjs')), true);
  assert.equal(fs.existsSync(path.join(rootDir, 'maps/flood.mjs')), true);
  const appText = fs.readFileSync(path.join(rootDir, 'app.js'), 'utf8');
  const htmlText = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.equal(appText.includes('coastlines.js'), false);
  assert.equal(htmlText.includes('coastlines.js'), false);
  assert.equal(appText.includes('innerHTML'), false);
  assert.equal(htmlText.includes('innerHTML'), false);

  // Verify pinned manifest + 4 styles + CRS + URL view-state integration
  const manifestDoc = JSON.parse(fs.readFileSync(path.join(rootDir, 'maps/manifest.json'), 'utf8'));
  const loaded = await loadManifest(manifestDoc);
  assert.equal(loaded.manifest.edition, '2026-12-16.8');
  assert.equal(DEFAULT_STYLE_ID, 'forecast');
  assert.deepEqual([...STYLE_IDS], ['forecast', 'nautical', 'satellite', 'terrain']);
  for (const sid of STYLE_IDS) {
    const st = buildStyle(sid, { resolver: loaded.resolver });
    assert.equal(st.version, 8);
    assert.ok(Object.keys(st.sources).length > 0);
    assert.ok(st.layers.length > 0);
    assert.equal(JSON.stringify(st).includes('"text-allow-overlap":true'), false);
    if (sid === 'nautical') {
      assert.match(JSON.stringify(st), /Not for navigation/i);
    }
  }
  const [e, n] = wgs84ToEpsg2249(-70.184311611, 42.050976855);
  assert.ok(Math.abs(e - 1013485.78) < 0.001 && Math.abs(n - 2846356.57) < 0.001);

  const qs = encodeViewState({
    lat: 42.051,
    lon: -70.1843,
    zoom: 13.5,
    style: 'nautical',
    unit: 'm',
    time: '2026-12-14T15:45:00Z',
  });
  const dec = decodeViewState(qs);
  assert.equal(dec.style, 'nautical');
  assert.equal(dec.unit, 'm');
  assert.ok(Math.abs(dec.lat - 42.051) < 1e-3);
});

test('provider.js: pressure field is reproducible, tracks storm, converts units, and checks 3h history', () => {
  const p = createSimulatedProvider();
  assert.equal(p.meta.simulated, true);
  assert.ok(Math.abs(mbToInHg(1013.25) - 29.92) < 0.01);
  assert.equal(formatPressureDelta(null), '3h change: Unavailable (requires ≥ 3h history)');
  assert.equal(formatPressureDelta(-0.02), '3h change: 0.0 mb (0.00 inHg)');
  assert.equal(formatPressureDelta(3.6), '3h change: +3.6 mb (+0.11 inHg)');
  assert.equal(formatPressureDelta(-6.6), '3h change: -6.6 mb (-0.19 inHg)');

  const c0 = p.getPressureCenters(0, 'ECMWF')[0];
  const c12 = p.getPressureCenters(12, 'ECMWF')[0];
  const c24 = p.getPressureCenters(24, 'ECMWF')[0];
  assert.equal(c0.type, 'L');
  assert.ok(c12.lat > c0.lat && c24.lat > c12.lat, 'Low should move northward');
  assert.ok(c12.lon > c0.lon && c24.lon > c12.lon, 'Low should move eastward');
  assert.ok(c12.mb < c0.mb, 'Low should deepen approaching Cape Cod');

  // Distinct reproducible tracks/readings across atmospheric models
  const ecmwf12 = p.getPressureCenters(12, 'ECMWF')[0];
  const gfs12 = p.getPressureCenters(12, 'GFS')[0];
  const hrrr12 = p.getPressureCenters(12, 'HRRR')[0];
  const icon12 = p.getPressureCenters(12, 'ICON')[0];
  assert.notEqual(ecmwf12.mb, gfs12.mb);
  assert.notEqual(gfs12.lat, hrrr12.lat);
  assert.notEqual(hrrr12.lon, icon12.lon);

  // Unavailable before 3h history, first available at t = 3
  for (const t of [0, 1.5, 2.75]) {
    const r = p.getPressureReading(t, 'ECMWF', LAT0, LON0);
    assert.equal(r.delta3h, null);
    assert.equal(r.tendency, 'unavailable');
  }
  const r3 = p.getPressureReading(3, 'ECMWF', LAT0, LON0);
  assert.equal(typeof r3.delta3h, 'number');
  assert.ok(['rising', 'falling', 'steady'].includes(r3.tendency));

  // Harbor-zoom pressure spread stays flat (< 0.15 mb across harbor, no invented local gradients)
  const harborPressures = [
    p.getPressure(12, 'ECMWF', 42.03, -70.20),
    p.getPressure(12, 'ECMWF', 42.06, -70.16),
    p.getPressure(12, 'ECMWF', 42.045, -70.18),
  ];
  assert.ok(Math.max(...harborPressures) - Math.min(...harborPressures) < 0.15);

  // Reproducible & valid tendency at t >= 3
  const r9a = p.getPressureReading(9, 'ECMWF', LAT0, LON0);
  const r9b = p.getPressureReading(9, 'ECMWF', LAT0, LON0);
  assert.equal(r9a.mb, r9b.mb);
  assert.equal(typeof r9a.delta3h, 'number');
  assert.ok(['rising', 'falling', 'steady'].includes(r9a.tendency));
});

test('contours.js: extractIsobars extracts polylines for Gaussian low, increases density at 2mb vs 8mb, and returns empty when flat', () => {
  const cols = 20;
  const rows = 20;
  const grid = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const dx = i - 10;
      const dy = j - 10;
      grid[j * cols + i] = 1012 - 20 * Math.exp(-(dx * dx + dy * dy) / 20);
    }
  }
  const contours = extractIsobars(grid, cols, rows, [996, 1000, 1004, 1008]);
  assert.ok(contours.length >= 4, 'Should extract multiple isobar polylines');
  for (const c of contours) {
    assert.ok(c.points.length >= 2);
  }

  // Regional simulated pressure grid produces strictly more contours at 2 mb than 8 mb
  const p = createSimulatedProvider();
  const regCols = 32;
  const regRows = 24;
  const regGrid = new Float32Array(regCols * regRows);
  for (let j = 0; j < regRows; j++) {
    const lat = 47 - (j / (regRows - 1)) * 12; // 47N..35N
    for (let i = 0; i < regCols; i++) {
      const lon = -78 + (i / (regCols - 1)) * 18; // 78W..60W
      regGrid[j * regCols + i] = p.getPressure(12, 'ECMWF', lat, lon);
    }
  }
  const lv2 = [];
  for (let lv = 960; lv <= 1044; lv += 2) lv2.push(lv);
  const lv8 = [];
  for (let lv = 960; lv <= 1044; lv += 8) lv8.push(lv);
  const c2 = extractIsobars(regGrid, regCols, regRows, lv2);
  const c8 = extractIsobars(regGrid, regCols, regRows, lv8);
  assert.ok(c2.length > c8.length, `Expected more 2 mb contours (${c2.length}) than 8 mb (${c8.length})`);

  // Harbor-zoom flat field case: no contour crosses [1004, 1008]
  const flat = new Float32Array(cols * rows).fill(1005.2);
  const empty = extractIsobars(flat, cols, rows, [1000, 1004, 1008]);
  assert.equal(empty.length, 0);
});

test('provider.js: wave scenarios, direction convention, coverage, smooth transition, and guides', () => {
  const p = createSimulatedProvider();
  const ww3 = p.getWave(12, 'WW3', 41.9, -70.3, 'total', false);
  const wam = p.getWave(12, 'WAM', 41.9, -70.3, 'total', false);
  const gwam = p.getWave(12, 'GWAM', 41.9, -70.3, 'total', false);

  assert.equal(ww3.available, true);
  assert.equal(wam.available, true);
  assert.equal(gwam.available, true);
  assert.notEqual(ww3.heightFt, wam.heightFt);
  assert.notEqual(wam.heightFt, gwam.heightFt);

  // Total Hs = hypot(windSea, swell) within rounding tolerance
  const expectedTotal = Math.hypot(ww3.windSea.heightFt, ww3.swell.heightFt);
  assert.ok(Math.abs(ww3.total.heightFt - expectedTotal) <= 0.2);
  assert.equal(ww3.towardDeg, (ww3.fromDeg + 180) % 360);

  // Wind waves, swell, and total components are distinct and follow toward = (from + 180) % 360
  const ww3Wind = p.getWave(12, 'WW3', 41.9, -70.3, 'wind', false);
  const ww3Swell = p.getWave(12, 'WW3', 41.9, -70.3, 'swell', false);
  assert.notEqual(ww3Wind.heightFt, ww3Swell.heightFt);
  assert.notEqual(ww3Wind.periodSec, ww3Swell.periodSec);
  assert.equal(ww3Wind.towardDeg, (ww3Wind.fromDeg + 180) % 360);
  assert.equal(ww3Swell.towardDeg, (ww3Swell.fromDeg + 180) % 360);

  // Smooth transition from Cape Cod Bay into Massachusetts Bay / open Atlantic (no rectangular step jump)
  let prevSwell = null;
  for (let lat = 41.88; lat <= 42.301; lat += 0.02) {
    const sample = p.getWave(12, 'WW3', lat, -70.30, 'swell', false);
    assert.equal(sample.available, true);
    if (prevSwell !== null) {
      assert.ok(Math.abs(sample.heightFt - prevSwell) <= 0.5, `Step jump too large at lat ${lat.toFixed(2)}: ${prevSwell} -> ${sample.heightFt}`);
    }
    prevSwell = sample.heightFt;
  }
  const harborSwell = p.getWave(12, 'WW3', 42.04, -70.18, 'swell', false).heightFt;
  const baySwell = p.getWave(12, 'WW3', 41.88, -70.30, 'swell', false).heightFt;
  const openSwell = p.getWave(12, 'WW3', 41.88, -69.50, 'swell', false).heightFt;
  assert.ok(harborSwell < baySwell && baySwell < openSwell, `Expected harbor (${harborSwell}) < bay (${baySwell}) < open (${openSwell})`);

  // Coverage bounds edges (all 4 sides)
  assert.equal(p.getWave(12, 'WW3', WAVE_COVERAGE_BOUNDS.minLat, WAVE_COVERAGE_BOUNDS.minLon, 'total', false).available, true);
  assert.equal(p.getWave(12, 'WW3', WAVE_COVERAGE_BOUNDS.maxLat, WAVE_COVERAGE_BOUNDS.maxLon, 'total', false).available, true);
  assert.equal(p.getWave(12, 'WW3', WAVE_COVERAGE_BOUNDS.minLat - 0.1, -70.0, 'total', false).available, false);
  assert.equal(p.getWave(12, 'WW3', WAVE_COVERAGE_BOUNDS.maxLat + 0.1, -70.0, 'total', false).available, false);
  assert.equal(p.getWave(12, 'WW3', 40.0, WAVE_COVERAGE_BOUNDS.minLon - 0.1, 'total', false).available, false);
  assert.equal(p.getWave(12, 'WW3', 40.0, WAVE_COVERAGE_BOUNDS.maxLon + 0.1, 'total', false).available, false);

  // Land unavailable
  assert.equal(p.getWave(12, 'WW3', 42.2, -71.2, 'total', true).available, false);

  for (const id of ['WW3', 'WAM', 'GWAM']) {
    const g = p.waveModelGuides[id];
    assert.ok(g.source && g.updateSchedule && g.strengths && g.limitations);
  }
});

test('provider.js: water level formula is isolated from pressure and wave queries', () => {
  const p = createSimulatedProvider();
  const baseline = [];
  for (let t = 0; t <= 48; t += 0.25) {
    baseline.push(p.getWaterLevel(t));
  }
  // Query pressure and waves across models
  p.getPressureReading(12, 'GFS', 42.05, -70.18);
  p.getWave(12, 'WAM', 41.9, -70.3, 'total', false);

  let idx = 0;
  for (let t = 0; t <= 48; t += 0.25) {
    assert.deepEqual(p.getWaterLevel(t), baseline[idx++]);
  }
});

test('CRS alignment regressions (B1-B4, NB1-NB3): Town World vs WGS84 boot camera, MacMillan Pier water, and app.js invariants', async () => {
  const localToLonLat = (x, z) => {
    const [e, n] = townWorldToEpsg2249(x, z);
    const [lon, lat] = epsg2249ToWgs84(e, n);
    return { lon, lat };
  };
  const lonLatToLocal = (lon, lat) => {
    const [e, n] = wgs84ToEpsg2249(lon, lat);
    const [x, z] = epsg2249ToTownWorld(e, n);
    return { x, z };
  };

  // B1 & B3: 361 Commercial St resolves to true WGS84 ~42.053°N and stays centered inside desktop & mobile viewports
  const bldgIdx = JSON.parse(fs.readFileSync(path.join(rootDir, 'maps/buildings-index.json'), 'utf8'));
  const home361 = bldgIdx.homes.find((h) => h.addr === '361 Commercial St');
  assert.ok(home361, '361 Commercial St must exist in maps/buildings-index.json');
  const { x: x361, z: z361 } = home361;
  const ll361 = localToLonLat(x361, z361);
  assert.equal(formatLatLon(ll361.lat, ll361.lon), '42.053°N, 70.183°W');
  assert.equal(isCatalogLand(ll361.lat, ll361.lon), true);

  const bootCamLL = localToLonLat(x361 + 100, z361 + 45);
  assert.ok(Math.abs(bootCamLL.lat - 42.052965) < 0.0002, `Unexpected boot lat: ${bootCamLL.lat}`);
  assert.ok(Math.abs(bootCamLL.lon - -70.183059) < 0.0002, `Unexpected boot lon: ${bootCamLL.lon}`);

  const worldWidthFt = 2 * Math.PI * R_FT * COS0;
  const bootZoom = Math.log2((0.78 * worldWidthFt) / 512);
  const worldPx = 512 * Math.pow(2, bootZoom);
  const mercX = (lon) => ((lon + 180) / 360) * worldPx;
  const mercY = (lat) => {
    const s = Math.sin((lat * Math.PI) / 180);
    return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * worldPx;
  };
  for (const [vw, vh] of [
    [870, 435],
    [869, 649],
    [370, 338],
  ]) {
    const sx = mercX(ll361.lon) - mercX(bootCamLL.lon) + vw / 2;
    const sy = mercY(ll361.lat) - mercY(bootCamLL.lat) + vh / 2;
    assert.ok(sx > 0 && sx < vw, `361 Commercial St sx=${sx} outside [0, ${vw}]`);
    assert.ok(sy > 0 && sy < vh, `361 Commercial St sy=${sy} outside [0, ${vh}]`);
  }

  // B3: MacMillan Pier end (42.0485°N, -70.1844°W) round-trips through Town World and remains water (not land)
  const pierLocal = lonLatToLocal(-70.1844, 42.0485);
  assert.equal(isInLocalDemCoverage(pierLocal.x, pierLocal.z), true);
  const pierTrueLL = localToLonLat(pierLocal.x, pierLocal.z);
  assert.ok(Math.abs(pierTrueLL.lat - 42.0485) < 1e-6);
  assert.ok(Math.abs(pierTrueLL.lon - -70.1844) < 1e-6);
  assert.equal(isCatalogLand(pierTrueLL.lat, pierTrueLL.lon), false, 'MacMillan Pier end must classify as water');
  // Confirm the unguarded geo.js bug that B3 fixed would have flipped it to land
  const pierWrongLL = worldToLatLon(pierLocal.x, pierLocal.z);
  assert.equal(isCatalogLand(pierWrongLL.lat, pierWrongLL.lon), true);

  // Source invariants in app.js preventing regressions across B1-B4 & NB1-NB3
  const appText = fs.readFileSync(path.join(rootDir, 'app.js'), 'utf8');
  assert.match(appText, /function pointToLonLat\s*\(/, 'Shared pointToLonLat helper must exist');
  assert.equal(
    appText.includes('worldToLatLon(point.x, point.z)'),
    false,
    'Unguarded worldToLatLon(point.x, point.z) must not appear in app.js',
  );
  const pointToLonLatCalls = appText.match(/pointToLonLat\s*\(\s*point\b/g) || [];
  assert.ok(
    pointToLonLatCalls.length >= 4,
    `Expected pointToLonLat(point, ...) in drawMap, drawBarbs, update, and draw (found ${pointToLonLatCalls.length})`,
  );
  assert.match(
    appText,
    /const bootWorldCenter = simulation \? localToWorld\(point\.x \+ 100, point\.z \+ 45\)/,
    'Boot camera must convert Town World offset via localToWorld (B1)',
  );
  assert.match(
    appText,
    /function locateLocalAware\(x, z, s, isLocal\)\s*\{\s*if \(isLocal\)/,
    'locateLocalAware must convert local frames regardless of MapLibre mount timing (B1)',
  );
  assert.equal(
    appText.includes('locate(p.x, p.z, scale)'),
    false,
    'Edge-click recentering must use locateLocalAware instead of raw locate(p.x, p.z, scale) (B2)',
  );
  assert.match(
    appText,
    /locateLocalAware\s*\(\s*p\.x\s*,\s*p\.z\s*,\s*scale\b/,
    'Edge-click recentering must call locateLocalAware (B2)',
  );
  assert.match(
    appText,
    /const localP = lonLatToLocal\(lon, lat\);\s*isDryLocal = isInLocalDemCoverage\(localP\.x, localP\.z\) && reach\(localP\.x, localP\.z\) > 5\.2;/,
    'particles() wave DEM masking must convert (lon, lat) via lonLatToLocal before reach() (B4)',
  );
  assert.equal(
    appText.includes('ctx.isPointInPath'),
    false,
    'Building hit-testing must use CTM-independent pointInRing instead of ctx.isPointInPath (NB3)',
  );
  assert.match(appText, /function pointInRing\s*\(/, 'Pure-JS pointInRing hit-tester must exist (NB3)');
  assert.match(appText, /initialParams\.has\('layers'\)/, 'Boot decoder must support ?layers= restore (NB1)');
  assert.match(appText, /hasHashCamera/, 'Boot decoder must support #z/lat/lon hash restore (NB1)');
});

test('B-W2-1 regression: explicit pointIsLocal prevents regional-as-local collar corruption and allows Long Point Light tap', async () => {
  const localToLonLat = (x, z) => {
    const [e, n] = townWorldToEpsg2249(x, z);
    const [lon, lat] = epsg2249ToWgs84(e, n);
    return { lon, lat };
  };
  const lonLatToLocal = (lon, lat) => {
    const [e, n] = wgs84ToEpsg2249(lon, lat);
    const [x, z] = epsg2249ToTownWorld(e, n);
    return { x, z };
  };

  // Three Wave #2 collar points: outside LOCAL_BOUNDS in Town World, yet inside LOCAL_BOUNDS in geo.js coords
  const collarCases = [
    { name: 'north-water collar [11600,-14600]', lat: 42.090538, lon: -70.140749, expectedLand: false, flipsIfMisclassified: true },
    { name: 'east-land collar [12000,1250]', lat: 42.0470306, lon: -70.1402069, expectedLand: true, flipsIfMisclassified: true },
    { name: 'north-edge collar', lat: 42.0898, lon: -70.1843, expectedLand: true, flipsIfMisclassified: false },
  ];

  for (const c of collarCases) {
    const localCandidate = lonLatToLocal(c.lon, c.lat);
    assert.equal(isInLocalDemCoverage(localCandidate.x, localCandidate.z), false, `${c.name} must be outside local DEM`);
    const worldPt = latLonToWorld(c.lat, c.lon);
    // Confirm why untagged isInLocalDemCoverage(p.x, p.z) failed in Wave #2:
    assert.equal(isInLocalDemCoverage(worldPt.x, worldPt.z), true, `${c.name} triggers geo.js/TownWorld overlap`);

    // Explicit pointIsLocal = false resolves exact clicked WGS84 and exact land/water state:
    const resolved = worldToLatLon(worldPt.x, worldPt.z);
    assert.ok(Math.abs(resolved.lat - c.lat) < 1e-6, `${c.name} lat drift`);
    assert.ok(Math.abs(resolved.lon - c.lon) < 1e-6, `${c.name} lon drift`);
    assert.equal(isCatalogLand(resolved.lat, resolved.lon), c.expectedLand, `${c.name} land/water mismatch`);

    if (c.flipsIfMisclassified) {
      const corrupted = localToLonLat(worldPt.x, worldPt.z);
      assert.notEqual(
        isCatalogLand(corrupted.lat, corrupted.lon),
        c.expectedLand,
        `${c.name} must prove untagged localToLonLat would have flipped water/land`,
      );
    }
  }

  // Long Point Light (308222_864240) sits outside LOCAL_BOUNDS (z > 10000) but inside the ±22000 x ±16000 tap envelope
  const bldgIdx = JSON.parse(fs.readFileSync(path.join(rootDir, 'maps/buildings-index.json'), 'utf8'));
  const longPointLight = bldgIdx.homes.find((h) => h.id === '308222_864240');
  assert.ok(longPointLight, 'Long Point Light 308222_864240 must exist in maps/buildings-index.json');
  const { x: lx, z: lz } = longPointLight;
  assert.equal(isInLocalDemCoverage(lx, lz), false);
  assert.ok(Math.abs(lx) <= 22000 && Math.abs(lz) <= 16000);

  // Source invariants in app.js ensuring explicit pointIsLocal drives every downstream consumer
  const appText = fs.readFileSync(path.join(rootDir, 'app.js'), 'utf8');
  assert.match(appText, /let pointIsLocal = Boolean\(selected\);/);
  assert.match(
    appText,
    /function pointToLonLat\(p, isLocal = false\)\s*\{\s*return isLocal \? localToLonLat\(p\.x, p\.z\) : worldToLatLon\(p\.x, p\.z\);\s*\}/,
  );
  assert.match(appText, /function pick\(b, p, extraFeature = null, isLocal = Boolean\(b\)\)/);
  assert.match(appText, /pick\(b, p, inspected, Boolean\(b\) \|\| isLocalClick\);/);
  assert.match(appText, /pick\(null, bayPt, null, false\);/);
  assert.equal(appText.includes('isInLocalDemCoverage(target.x, target.z)'), false);
  assert.equal(appText.includes('Boolean(selected) || isInLocalDemCoverage(point.x, point.z)'), false);
  assert.equal(
    (appText.match(/pointIsLocal && isInLocalDemCoverage\(point\.x, point\.z\)/g) || []).length,
    2,
    'scenario() and update() must gate local DEM checks with pointIsLocal && isInLocalDemCoverage(point.x, point.z)',
  );
  assert.match(appText, /Math\.abs\(localCandidate\.x\) <= 22000 && Math\.abs\(localCandidate\.z\) <= 16000/);
});

test('B-W2-2 regression: viewport-centered localToWorldAffineAt achieves sub-foot accuracy at Race Point', async () => {
  const localToWorld = (x, z) => {
    const [e, n] = townWorldToEpsg2249(x, z);
    const [lon, lat] = epsg2249ToWgs84(e, n);
    return latLonToWorld(lat, lon);
  };
  const localToWorldAffineAt = (lx, lz, h = 500) => {
    const p0 = localToWorld(lx, lz);
    const pxPlus = localToWorld(lx + h, lz);
    const pxMinus = localToWorld(lx - h, lz);
    const pzPlus = localToWorld(lx, lz + h);
    const pzMinus = localToWorld(lx, lz - h);
    const a = (pxPlus.x - pxMinus.x) / (2 * h);
    const b = (pxPlus.z - pxMinus.z) / (2 * h);
    const c = (pzPlus.x - pzMinus.x) / (2 * h);
    const d = (pzPlus.z - pzMinus.z) / (2 * h);
    return { a, b, c, d, e: p0.x - a * lx - c * lz, f: p0.z - b * lx - d * lz };
  };

  const bldgIndex = JSON.parse(fs.readFileSync(path.join(rootDir, 'maps/buildings-index.json'), 'utf8'));
  const racePointBldg = bldgIndex.homes.find((h) => (Array.isArray(h) ? h[0] : h.id) === '303967_868771');
  assert.ok(racePointBldg, 'Race Point Light Station footprint 303967_868771 must exist in maps/buildings-index.json');
  const rx = Array.isArray(racePointBldg) ? racePointBldg[2] : racePointBldg.x;
  const rz = Array.isArray(racePointBldg) ? racePointBldg[3] : racePointBldg.z;

  const A = localToWorldAffineAt(rx, rz, 500);
  const exactCenter = localToWorld(rx, rz);
  const centerErr = Math.hypot(
    A.a * rx + A.c * rz + A.e - exactCenter.x,
    A.b * rx + A.d * rz + A.f - exactCenter.z,
  );
  assert.ok(centerErr < 1e-9, `Expected exact 0 ft error at anchor center, got ${centerErr} ft`);

  let maxViewportErr = 0;
  for (let dx = -1500; dx <= 1500; dx += 500) {
    for (let dz = -1500; dz <= 1500; dz += 500) {
      const tx = rx + dx;
      const tz = rz + dz;
      const ex = localToWorld(tx, tz);
      const err = Math.hypot(
        A.a * tx + A.c * tz + A.e - ex.x,
        A.b * tx + A.d * tz + A.f - ex.z,
      );
      if (err > maxViewportErr) maxViewportErr = err;
    }
  }
  assert.ok(
    maxViewportErr < 0.15,
    `Expected < 0.15 ft max affine error across ±1500 ft around Race Point, got ${maxViewportErr.toFixed(4)} ft`,
  );

  // Source invariants in app.js ensuring static global affine is replaced by viewport-centered tangent affine
  const appText = fs.readFileSync(path.join(rootDir, 'app.js'), 'utf8');
  assert.equal(appText.includes('LOCAL_TO_WORLD_AFFINE'), false, 'Static origin affine LOCAL_TO_WORLD_AFFINE must be removed');
  assert.match(appText, /function localToWorldAffineAt\s*\(lx, lz/);
  assert.match(appText, /const localAffine = localToWorldAffineAt\(affineAnchorX, affineAnchorZ\);/);
});


