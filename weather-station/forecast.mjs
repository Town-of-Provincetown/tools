// Loads what the station cannot measure: the National Weather Service forecast,
// marine and land alerts, the Data Catalog's weather models, and the water level
// at MacMillan Pier. The parse functions are pure. Every source is public, needs
// no key, and can fail without stopping the others.
import { MIN, HOUR, DAY } from './weather.mjs';

export const PLACE = Object.freeze({ lat: 42.0499, lon: -70.1822, station: 'macmillan_pier' });
// USGS reads the pier gauge in feet above NAVD88. The Data Catalog approved this step to MLLW.
export const NAVD88_TO_MLLW = 5.462;
export const MINOR_FLOOD = 13;
const MODELS = 'https://town-of-provincetown.github.io/data-catalog/data/forecasts';
const NWPS = 'https://api.water.noaa.gov/nwps/v1/gauges/pvhm3/stageflow';
const GAUGE_SERIES = '5a8911f1ef0b473dbbb3e5f0ea5618b5';

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const utc = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
const byTime = (a, b) => a.t - b.t;

/** ISO 8601 durations as the Weather Service writes them, such as PT6H or P1DT11H. */
export function hours(text) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?)?$/.exec(text ?? '');
  return m ? (+m[1] || 0) * 24 + (+m[2] || 0) : 0;
}

const knots = v => v / 1.852, fahrenheit = v => v * 9 / 5 + 32;
const FIELDS = {
  windGust: ['gust', 'wmoUnit:km_h-1', knots],
  windSpeed: ['wind', 'wmoUnit:km_h-1', knots],
  windDirection: ['dir', 'wmoUnit:degree_(angle)', v => v],
  temperature: ['temp', 'wmoUnit:degC', fahrenheit],
  dewpoint: ['dew', 'wmoUnit:degC', fahrenheit],
  quantitativePrecipitation: ['rain', 'wmoUnit:mm', v => v / 25.4],
  skyCover: ['sky', 'wmoUnit:percent', v => v],
};
/** One row an hour. A rain total that covers several hours is shared evenly between them. */
export function parseGrid(json) {
  const rows = new Map();
  for (const [field, [key, unit, convert]] of Object.entries(FIELDS)) {
    const layer = json?.properties?.[field];
    if (!layer?.values) continue;
    if (layer.uom !== unit) throw new Error(`Forecast unit changed for ${field}: ${layer.uom}`);
    for (const { validTime, value } of layer.values) {
      const [start, length] = validTime.split('/'), n = hours(length), v = num(value);
      for (let i = 0; i < n; i++) {
        const t = Date.parse(start) + i * HOUR;
        if (!rows.has(t)) rows.set(t, { t, wind: null, gust: null, dir: null, temp: null, dew: null, rain: null, sky: null });
        rows.get(t)[key] = v === null ? null : convert(key === 'rain' ? v / n : v);
      }
    }
  }
  return [...rows.values()].sort(byTime);
}

/** Merge alerts for the same event and put the most serious first. */
export function parseAlerts(lists) {
  const found = new Map();
  for (const f of lists.flatMap(l => l?.features ?? [])) {
    const p = f.properties ?? {};
    const from = Date.parse(p.onset ?? p.effective), to = Date.parse(p.ends ?? p.expires);
    if (!p.event || p.status !== 'Actual' || p.messageType === 'Cancel' || !(to > from)) continue;
    const seen = found.get(p.event);
    if (seen) { seen.from = Math.min(seen.from, from); seen.to = Math.max(seen.to, to); }
    else found.set(p.event, { event: p.event, from, to });
  }
  const level = e => (/Warning$/.test(e) ? 0 : /Watch$/.test(e) ? 2 : 1);
  const kind = e => ['Hurricane', 'Tropical Storm', 'Storm', 'High Wind', 'Gale', 'Coastal Flood', 'Small Craft'].findIndex(k => e.startsWith(k)) + 1 || 9;
  return [...found.values()].sort((a, b) => level(a.event) - level(b.event) || kind(a.event) - kind(b.event) || a.from - b.from);
}

/**
 * Combine the weather models that have not expired. Each row gives the lowest and
 * highest gust and pressure, and only where at least two models cover the time.
 */
export function parseModels(subsets, now) {
  const times = new Map();
  for (const s of subsets) {
    const place = s?.stations?.[PLACE.station];
    if (place?.status !== 'available' || !(Date.parse(s.expires_at) > now)) continue;
    s.valid_times.forEach((when, i) => {
      const t = Date.parse(when), row = place.series[i];
      if (!times.has(t)) times.set(t, { gust: [], pressure: [] });
      const gust = num(row?.wind_gust_kt), pressure = num(row?.mslp_inhg);
      if (gust !== null) times.get(t).gust.push(gust);
      if (pressure !== null) times.get(t).pressure.push(pressure);
    });
  }
  const range = a => (a.length < 2 ? [null, null, null] : (a.sort((x, y) => x - y), [a[0], a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2, a.at(-1)]));
  return [...times].map(([t, v]) => {
    const [gustLow, , gustHigh] = range(v.gust), [low, pressure, high] = range(v.pressure);
    return { t, gustLow, gustHigh, low, pressure, high };
  }).filter(r => r.gustLow !== null || r.pressure !== null).sort(byTime);
}

/** USGS readings of the pier gauge, in feet above mean lower low water. */
export function parseGauge(json) {
  return (json?.features ?? []).map(f => f.properties)
    .filter(p => p.time_series_id === GAUGE_SERIES && p.value !== null && Number.isFinite(+p.value))
    .map(p => ({ t: Date.parse(p.time), level: +p.value + NAVD88_TO_MLLW })).sort(byTime);
}
/** NOAA marks a missing water level as -999. */
export const parseNoaa = json => (json?.data ?? []).filter(p => num(p.primary) !== null && p.primary > -900)
  .map(p => ({ t: Date.parse(p.validTime), level: p.primary })).sort(byTime);
export const parseTide = json => (json?.predictions ?? []).map(p => ({ t: Date.parse(p.t.replace(' ', 'T') + 'Z'), level: +p.v }))
  .filter(p => Number.isFinite(p.level)).sort(byTime);

/** Local highs, ignoring the ends of the series where the real high may lie outside it. */
export function highs(points, wait = 4 * HOUR) {
  if (!points.length) return [];
  const first = points[0].t, last = points.at(-1).t;
  return points.filter(p => p.level > 6 && p.t - first > HOUR && last - p.t > HOUR &&
    !points.some(q => Math.abs(q.t - p.t) <= wait && (q.level > p.level || (q.level === p.level && q.t < p.t))));
}

/** What the notice says, or null when nothing needs one. */
export function outlook({ now, grid = [], alerts = [], water = {} }) {
  const best = (rows, key) => rows.reduce((m, p) => (p[key] !== null && !(m?.[key] >= p[key]) ? p : m), null);
  const alert = alerts.find(a => a.to > now) ?? null;
  const gust = best(grid.filter(p => p.t > now - HOUR && p.t < now + 5 * DAY), 'gust');
  const high = best((water.forecast ?? []).filter(p => p.t >= now), 'level');
  const windy = gust && Math.round(gust.gust) >= 25, flood = high && high.level >= MINOR_FLOOD;
  if (!alert && !windy && !flood) return null;
  return { alert, warning: !!alert && /Warning$/.test(alert.event), title: alert ? null : flood ? 'High water ahead' : 'Strong wind ahead', gust, high };
}

/** Sunrise and sunset at the harbor for the day that starts at midnight, good to a few minutes. */
export function sun(day) {
  const r = Math.PI / 180, J = Math.round((day + 12 * HOUR) / DAY - 10957.5) - PLACE.lon / 360;
  const M = (357.5291 + .98560028 * J) % 360, C = 1.9148 * Math.sin(M * r) + .02 * Math.sin(2 * M * r), L = (M + C + 282.9372) % 360;
  const noon = J + .0053 * Math.sin(M * r) - .0069 * Math.sin(2 * L * r), dec = Math.asin(Math.sin(L * r) * Math.sin(23.44 * r));
  const half = Math.acos((Math.sin(-.833 * r) - Math.sin(PLACE.lat * r) * Math.sin(dec)) / (Math.cos(PLACE.lat * r) * Math.cos(dec))) / r / 360;
  return [noon - half, noon + half].map(x => (x + 10957.5) * DAY);
}

const web = (...a) => fetch(...a);
async function json(fetchFn, url) {
  const res = await fetchFn(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${new URL(url).host} request failed (${res.status})`);
  return res.json();
}
const some = (rows, what) => { if (!rows.length) throw new Error(`${what} came back empty`); return rows; };

/** Each source, how often to ask again, and the name to show when it is missing. */
export const SOURCES = {
  grid: { name: 'the Weather Service forecast', every: 15 * MIN, load: async f => some(parseGrid(await json(f, 'https://api.weather.gov/gridpoints/BOX/103,92')), 'The forecast') },
  // Land alerts for the harbor, then marine alerts for Cape Cod Bay.
  alerts: { name: 'Weather Service alerts', every: 4 * MIN, load: async f => parseAlerts(await Promise.all(['point=42.0525,-70.1862', 'zone=ANZ231'].map(q => json(f, `https://api.weather.gov/alerts/active?${q}`)))) },
  models: { name: 'the weather models', every: 15 * MIN, load: loadModels },
  observed: { name: 'the measured water level', every: 6 * MIN, load: loadObserved },
  forecast: { name: 'the water level forecast', every: 10 * MIN, load: async f => some(parseNoaa(await json(f, `${NWPS}/forecast`)), 'The water level forecast') },
  tide: { name: 'the tide predictions', every: 6 * HOUR, load: loadTide },
};
async function loadModels(f, now) {
  const index = await json(f, `${MODELS}/index.json`);
  const wanted = Object.values(index.datasets).filter(d => d.layer === 'wind' || d.layer === 'pressure').filter(d => Date.parse(d.expires_at) > now);
  const files = await Promise.allSettled(wanted.map(d => json(f, `${MODELS}/runs/${d.dataset}/${d.current_run}/${d.layer}/harbor.json`)));
  return some(parseModels(files.filter(r => r.status === 'fulfilled').map(r => r.value), now), 'The weather models');
}
async function loadObserved(f, now) {
  try {
    const q = new URLSearchParams({ monitoring_location_id: 'USGS-420259070105600', parameter_code: '00065', statistic_id: '00011', datetime: `${utc(now - 26 * HOUR)}/${utc(now)}`, limit: '5000', skipGeometry: 'true', properties: 'time_series_id,time,value', f: 'json' });
    return some(parseGauge(await json(f, `https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items?${q}`)), 'The pier gauge');
  } catch (e) {
    // NOAA republishes the same gauge, so it can stand in.
    console.warn(e);
    return some(parseNoaa(await json(f, `${NWPS}/observed`)), 'The water level');
  }
}
async function loadTide(f, now) {
  const day = t => utc(t).slice(0, 10).replaceAll('-', '');
  const q = new URLSearchParams({ product: 'predictions', station: '8446121', datum: 'MLLW', units: 'english', time_zone: 'gmt', format: 'json', interval: '15', begin_date: day(now - 2 * DAY), end_date: day(now + 7 * DAY) });
  return some(parseTide(await json(f, `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?${q}`)), 'The tide predictions');
}

/**
 * Ask each source that is due. A source that fails keeps its last answer, for up to
 * six hours, and is tried again in two minutes.
 */
export function makeForecast(onChange, fetchFn = web) {
  const state = Object.fromEntries(Object.keys(SOURCES).map(k => [k, { rows: null, at: 0, due: 0, failed: false, busy: false }]));
  return {
    state,
    get: (key, now = Date.now()) => (state[key].rows && now - state[key].at < Math.max(6 * HOUR, 2 * SOURCES[key].every) ? state[key].rows : []),
    missing: () => Object.keys(SOURCES).filter(k => state[k].failed).map(k => SOURCES[k].name),
    refresh: (now = Date.now()) => Promise.all(Object.entries(SOURCES).filter(([k]) => !state[k].busy && now >= state[k].due).map(async ([k, source]) => {
      const s = state[k];
      s.busy = true;
      try { s.rows = await source.load(fetchFn, now); s.at = now; s.failed = false; s.due = now + source.every; }
      catch (e) { console.error(e); s.failed = true; s.due = now + 2 * MIN; }
      s.busy = false;
      onChange(k);
    })),
  };
}
