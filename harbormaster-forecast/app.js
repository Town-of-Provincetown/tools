import { mountWorkspace } from './workspace.mjs';
import { loadLive, createLiveProvider, createHistoryProvider } from './live.mjs';
import { mountOverlays, inspectionFields } from './overlays.mjs';
import { loadCatalogPin } from './catalog.mjs';
import { connectViews } from './public-views.mjs';
import {
  BENCHMARK_STATION,
  DEM_UNCERTAINTY_NOTICE,
  EXPOSURE_NOTICE,
  FLOOD_GRID_SPECS,
  TIDAL_EPOCH,
  VerticalDatumError,
  convertWaterLevel,
  decodeInt16Grid,
  evaluateBuildingExposure,
  evaluateConnectedWater,
  evaluateWaterGaugeIntegrity,
  sampleGridBilinear,
} from './maps/flood.mjs';
import { startStationPanel } from './station-panel.mjs';
import {
  COS0,
  LOCAL_BOUNDS,
  R_FT,
  clamp,
  clampView,
  formatLatLon,
  formatScaleBar,
  getPresetView,
  isInLocalDemCoverage,
  latLonToWorld,
  worldToLatLon,
} from './geo.js';
import {
  FALLBACK_PLACE_LABELS,
  LAND_POLYGONS,
  isCatalogLand,
} from './maps/land-mask.mjs';
import {
  createCatalogMap,
  decodeViewState,
  encodeViewState,
  epsg2249ToTownWorld,
  epsg2249ToWgs84,
  formatInspectorFeature,
  getStyleMetadata,
  loadManifest,
  selectFeatureAtPoint,
  townWorldToEpsg2249,
  wgs84ToEpsg2249,
} from './maps/index.mjs';
import { extractIsobars } from './contours.js';
import {
  HARBOR_SHELTER_DISCLAIMER,
  STATION_EXTRAPOLATION_DISCLAIMER,
  WAVE_WATER_LEVEL_DISCLAIMER,
  buildStaticWindBarbs,
  computeMslpTendency3h,
  evaluateWavesAtPoint,
  evaluateWeatherCursorState,
  evaluateWindAtPoint,
  extractMslpIsobars,
  formatEasternCursor,
  getWaveLegendSpec,
  getWindLegendSpec,
  normalizeStationObservations,
  rotateHrrrWindLccToEarth,
  stepWindParticles,
} from './maps/weather.mjs';
import { evaluateOperationalState } from './feeds.mjs';
import {
  WAVE_COVERAGE_BOUNDS,
  createSimulatedProvider,
  formatPressureDelta,
} from './provider.js';

const MAPLIBRE_JS_URLS = [
  'https://unpkg.com/maplibre-gl@5.1.0/dist/maplibre-gl.js',
  'https://cdn.jsdelivr.net/npm/maplibre-gl@5.1.0/dist/maplibre-gl.js',
];
const MAPLIBRE_CSS_URLS = [
  'https://unpkg.com/maplibre-gl@5.1.0/dist/maplibre-gl.css',
  'https://cdn.jsdelivr.net/npm/maplibre-gl@5.1.0/dist/maplibre-gl.css',
];
const PMTILES_JS_URLS = [
  'https://unpkg.com/pmtiles@4.2.1/dist/pmtiles.js',
  'https://cdn.jsdelivr.net/npm/pmtiles@4.2.1/dist/pmtiles.js',
];
const SATELLITE_PROBE_URL =
  'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/7/47/39.jpg';

const SVG_NS = 'http://www.w3.org/2000/svg';
const RAD = Math.PI / 180;
const WORLD_WIDTH_FT = 2 * Math.PI * R_FT * COS0;

const el = (id) => document.getElementById(id);
const appRoot = el('app-root');
const slider = el('scrub');
const syncWorkspace = mountWorkspace(slider, draw);
const chart = el('chart');
const mapHost = el('map');
const mapGlHost = el('map-gl');

function scaleToZoom(s) {
  return clamp(Math.log2(Math.max(1e-12, (s * WORLD_WIDTH_FT) / 512)), 1, 20);
}

function zoomToScale(z) {
  return (512 * Math.pow(2, clamp(z, 1, 20))) / WORLD_WIDTH_FT;
}

function detectReducedMotion() {
  try {
    return Boolean(
      typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
  } catch {
    return false;
  }
}

function isOfflineNow() {
  try {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  } catch {
    return false;
  }
}

function safeReadSearchAndHash() {
  try {
    return {
      search: window.location.search || '',
      hash: window.location.hash || '',
      pathname: window.location.pathname || '',
      href: window.location.href || '',
    };
  } catch {
    return { search: '', hash: '', pathname: '', href: '' };
  }
}

function safeReplaceUrl(queryStr, hashStr) {
  try {
    if (window.history && typeof window.history.replaceState === 'function') {
      const loc = safeReadSearchAndHash();
      const nextUrl = `${loc.pathname}${queryStr}${hashStr}`;
      window.history.replaceState(null, '', nextUrl);
      return true;
    }
  } catch {
    // Sandboxed opaque-origin iframes disallow history.replaceState; ignore cleanly.
  }
  return false;
}

function loadStylesheetOnce(urls, timeoutMs = 3500) {
  if (isOfflineNow()) return Promise.resolve(false);
  return new Promise((resolve) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) {
        resolve(false);
        return;
      }
      const href = urls[idx++];
      const link = document.createElement('link');
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        link.remove();
        tryNext();
      }, timeoutMs);
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(true);
      };
      link.onerror = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        link.remove();
        tryNext();
      };
      document.head.appendChild(link);
    };
    tryNext();
  });
}

function loadScriptWithFallback(urls, globalName, timeoutMs = 3500) {
  if (globalName && window[globalName]) return Promise.resolve(window[globalName]);
  if (isOfflineNow()) return Promise.resolve(null);
  return new Promise((resolve) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) {
        resolve(null);
        return;
      }
      const src = urls[idx++];
      const script = document.createElement('script');
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        script.remove();
        tryNext();
      }, timeoutMs);
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(window[globalName] || true);
      };
      script.onerror = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        script.remove();
        tryNext();
      };
      document.head.appendChild(script);
    };
    tryNext();
  });
}

// The kit routes views by hash, including WoodBlock’s Open directly links.
// Standalone shared URLs retain their explicit mode and map state.
const simulationView = () => location.hash.split('/')[0] === '#simulation';
const historyView = () => location.hash === '#history';
const historical = historyView();
const mode = new URLSearchParams(location.search).get('mode');
const simulation = !historical && (window.woodblockKit?.embedded || !mode ? simulationView() : mode === 'simulation');
// Begin verification before optional map downloads. Attach the rejection handler
// immediately because the UI can still be initializing when the request fails.
let firstWeather = simulation || historical ? null
  : loadLive({signal: AbortSignal.timeout(10000)}).catch(() => null);
const buildings = fetchJsonSafe('./maps/buildings-index.json', 4000)
  .then(buildLocalMap).catch(() => null);
const pin = simulation
  ? (await loadCatalogPin(url => fetch(url, {signal: AbortSignal.timeout(2500)}))).pin
  : null;
// Each mode owns a different clock, feed lifecycle and map. Restart the child
// when the kit replaces its hash, leaving browser history to the shell.
if (window.woodblockKit?.embedded) {
  window.addEventListener('hashchange', () => {
    // Let the kit send tool.location before unloading the frame.
    setTimeout(() => {
      if (simulationView() !== simulation || historyView() !== historical) location.reload();
    }, 0);
  });
}
if (!window.woodblockKit?.embedded) {
  window.addEventListener('hashchange', () => {
    if (historyView() !== historical) location.reload();
  });
}
if (historical) {
  appRoot.dataset.archive = '';
  el('sim-badge').textContent = 'History · forecast as issued';
  el('history-controls').hidden = false;
  el('archive-stations').hidden = false;
}
el('switch-mode').dataset.section = simulation ? 'home' : 'simulation';
appRoot.dataset.mode = simulation ? 'simulation' : historical ? 'history' : 'live';
el('switch-mode').href = simulation ? '?mode=live' : '?mode=simulation';
el('switch-mode').textContent = simulation ? 'Return to live forecast' : 'Open simulator';
if (simulation) el('sim-badge').textContent = 'Simulation · fictional weather and water';
const quarter = 900000;
const anchor = () => Math.floor(Date.now() / quarter) * quarter;
let originMs = simulation ? Date.parse(pin.simulation.start_utc) : anchor();
const utcMs = t => originMs + Math.round(t * 3600000);
const cursorIso = t => new Date(utcMs(t)).toISOString().replace(/\.000Z$/, 'Z');
const eastern = options => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', ...options });
const dateFmt = eastern({ weekday: 'short', month: 'short', day: 'numeric' });
const timeFmt = eastern({ hour: 'numeric', minute: '2-digit' });
const stampFmt = eastern({ ...(historical ? {year:'numeric'} : {}), month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const day = t => dateFmt.format(utcMs(t));
const clock = t => timeFmt.format(utcMs(t));
const pier = latLonToWorld(42.0497, -70.1822);
const atPier = () => !pointIsLocal && Math.hypot(point.x - pier.x, point.z - pier.z) < 0.01;
function region() {
  const span = W / scale;
  return span < 95000 ? 'harbor' : span < 650000 ? 'cape-cod-bay'
    : span < 3700000 ? 'new-england' : span < 8500000 ? 'northeast' : 'north-atlantic';
}
let provider = simulation ? createSimulatedProvider(pin.simulation.models)
  : createLiveProvider(null, utcMs, region);

async function fetchJsonSafe(url, timeoutMs = 4000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.json();
}

async function fetchBinaryGridWithFallback(liveUrl, localUrl, spec) {
  if (liveUrl && typeof navigator !== 'undefined' && navigator.onLine !== false) {
    try {
      const res = await fetch(liveUrl, { signal: AbortSignal.timeout(2500) });
      if (res.ok) {
        const buf = await res.arrayBuffer();
        return { grid: decodeInt16Grid(buf, spec), source: 'railway-live' };
      }
    } catch {
      // Fall back cleanly to pinned offline grid
    }
  }
  const res = await fetch(localUrl, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`Failed loading offline grid ${localUrl}`);
  const buf = await res.arrayBuffer();
  return { grid: decodeInt16Grid(buf, spec), source: 'pinned-offline' };
}

let pinnedManifestUrls = {};
let catalogAssets = [];
try {
  const localMan = await fetchJsonSafe('./maps/manifest.json', 2500);
  catalogAssets = Array.isArray(localMan?.assets) ? localMan.assets : [];
  for (const asset of catalogAssets) {
    if (asset?.id && asset?.url) pinnedManifestUrls[asset.id] = asset.url;
  }
} catch {
  // Ignore manifest prefetch failure; offline paths remain ready
}

const flood = Promise.all([
  fetchBinaryGridWithFallback(pinnedManifestUrls['flood.reach-core'], './maps/flood/reach_core.bin', FLOOD_GRID_SPECS.core),
  fetchBinaryGridWithFallback(pinnedManifestUrls['flood.reach-town'], './maps/flood/reach_town.bin', FLOOD_GRID_SPECS.town),
  fetchBinaryGridWithFallback(pinnedManifestUrls['flood.dem-core'], './maps/flood/dem_core.bin', FLOOD_GRID_SPECS.core),
  fetchBinaryGridWithFallback(pinnedManifestUrls['flood.dem-town'], './maps/flood/dem_town.bin', FLOOD_GRID_SPECS.town),
].map(request => request.catch(() => null)));

let coreReachGrid, townReachGrid, coreDemGrid, townDemGrid;
let gridSourceMode = 'pending';
function installFlood([core, town, demCore, demTown]) {
  coreReachGrid = core?.grid;
  townReachGrid = town?.grid;
  coreDemGrid = demCore?.grid;
  townDemGrid = demTown?.grid;
  gridSourceMode = core?.source || 'unavailable';
}

function reach(x, z) {
  const fine = Math.abs(x) < 7984 && Math.abs(z) < 5984;
  const g = fine ? coreReachGrid : townReachGrid;
  if (!g) return NaN;
  const valNavd88 = sampleGridBilinear(g, x, z);
  if (!Number.isFinite(valNavd88)) return NaN;
  return convertWaterLevel(valNavd88, 'NAVD88', 'MLLW', { epoch: '1988' }).value_ft;
}

function perimeter(b) {
  let level = Infinity;
  b.ring.forEach(([x, z], i) => {
    const [u, v] = b.ring[(i + 1) % b.ring.length];
    const n = Math.max(1, Math.ceil(Math.hypot(x - u, z - v) / 5));
    for (let j = 0; j < n; j++) {
      level = Math.min(level, reach(x + ((u - x) * j) / n, z + ((v - z) * j) / n));
    }
  });
  return level;
}

function shape(points) {
  const path = new Path2D();
  for (const [x, z] of points) path.lineTo(x, z);
  return path;
}

function buildLocalMap(data) {
  const homes = (data.homes || []).map((entry) => {
    const isArr = Array.isArray(entry);
    const id = isArr ? entry[0] : (entry.id || entry.struct_id);
    const addr = isArr ? entry[1] : entry.addr;
    const x = isArr ? entry[2] : entry.x;
    const z = isArr ? entry[3] : entry.z;
    const ring = isArr ? entry[4] : entry.ring;
    const path = shape(ring);
    path.closePath();
    return {
      id,
      struct_id: id,
      loc_id: isArr ? null : (entry.loc_id ?? null),
      addr,
      neighborhood: isArr ? null : (entry.neighborhood ?? null),
      use_desc: isArr ? null : (entry.use_desc ?? null),
      bldg_val: isArr ? null : (entry.bldg_val ?? null),
      total_val: isArr ? null : (entry.total_val ?? null),
      ground_ft: isArr ? null : (entry.ground_ft ?? null),
      x,
      z,
      ring,
      path,
      r: Math.max(...ring.map(([a, b]) => Math.hypot(a - x, b - z))),
    };
  });

  const roads = data.roads.map(([name, width, pts]) => ({
    name,
    width,
    path: shape(pts),
    pts,
  }));

  return {homes, roads};
}

// Only simulations and links to specific properties require the building
// lookup before initial selection. Live and archived pier readings do not.
const needsProperty = simulation || /[?&]feature(Id)?=/.test(location.search);
const localMap = needsProperty ? await buildings : null;
let {homes, roads} = localMap || {homes:[], roads:[]};
if (simulation) installFlood(await flood);

// Precompute catalog-derived regional land Path2Ds in world coordinates (from maps/land-mask.mjs)
const landShapes = LAND_POLYGONS.map((poly) => ({
  ...poly,
  path: shape(
    poly.ring.map(([lon, lat]) => {
      const p = latLonToWorld(lat, lon);
      return [p.x, p.z];
    }),
  ),
}));
landShapes.forEach((l) => l.path.closePath());

// Read-only URL state decoding on boot (NEVER mutates window.location during boot!)
const initialLoc = safeReadSearchAndHash();
const initialParams = new URLSearchParams(initialLoc.search);
const overlayPanel = mountOverlays(initialParams, catalogAssets);
const hasHashCamera =
  /^#-?\d+(?:\.\d+)?\/-?\d+(?:\.\d+)?\/-?\d+(?:\.\d+)?(?:\/-?\d+(?:\.\d+)?){0,2}$/.test(
    initialLoc.hash,
  );
const hasExplicitShareParams =
  initialParams.has('style') ||
  initialParams.has('lat') ||
  initialParams.has('lon') ||
  initialParams.has('z') ||
  initialParams.has('zoom') ||
  initialParams.has('layers') ||
  initialParams.has('unit') ||
  initialParams.has('t') ||
  initialParams.has('time') ||
  initialParams.has('feature') ||
  initialParams.has('featureId') ||
  hasHashCamera;
const decodedInitialView = hasExplicitShareParams && !initialParams.has('view')
  ? decodeViewState(`${initialLoc.search}${initialLoc.hash}`)
  : null;

// Forecast & UI state
const requestedHours = Number(initialParams.get('hours'));
let hours = [12, 24, 48].includes(requestedHours) ? requestedHours : 24;
let start = 0;
let time = simulation ? 10.75 : 0;
let followNow = !simulation && !historical && !decodedInitialView?.time;
let liveStatus = 'Checking the published grids…';
let selected = simulation
  ? homes.find(b => b.addr === pin.simulation.default_address) || homes[0] || null
  : null;
let lastProperty = selected;
let point = selected ? { x: selected.x, z: selected.z } : pier;
let pointIsLocal = Boolean(selected);

const VALID_LAYERS = new Set(['wind', 'water', 'pressure', 'waves', 'combined']);
let activeLayer = 'wind'; // 'wind' | 'water' | 'pressure' | 'waves' | 'combined'
if (Array.isArray(decodedInitialView?.layers) && decodedInitialView.layers.length > 0) {
  const initialLayer = decodedInitialView.layers.find((l) => VALID_LAYERS.has(l));
  if (initialLayer && (simulation || initialLayer !== 'water')) activeLayer = initialLayer;
}
let activePreset = simulation ? 'street' : 'harbor';
let activeStyleId = decodedInitialView?.style || 'forecast';
let activeDepthUnit = decodedInitialView?.unit === 'm' ? 'm' : 'ft';
let degradedNoticeText = isOfflineNow()
  ? activeStyleId === 'satellite'
    ? 'Imagery unavailable (offline) — showing vector fallback'
    : 'Offline vector fallback'
  : '';
let inspectedFeature = null;
let operationalWeatherState = null;

function setActivePreset(id) {
  activePreset = id;
  document.querySelectorAll('[data-preset]').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.preset === id)),
  );
}

const combinedOverlays = { wind: true, water: simulation, pressure: true, waves: false };
let windIsobars = false;
const pressureOpts = { shading: true, interval: 4, track: simulation };
let waveComponent = 'total'; // 'total' | 'wind' | 'swell'

let windOrder = Object.keys(provider.windModels);
let enabledWind = new Set(windOrder);
const activeWind = () => windOrder.filter((m) => enabledWind.has(m));

let waveOrder = Object.keys(provider.waveModels);
let enabledWave = new Set(waveOrder);
const activeWave = () => waveOrder.filter((m) => enabledWave.has(m));

if (decodedInitialView?.time) {
  const parsedMs = Date.parse(decodedInitialView.time);
  if (Number.isFinite(parsedMs)) {
    if (!simulation && (parsedMs < originMs || parsedMs > originMs + 48 * 3600000)) {
      originMs = Math.round(parsedMs / quarter) * quarter;
    }
    time = clamp(Math.round((parsedMs - originMs) / quarter) / 4, 0, 48);
  }
}
for (const [key, order] of [['wind', windOrder], ['wave', waveOrder]]) {
  const index = order.indexOf(initialParams.get(key));
  if (index > 0) order.unshift(...order.splice(index, 1));
}
if (['wind','swell'].includes(initialParams.get('component'))) waveComponent = initialParams.get('component');
const bearing = (d) =>
  [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW',
  ][Math.round((((d % 360) + 360) % 360) / 22.5) % 16];

const base = el('base');
const flow = el('flow');
const barbs = el('barbs');
const ctx = base.getContext('2d');
const fx = flow.getContext('2d');
const bc = barbs.getContext('2d');

function localToLonLat(x, z) {
  const [e, n] = townWorldToEpsg2249(x, z);
  const [lon, lat] = epsg2249ToWgs84(e, n);
  return { lon, lat };
}

function lonLatToLocal(lon, lat) {
  const [e, n] = wgs84ToEpsg2249(lon, lat);
  const [x, z] = epsg2249ToTownWorld(e, n);
  return { x, z };
}

function localToWorld(x, z) {
  const ll = localToLonLat(x, z);
  return latLonToWorld(ll.lat, ll.lon);
}

function worldToLocal(x, z) {
  const ll = worldToLatLon(x, z);
  return lonLatToLocal(ll.lon, ll.lat);
}

function pointToLonLat(p, isLocal = false) {
  return isLocal ? localToLonLat(p.x, p.z) : worldToLatLon(p.x, p.z);
}

function pointInRing(px, pz, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const zi = ring[i][1];
    const xj = ring[j][0];
    const zj = ring[j][1];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function localToWorldAffineAt(lx, lz, h = 500) {
  const p0 = localToWorld(lx, lz);
  const pxPlus = localToWorld(lx + h, lz);
  const pxMinus = localToWorld(lx - h, lz);
  const pzPlus = localToWorld(lx, lz + h);
  const pzMinus = localToWorld(lx, lz - h);
  const a = (pxPlus.x - pxMinus.x) / (2 * h);
  const b = (pxPlus.z - pxMinus.z) / (2 * h);
  const c = (pzPlus.x - pzMinus.x) / (2 * h);
  const d = (pzPlus.z - pzMinus.z) / (2 * h);
  return {
    a,
    b,
    c,
    d,
    e: p0.x - a * lx - c * lz,
    f: p0.z - b * lx - d * lz,
  };
}

const bootWorldCenter = simulation ? localToWorld(point.x + 100, point.z + 45) : pier;
let W = 0;
let H = 0;
let cx = bootWorldCenter.x;
let cz = bootWorldCenter.z;
let scale = simulation ? 0.78 : getPresetView('harbor', mapHost.clientWidth || 800, 500).scale;
let terrain = null;
let lastContourCount = 0;
let usingMapLibre = false;
let syncingToMap = false;
let catalogApp = null;
let activeMap = null;
let loadedCatalogResolver = null;
let satelliteProbeToken = 0;

const hasExplicitCamera =
  (initialParams.has('lat') && initialParams.has('lon')) || hasHashCamera;
if (
  decodedInitialView &&
  hasExplicitCamera &&
  Number.isFinite(decodedInitialView.lat) &&
  Number.isFinite(decodedInitialView.lon)
) {
  const wp = latLonToWorld(decodedInitialView.lat, decodedInitialView.lon);
  cx = wp.x;
  cz = wp.z;
  if (initialParams.has('z') || initialParams.has('zoom') || hasHashCamera) {
    scale = zoomToScale(decodedInitialView.zoom);
  }
  activePreset = null;
}

function screen(x, z) {
  if (usingMapLibre && activeMap && typeof activeMap.project === 'function') {
    const ll = worldToLatLon(x, z);
    const pt = activeMap.project([ll.lon, ll.lat]);
    return [pt.x, pt.y];
  }
  return [(x - cx) * scale + W / 2, (z - cz) * scale + H / 2];
}

function screenLocal(x, z) {
  if (usingMapLibre && activeMap && typeof activeMap.project === 'function') {
    const { lon, lat } = localToLonLat(x, z);
    const pt = activeMap.project([lon, lat]);
    return [pt.x, pt.y];
  }
  const wp = localToWorld(x, z);
  return [(wp.x - cx) * scale + W / 2, (wp.z - cz) * scale + H / 2];
}

function world(a, b) {
  if (usingMapLibre && activeMap && typeof activeMap.unproject === 'function') {
    const ll = activeMap.unproject([a, b]);
    return latLonToWorld(ll.lat, ll.lng);
  }
  return { x: cx + (a - W / 2) / scale, z: cz + (b - H / 2) / scale };
}

function syncReducedMotionDom() {
  const reduced = detectReducedMotion();
  if (appRoot) {
    appRoot.setAttribute('data-reduced-motion', reduced ? 'reduce' : 'no-preference');
    appRoot.setAttribute('data-wind-mode', !playing ? 'static' : 'animated');
  }
  return reduced;
}

// Style status bar, warnings, attribution, and degraded notices
function renderMapStatusBar() {
  const meta = getStyleMetadata(activeStyleId);
  const warnEl = el('style-warning');
  const degEl = el('degraded-notice');
  const attrEl = el('map-attribution');

  if (warnEl) {
    let warnMsg = '';
    if (activeStyleId === 'nautical') {
      warnMsg = meta.warning || 'Not for navigation';
    } else if (activeStyleId === 'terrain') {
      warnMsg = 'NAVD88 · Not for navigation';
    } else if (activeStyleId === 'satellite') {
      warnMsg = meta.disclaimer || 'Spring 2023 orthoimagery (+4.35 ft NAVD88) — not a live tide gauge.';
    }
    warnEl.textContent = warnMsg;
    warnEl.hidden = !warnMsg;
  }

  if (degEl) {
    degEl.textContent = degradedNoticeText;
    degEl.hidden = !degradedNoticeText;
  }

  if (attrEl) {
    attrEl.textContent =
      meta.attribution || 'OpenStreetMap contributors · MassGIS · NOAA · Town of Provincetown';
  }

  document.querySelectorAll('[data-style]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.style === activeStyleId));
  });
  document.querySelectorAll('[data-unit]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.unit === activeDepthUnit));
  });
}

function setDegradedNotice(msg) {
  degradedNoticeText = msg || '';
  renderMapStatusBar();
}

// PII-safe stable-ID feature inspector
function renderInspectorPanel(feature) {
  inspectedFeature = feature || null;
  const panel = el('inspector-panel');
  const titleEl = el('inspector-title');
  const subEl = el('inspector-subtitle');
  const fieldsEl = el('inspector-fields');
  const warnEl = el('inspector-warning');
  if (!panel) return;
  if (!feature) {
    panel.hidden = true;
    return;
  }
  const model = formatInspectorFeature(feature, { unit: activeDepthUnit });
  if (titleEl) titleEl.textContent = model.title || 'Selected feature';
  if (subEl) subEl.textContent = model.subtitle || '';
  if (fieldsEl) {
    fieldsEl.replaceChildren();
    for (const f of model.fields || []) {
      const dt = document.createElement('dt');
      dt.textContent = f.label;
      const dd = document.createElement('dd');
      dd.textContent = f.value;
      fieldsEl.append(dt, dd);
    }
  }
  if (warnEl) {
    const warnText = (model.warnings || []).join(' ');
    warnEl.textContent = warnText;
    warnEl.hidden = !warnText;
  }
  panel.hidden = false;
}

function buildBuildingInspectorFeature(b) {
  let statePlane = null;
  try {
    const [e, n] = townWorldToEpsg2249(b.x, b.z);
    statePlane = `${e.toFixed(1)} E, ${n.toFixed(1)} N ftUS`;
  } catch {
    statePlane = null;
  }
  return {
    kind: 'building',
    id: b.id,
    layer: 'buildings',
    edition: catalogAssets.find((a) => a.id === 'local.buildings')?.edition,
    coverage: 'Provincetown',
    properties: {
      struct_id: b.id,
      loc_id: b.loc_id,
      addr: b.addr || null,
      epsg2249: statePlane,
    },
  };
}

// Color ramps
const windRamp = [
  [72, 85, 190],
  [9, 142, 208],
  [16, 181, 137],
  [255, 192, 60],
  [238, 82, 67],
  [172, 37, 137],
];
function windColor(s) {
  const n = clamp(s / 10, 0, 5);
  const i = Math.min(4, Math.floor(n));
  return (
    'rgb(' +
    windRamp[i].map((v, k) => Math.round(v + (n - i) * (windRamp[i + 1][k] - v))).join(',') +
    ')'
  );
}

const waveRamp = [
  [12, 59, 94],
  [14, 116, 144],
  [20, 184, 166],
  [245, 158, 11],
  [234, 88, 12],
  [185, 28, 28],
];
function waveColor(ft) {
  const n = clamp(ft / 3, 0, 5);
  const i = Math.min(4, Math.floor(n));
  return (
    'rgb(' +
    waveRamp[i].map((v, k) => Math.round(v + (n - i) * (waveRamp[i + 1][k] - v))).join(',') +
    ')'
  );
}

// Choose the higher-contrast foreground on the actual interpolated RGB ramp.
function chartInk(fill) {
  const [r, g, b] = fill.match(/\d+/g).map((value) => {
    const c = Number(value) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? 'black' : 'white';
}

function pressureColor(mb) {
  const t = clamp((mb - 984) / 44, 0, 1);
  if (t < 0.5) {
    const u = t * 2;
    const r = Math.round(52 + u * (190 - 52));
    const g = Math.round(78 + u * (212 - 78));
    const b = Math.round(168 + u * (224 - 168));
    return `rgb(${r},${g},${b})`;
  }
  const u = (t - 0.5) * 2;
  const r = Math.round(190 + u * (229 - 190));
  const g = Math.round(212 + u * (196 - 212));
  const b = Math.round(224 + u * (150 - 224));
  return `rgb(${r},${g},${b})`;
}

// Layer visibility helpers
const showWindLayer = () =>
  activeLayer === 'wind' || (activeLayer === 'combined' && combinedOverlays.wind);
const showWaterLayer = () =>
  activeLayer === 'water' || (activeLayer === 'combined' && combinedOverlays.water);
const showPressureContours = () =>
  activeLayer === 'pressure' ||
  (activeLayer === 'wind' && windIsobars) ||
  (activeLayer === 'combined' && combinedOverlays.pressure);
const showPressureShading = () =>
  (activeLayer === 'pressure' && pressureOpts.shading) ||
  (activeLayer === 'combined' &&
    combinedOverlays.pressure &&
    !combinedOverlays.wind &&
    !combinedOverlays.waves);
const showWaveLayer = () =>
  activeLayer === 'waves' || (activeLayer === 'combined' && combinedOverlays.waves);

function buildIsobarIntervalSelect() {
  const sel = document.createElement('select');
  sel.setAttribute('aria-label', 'Isobar interval');
  for (const iv of [2, 4, 8]) {
    const opt = document.createElement('option');
    opt.value = String(iv);
    opt.textContent = `${iv} mb isobars`;
    if (pressureOpts.interval === iv) opt.selected = true;
    sel.append(opt);
  }
  sel.onchange = () => {
    pressureOpts.interval = +sel.value;
    update();
  };
  return sel;
}

function renderLayerOptions() {
  const container = el('layer-options');
  container.replaceChildren();

  if (activeLayer === 'wind') {
    const lbl = document.createElement('label');
    lbl.className = 'chip-check';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.setAttribute('data-wb-check', '');
    cb.checked = windIsobars;
    cb.onchange = () => {
      windIsobars = cb.checked;
      renderLayerOptions();
      update();
    };
    lbl.append(cb, 'Pressure isobars');
    container.append(lbl);
    if (windIsobars) {
      container.append(buildIsobarIntervalSelect());
    }
  } else if (activeLayer === 'water') {
    const note = document.createElement('span');
    note.className = 'muted';
    note.textContent = 'MacMillan DEM inundation shown inside local harbor coverage';
    container.append(note);
  } else if (activeLayer === 'pressure') {
    const shLbl = document.createElement('label');
    shLbl.className = 'chip-check';
    const shCb = document.createElement('input');
    shCb.type = 'checkbox';
    shCb.setAttribute('data-wb-check', '');
    shCb.checked = pressureOpts.shading;
    shCb.onchange = () => {
      pressureOpts.shading = shCb.checked;
      update();
    };
    shLbl.append(shCb, 'Shading');

    const trLbl = document.createElement('label');
    trLbl.className = 'chip-check';
    const trCb = document.createElement('input');
    trCb.type = 'checkbox';
    trCb.setAttribute('data-wb-check', '');
    trCb.checked = pressureOpts.track;
    trCb.onchange = () => {
      pressureOpts.track = trCb.checked;
      update();
    };
    trLbl.append(trCb, 'Storm track');

    container.append(shLbl, buildIsobarIntervalSelect());
    if (simulation) container.append(trLbl);
  } else if (activeLayer === 'waves') {
    container.append(buildWaveComponentPicker());
    const guideBtn = document.createElement('button');
    guideBtn.type = 'button';
    guideBtn.textContent = 'Wave model guide';
    guideBtn.onclick = () => openWaveGuide(activeWave()[0]);
    container.append(guideBtn);
  } else if (activeLayer === 'combined') {
    const items = [
      ['wind', 'Wind'],
      ['water', 'Water'],
      ['pressure', 'Pressure'],
      ['waves', 'Waves'],
    ];
    for (const [key, label] of items) {
      if (!simulation && key === 'water') continue;
      const lbl = document.createElement('label');
      lbl.className = 'chip-check';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.setAttribute('data-wb-check', '');
      cb.checked = combinedOverlays[key];
      cb.onchange = () => {
        combinedOverlays[key] = cb.checked;
        renderLayerOptions();
        update();
      };
      lbl.append(cb, label);
      container.append(lbl);
    }
    if (combinedOverlays.pressure) {
      container.append(buildIsobarIntervalSelect());
    }
    if (combinedOverlays.waves) {
      container.append(buildWaveComponentPicker());
    }
  }
}

function buildWaveComponentPicker() {
  const wrap = document.createElement('div');
  wrap.className = 'bar-group';
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', 'Wave component');
  const comps = [
    ['total', 'Total'],
    ['wind', 'Wind waves'],
    ['swell', 'Swell'],
  ];
  for (const [val, text] of comps) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = text;
    btn.setAttribute('aria-pressed', String(waveComponent === val));
    btn.onclick = () => {
      waveComponent = val;
      renderLayerOptions();
      modelList();
      update();
    };
    wrap.append(btn);
  }
  return wrap;
}

function makeBold(text, color) {
  const b = document.createElement('b');
  b.textContent = text;
  if (color) b.style.color = color;
  return b;
}

function makeScale(className, ticks) {
  const div = document.createElement('div');
  div.className = className;
  for (const t of ticks) {
    const sp = document.createElement('span');
    sp.textContent = String(t);
    div.append(sp);
  }
  return div;
}

function makeSwatchSpan(swatchStyle, text) {
  const sp = document.createElement('span');
  const sw = document.createElement('i');
  Object.assign(sw.style, swatchStyle);
  sp.append(sw, text);
  return sp;
}

function renderLegend() {
  const bar = el('legend-bar');
  bar.replaceChildren();

  if (showWindLayer()) {
    const wSpec = getWindLegendSpec({ model: activeWind()[0] });
    bar.append(
      makeBold('Wind sustained (kt)'),
      makeScale('scale', ['0', '10', '20', '30', '40', '50+']),
    );
    const note = document.createElement('span');
    note.textContent = `Gusts separate (${wSpec.gust.units}) · Barbs point upwind · White streaks move downwind`;
    bar.append(note);
  }
  if (showWaveLayer()) {
    const outCov = makeSwatchSpan(
      { background: '#2c3e4c', border: '1px dashed #94a3b8' },
      'Outside model coverage',
    );
    if (showWindLayer()) {
      bar.append(
        makeBold('Waves (ft)'),
        makeSwatchSpan(
          { background: '#06b6d4' },
          'Crests & arrow show travel direction (toward · color shading uses Wind)',
        ),
        outCov,
      );
    } else {
      const wvSpec = getWaveLegendSpec({}, waveComponent);
      bar.append(
        makeBold(`${wvSpec.label} (ft)`),
        makeScale('wave-scale', ['0', '3', '6', '9', '12', '15+']),
        makeSwatchSpan(
          { background: '#06b6d4' },
          `${wvSpec.period_measure} · ${wvSpec.source_resolution} · travel toward (never added to water level)`,
        ),
        outCov,
      );
    }
  }
  if (showPressureContours() || showPressureShading()) {
    bar.append(makeBold('Pressure (mb / hPa)'));
    if (showPressureShading()) {
      bar.append(makeScale('pressure-scale', ['984', '998', '1012', '1020', '1028']));
    }
    if (showPressureContours()) {
      bar.append(
        makeSwatchSpan(
          { width: '18px', height: '0', borderTop: '2px solid #1b364a' },
          `Isobars (${pressureOpts.interval} mb)`,
        ),
      );
      const hl = document.createElement('span');
      hl.append(makeBold('L', '#b91c1c'), ' Low · ', makeBold('H', '#1d4ed8'), ' High');
      bar.append(hl);
    }
  }
  if (showWaterLayer()) {
    bar.append(
      makeBold('Water (local DEM, ft MLLW)'),
      makeSwatchSpan({ background: '#e3bd80' }, 'Exposed flats'),
      makeSwatchSpan({ background: '#12e3ee' }, 'Extra water scenario'),
    );
    if (scale <= 0.025) {
      const localNote = document.createElement('span');
      localNote.textContent = 'Local DEM shown inside harbor box';
      bar.append(localNote);
    }
  }
  if (!bar.children.length) {
    const empty = document.createElement('span');
    empty.className = 'muted';
    empty.textContent = 'No map overlays selected — check an overlay above.';
    bar.append(empty);
  }
}

const raster = document.createElement('canvas');
const rc = raster.getContext('2d');
const field = document.createElement('canvas');
const fc = field.getContext('2d');
field.width = 64;
field.height = 38;

function pushCameraToMap() {
  if (!catalogApp) return;
  const ll = worldToLatLon(cx, cz);
  const z = scaleToZoom(scale);
  syncingToMap = true;
  try {
    catalogApp.setCamera({ center: [ll.lon, ll.lat], zoom: z, bearing: 0, pitch: 0 });
  } finally {
    syncingToMap = false;
  }
}

function syncCameraFromMap() {
  if (!activeMap || typeof activeMap.getCenter !== 'function') return;
  const c = activeMap.getCenter();
  const z = typeof activeMap.getZoom === 'function' ? activeMap.getZoom() : scaleToZoom(scale);
  if (!c || !Number.isFinite(c.lng) || !Number.isFinite(c.lat)) return;
  const wp = latLonToWorld(c.lat, c.lng);
  cx = wp.x;
  cz = wp.z;
  scale = zoomToScale(z);
  terrain = null;
}

function move() {
  const next = clampView(cx, cz, scale, W, H);
  cx = next.cx;
  cz = next.cz;
  scale = next.scale;
  terrain = null;
  pushCameraToMap();
  update();
}

function zoom(f, a = W / 2, b = H / 2) {
  setActivePreset(null);
  const p = world(a, b);
  const nextScale = clampView(cx, cz, scale * f, W, H).scale;
  scale = nextScale;
  cx = p.x - (a - W / 2) / scale;
  cz = p.z - (b - H / 2) / scale;
  move();
}

function locate(x, z, s) {
  cx = x;
  cz = z;
  scale = s;
  move();
}

function locateLocalAware(x, z, s, isLocal) {
  if (isLocal) {
    const wp = localToWorld(x, z);
    locate(wp.x, wp.z, s);
    return;
  }
  locate(x, z, s);
}

for (const btn of document.querySelectorAll('[data-preset]')) {
  btn.onclick = () => {
    setActivePreset(btn.dataset.preset);
    const view = getPresetView(btn.dataset.preset, W, H);
    if (view) locateLocalAware(view.cx, view.cz, view.scale, view.preset?.group === 'local');
  };
}

for (const btn of document.querySelectorAll('[data-layer]')) {
  btn.onclick = () => {
    activeLayer = btn.dataset.layer;
    document
      .querySelectorAll('[data-layer]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    renderLayerOptions();
    update();
  };
}

async function probeSatelliteImagery(token) {
  if (isOfflineNow()) {
    if (token === satelliteProbeToken && activeStyleId === 'satellite') {
      catalogApp?.triggerImageryFallback('offline');
    }
    return;
  }
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ac ? setTimeout(() => ac.abort(), 2000) : null;
  try {
    const res = await fetch(SATELLITE_PROBE_URL, {
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      signal: ac ? ac.signal : undefined,
    });
    if (timer) clearTimeout(timer);
    if (!res.ok && token === satelliteProbeToken && activeStyleId === 'satellite') {
      catalogApp?.triggerImageryFallback(`http_${res.status}`);
    }
  } catch {
    if (timer) clearTimeout(timer);
    if (token === satelliteProbeToken && activeStyleId === 'satellite') {
      catalogApp?.triggerImageryFallback('network_error');
    }
  }
}

async function switchBaseStyle(styleId) {
  const meta = getStyleMetadata(styleId);
  activeStyleId = meta.id;
  satelliteProbeToken += 1;
  const token = satelliteProbeToken;

  if (isOfflineNow()) {
    setDegradedNotice(
      activeStyleId === 'satellite'
        ? 'Imagery unavailable (offline) — showing vector fallback'
        : 'Offline vector fallback',
    );
  } else {
    setDegradedNotice('');
  }

  renderMapStatusBar();
  if (catalogApp) {
    await catalogApp.setStyle(activeStyleId);
  }
  if (activeStyleId === 'satellite') {
    probeSatelliteImagery(token);
  }
  drawMap();
  renderLegend();
}

for (const btn of document.querySelectorAll('[data-style]')) {
  btn.onclick = () => {
    void switchBaseStyle(btn.dataset.style);
  };
}

for (const btn of document.querySelectorAll('[data-unit]')) {
  btn.onclick = () => {
    const nextUnit = btn.dataset.unit === 'm' ? 'm' : 'ft';
    activeDepthUnit = nextUnit;
    if (catalogApp) {
      catalogApp.setDepthUnit(nextUnit);
    }
    renderMapStatusBar();
    if (inspectedFeature) renderInspectorPanel(inspectedFeature);
  };
}

function mapQuery() {
  let ll = worldToLatLon(cx, cz);
  let z = scaleToZoom(scale);
  if (usingMapLibre && activeMap && typeof activeMap.getCenter === 'function') {
    const c = activeMap.getCenter();
    if (c && Number.isFinite(c.lat) && Number.isFinite(c.lng)) {
      ll = { lat: c.lat, lon: c.lng };
    }
    if (typeof activeMap.getZoom === 'function') {
      const mz = activeMap.getZoom();
      if (Number.isFinite(mz)) z = mz;
    }
  }
  const qs = encodeViewState({
    lat: ll.lat,
    lon: ll.lon,
    zoom: z,
    style: activeStyleId,
    layers: [activeLayer],
    time: followNow ? undefined : cursorIso(time),
    unit: activeDepthUnit,
    featureId: selected?.id || inspectedFeature?.id || null,
  });
  const loc = safeReadSearchAndHash();
  const merged = new URLSearchParams(qs.startsWith('?') ? qs.slice(1) : qs);
  const existing = new URLSearchParams(loc.search);
  if (existing.has('check') && !merged.has('check')) {
    merged.set('check', existing.get('check'));
  }
  merged.set('mode', simulation ? 'simulation' : 'live');
  merged.set('wind', activeWind()[0]);
  merged.set('wave', activeWave()[0]);
  merged.set('component', waveComponent);
  merged.set('hours', hours);
  if (!selected) {
    const ll = pointToLonLat(point, pointIsLocal);
    merged.set('sample', [ll.lat.toFixed(7), ll.lon.toFixed(7)].join(','));
  }
  overlayPanel.share(merged);
  return merged;
}

function saveMap() {
  const params = mapQuery();
  for (const key of ['feature','sample','mode','check','time']) params.delete(key);
  return params.toString();
}

el('share-view').onclick = () => {
  const loc = safeReadSearchAndHash();
  const merged = mapQuery();
  const finalQuery = `?${merged.toString()}`;
  const finalHash = loc.hash === '#map' ? '#map' : '';
  const statusEl = el('share-status');
  if (window.woodblockKit?.embedded) {
    // The address bar belongs to WoodBlock, so copy a standalone link instead.
    const link = `${window.location.origin}${loc.pathname}${finalQuery}${finalHash}`;
    const say = (text) => {
      if (statusEl) statusEl.textContent = text;
    };
    if (!navigator.clipboard) say('Copying is unavailable in this browser');
    else
      navigator.clipboard.writeText(link).then(
        () => say('Link copied'),
        () => say('The browser blocked copying. Try again.'),
      );
    return;
  }
  safeReplaceUrl(finalQuery, finalHash);
  if (statusEl) {
    statusEl.textContent = `Share link updated (${activeStyleId}, z${merged.get("z")})`;
  }
};

el('clear-inspector').onclick = () => {
  renderInspectorPanel(null);
  catalogApp?.selector?.clear();
};

el('focus').onclick = () => {
  setActivePreset(null);
  const target = selected || point;
  const inLocal = Boolean(selected) || pointIsLocal;
  const s = inLocal
    ? Math.min(W / 420, H / 340)
    : Math.max(scale, Math.min(W / 320000, H / 220000));
  locateLocalAware(target.x, target.z, s, inLocal);
};
el('plus').onclick = () => zoom(1.6);
el('minus').onclick = () => zoom(1 / 1.6);

function terrainImage(level, extra, showInundation) {
  const w = raster.width;
  const h = raster.height;
  if (!w || !h) return;
  if (!terrain) {
    terrain = new Float32Array(w * h);
    let p00;
    let p10;
    let p01;
    if (usingMapLibre && activeMap && typeof activeMap.unproject === 'function') {
      const ll00 = activeMap.unproject([0, 0]);
      const ll10 = activeMap.unproject([W, 0]);
      const ll01 = activeMap.unproject([0, H]);
      p00 = lonLatToLocal(ll00.lng, ll00.lat);
      p10 = lonLatToLocal(ll10.lng, ll10.lat);
      p01 = lonLatToLocal(ll01.lng, ll01.lat);
    } else {
      const w00 = world(0, 0);
      const w10 = world(W, 0);
      const w01 = world(0, H);
      p00 = worldToLocal(w00.x, w00.z);
      p10 = worldToLocal(w10.x, w10.z);
      p01 = worldToLocal(w01.x, w01.z);
    }
    const dux = p10.x - p00.x;
    const duz = p10.z - p00.z;
    const dvx = p01.x - p00.x;
    const dvz = p01.z - p00.z;
    for (let j = 0; j < h; j++) {
      const v = (j + 0.5) / h;
      const bx = p00.x + v * dvx;
      const bz = p00.z + v * dvz;
      for (let i = 0; i < w; i++) {
        const u = (i + 0.5) / w;
        terrain[j * w + i] = reach(bx + u * dux, bz + u * duz);
      }
    }
  }
  const img = rc.createImageData(w, h);
  const pixels = new Uint32Array(img.data.buffer);
  for (let i = 0; i < pixels.length; i++) {
    const v = terrain[i];
    if (!isFinite(v)) {
      pixels[i] = 0x00000000;
    } else if (showInundation) {
      if (usingMapLibre) {
        // Keep dry land transparent over MapLibre basemap; highlight wet, extra-water, and exposed flats
        pixels[i] =
          v <= level
            ? 0x802a1d10
            : v <= level + extra
              ? 0xd8eee310
              : v <= 10
                ? 0x7080bde3
                : 0x00000000;
      } else {
        pixels[i] =
          v <= level
            ? 0x151a100c
            : v <= level + extra
              ? 0xf7eee310
              : v <= 10
                ? 0xf580bde3
                : 0xdbdfece6;
      }
    } else {
      pixels[i] = usingMapLibre ? 0x00000000 : v <= 5.2 ? 0x00000000 : 0x88dfece6;
    }
  }
  rc.putImageData(img, 0, 0);

  const [x0, z0] = screenLocal(LOCAL_BOUNDS.minX, LOCAL_BOUNDS.minZ);
  const [x1, z1] = screenLocal(LOCAL_BOUNDS.maxX, LOCAL_BOUNDS.maxZ);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, z0, x1 - x0, z1 - z0);
  ctx.clip();
  ctx.drawImage(raster, 0, 0, W, H);
  ctx.restore();
}

const FALLBACK_STYLE_PALETTES = {
  forecast: { ocean: '#133a4f', land: '#dce5e1', landTinted: '#dde6e2cc', stroke: '#537280' },
  nautical: { ocean: '#cce7f2', land: '#ebe4d1', landTinted: '#ebe4d1dd', stroke: '#6c6858' },
  satellite: { ocean: '#0f283a', land: '#2d4137', landTinted: '#2d4137dd', stroke: '#7fa192' },
  terrain: { ocean: '#18445c', land: '#d7e3d4', landTinted: '#d7e3d4cc', stroke: '#526f5e' },
};

function drawMap() {
  if (!W || !H) return;
  const mWind = activeWind()[0];
  const mWave = activeWave()[0];
  const palette = FALLBACK_STYLE_PALETTES[activeStyleId] || FALLBACK_STYLE_PALETTES.forecast;

  if (usingMapLibre) {
    ctx.clearRect(0, 0, W, H);
  } else {
    // 1. Offline 2D fallback ocean base fill
    ctx.fillStyle = palette.ocean;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Scalar field shading (semi-transparent over MapLibre so basemap/chart/imagery remain visible)
  const overlayAlpha = usingMapLibre ? (activeStyleId === 'forecast' ? 0.44 : 0.34) : 1.0;

  if (showWindLayer()) {
    for (let i = 0; i < 64; i++) {
      for (let j = 0; j < 38; j++) {
        const p = world(((i + 0.5) * W) / 64, ((j + 0.5) * H) / 38);
        const { lat, lon } = worldToLatLon(p.x, p.z);
        const speed = provider.getWind(time, mWind, lat, lon, p).speed;
        fc.fillStyle = Number.isFinite(speed) ? windColor(speed) : '#314957';
        fc.fillRect(i, j, 1, 1);
      }
    }
    ctx.save();
    ctx.globalAlpha = overlayAlpha;
    ctx.drawImage(field, 0, 0, W, H);
    ctx.restore();
  } else if (showWaveLayer()) {
    for (let i = 0; i < 64; i++) {
      for (let j = 0; j < 38; j++) {
        const p = world(((i + 0.5) * W) / 64, ((j + 0.5) * H) / 38);
        const { lat, lon } = worldToLatLon(p.x, p.z);
        const wv = provider.getWave(time, mWave, lat, lon, waveComponent, false);
        fc.fillStyle = wv.available ? waveColor(wv.heightFt) : '#2c3e4c';
        fc.fillRect(i, j, 1, 1);
      }
    }
    ctx.save();
    if (usingMapLibre) {
      // Clip wave shading strictly to water so MapLibre land tiles stay uncovered
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      for (const poly of LAND_POLYGONS) {
        poly.ring.forEach(([lon, lat], idx) => {
          const wp = latLonToWorld(lat, lon);
          const [sx, sy] = screen(wp.x, wp.z);
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
      }
      ctx.clip('evenodd');
    }
    ctx.globalAlpha = usingMapLibre ? 0.52 : 1.0;
    ctx.drawImage(field, 0, 0, W, H);
    ctx.restore();
  } else if (showPressureShading()) {
    for (let i = 0; i < 64; i++) {
      for (let j = 0; j < 38; j++) {
        const p = world(((i + 0.5) * W) / 64, ((j + 0.5) * H) / 38);
        const { lat, lon } = worldToLatLon(p.x, p.z);
        const mb = provider.getPressure(time, mWind, lat, lon);
        fc.fillStyle = Number.isFinite(mb) ? pressureColor(mb) : '#314957';
        fc.fillRect(i, j, 1, 1);
      }
    }
    ctx.save();
    ctx.globalAlpha = usingMapLibre ? 0.38 : 1.0;
    ctx.drawImage(field, 0, 0, W, H);
    ctx.restore();
  }

  // 3. Offline 2D fallback land polygons from catalog land-mask.mjs (skipped when MapLibre renders basemap)
  if (!usingMapLibre) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cz);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const landFill = showWaveLayer()
      ? palette.land
      : showWindLayer() || showPressureShading()
        ? palette.landTinted
        : palette.land;
    ctx.fillStyle = landFill;
    ctx.strokeStyle = palette.stroke;
    ctx.lineWidth = Math.max(0.8 / scale, 0.5);
    for (const l of landShapes) {
      ctx.fill(l.path);
      ctx.stroke(l.path);
    }
    ctx.restore();
  }

  if (simulation && showWaveLayer()) drawWaveCoverageMask();

  // 4. Local MacMillan DEM inundation & selected building highlight
  const [lx0, lz0] = screenLocal(LOCAL_BOUNDS.minX, LOCAL_BOUNDS.minZ);
  const [lx1, lz1] = screenLocal(LOCAL_BOUNDS.maxX, LOCAL_BOUNDS.maxZ);
  const localVisible = lx1 > 0 && lx0 < W && lz1 > 0 && lz0 < H;

  if (simulation && localVisible && (showWaterLayer() || (!usingMapLibre && scale > 0.025))) {
    terrainImage(provider.getWaterLevel(time).total, +el('extra').value, showWaterLayer());
  }

  if (usingMapLibre) {
    // Highlight the selected building footprint aligned directly via MapLibre screen projection
    if (localVisible && selected && overlayPanel.visible('buildings') && scale > 0.055) {
      ctx.save();
      ctx.beginPath();
      selected.ring.forEach(([rx, rz], idx) => {
        const [sx, sy] = screenLocal(rx, rz);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 219, 88, 0.72)';
      ctx.fill();
      ctx.strokeStyle = '#102c45';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    } else if (localVisible && !showWaterLayer() && lx1 - lx0 > 18 && scale <= 0.03) {
      ctx.save();
      ctx.strokeStyle = '#ffffff70';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1;
      ctx.strokeRect(lx0, lz0, lx1 - lx0, lz1 - lz0);
      ctx.restore();
    }
  } else {
    let roadLabel = null;
    if (localVisible && scale > 0.03) {
      const localCenter = worldToLocal(cx, cz);
      const affineAnchorX = clamp(localCenter.x, LOCAL_BOUNDS.minX, LOCAL_BOUNDS.maxX);
      const affineAnchorZ = clamp(localCenter.z, LOCAL_BOUNDS.minZ, LOCAL_BOUNDS.maxZ);
      const localAffine = localToWorldAffineAt(affineAnchorX, affineAnchorZ);
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cz);
      ctx.transform(
        localAffine.a,
        localAffine.b,
        localAffine.c,
        localAffine.d,
        localAffine.e,
        localAffine.f,
      );
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      let best = Infinity;
      for (const { path, name, width, pts } of roads) {
        const commercial = name === 'Commercial Street';
        ctx.lineWidth = Math.max(0.65 / scale, width * 0.76);
        ctx.strokeStyle = commercial ? '#fff7d9' : '#ffffffcb';
        ctx.stroke(path);
        if (commercial) {
          for (let i = 1; i < pts.length; i++) {
            const [x, z] = pts[i];
            const [u, v] = pts[i - 1];
            const d = Math.hypot(x - localCenter.x, z - localCenter.z);
            if (d < best) {
              best = d;
              roadLabel = [x, z, Math.atan2(z - v, x - u)];
            }
          }
        }
      }
      if (scale > 0.055) {
        ctx.lineWidth = 0.7 / scale;
        for (const b of homes) {
          if (
            Math.abs(b.x - localCenter.x) > W / 2 / scale + b.r + 32 ||
            Math.abs(b.z - localCenter.z) > H / 2 / scale + b.r + 32
          )
            continue;
          ctx.fillStyle = '#324b5cbb';
          ctx.fill(b.path);
          if (scale > 0.13) {
            ctx.strokeStyle = '#ffffffcb';
            ctx.stroke(b.path);
          }
        }
      }
      ctx.restore();
      if (selected && scale > 0.055) {
        ctx.save();
        ctx.beginPath();
        selected.ring.forEach(([rx, rz], idx) => {
          const [sx, sy] = screenLocal(rx, rz);
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fillStyle = '#ffdb58';
        ctx.fill();
        ctx.strokeStyle = '#102c45';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    } else if (localVisible && lx1 - lx0 > 18) {
      ctx.save();
      ctx.strokeStyle = '#ffffff70';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1;
      ctx.strokeRect(lx0, lz0, lx1 - lx0, lz1 - lz0);
      ctx.restore();
    }

    if (roadLabel && scale > 0.085) {
      let [x, z, a] = roadLabel;
      if (Math.cos(a) < 0) a += Math.PI;
      ctx.save();
      ctx.translate(...screenLocal(x, z));
      ctx.rotate(a);
      ctx.textAlign = 'center';
      ctx.font = '600 12px system-ui';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#fff9e8';
      ctx.fillStyle = '#394752';
      ctx.strokeText('Commercial Street', 0, 4);
      ctx.fillText('Commercial Street', 0, 4);
      ctx.restore();
    }

    // 5. Fallback regional place labels (only when offline 2D fallback canvas is active)
    const spanFt = W / scale;
    ctx.save();
    ctx.textAlign = 'center';
    for (const pl of FALLBACK_PLACE_LABELS) {
      if (spanFt < pl.minSpanFt || spanFt > pl.maxSpanFt) continue;
      const wp = latLonToWorld(pl.lat, pl.lon);
      const [sx, sy] = screen(wp.x, wp.z);
      if (sx < -40 || sx > W + 40 || sy < -20 || sy > H + 20) continue;
      ctx.font = pl.kind === 'water' ? 'italic 600 11px system-ui' : '600 11px system-ui';
      ctx.lineWidth = 3;
      ctx.strokeStyle = pl.kind === 'water' ? '#0e2d3fcc' : '#f4f8facc';
      ctx.fillStyle = pl.kind === 'water' ? '#cfe8f3' : '#183749';
      ctx.strokeText(pl.name, sx, sy);
      ctx.fillText(pl.name, sx, sy);
    }
    ctx.restore();
  }

  // 6. Pressure isobars, storm track, and H/L centers
  lastContourCount = 0;
  if (showPressureContours()) {
    drawPressureOverlay(mWind);
  }

  // Caption
  const activeModel = activeLayer === 'waves' ? mWave : mWind;
  const ptLL = pointToLonLat(point, pointIsLocal);
  const pRead = provider.getPressureReading(time, mWind, ptLL.lat, ptLL.lon);
  const contourNote =
    showPressureContours() && lastContourCount === 0
      ? ' · No isobar in view (point reading active)'
      : '';
  if (!simulation) {
    const pressure = Number.isFinite(pRead.mb) ? pRead.mb.toFixed(1) + ' mb' : 'Pressure unavailable';
    el('caption').textContent = [activeModel, stampFmt.format(utcMs(time)), pressure].join(' · ');
    renderLiveDetails();
  } else el('caption').textContent = `${activeModel} · ${clock(time)} ET · ${provider
    .getWaterLevel(time)
    .total.toFixed(1)} ft · ${pRead.mb.toFixed(1)} mb${contourNote}`;

  drawBarbs();
  particles(0);
}

function drawWaveCoverageMask() {
  const sw = latLonToWorld(WAVE_COVERAGE_BOUNDS.minLat, WAVE_COVERAGE_BOUNDS.minLon);
  const ne = latLonToWorld(WAVE_COVERAGE_BOUNDS.maxLat, WAVE_COVERAGE_BOUNDS.maxLon);
  const [sx0, sy0] = screen(sw.x, sw.z);
  const [sx1, sy1] = screen(ne.x, ne.z);
  const left = Math.min(sx0, sx1);
  const right = Math.max(sx0, sx1);
  const top = Math.min(sy0, sy1);
  const bottom = Math.max(sy0, sy1);

  if (left <= 0 && top <= 0 && right >= W && bottom >= H) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.rect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
  ctx.clip('evenodd');
  ctx.fillStyle = 'rgba(22, 40, 54, 0.52)';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let d = -H; d < W + H; d += 14) {
    ctx.moveTo(d, 0);
    ctx.lineTo(d + H, H);
  }
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
  ctx.setLineDash([]);

  const strips = [
    { x: 0, y: 0, w: Math.min(W, left), h: H },
    { x: Math.max(0, right), y: 0, w: Math.max(0, W - right), h: H },
    { x: 0, y: 0, w: W, h: Math.min(H, top) },
    { x: 0, y: Math.max(0, bottom), w: W, h: Math.max(0, H - bottom) },
  ];
  let best = strips[0];
  for (const s of strips) {
    if (s.w * s.h > best.w * best.h) best = s;
  }
  if (best.w >= 110 && best.h >= 30) {
    const cxLbl = best.x + best.w / 2;
    const cyLbl = best.y + best.h / 2;
    ctx.font = '600 11px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines =
      best.w >= 180 ? ['Outside wave model coverage'] : ['Outside wave', 'model coverage'];
    lines.forEach((line, idx) => {
      const ly = cyLbl + (idx - (lines.length - 1) / 2) * 14;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#0f2534ee';
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeText(line, cxLbl, ly);
      ctx.fillText(line, cxLbl, ly);
    });
  }
  ctx.restore();
}

function drawPressureOverlay(mWind) {
  if (pressureOpts.track && activeLayer === 'pressure') {
    const track = provider.getLowTrack(mWind);
    ctx.save();
    ctx.beginPath();
    track.forEach((pt, idx) => {
      const wp = latLonToWorld(pt.lat, pt.lon);
      const [sx, sy] = screen(wp.x, wp.z);
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.strokeStyle = '#991b1b99';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const pt of track) {
      const wp = latLonToWorld(pt.lat, pt.lon);
      const [sx, sy] = screen(wp.x, wp.z);
      if (sx < -10 || sx > W + 10 || sy < -10 || sy > H + 10) continue;
      ctx.fillStyle = pt.t === Math.round(time / 3) * 3 ? '#b91c1c' : '#ffffff';
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  const cols = 48;
  const rows = 30;
  const values = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const p = world((i * W) / (cols - 1), (j * H) / (rows - 1));
      const { lat, lon } = worldToLatLon(p.x, p.z);
      values[j * cols + i] = provider.getPressure(time, mWind, lat, lon);
    }
  }

  const iv = pressureOpts.interval;
  const levels = [];
  for (let lv = 960; lv <= 1044; lv += iv) levels.push(lv);

  const contours = extractIsobars(values, cols, rows, levels);
  lastContourCount = contours.length;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const c of contours) {
    ctx.beginPath();
    c.points.forEach(([u, v], idx) => {
      const sx = (u / (cols - 1)) * W;
      const sy = (v / (rows - 1)) * H;
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.strokeStyle = '#ffffffaa';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#18384c';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (c.points.length >= 4) {
      const mid = c.points[Math.floor(c.points.length / 2)];
      const lx = (mid[0] / (cols - 1)) * W;
      const ly = (mid[1] / (rows - 1)) * H;
      if (lx > 24 && lx < W - 24 && ly > 18 && ly < H - 18) {
        ctx.font = '700 11px system-ui';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#fffffff0';
        ctx.fillStyle = '#143347';
        ctx.strokeText(String(c.level), lx, ly + 4);
        ctx.fillText(String(c.level), lx, ly + 4);
      }
    }
  }

  for (const c of provider.getPressureCenters(time, mWind)) {
    const wp = latLonToWorld(c.lat, c.lon);
    const [sx, sy] = screen(wp.x, wp.z);
    if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
    const isLow = c.type === 'L';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.strokeStyle = isLow ? '#b91c1c55' : '#1d4ed855';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(sx - 24, sy - 19, 48, 38, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '800 20px system-ui';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'white';
    ctx.fillStyle = isLow ? '#b91c1c' : '#1d4ed8';
    ctx.strokeText(c.type, sx, sy);
    ctx.fillText(c.type, sx, sy);
    ctx.font = '700 11px system-ui';
    ctx.strokeText(`${Math.round(c.mb)} mb`, sx, sy + 14);
    ctx.fillText(`${Math.round(c.mb)} mb`, sx, sy + 14);
  }
  ctx.restore();
}

function drawBarbs() {
  bc.clearRect(0, 0, W, H);
  const inLocalPt = Boolean(selected) || pointIsLocal;
  const [a, b] = inLocalPt ? screenLocal(point.x, point.z) : screen(point.x, point.z);
  const ptLL = pointToLonLat(point, inLocalPt);

  bc.save();
  bc.translate(a, b);

  if (showWindLayer()) {
    activeWind().forEach((m, i) => {
      const { speed, deg } = provider.getWind(time, m, ptLL.lat, ptLL.lon, point);
      if (!Number.isFinite(speed + deg)) return;
      const length = 42 + i * 16;
      bc.save();
      bc.rotate(deg * RAD);
      bc.beginPath();
      bc.moveTo(0, 0);
      bc.lineTo(0, -length);
      for (let n = Math.round(speed / 5), j = 0; n > 0; n -= 2, j++) {
        const y = -length + 6 * j;
        bc.moveTo(0, y);
        bc.lineTo(n === 1 ? 7 : 14, y - (n === 1 ? 4 : 8));
      }
      bc.lineWidth = 5;
      bc.strokeStyle = 'white';
      bc.stroke();
      bc.lineWidth = 2.5;
      bc.strokeStyle = provider.windModels[m][3];
      bc.stroke();
      bc.restore();
    });
  }

  if (showWaveLayer()) {
    const isLand = !atPier() && isCatalogLand(ptLL.lat, ptLL.lon);
    const wv = provider.getWave(time, activeWave()[0], ptLL.lat, ptLL.lon, waveComponent, isLand);
    if (wv.available && Number.isFinite(wv.towardDeg)) {
      bc.save();
      bc.rotate(wv.towardDeg * RAD);
      bc.beginPath();
      bc.moveTo(0, 0);
      bc.lineTo(0, -48);
      bc.moveTo(-8, -36);
      bc.lineTo(0, -50);
      bc.lineTo(8, -36);
      bc.lineWidth = 6;
      bc.strokeStyle = '#092d43';
      bc.stroke();
      bc.lineWidth = 3;
      bc.strokeStyle = '#22d3ee';
      bc.stroke();
      bc.restore();
    }
  }

  if (selected) {
    bc.fillStyle = '#ffdb58';
    bc.strokeStyle = '#102e40';
    bc.lineWidth = 4;
    bc.beginPath();
    bc.arc(0, 0, 5, 0, Math.PI * 2);
    bc.stroke();
    bc.strokeStyle = 'white';
    bc.lineWidth = 2;
    bc.stroke();
    bc.fill();
  } else {
    bc.fillStyle = '#102e40';
    bc.strokeStyle = 'white';
    bc.lineWidth = 3;
    bc.beginPath();
    bc.arc(0, 0, 5, 0, Math.PI * 2);
    bc.fill();
    bc.stroke();
  }
  bc.restore();

  if (selected && scale > 0.03 && a > -20 && a < W + 20 && b > -20 && b < H + 20) {
    bc.font = '600 12px system-ui';
    const name = selected.addr || selected.id;
    const length = bc.measureText(name).width + 18;
    const left = clamp(a - length - 25, 6, W - length - 5);
    const top = clamp(b + 20, 50, H - 74);
    bc.fillStyle = '#102e40';
    bc.fillRect(left, top, length, 24);
    bc.fillStyle = 'white';
    bc.fillText(name, left + 9, top + 16);
  }

  const sb = formatScaleBar(scale);
  bc.fillStyle = '#123044dd';
  bc.fillRect(W - 130, H - 42, 122, 34);
  bc.fillStyle = 'white';
  bc.font = '11px system-ui';
  bc.textAlign = 'start';
  bc.fillText(`${sb.label}   ↑ N`, W - 122, H - 26);
  bc.fillRect(W - 122, H - 19, Math.min(106, sb.px), 2);
}

const seeds = Array.from({ length: 420 }, () => [Math.random(), Math.random(), Math.random()]);
const waveSeeds = Array.from({ length: 130 }, () => [Math.random(), Math.random(), Math.random()]);
let playing = !detectReducedMotion();
let last = 0;

function particles(dt) {
  if (!W || !H) return;
  fx.clearRect(0, 0, W, H);
  if (detectReducedMotion()) {
    return;
  }

  if (showWindLayer()) {
    const mWind = activeWind()[0];
    for (const seed of seeds) {
      let [x, y, q] = seed;
      const p = world(x * W, y * H);
      const { lat, lon } = worldToLatLon(p.x, p.z);
      const { speed, deg } = provider.getWind(time, mWind, lat, lon, p);
      if (!Number.isFinite(speed + deg)) continue;
      const dx = -Math.sin(deg * RAD);
      const dy = Math.cos(deg * RAD);
      const len = (0.34 + q) * speed;
      seed[0] = (x + (dt * dx * speed * 2) / W + 1) % 1;
      seed[1] = (y + (dt * dy * speed * 2) / H + 1) % 1;
      const a = x * W;
      const b = y * H;
      const grad = fx.createLinearGradient(a, b, a - dx * len, b - dy * len);
      grad.addColorStop(0, '#fff');
      grad.addColorStop(1, '#ffffff00');
      fx.globalAlpha = scale > 0.5 ? 0.45 : 0.78;
      fx.strokeStyle = grad;
      fx.lineWidth = 1.6;
      fx.beginPath();
      fx.moveTo(a, b);
      fx.lineTo(a - dx * len, b - dy * len);
      fx.stroke();
    }
  }

  if (showWaveLayer()) {
    const mWave = activeWave()[0];
    const sw = latLonToWorld(WAVE_COVERAGE_BOUNDS.minLat, WAVE_COVERAGE_BOUNDS.minLon);
    const ne = latLonToWorld(WAVE_COVERAGE_BOUNDS.maxLat, WAVE_COVERAGE_BOUNDS.maxLon);
    const [sx0, sy0] = screen(sw.x, sw.z);
    const [sx1, sy1] = screen(ne.x, ne.z);
    const left = Math.min(sx0, sx1);
    const right = Math.max(sx0, sx1);
    const top = Math.min(sy0, sy1);
    const bottom = Math.max(sy0, sy1);

    fx.save();
    fx.beginPath();
    fx.rect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
    fx.clip();

    fx.beginPath();
    fx.rect(0, 0, W, H);
    for (const poly of LAND_POLYGONS) {
      poly.ring.forEach(([lon, lat], idx) => {
        const wp = latLonToWorld(lat, lon);
        const [sx, sy] = screen(wp.x, wp.z);
        if (idx === 0) fx.moveTo(sx, sy);
        else fx.lineTo(sx, sy);
      });
      fx.closePath();
    }
    fx.clip('evenodd');

    fx.globalAlpha = 0.85;
    for (const seed of waveSeeds) {
      let [x, y, q] = seed;
      const p = world(x * W, y * H);
      const { lat, lon } = worldToLatLon(p.x, p.z);
      let isDryLocal = false;
      if (lat > 42.01 && lat < 42.11 && lon > -70.28 && lon < -70.12) {
        const localP = lonLatToLocal(lon, lat);
        isDryLocal = isInLocalDemCoverage(localP.x, localP.z) && reach(localP.x, localP.z) > 5.2;
      }
      const isLand = isDryLocal || isCatalogLand(lat, lon);
      const wv = provider.getWave(time, mWave, lat, lon, waveComponent, isLand);
      if (!wv.available || !Number.isFinite(wv.towardDeg + wv.periodSec)) {
        if (dt > 0) {
          seed[0] = (x + 0.013) % 1;
          seed[1] = (y + 0.017) % 1;
        }
        continue;
      }
      const rad = wv.towardDeg * RAD;
      const dx = Math.sin(rad);
      const dy = -Math.cos(rad);
      const speedPx = 12 + wv.periodSec * 2.2;
      seed[0] = (x + (dt * dx * speedPx) / W + 1) % 1;
      seed[1] = (y + (dt * dy * speedPx) / H + 1) % 1;
      const a = x * W;
      const b = y * H;
      const crestHalf = 6 + Math.min(10, wv.heightFt * 0.8) + q * 3;
      fx.save();
      fx.translate(a, b);
      fx.rotate(rad);
      fx.strokeStyle = '#67e8f9';
      fx.lineWidth = 2.2;
      fx.beginPath();
      fx.moveTo(-crestHalf, 2);
      fx.quadraticCurveTo(0, -3, crestHalf, 2);
      fx.stroke();
      fx.restore();
    }
    fx.restore();
  }
  fx.globalAlpha = 1;
}

function frame(now) {
  if (W && playing && now - last > 32) {
    particles(Math.min(0.1, (now - last) / 1000));
    last = now;
  }
  requestAnimationFrame(frame);
}

function playback() {
  el('play').textContent = playing ? 'Pause' : 'Play';
  el('play').setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation');
  syncReducedMotionDom();
}
el('play').onclick = () => {
  playing = !playing;
  playback();
  if (!playing) particles(0);
};
playback();
requestAnimationFrame(frame);

try {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', () => {
      if (mq.matches) playing = false;
      playback();
    });
  }
} catch {
  // Ignore unsupported matchMedia listeners.
}

function pick(b, p, extraFeature = null, isLocal = Boolean(b)) {
  selected = b || null;
  if (b) lastProperty = b;
  point = p;
  pointIsLocal = Boolean(b) || Boolean(isLocal);
  el('address').value = b?.addr || '';
  if (extraFeature) {
    renderInspectorPanel(extraFeature);
  } else if (b) {
    renderInspectorPanel(buildBuildingInspectorFeature(b));
  } else {
    renderInspectorPanel(null);
  }
  update();
}

const addresses = new Map();
function indexAddresses() {
  for (const b of homes
    .filter((b) => b.addr)
    .sort((a, b) => a.addr.localeCompare(b.addr, 'en', { numeric: true }))) {
    const name = b.addr + ' · ' + b.id;
    addresses.set(name, b);
    const option = document.createElement('option');
    option.value = name;
    el('addresses').append(option);
  }
  el('address').disabled = !homes.length;
}
indexAddresses();
el('address').onfocus = (e) => e.target.select();
el('address').onchange = (e) => {
  const val = e.target.value.trim();
  let b =
    addresses.get(val) || homes.find((h) => h.addr?.toLowerCase() === val.toLowerCase());
  if (!b) {
    // Support condo unit notation such as "25-UA1 Tremont St" -> "25 Tremont St"
    const condoMatch = val.match(/^(\d+)-[A-Za-z0-9]+\s+(.+)$/);
    if (condoMatch) {
      const normalized = `${condoMatch[1]} ${condoMatch[2]}`.toLowerCase();
      b = homes.find((h) => h.addr?.toLowerCase() === normalized);
    }
  }
  if (b) {
    pick(b, { x: b.x, z: b.z }, null, true);
    el('focus').click();
  } else {
    el('address').value = selected?.addr || '';
    el('reading').textContent = 'No match. Choose a listed address or tap the map.';
  }
};

el('inspect-center').onclick = () => {
  const x = W / 2;
  const y = H / 2;
  const hits = usingMapLibre && activeMap.getStyle() ? activeMap.queryRenderedFeatures([x, y]) : [];
  handleMapClickAtScreen(x, y, hits);
  const target = el('inspector-panel').hidden ? el('reading') : el('inspector-panel');
  target.focus();
};

function handleMapClickAtScreen(sx, sy, renderedHits = null) {
  let p = world(sx, sy);
  let isLocalClick = false;
  let b = null;
  let ll;
  if (usingMapLibre && activeMap && typeof activeMap.unproject === 'function') {
    ll = activeMap.unproject([sx, sy]);
  } else {
    const wll = worldToLatLon(p.x, p.z);
    ll = { lng: wll.lon, lat: wll.lat };
  }
  if (ll && Number.isFinite(ll.lng) && Number.isFinite(ll.lat)) {
    const localCandidate = lonLatToLocal(ll.lng, ll.lat);
    if (isInLocalDemCoverage(localCandidate.x, localCandidate.z)) {
      p = localCandidate;
      isLocalClick = true;
    }
    if ((!usingMapLibre || overlayPanel.visible('buildings')) && Math.abs(localCandidate.x) <= 22000 && Math.abs(localCandidate.z) <= 16000) {
      b =
        homes.find(
          (h) =>
            Math.hypot(h.x - localCandidate.x, h.z - localCandidate.z) < h.r + 1 &&
            pointInRing(localCandidate.x, localCandidate.z, h.ring),
        ) || null;
      if (b) {
        p = localCandidate;
        isLocalClick = true;
      }
    }
  }

  let inspected = null;
  if (!b && Array.isArray(renderedHits) && renderedHits.length > 0) {
    const primary = selectFeatureAtPoint(renderedHits);
    if (primary) {
      const props = primary.properties || {};
      const fid = primary.id ?? props.struct_id ?? props.uscg_ll_nr ?? props.id ?? null;
      inspected = {
        id: fid,
        layer: primary.layer?.id || primary.sourceLayer || 'feature',
        source: primary.source,
        sourceLayer: primary.sourceLayer,
        edition: catalogAssets.find((a) => a.id === primary.source)?.edition,
        published_at: loadedCatalogResolver?.manifest?.published_at,
        properties: inspectionFields(props),
      };
    }
  }

  pick(b, p, inspected, Boolean(b) || isLocalClick);
  if (sx < 95 || sy < 112 || sx > W - 95 || sy > H - 98) {
    setActivePreset(null);
    locateLocalAware(p.x, p.z, scale, Boolean(b) || isLocalClick);
  }
}

// Attach WebGL context-loss / restoration recovery on any canvas inside #map
function attachContextRecovery(canvas) {
  if (!canvas || canvas.dataset.ctxRecoveryBound === '1') return;
  canvas.dataset.ctxRecoveryBound = '1';
  canvas.addEventListener(
    'webglcontextlost',
    (ev) => {
      if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
      setDegradedNotice('Recovering WebGL map context…');
    },
    false,
  );
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      if (activeStyleId === 'satellite' && isOfflineNow()) {
        setDegradedNotice('Imagery unavailable (offline) — showing vector fallback');
      } else {
        setDegradedNotice(isOfflineNow() ? 'Offline vector fallback' : '');
      }
      try {
        activeMap?.resize?.();
        activeMap?.triggerRepaint?.();
      } catch {
        // Ignore recovery repaint errors on headless contexts.
      }
      drawMap();
    },
    false,
  );
}

attachContextRecovery(base);
attachContextRecovery(flow);
attachContextRecovery(barbs);

/**
 * Genuine offline 2D geographic map surface implementing the MapLibre camera,
 * projection, interaction, and event contract cleanly when offline or prior to
 * async MapLibre GL JS mount.
 */
function createFallbackGeographicMap(container) {
  const canvas = document.createElement('canvas');
  canvas.className = 'fallback-map-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  container.replaceChildren(canvas);
  attachContextRecovery(canvas);

  const listeners = new Map();
  const sources = new Map();
  const layers = new Map();
  const touches = new Map();
  let moved = false;
  let origin = [0, 0];

  function emit(evt, payload) {
    const set = listeners.get(evt);
    if (!set) return;
    for (const fn of Array.from(set)) {
      try {
        fn(payload);
      } catch {
        // Isolate listener errors.
      }
    }
  }

  canvas.onwheel = (e) => {
    e.preventDefault();
    zoom(Math.exp(-clamp(e.deltaY, -150, 150) * 0.003), e.offsetX, e.offsetY);
  };
  canvas.onpointerdown = (e) => {
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors.
    }
    touches.set(e.pointerId, [e.offsetX, e.offsetY]);
    moved = touches.size > 1;
    origin = [e.offsetX, e.offsetY];
  };
  canvas.onpointermove = (e) => {
    if (!touches.has(e.pointerId)) return;
    const [x, y] = touches.get(e.pointerId);
    const a = e.offsetX;
    const b = e.offsetY;
    const other = [...touches].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const [u, v] = other;
      zoom(Math.hypot(a - u, b - v) / Math.max(1, Math.hypot(x - u, y - v)), u, v);
    } else if (moved || Math.hypot(a - origin[0], b - origin[1]) > 4) {
      moved = true;
      setActivePreset(null);
      cx -= (a - x) / scale;
      cz -= (b - y) / scale;
      move();
    }
    touches.set(e.pointerId, [a, b]);
  };
  canvas.onpointercancel = (e) => touches.delete(e.pointerId);
  canvas.onpointerup = (e) => {
    touches.delete(e.pointerId);
    if (moved) return;
    handleMapClickAtScreen(e.offsetX, e.offsetY, null);
  };

  return {
    isFallbackCanvas: true,
    getCanvas: () => canvas,
    getCenter: () => {
      const ll = worldToLatLon(cx, cz);
      return { lng: ll.lon, lat: ll.lat };
    },
    getZoom: () => scaleToZoom(scale),
    getBearing: () => 0,
    getPitch: () => 0,
    project: ([lon, lat]) => {
      const wp = latLonToWorld(lat, lon);
      return { x: (wp.x - cx) * scale + W / 2, y: (wp.z - cz) * scale + H / 2 };
    },
    unproject: ([sx, sy]) => {
      const p = { x: cx + (sx - W / 2) / scale, z: cz + (sy - H / 2) / scale };
      const ll = worldToLatLon(p.x, p.z);
      return { lng: ll.lon, lat: ll.lat };
    },
    jumpTo(next) {
      if (next?.center) {
        const wp = latLonToWorld(Number(next.center[1]), Number(next.center[0]));
        cx = wp.x;
        cz = wp.z;
      }
      if (typeof next?.zoom === 'number') {
        scale = zoomToScale(next.zoom);
      }
      emit('move', {});
      emit('moveend', {});
    },
    zoomIn: () => zoom(1.6),
    zoomOut: () => zoom(1 / 1.6),
    setStyle() {
      sources.clear();
      layers.clear();
      queueMicrotask(() => emit('style.load', {}));
    },
    isStyleLoaded: () => true,
    getSource: (id) => sources.get(id),
    addSource: (id, def) => sources.set(id, def),
    removeSource: (id) => sources.delete(id),
    getLayer: (id) => layers.get(id),
    addLayer: (def) => layers.set(def.id, def),
    removeLayer: (id) => layers.delete(id),
    setLayoutProperty: () => {},
    setPaintProperty: () => {},
    setFilter: () => {},
    setFeatureState: () => {},
    queryRenderedFeatures: () => [],
    resize: () => {
      canvas.width = Math.max(1, W);
      canvas.height = Math.max(1, H);
    },
    triggerRepaint: () => drawMap(),
    on(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, new Set());
      listeners.get(evt).add(fn);
    },
    once(evt, fn) {
      const wrap = (payload) => {
        this.off(evt, wrap);
        fn(payload);
      };
      this.on(evt, wrap);
    },
    off(evt, fn) {
      listeners.get(evt)?.delete(fn);
    },
    remove() {
      listeners.clear();
    },
  };
}

function exposeWindowController(ctrl) {
  const origGetState = typeof ctrl.getState === 'function' ? ctrl.getState.bind(ctrl) : null;
  const getWindRenderMode = () => {
    const reduced = detectReducedMotion();
    const active = Boolean(playing);
    return {
      mode: active ? 'animated_particles' : 'static_barbs',
      animating: active,
      playing: active,
      paused: !active,
      static: !active,
      reducedMotion: reduced,
    };
  };
  const wrapped = Object.assign(ctrl, {
    getWindRenderMode,
    ...(origGetState
      ? {
          getState() {
            const state = origGetState();
            return {
              ...state,
              windRenderMode: getWindRenderMode(),
            };
          },
        }
      : {}),
  });
  window.__mapsApp = wrapped;
  window.__map = wrapped.map;
  window.map = wrapped.map;
  return wrapped;
}

function restoreFallbackController(prevController = null) {
  try {
    prevController?.destroy?.();
  } catch {
    // Ignore teardown errors.
  }
  usingMapLibre = false;
  overlayPanel.render(null);
  activeMap = createFallbackGeographicMap(mapGlHost);
  const fallbackCenter = worldToLatLon(cx, cz);
  catalogApp = exposeWindowController(
    createCatalogMap({
      map: activeMap,
      resolver: loadedCatalogResolver,
      initialStyle: activeStyleId,
      initialCamera: {
        center: [fallbackCenter.lon, fallbackCenter.lat],
        zoom: scaleToZoom(scale),
        bearing: 0,
        pitch: 0,
      },
      initialTime: cursorIso(time),
      initialDepthUnit: activeDepthUnit,
      onDegraded: (info) => {
        if (info?.message) setDegradedNotice(info.message);
      },
      onStyleChange: (sid) => {
        activeStyleId = sid;
        renderMapStatusBar();
      },
    }),
  );
  if (W && H && typeof activeMap.resize === 'function') {
    activeMap.resize();
  }
  drawMap();
  renderMapStatusBar();
}

// Initialize immediate offline-ready catalog controller on the 2D fallback map
activeMap = createFallbackGeographicMap(mapGlHost);
const initCenterLL = worldToLatLon(cx, cz);
catalogApp = exposeWindowController(
  createCatalogMap({
    map: activeMap,
    initialStyle: activeStyleId,
    initialCamera: {
      center: [initCenterLL.lon, initCenterLL.lat],
      zoom: scaleToZoom(scale),
      bearing: 0,
      pitch: 0,
    },
    initialTime: cursorIso(time),
    initialDepthUnit: activeDepthUnit,
    onDegraded: (info) => {
      if (info?.message) setDegradedNotice(info.message);
    },
    onStyleChange: (sid) => {
      activeStyleId = sid;
      renderMapStatusBar();
    },
  }),
);

// Non-blocking async upgrade to pinned MapLibre GL JS 5.1.0 + pmtiles 4.2.1 + ./maps/manifest.json
async function upgradeToMapLibre() {
  try {
    const loc = safeReadSearchAndHash();
    const loaded = await loadManifest('./maps/manifest.json', { baseUrl: loc.href || undefined });
    loadedCatalogResolver = loaded.resolver;
    catalogApp?.setResolver(loadedCatalogResolver);
  } catch {
    // Under opaque-origin sandboxed iframes or offline local failure, styles.mjs falls back cleanly to DEFAULT_LIVE_SOURCES.
  }

  if (isOfflineNow()) return;

  const [, maplibregl, pmtiles] = await Promise.all([
    loadStylesheetOnce(MAPLIBRE_CSS_URLS, 3500),
    loadScriptWithFallback(MAPLIBRE_JS_URLS, 'maplibregl', 3500),
    loadScriptWithFallback(PMTILES_JS_URLS, 'pmtiles', 3500),
  ]);

  if (!maplibregl || typeof maplibregl.Map !== 'function') return;

  try {
    const liveCenter = worldToLatLon(cx, cz);
    const liveZoom = scaleToZoom(scale);
    const prevApp = catalogApp;
    mapGlHost.replaceChildren();

    const glController = createCatalogMap({
      container: mapGlHost,
      maplibregl,
      pmtiles,
      resolver: loadedCatalogResolver,
      initialStyle: activeStyleId,
      initialCamera: {
        center: [liveCenter.lon, liveCenter.lat],
        zoom: liveZoom,
        bearing: 0,
        pitch: 0,
      },
      initialTime: cursorIso(time),
      initialDepthUnit: activeDepthUnit,
      onDegraded: (info) => {
        if (info?.message) setDegradedNotice(info.message);
      },
      onStyleChange: (sid) => {
        activeStyleId = sid;
        renderMapStatusBar();
      },
      onContextLost: () => {
        setDegradedNotice('Recovering WebGL map context…');
      },
      onContextRestored: () => {
        if (activeStyleId === 'satellite' && isOfflineNow()) {
          setDegradedNotice('Imagery unavailable (offline) — showing vector fallback');
        } else {
          setDegradedNotice(isOfflineNow() ? 'Offline vector fallback' : '');
        }
        drawMap();
      },
    });

    if (!glController.map) {
      // Restore fallback map & controller cleanly if WebGL failed without throwing
      try {
        glController.destroy?.();
      } catch {
        // Ignore teardown errors.
      }
      restoreFallbackController(prevApp);
      return;
    }

    const glMap = glController.map;
    if (typeof glMap.getCanvas === 'function') {
      attachContextRecovery(glMap.getCanvas());
    }

    glMap.on('dragstart', () => {
      if (!syncingToMap) setActivePreset(null);
    });
    glMap.on('wheel', () => {
      if (!syncingToMap) setActivePreset(null);
    });
    glMap.on('move', () => {
      if (syncingToMap) return;
      syncCameraFromMap();
      drawMap();
    });
    glMap.on('zoom', () => {
      if (syncingToMap) return;
      syncCameraFromMap();
      drawMap();
      renderLegend();
    });
    glMap.on('resize', () => {
      syncCameraFromMap();
      drawMap();
    });
    glMap.on('moveend', () => { if (!syncingToMap) update(); });
    glMap.on('zoomend', overlayPanel.updateScale);
    glMap.on('style.load', () => {
      overlayPanel.render(glController, activeStyleId, drawMap);
      syncCameraFromMap();
      drawMap();
      renderMapStatusBar();
    });
    glMap.on('click', (ev) => {
      if (!ev?.point) return;
      let hits = [];
      try {
        if (typeof glMap.queryRenderedFeatures === 'function') {
          hits = glMap.queryRenderedFeatures(ev.point) || [];
        }
      } catch {
        hits = [];
      }
      handleMapClickAtScreen(ev.point.x, ev.point.y, hits);
    });

    prevApp?.destroy?.();
    activeMap = glMap;
    usingMapLibre = true;
    catalogApp = exposeWindowController(glController);
    if (W && H && typeof glMap.resize === 'function') {
      glMap.resize();
    }
    pushCameraToMap();
    drawMap();
    renderMapStatusBar();
  } catch {
    // Graceful fallback to genuine 2D geographic canvas renderer with zero uncaught pageerrors
    restoreFallbackController(catalogApp);
  }
}

window.addEventListener('offline', () => {
  if (activeStyleId === 'satellite') {
    setDegradedNotice('Imagery unavailable (offline) — showing vector fallback');
  } else {
    setDegradedNotice('Offline vector fallback');
  }
});
window.addEventListener('online', () => {
  if (activeStyleId !== 'satellite') {
    setDegradedNotice('');
  }
});

// Keyboard Escape closes feature inspector & share status cleanly
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    renderInspectorPanel(null);
    catalogApp?.selector?.clear();
    const statusEl = el('share-status');
    if (statusEl) statusEl.textContent = '';
  }
});

function rowOrder(order, activeFn) {
  const top = activeFn()[0];
  return [top, ...order.filter((m) => m !== top)];
}

const guides = {
  ECMWF: {
    name: 'Integrated Forecasting System (IFS)',
    source: 'European Centre for Medium-Range Weather Forecasts',
    runs: 'Main runs at 00 and 12 UTC, with shorter runs at 06 and 18 UTC.',
    use: 'Tracking Atlantic storms several days ahead and anticipating sustained winds across Cape Cod Bay.',
    limit: 'The global grid can smooth out sharp wind shifts along the narrow tip of the Cape.',
  },
  GFS: {
    name: 'Global Forecast System',
    source: 'NOAA National Centers for Environmental Prediction',
    runs: 'Every six hours at 00, 06, 12 and 18 UTC.',
    use: 'Comparing storm tracks and estimating when winds may turn as a front crosses the bay.',
    limit: 'A sea breeze can reach the waterfront earlier or later than the global model suggests.',
  },
  HRRR: {
    name: 'High-Resolution Rapid Refresh',
    source: 'NOAA National Centers for Environmental Prediction',
    runs: 'Every hour. Runs at 00, 06, 12 and 18 UTC extend farther ahead.',
    use: 'Watching for short-term changes in coastal winds, sea breezes and thunderstorm outflows.',
    limit:
      'Even its 3 km grid can miss the timing of a gust at a pier. Coverage is regional and the forecast window is shorter than for global models.',
  },
  ICON: {
    name: 'Icosahedral Nonhydrostatic Model (global)',
    source: 'Deutscher Wetterdienst (German Weather Service)',
    runs: 'Every six hours at 00, 06, 12 and 18 UTC.',
    use: 'Checking whether another global model agrees on how strong onshore winds will be and how long they may last.',
    limit:
      'Provincetown lies outside the finer European grids. The global model cannot resolve shelter behind individual dunes or buildings.',
  },
};

function showGuide(m) {
  const guide = guides[m];
  el('guideTitle').textContent = m;
  el('guideName').textContent = guide.name;
  el('guideSource').textContent = guide.source;
  el('guideRuns').textContent = guide.runs;
  el('guideUse').textContent = guide.use;
  el('guideLimit').textContent = guide.limit;
  el('guide').showModal();
}

function modelList() {
  const container = el('models');
  container.replaceChildren();

  const wTop = activeWind()[0];
  const windHdr = document.createElement('div');
  windHdr.className = 'model-band-hdr';
  windHdr.textContent = 'Mapped wind · ' + wTop;
  container.append(windHdr);

  for (const m of rowOrder(windOrder, activeWind)) {
    const row = document.createElement('div');
    row.className = 'model-row' + (m === wTop ? ' is-mapped' : '');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.setAttribute('data-wb-check', '');
    box.checked = enabledWind.has(m);
    box.disabled = box.checked && enabledWind.size === 1;
    box.style.accentColor = provider.windModels[m][3];
    box.setAttribute('aria-label', 'Display wind ' + m);
    box.onchange = () => {
      if (box.checked) enabledWind.add(m);
      else enabledWind.delete(m);
      windOrder = rowOrder(windOrder, activeWind);
      modelList();
      update();
      el('w-' + m)?.parentNode.querySelector('input').focus({ preventScroll: true });
    };
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'guide';
    name.setAttribute('aria-haspopup', 'dialog');
    name.onclick = () => showGuide(m);
    name.textContent = m;
    // Keep model names legible on the pale selected-row background.
    name.style.color = ({ ECMWF: '#007577', GFS: '#b43a31' })[m] ?? provider.windModels[m][3];
    const value = document.createElement('span');
    value.className = 'val';
    value.id = 'w-' + m;
    row.append(box, name, value);
    if (m !== wTop) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '↑';
      btn.title = 'Map ' + m;
      btn.setAttribute('aria-label', 'Map wind ' + m);
      btn.onclick = () => {
        enabledWind.add(m);
        windOrder = [m, ...windOrder.filter((n) => n !== m)];
        modelList();
        update();
        el('w-' + m)?.parentNode.querySelector('input').focus({ preventScroll: true });
      };
      row.append(btn);
    }
    container.append(row);
  }

  const pressHdr = document.createElement('div');
  pressHdr.className = 'model-band-hdr pressure-heading';
  pressHdr.style.height = '84px';
  pressHdr.style.alignItems = 'flex-start';
  pressHdr.style.paddingTop = '10px';
  pressHdr.textContent = `Pressure (mb) · ${wTop}`;
  container.append(pressHdr);

  const vTop = activeWave()[0];
  const waveHdr = document.createElement('div');
  waveHdr.className = 'model-band-hdr';
  const waveCompTag =
    waveComponent === 'wind' ? ' · Wind' : waveComponent === 'swell' ? ' · Swell' : '';
  waveHdr.textContent = `Mapped waves · ${vTop}${waveCompTag}`;
  container.append(waveHdr);

  for (const m of rowOrder(waveOrder, activeWave)) {
    const meta = provider.waveModels[m];
    const row = document.createElement('div');
    row.className = 'model-row' + (m === vTop ? ' is-mapped' : '');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.setAttribute('data-wb-check', '');
    box.checked = enabledWave.has(m);
    box.disabled = box.checked && enabledWave.size === 1;
    box.style.accentColor = meta.color;
    box.setAttribute('aria-label', 'Display wave ' + meta.name);
    box.onchange = () => {
      if (box.checked) enabledWave.add(m);
      else enabledWave.delete(m);
      waveOrder = rowOrder(waveOrder, activeWave);
      modelList();
      update();
      el('v-' + m)?.parentNode.querySelector('input').focus({ preventScroll: true });
    };
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'guide';
    name.setAttribute('aria-haspopup', 'dialog');
    name.onclick = () => openWaveGuide(m);
    name.setAttribute('aria-label', m + ' · Open guide for ' + meta.name);
    name.textContent = m;
    name.style.color = meta.color;
    const value = document.createElement('span');
    value.className = 'val';
    value.id = 'v-' + m;

    const actions = document.createElement('span');
    actions.className = 'wave-actions';
    if (m !== vTop) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '↑';
      btn.title = 'Map ' + meta.name;
      btn.setAttribute('aria-label', 'Map wave ' + meta.name);
      btn.onclick = () => {
        enabledWave.add(m);
        waveOrder = [m, ...waveOrder.filter((n) => n !== m)];
        modelList();
        update();
        el('v-' + m)?.parentNode.querySelector('input').focus({ preventScroll: true });
      };
      actions.append(btn);
    }

    row.append(box, name, value, actions);
    container.append(row);
  }
}

let overlap = [];
const showStationThreshold = historical ? () => {} : startStationPanel(el);

function updateReach() {
  const inLocal = pointIsLocal && isInLocalDemCoverage(point.x, point.z);
  const level = selected ? perimeter(selected) : inLocal ? reach(point.x, point.z) : NaN;
  showStationThreshold(level, inLocal ? pointToLonLat(point, true) : null);
  if (!simulation) return;
  const extra = +el('extra').value;
  const gap = provider.getWaterLevel(time).total + extra - level;
  overlap = [];
  const intervals = el('intervals');
  intervals.replaceChildren();
  el('threshold').textContent = isFinite(level)
    ? 'Grid level ' +
      level.toFixed(1) +
      ' ft MLLW (NAVD88 +5.462 ft) · Scenario ' +
      (Math.abs(gap) < 0.05 ? '<0.05' : Math.abs(gap).toFixed(1)) +
      ' ft ' +
      (gap >= 0 ? 'above' : 'below') +
      ` · ${EXPOSURE_NOTICE} · ${DEM_UNCERTAINTY_NOTICE}`
    : 'Outside local DEM grid coverage';
  if (!isFinite(level)) return;
  intervals.append('48h overlap ');
  let from = null;
  for (let n = 0; n <= 193; n++) {
    const t = n / 4;
    const hit = n <= 192 && provider.getWaterLevel(t).total + extra >= level;
    if (hit && from === null) from = t;
    if (!hit && from !== null) {
      const a = from;
      const b = t - 0.25;
      const btn = document.createElement('button');
      btn.type = 'button';
      overlap.push([a, b]);
      btn.textContent =
        day(a).slice(0, 3) +
        ' ' +
        clock(a) +
        (a === b
          ? ''
          : ' – ' +
            (Math.floor(a / 24) === Math.floor(b / 24) ? '' : day(b).slice(0, 3) + ' ') +
            clock(b));
      btn.onclick = () => windowAt(a);
      intervals.append(btn);
      from = null;
    }
  }
  if (!intervals.children.length) intervals.append('· none at 15-minute steps');
}

function update() {
  time = start + slider.value / 4;
  catalogApp?.setTime?.(cursorIso(time));
  const { height, total, surge } = provider.getWaterLevel(time);
  const ptLL = pointToLonLat(point, pointIsLocal);
  const inLocal = pointIsLocal && isInLocalDemCoverage(point.x, point.z);
  const isLand = !atPier() && isCatalogLand(ptLL.lat, ptLL.lon);
  const mWind = activeWind()[0];
  const mWave = activeWave()[0];

  el('date').textContent = day(time);
  el('clock').textContent = clock(time);
  el('zone').textContent = formatEasternCursor(utcMs(time)).tz_abbr;
  slider.dataset.utc = cursorIso(time);
  el('reading').textContent = atPier() ? 'MacMillan Pier · 42.0497° N, 70.1822° W' : selected
    ? `Footprint ${selected.id} · ${selected.addr ? 'Parcel address' : 'No address'} · ${formatLatLon(ptLL.lat, ptLL.lon)}`
    : inLocal
      ? `Harbor point · ${Math.round(1013485.78 + point.x)} E, ${Math.round(2846356.57 - point.z)} N · ${formatLatLon(ptLL.lat, ptLL.lon)}`
      : `Regional point · ${formatLatLon(ptLL.lat, ptLL.lon)} · Outside local DEM`;

  if (simulation) {
    el('astro').textContent = height.toFixed(1) + ' ft';
    el('total').textContent = total.toFixed(1) + ' ft';
    el('phase').textContent =
      (time - 4.5) % 6.25 === 0
        ? height > 5
          ? 'High tide'
          : 'Low tide'
        : provider.getWaterLevel(time + 0.01).height > height
          ? 'Rising'
          : 'Falling';
    el('surge').textContent = '+' + surge.toFixed(1) + ' ft surge';
  }

  const pRead = provider.getPressureReading(time, mWind, ptLL.lat, ptLL.lon);
  el('press-model').textContent = mWind;
  el('press-val').textContent = !Number.isFinite(pRead.mb) ? 'Unavailable' : `${pRead.mb.toFixed(1)} mb (hPa) · ${pRead.inHg.toFixed(2)} inHg`;
  const tendPill = el('press-tendency');
  tendPill.textContent = pRead.tendency === 'unavailable' ? 'Unavailable' : pRead.tendencyLabel;
  tendPill.className = 'pill-tag ' + (pRead.tendency === 'unavailable' ? 'warn' : pRead.tendency);
  el('press-delta').textContent = formatPressureDelta(pRead.delta3h);

  const compLabel =
    waveComponent === 'wind' ? 'Wind waves' : waveComponent === 'swell' ? 'Swell' : 'Total';
  el('wave-model-lbl').textContent = `${mWave} · ${compLabel}`;
  const wv = provider.getWave(time, mWave, ptLL.lat, ptLL.lon, waveComponent, isLand);
  const waveAct = el('wave-action');
  waveAct.replaceChildren();
  if (wv.available) {
    el('wave-val').textContent = waveText(wv);
    el('wave-detail').textContent = !Number.isFinite(wv.fromDeg + wv.towardDeg) ? 'Direction unavailable' : `From ${bearing(wv.fromDeg)} (${Math.round(wv.fromDeg)}°) → toward ${bearing(
      wv.towardDeg,
    )} (${Math.round(wv.towardDeg)}°)`;
  } else {
    el('wave-val').textContent = 'Unavailable';
    el('wave-detail').textContent = wv.reason;
    const bayBtn = document.createElement('button');
    bayBtn.type = 'button';
    bayBtn.className = 'inline-btn';
    bayBtn.textContent = 'Sample Cape Cod Bay water';
    bayBtn.onclick = () => {
      const bayPt = latLonToWorld(41.94, -70.24);
      pick(null, bayPt, null, false);
    };
    waveAct.append(bayBtn);
  }
  if (!selected && lastProperty) {
    const retBtn = document.createElement('button');
    retBtn.type = 'button';
    retBtn.className = 'inline-btn';
    retBtn.style.marginLeft = '4px';
    retBtn.textContent = `Return to ${lastProperty.addr || lastProperty.id}`;
    retBtn.onclick = () => {
      pick(lastProperty, { x: lastProperty.x, z: lastProperty.z }, null, true);
    };
    waveAct.append(retBtn);
  }

  for (const m of windOrder) {
    const { speed, deg, gust } = provider.getWind(time, m, ptLL.lat, ptLL.lon, point);
    const cell = el('w-' + m);
    if (cell) {
      cell.textContent = enabledWind.has(m)
        ? simulation ? `${bearing(deg)} ${deg}° · ${speed}/${Math.round(speed * 1.32 + 2)}`
          : windText(speed, deg, gust)
        : 'Hidden';
    }
  }
  for (const m of waveOrder) {
    const cell = el('v-' + m);
    if (!cell) continue;
    if (!enabledWave.has(m)) {
      cell.textContent = 'Hidden';
    } else {
      const r = provider.getWave(time, m, ptLL.lat, ptLL.lon, waveComponent, isLand);
      cell.textContent = r.available
        ? waveText(r) + (Number.isFinite(r.towardDeg) ? ' →' + bearing(r.towardDeg) : '')
        : isLand
          ? 'N/A (land)'
          : 'No coverage';
    }
  }

  slider.setAttribute(
    'aria-valuetext',
    [
      day(time),
      clock(time) + ' ' + el('zone').textContent,
      simulation ? height.toFixed(1) + ' ft astro' : historical ? 'History' : 'Live forecast',
      simulation ? total.toFixed(1) + ' feet with surge' : 'Water level in feet with surge unavailable',
      Number.isFinite(pRead.mb) ? pRead.mb.toFixed(1) + ' mb' : 'pressure unavailable',
      wv.available ? `${wv.heightFt.toFixed(1)} ft waves` : 'waves unavailable',
    ].join(', '),
  );
  syncWorkspace();
  el('prev').disabled = time === 0;
  el('next').disabled = time === 48;

  renderLegend();
  drawMap();
  updateReach();
  draw();
}

el('extra').onchange = update;
el('low').onclick = () => windowAt(4.5);
el('high').onclick = () => windowAt(10.75);

function windowAt(t) {
  start = Math.max(0, Math.min(48 - hours, t - hours / 2));
  slider.max = hours * 4;
  slider.value = (t - start) * 4;
  update();
}

for (const btn of document.querySelectorAll('[data-hours]')) {
  btn.onclick = () => {
    hours = +btn.dataset.hours;
    document
      .querySelectorAll('[data-hours]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    windowAt(time);
  };
}

function step(n) {
  followNow = false;
  const t = clamp(time + n / 4, 0, 48);
  if (t < start || t > start + hours) windowAt(t);
  else {
    slider.value = (t - start) * 4;
    update();
  }
}
el('prev').onclick = () => step(-1);
el('next').onclick = () => step(1);
slider.oninput = () => { followNow = false; update(); };
slider.onkeydown = (e) => {
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  }
};

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  if (text !== null) node.textContent = String(text);
  return node;
}

function draw() {
  const w = chart.clientWidth;
  if (!w) return;
  const compact = w < 730;
  const left = compact ? 148 : 268;
  const width = w - left - 24;
  el('plot').classList.toggle('compact', compact);
  el('plot').style.setProperty('--labels', left + 'px');
  slider.style.left = left + 'px';
  slider.style.width = width + 'px';

  const x = (t) => left + ((t - start) * width) / hours;
  const ptLL = pointToLonLat(point, pointIsLocal);
  const isLand = !atPier() && isCatalogLand(ptLL.lat, ptLL.lon);
  const wRows = rowOrder(windOrder, activeWind);
  const vRows = rowOrder(waveOrder, activeWave);

  const windTop = 28;
  const rowYWind = wRows.map((_, i) => windTop + (i === 0 ? 0 : 44 + (i - 1) * 38));
  const windBottom = windTop + 44 + (wRows.length - 1) * 38;

  const pressTop = windBottom + 10;
  const pressHeight = 64;
  const pressBottom = pressTop + pressHeight;

  const waveHdrTop = pressBottom + 10;
  const waveTop = waveHdrTop + 20;
  const rowYWave = vRows.map((_, i) => waveTop + (i === 0 ? 0 : 44 + (i - 1) * 38));
  const waveBottom = waveTop + 44 + (vRows.length - 1) * 38;

  const tideTop = waveBottom + 16;
  const totalHeight = tideTop + (simulation ? 190 : 52);
  chart.style.height = totalHeight + 'px';

  const count = [24, 16, 12, 8, 6, 4, 3].find((n) => width / n >= 38) || 3;
  const stepW = width / count;
  const frag = document.createDocumentFragment();

  frag.append(
    svgEl('rect', {
      x: 0,
      y: windTop,
      width: w,
      height: 42,
      rx: 8,
      fill: '#eef9fa',
      stroke: '#126779',
      'stroke-width': 2,
    }),
    svgEl('rect', {
      x: 0,
      y: waveTop,
      width: w,
      height: 42,
      rx: 8,
      fill: '#eef9fa',
      stroke: '#0e7490',
      'stroke-width': 2,
    }),
  );

  // 1. Wind rows
  wRows.forEach((m, i) => {
    const y = rowYWind[i] + 7;
    if (!enabledWind.has(m)) {
      frag.append(svgEl('rect', { x: left, y, width, height: 26, rx: 4, fill: '#f1f5f7' }));
      return;
    }
    for (let j = 0; j < count; j++) {
      const mid = start + (hours * (j + 0.5)) / count;
      const a = x(mid);
      const { speed, deg } = provider.getWind(mid, m, ptLL.lat, ptLL.lon, point);
      if (!Number.isFinite(speed)) continue;
      const fill = windColor(speed);
      frag.append(
        svgEl('rect', {
          x: a - stepW / 2,
          y,
          width: stepW - 1,
          height: 26,
          rx: 3,
          fill,
        }),
      );
      const ink = chartInk(fill);
      const g = svgEl('g', { transform: `translate(${a} ${y + 13})`, fill: ink });
      g.append(
        svgEl(
          'text',
          { x: 5, y: 4, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 },
          Math.round(speed),
        ),
        svgEl('path', {
          transform: Number.isFinite(deg) ? `translate(-10 0) rotate(${deg + 180})` : 'scale(0)',
          d: 'M0 -6L3.5 3 1 2V5H-1V2L-3.5 3Z',
        }),
      );
      frag.append(g);
    }
  });

  // 2. Pressure chart
  const mWind = activeWind()[0];
  let pMin = Infinity;
  let pMax = -Infinity;
  const pSamples = [];
  for (let i = 0; i <= hours * 2; i++) {
    const t = start + i * 0.5;
    const p = provider.getPressure(t, mWind, ptLL.lat, ptLL.lon);
    pSamples.push([t, p]);
    if (p < pMin) pMin = p;
    if (p > pMax) pMax = p;
  }
  const pLo = Math.floor((pMin - 2) / 4) * 4;
  const pHi = Math.ceil((pMax + 2) / 4) * 4;
  const py = (p) =>
    pressTop + pressHeight - ((p - pLo) / Math.max(4, pHi - pLo)) * (pressHeight - 10) - 5;

  frag.append(
    svgEl('rect', {
      x: left,
      y: pressTop,
      width,
      height: pressHeight,
      rx: 4,
      fill: '#f8fbfc',
      stroke: '#dce5e9',
    }),
  );
  const pressureTicks = Number.isFinite(pLo) ? [pLo, Math.round((pLo + pHi) / 2), pHi] : [];
  for (const lv of pressureTicks) {
    const yy = py(lv);
    frag.append(
      svgEl('path', { d: `M${left} ${yy}h${width}`, stroke: '#e2ebef' }),
      svgEl(
        'text',
        { x: left - 6, y: yy + 3, fill: '#536d7b', 'font-size': 10, 'text-anchor': 'end' },
        lv,
      ),
    );
  }
  let pPath = '';
  pSamples.forEach(([t, p], idx) => {
    if (!Number.isFinite(p)) return;
    pPath += `${idx && Number.isFinite(pSamples[idx-1][1]) ? 'L' : 'M'}${x(t)} ${py(p)}`;
  });
  frag.append(
    svgEl('path', { d: pPath, fill: 'none', stroke: '#1b4965', 'stroke-width': 2.2 }),
  );
  const curP = provider.getPressure(time, mWind, ptLL.lat, ptLL.lon);
  if (Number.isFinite(curP)) frag.append(
    svgEl('circle', {
      cx: x(time),
      cy: py(curP),
      r: 4,
      fill: '#1b4965',
      stroke: 'white',
      'stroke-width': 1.5,
    }),
  );

  // 3. Wave comparison rows
  vRows.forEach((m, i) => {
    const y = rowYWave[i] + 7;
    if (!enabledWave.has(m)) {
      frag.append(svgEl('rect', { x: left, y, width, height: 26, rx: 4, fill: '#f1f5f7' }));
      return;
    }
    const testW = provider.getWave(time, m, ptLL.lat, ptLL.lon, waveComponent, isLand);
    if (isLand || (simulation && !testW.available)) {
      frag.append(
        svgEl('rect', { x: left, y, width, height: 26, rx: 4, fill: '#eef2f5' }),
        svgEl(
          'text',
          {
            x: left + width / 2,
            y: y + 17,
            fill: '#536d7b',
            'font-size': 11,
            'text-anchor': 'middle',
          },
          isLand
            ? compact
              ? 'Select water'
              : 'Unavailable on land (tap water to inspect waves)'
            : 'Outside wave coverage',
        ),
      );
      return;
    }
    for (let j = 0; j < count; j++) {
      const mid = start + (hours * (j + 0.5)) / count;
      const a = x(mid);
      const r = provider.getWave(mid, m, ptLL.lat, ptLL.lon, waveComponent, false);
      if (!r.available) continue;
      const fill = waveColor(r.heightFt);
      frag.append(
        svgEl('rect', {
          x: a - stepW / 2,
          y,
          width: stepW - 1,
          height: 26,
          rx: 3,
          fill,
        }),
      );
      const ink = chartInk(fill);
      const g = svgEl('g', { transform: `translate(${a} ${y + 13})`, fill: ink });
      g.append(
        svgEl(
          'text',
          { x: 4, y: 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 },
          r.heightFt.toFixed(1),
        ),
        svgEl('path', {
          transform: Number.isFinite(r.towardDeg) ? `translate(-11 0) rotate(${r.towardDeg})` : 'scale(0)',
          d: 'M0 -6L3.5 3 1 2V5H-1V2L-3.5 3Z',
        }),
      );
      frag.append(g);
    }
  });

  // 4. Tide & Surge chart
  const teal = '#007f80';
  const navy = '#12394f';
  const addLabel = (a, b, s, c = '#536d7b', anchor = 'middle', weight = 500) => {
    frag.append(
      svgEl(
        'text',
        { x: a, y: b, fill: c, 'text-anchor': anchor, 'font-size': 11, 'font-weight': weight },
        s,
      ),
    );
  };

  if (!simulation) {
    const ticks = Math.max(1, Math.floor(width / 88));
    for (let i = 0; i <= ticks; i++) {
      const t = start + Math.round(i * hours * 4 / ticks) / 4;
      const align = i === ticks ? 'end' : i === 0 ? 'start' : 'middle';
      addLabel(x(t), tideTop + 21, clock(t), navy, align, 650);
      addLabel(x(t), tideTop + 36, day(t).slice(0, 3), navy, align);
    }
    frag.append(svgEl('path', { d: `M${x(time)} 18V${tideTop}`, stroke: navy, 'stroke-width': 2 }),
      svgEl('circle', { cx: x(time), cy: tideTop, r: 6, fill: navy }));
    chart.replaceChildren(frag);
    return;
  }

  const ty = (t) => tideTop + 125 - provider.getWaterLevel(t).height * 8.4;
  const forecast = (t) => tideTop + 125 - provider.getWaterLevel(t).total * 8.4;

  const defs = svgEl('defs');
  const grad = svgEl('linearGradient', { id: 'sea', x2: 0, y2: 1 });
  grad.append(
    svgEl('stop', { 'stop-color': '#71d1c8', 'stop-opacity': '.55' }),
    svgEl('stop', { offset: 1, 'stop-color': '#a4e6dc', 'stop-opacity': '.14' }),
  );
  defs.append(grad);
  frag.append(defs);

  addLabel(8, tideTop + 20, 'Tide', teal, 'start', 700);
  addLabel(8, tideTop + 34, 'ft MLLW', teal, 'start');
  for (const n of [0, 5, 10]) {
    const v = tideTop + 125 - n * 8.4;
    frag.append(svgEl('path', { d: `M${left} ${v}h${width}`, stroke: '#d7e5e7' }));
    addLabel(left - 6, v + 4, n, teal, 'end');
  }

  const ticks = width > 720 ? 8 : width > 430 ? 6 : width > 270 ? 4 : width > 135 ? 2 : 1;
  for (let i = 0; i <= ticks; i++) {
    const t = start + (i * hours) / ticks;
    addLabel(x(t), tideTop + 170, clock(t, t % 1 === 0));
    addLabel(
      x(t),
      tideTop + 183,
      i === 0 || Math.floor(t / 24) > Math.floor((t - hours / ticks) / 24)
        ? day(t).slice(0, 3)
        : '',
    );
  }

  for (const [lo, hi] of overlap) {
    const l = x(Math.max(start, lo));
    const r = x(Math.min(start + hours, hi));
    if (r < l) continue;
    frag.append(
      svgEl('rect', {
        x: l,
        y: tideTop + 12,
        width: Math.max(2, r - l),
        height: 116,
        fill: '#00becb',
        opacity: '.13',
      }),
      svgEl('path', {
        d: `M${l} ${tideTop + 128}H${Math.max(l + 2, r)}`,
        stroke: '#009aa8',
        'stroke-width': 4,
      }),
    );
  }

  let path = '';
  let met = '';
  for (let i = 0; i <= hours * 8; i++) {
    const t = start + i / 8;
    met += (i ? 'L' : 'M') + x(t) + ' ' + forecast(t);
    path += (i ? 'L' : 'M') + x(t) + ' ' + ty(t);
  }
  frag.append(
    svgEl('path', { d: `${path}V${tideTop + 125}H${left}Z`, fill: 'url(#sea)' }),
    svgEl('path', {
      d: path,
      fill: 'none',
      stroke: teal,
      'stroke-width': 2.7,
      'stroke-linecap': 'round',
      'stroke-dasharray': '.5 5',
    }),
    svgEl('path', {
      d: met,
      stroke: '#8039cd',
      'stroke-width': 2.4,
      'stroke-dasharray': '7 4',
      fill: 'none',
    }),
  );

  const aTime = x(time);
  for (let t = 4.5; t < 48; t += 6.25) {
    if (t < start || t > start + hours) continue;
    const high = provider.getWaterLevel(t).height > 5;
    frag.append(svgEl('circle', { cx: x(t), cy: ty(t), r: 3, fill: teal }));
    if (x(t) > left + 13 && x(t) < w - 32) {
      addLabel(
        x(t) + (Math.abs(x(t) - aTime) < 16 ? (x(t) >= aTime ? 4 : -4) : 0),
        forecast(t) - 7,
        high ? 'High' : 'Low',
        teal,
        Math.abs(x(t) - aTime) < 16 ? (x(t) >= aTime ? 'start' : 'end') : 'middle',
        650,
      );
    }
  }

  const ax = x(time);
  const by = ty(time);
  frag.append(
    svgEl('path', { d: `M${ax} 18V${tideTop + 145}`, stroke: 'white', 'stroke-width': 4 }),
    svgEl('path', { d: `M${ax} 18V${tideTop + 145}`, stroke: '#142f42', 'stroke-width': 2 }),
    svgEl('path', {
      d: `M${left} ${tideTop + 145}h${width}`,
      stroke: '#bdd0d8',
      'stroke-width': 4,
      'stroke-linecap': 'round',
    }),
    svgEl('path', {
      d: `M${left} ${tideTop + 145}H${ax}`,
      stroke: navy,
      'stroke-width': 4,
    }),
    svgEl('circle', {
      cx: ax,
      cy: by,
      r: 4.5,
      stroke: 'white',
      'stroke-width': 1.5,
      fill: teal,
    }),
    svgEl('circle', {
      cx: ax,
      cy: forecast(time),
      r: 4.5,
      stroke: 'white',
      'stroke-width': 1.5,
      fill: '#8039cd',
    }),
    svgEl('circle', { cx: ax, cy: tideTop + 145, r: 11, fill: navy }),
    svgEl('path', {
      d: `M${ax - 2} ${tideTop + 141}v8m4 -8v8`,
      stroke: 'white',
      'stroke-width': 1.5,
    }),
  );

  chart.replaceChildren(frag);
}

// Wave model guide dialog (pure DOM construction)
function openWaveGuide(focusModelId) {
  const body = el('wave-guide-body');
  body.replaceChildren();
  let focusCard = null;
  for (const id of Object.keys(provider.waveModelGuides)) {
    const g = provider.waveModelGuides[id];
    const card = document.createElement('div');
    card.className = 'guide-card';
    if (focusModelId === id) {
      card.style.borderColor = provider.waveModels[id].color;
      card.style.borderWidth = '2px';
      card.style.background = '#eef9fa';
      focusCard = card;
    }
    const h3 = document.createElement('h3');
    h3.style.color = provider.waveModels[id].color;
    h3.textContent = g.name;
    card.append(h3);

    const rows = [
      ['Source:', simulation ? g.source : g.source.replace(' (simulated scenario)', '')],
      ['Update schedule:', g.updateSchedule],
      ['Strengths:', g.strengths],
      ['Limitations:', g.limitations],
    ];
    for (const [label, val] of rows) {
      const p = document.createElement('p');
      const strong = document.createElement('strong');
      strong.textContent = label + ' ';
      p.append(strong, val);
      card.append(p);
    }
    body.append(card);
  }
  el('wave-guide').showModal();
  focusCard?.scrollIntoView({ block: 'nearest' });
}

el('open-wave-guide').onclick = () => openWaveGuide(activeWave()[0]);
el('close-wave-guide').onclick = () => el('wave-guide').close();
el('wave-guide').onclick = (e) => {
  if (e.target === el('wave-guide')) el('wave-guide').close();
};

// Apply initial horizon button state if requested via query param
if (hours !== 24) {
  document
    .querySelectorAll('[data-hours]')
    .forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.hours === hours)));
  start = Math.max(0, Math.min(48 - hours, time - hours / 2));
  slider.max = hours * 4;
  slider.value = (time - start) * 4;
} else if (time !== 10.75) {
  start = Math.max(0, Math.min(48 - hours, time - hours / 2));
  slider.max = hours * 4;
  slider.value = (time - start) * 4;
}

if (initialParams.has('sample')) {
  const [lat, lon] = initialParams.get('sample').split(',').map(Number);
  if (lat >= 18 && lat <= 62 && lon >= -90 && lon <= -25) {
    point = latLonToWorld(lat, lon);
    pointIsLocal = false;
    selected = null;
  }
}
if (decodedInitialView?.featureId) {
  const matched = homes.find((h) => h.id === decodedInitialView.featureId);
  if (matched) {
    selected = matched;
    lastProperty = matched;
    point = { x: matched.x, z: matched.z };
    pointIsLocal = true;
    renderInspectorPanel(buildBuildingInspectorFeature(matched));
  }
}

document
  .querySelectorAll('[data-layer]')
  .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layer === activeLayer)));
setActivePreset(activePreset);
renderLayerOptions();
modelList();
renderMapStatusBar();
el('address').value = selected?.addr || '';

function resizeCanvases() {
  W = base.clientWidth || mapHost.clientWidth || 640;
  H = base.clientHeight || mapHost.clientHeight || 435;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  for (const canvas of [base, flow, barbs]) {
    canvas.width = W * ratio;
    canvas.height = H * ratio;
    const c2d = canvas.getContext('2d');
    c2d.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  raster.width = W;
  raster.height = H;
  try {
    activeMap?.resize?.();
  } catch {
    // Ignore transient resize errors.
  }
  move();
  update();
}

new ResizeObserver(resizeCanvases).observe(mapHost);
// Immediate synchronous boot render so #scrub[aria-valuetext] is attached without waiting for external network
resizeCanvases();

// Non-blocking async MapLibre GL JS 5.1.0 + pmtiles 4.2.1 mount
void upgradeToMapLibre();


function windText(speed, deg, gust) {
  if (!Number.isFinite(speed)) return 'Unavailable';
  const dir = Number.isFinite(deg) ? bearing(deg) + ' ' : '';
  return dir + speed.toFixed(1) + '/' + (Number.isFinite(gust) ? gust.toFixed(1) : '—');
}

function waveText(wave) {
  return wave.heightFt.toFixed(1) + ' ft' + (Number.isFinite(wave.periodSec) ? ' · ' + wave.periodSec.toFixed(1) + ' s' : '');
}

function renderLiveDetails() {
  const wind = activeWind()[0];
  const wave = activeWave()[0];
  const {lat,lon} = pointToLonLat(point, pointIsLocal);
  const {speed,deg,gust} = provider.getWind(time, wind, lat, lon);
  el('wind-model').textContent = 'Wind from · ' + wind;
  el('wind-value').textContent = !Number.isFinite(speed) ? 'Unavailable' : [
    Number.isFinite(deg) ? bearing(deg) + ' ' + deg.toFixed(1) + '°' : null,
    speed.toFixed(2) + ' kt', Number.isFinite(gust) ? 'Gust ' + gust.toFixed(2) + ' kt' : 'Gust unavailable'
  ].filter(Boolean).join(' · ');
  el('forecast-status').textContent = liveStatus;
  const layer = activeLayer === 'waves' ? 'waves' : activeLayer === 'pressure' ? 'pressure' : 'wind';
  const model = provider.metadata(layer, layer === 'waves' ? wave : wind);
  const coverage = model?.views[region()]?.coverage.status;
  el('validity').textContent = model
    ? `${coverage === 'full' ? 'Full' : coverage === 'partial' ? 'Partial' : 'No'} ${layer} coverage · Valid through ${stampFmt.format(Date.parse(model.valid_times.at(-1)))}`
    : '';
  const details = el('run-details');
  details.replaceChildren();
  for (const [layer,model] of [['wind',wind],['pressure',wind],['waves',wave]]) {
    const m = provider.metadata(layer,model);
    if (!m) continue;
    const line = document.createElement('div');
    const age = Math.max(0, Math.floor((Date.now() - Date.parse(m.issued_at))/60000));
    const view = m.views[region()];
    line.textContent = model + ' ' + layer + ' · ' + stampFmt.format(Date.parse(m.issued_at))
      + (historical ? '' : ' · ' + Math.floor(age/60) + 'h ' + age%60 + 'm ago');
    line.title = 'Run ' + m.run_id + ' · ' + view.coverage.status + ' coverage · valid through '
      + stampFmt.format(Date.parse(m.valid_times.at(-1)));
    details.append(line);
  }
  if (details.childElementCount) {
    const label = document.createElement('strong');
    label.textContent = 'Issued · ' + region().replaceAll('-', ' ') + ' grid';
    details.prepend(label);
  }
}

let refreshPending = false;
let expiryTimer;
let refreshTimer;
const refreshInterval = 300000;
let retryDelay = 5000;
let lastVerified;
function setEdition(state, message) {
  operationalWeatherState = state;
  provider = createLiveProvider(state, utcMs, region);
  liveStatus = message;
  appRoot.dataset.edition = state?.sha256 || '';
  el('sim-badge').textContent = state ? 'Live forecast' : 'Forecast unavailable';
  if (followNow) originMs = anchor();
  update();
}

function expireEdition() {
  if (operationalWeatherState && Date.now() >= operationalWeatherState.expiresAt) {
    setEdition(null, 'Guidance expired. Waiting for a verified update.');
    retryDelay = 5000;
    void refreshOperational();
  }
}

async function refreshOperational() {
  if (simulation || historical || refreshPending) return operationalWeatherState;
  clearTimeout(refreshTimer);
  refreshPending = true;
  el('refresh-grid').disabled = true;
  let next;
  try {
    try {
      // Keep a stalled initial request from consuming both attempts' time budget.
      const startup = firstWeather;
      firstWeather = null;
      next = await (startup || loadLive({previous:lastVerified, signal:AbortSignal.timeout(10000)}));
      if (!next) throw new Error('Initial forecast request failed');
    } catch (error) {
      if (isOfflineNow()) throw error;
      await new Promise(resolve => setTimeout(resolve, 1500));
      next = await loadLive({previous:lastVerified, signal:AbortSignal.timeout(12000),
        retry: true});
    }
  } catch {
    // Keep only an unexpired verified edition. Retry below even after both attempts fail.
  } finally {
    refreshPending = false;
    el('refresh-grid').disabled = false;
  }
  const fresh = next && next.expiresAt > Date.now();
  // Poll promptly through a delayed release, backing off during a prolonged outage.
  const delay = fresh || isOfflineNow() ? refreshInterval : retryDelay;
  refreshTimer = setTimeout(refreshOperational, delay);
  retryDelay = fresh ? 5000 : Math.min(refreshInterval, retryDelay * 2);
  if (fresh) {
    lastVerified = next;
    clearTimeout(expiryTimer);
    expiryTimer = setTimeout(expireEdition, Math.max(0, next.expiresAt - Date.now() + 25));
    setEdition(next, 'Verified ' + stampFmt.format(Date.now()) + ' · Checks every 5 min');
  } else if (operationalWeatherState?.expiresAt > Date.now()) {
    setEdition(operationalWeatherState, 'Refresh failed. Showing the last verified grids until expiry.');
    el('sim-badge').textContent = 'Saved forecast';
  } else {
    setEdition(null, 'Could not verify current guidance. Retrying automatically.');
  }
  return operationalWeatherState;
}

if (!simulation) {
  el('pier').onclick = () => pick(null, pier, null, false);
}
if (historical) {
  liveStatus = 'Checking archive…';
  const clear = message => {
    appRoot.dataset.edition = '';
    provider = createLiveProvider(null, utcMs, region);
    liveStatus = message;
    windowAt(0);
  };
  clear(liveStatus);
  import('./archive-map.mjs').then(({mountArchive}) => mountArchive({
    el, clear, windOrder, waveOrder,
    show({state,valid,wind,wave,message}) {
      originMs = Date.parse(valid);
      enabledWind = new Set([wind]);
      enabledWave = new Set([wave]);
      provider = createHistoryProvider(state, utcMs, region);
      liveStatus = message;
      appRoot.dataset.edition = state.sha256;
      windowAt(0);
    }
  })).catch(() => clear('History unavailable. Return to Live Map or try again.'));
} else if (!simulation) {
  el('refresh-grid').onclick = refreshOperational;
  const syncViewTime = connectViews({
    select:el('public-view'), embedded:window.woodblockKit?.embedded,
    status:el('share-status'), readTime:() => followNow ? 'now' : cursorIso(time),
    saveMap,
    render(recipe, instant, saved) {
      const params = new URLSearchParams(saved || '');
      const map = saved && decodeViewState(params);
      const wind = Object.keys(provider.windModels).find(k => k === params.get('wind')) || recipe.wind;
      const wave = Object.keys(provider.waveModels).find(k => k === params.get('wave')) || 'WW3';
      followNow = instant === 'now';
      originMs = followNow ? anchor() : Date.parse(instant);
      hours = [12,24,48].includes(Number(params.get('hours'))) ? Number(params.get('hours')) : recipe.hours;
      document.querySelectorAll('[data-hours]').forEach(btn =>
        btn.setAttribute('aria-pressed', String(+btn.dataset.hours === hours)));
      windOrder = [wind, ...Object.keys(provider.windModels).filter(id => id !== wind)];
      waveOrder = [wave, ...Object.keys(provider.waveModels).filter(id => id !== wave)];
      enabledWind = new Set(windOrder);
      enabledWave = new Set(waveOrder);
      waveComponent = ['wind','swell'].includes(params.get('component')) ? params.get('component') : 'total';
      windIsobars = false;
      Object.assign(combinedOverlays, {wind:true, waves:true, pressure:true, water:false});
      Object.assign(pressureOpts, {shading:true, interval:4, track:false});
      overlayPanel.reset(params.get('overlays'));
      activeDepthUnit = map?.unit === 'm' ? 'm' : 'ft';
      catalogApp?.setDepthUnit(activeDepthUnit);
      void switchBaseStyle(map?.style || recipe.style);
      windowAt(0);
      modelList();
      if (map) {
        setActivePreset(null);
        const pt = latLonToWorld(map.lat, map.lon);
        locate(pt.x, pt.z, zoomToScale(map.zoom));
      } else {
        document.querySelector('[data-preset="' + recipe.extent + '"]').click();
      }
      const layer = map?.layers?.find(id => VALID_LAYERS.has(id) && id !== 'water') || recipe.layer;
      document.querySelector('[data-layer="' + layer + '"]').click();
    },
  });
  slider.addEventListener('change',syncViewTime);
  el('time-cursor')?.addEventListener('change',syncViewTime);
  slider.addEventListener('keydown',event => {
    if (['ArrowLeft','ArrowRight'].includes(event.key)) syncViewTime();
  });
  for (const id of ['prev','next']) el(id).addEventListener('click',syncViewTime);
  el('now').onclick = () => {
    followNow = true;
    originMs = anchor();
    windowAt(0);
    syncViewTime();
  };
  window.addEventListener('online', refreshOperational);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      expireEdition();
      void refreshOperational();
    }
  });
  setInterval(() => {
    expireEdition();
    if (followNow) originMs = anchor();
    update();
  }, 60000);
  void refreshOperational();
}

if (typeof window !== 'undefined') {
  window.__harbormasterSpatialWeather = {
    HARBOR_SHELTER_DISCLAIMER,
    STATION_EXTRAPOLATION_DISCLAIMER,
    WAVE_WATER_LEVEL_DISCLAIMER,
    buildStaticWindBarbs,
    computeMslpTendency3h,
    evaluateOperationalState,
    evaluateWavesAtPoint,
    evaluateWeatherCursorState,
    evaluateWindAtPoint,
    extractMslpIsobars,
    formatEasternCursor,
    getWaveLegendSpec,
    getWindLegendSpec,
    normalizeStationObservations,
    refreshOperational,
    rotateHrrrWindLccToEarth,
    stepWindParticles,
  };
}


if (typeof window !== 'undefined') {
  window.__harbormasterCoastalImpact = {
    BENCHMARK_STATION,
    DEM_UNCERTAINTY_NOTICE,
    EXPOSURE_NOTICE,
    TIDAL_EPOCH,
    VerticalDatumError,
    convertWaterLevel,
    evaluateBuildingExposure,
    evaluateConnectedWater,
    evaluateWaterGaugeIntegrity,
    get gridSourceMode() { return gridSourceMode; },
    getGrids: () => ({ coreReachGrid, townReachGrid, coreDemGrid, townDemGrid }),
    getHomes: () => homes,
  };
}

// Load the property and terrain layers independently. A missing layer must never
// supply an invented elevation or discard an already verified forecast.
function reportMapGaps() {
  const missing = [];
  if (!homes.length) missing.push('Property search');
  if (!coreReachGrid || !townReachGrid || !coreDemGrid || !townDemGrid) missing.push('Local terrain');
  el('map-data-status').hidden = !missing.length;
  el('map-data-status').textContent = missing.length ? missing.join(' and ') + ' unavailable in some areas.' : '';
}
if (!needsProperty) buildings.then(result => {
  if (result) {
    ({homes, roads} = result);
    indexAddresses();
    drawMap();
  }
});
if (!simulation) flood.then(result => {
  installFlood(result);
  terrain = null;
  update();
});
Promise.all([buildings, flood]).then(reportMapGaps);
