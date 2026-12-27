// Loads what the station cannot measure: the National Weather Service forecast,
// marine and land alerts, the Data Catalog's weather models, and the water level
// at MacMillan Pier. The parse functions are pure. Every source is public, needs
// no key, and can fail without stopping the others.
import { MIN, HOUR, DAY } from './weather.mjs';

export const PLACE = Object.freeze({ lat: 42.0499, lon: -70.1822, station: 'macmillan_pier' });
// USGS reads the pier gauge in feet above NAVD88. The Data Catalog approved this step to MLLW.
export const NAVD88_TO_MLLW = 5.462;
// The Weather Service's flood levels for this gauge, in feet above MLLW, in Water Level's colors.
export const FLOOD = Object.freeze([
  { ft: 11.5, name: 'Action', color: '#f2c200' },
  { ft: 13, name: 'Minor flood', color: '#ff9900' },
  { ft: 14, name: 'Moderate', color: '#e8231d' },
  { ft: 15, name: 'Major', color: '#c0249b' },
]);
const MINOR = FLOOD[1].ft;
export const TUNED = 'Provincetown-tuned forecast (beta)';
// NOAA issues a water level forecast every 12 hours, near 4 AM and 4 PM Eastern in winter.
export const FORECAST_LATE = 13 * HOUR;
const MODELS = 'https://town-of-provincetown.github.io/data-catalog/data/forecasts';
const NWPS = 'https://api.water.noaa.gov/nwps/v1/gauges/pvhm3/stageflow';
const RUNS = 'https://observations-api-production.up.railway.app/v1/environment/water-forecast/runs';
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
 * highest gust, average wind and pressure, and only where at least two models cover the time.
 */
export function parseModels(subsets, now) {
  const times = new Map();
  for (const s of subsets) {
    const place = s?.stations?.[PLACE.station];
    if (place?.status !== 'available' || !(Date.parse(s.expires_at) > now)) continue;
    s.valid_times.forEach((when, i) => {
      const t = Date.parse(when), row = place.series[i];
      if (!times.has(t)) times.set(t, { gust: [], wind: [], pressure: [] });
      const gust = num(row?.wind_gust_kt), wind = num(row?.wind_speed_kt), pressure = num(row?.mslp_inhg);
      if (gust !== null) times.get(t).gust.push(gust);
      if (wind !== null) times.get(t).wind.push(wind);
      if (pressure !== null) times.get(t).pressure.push(pressure);
    });
  }
  const range = a => (a.length < 2 ? [null, null, null] : (a.sort((x, y) => x - y), [a[0], a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2, a.at(-1)]));
  return [...times].map(([t, v]) => {
    const [gustLow, , gustHigh] = range(v.gust), [windLow, , windHigh] = range(v.wind), [low, pressure, high] = range(v.pressure);
    return { t, gustLow, gustHigh, windLow, windHigh, low, pressure, high };
  }).filter(r => r.gustLow !== null || r.windLow !== null || r.pressure !== null).sort(byTime);
}

/**
 * Add to each hour of the Weather Service forecast the lowest and highest of all the
 * forecasts, its own included. The models come every 3 hours, so the hours between are
 * read off a straight line. Where the models do not reach, the range stays empty.
 */
export function withRange(grid, models) {
  const add = (p, key) => {
    const known = models.filter(m => m[`${key}Low`] !== null), i = known.findIndex(m => m.t >= p.t), b = known[i], a = b?.t === p.t ? b : known[i - 1];
    if (p[key] === null || !a || !b || b.t - a.t > 4 * HOUR) return { [`${key}Low`]: null, [`${key}High`]: null };
    const at = k => (a === b ? b[k] : a[k] + (b[k] - a[k]) * (p.t - a.t) / (b.t - a.t));
    return { [`${key}Low`]: Math.min(p[key], at(`${key}Low`)), [`${key}High`]: Math.max(p[key], at(`${key}High`)) };
  };
  return grid.map(p => ({ ...p, ...add(p, 'gust'), ...add(p, 'wind') }));
}
/** The hour with the strongest gusts, by the top of the range where there is one. */
export const strongest = rows => rows.reduce((m, p) => { const top = q => q?.gustHigh ?? q?.gust ?? -1; return top(p) > top(m) ? p : m; }, null);

/** USGS readings of the pier gauge, in feet above mean lower low water. */
export function parseGauge(json) {
  return (json?.features ?? []).map(f => f.properties)
    .filter(p => p.time_series_id === GAUGE_SERIES && p.value !== null && Number.isFinite(+p.value))
    .map(p => ({ t: Date.parse(p.time), level: +p.value + NAVD88_TO_MLLW })).sort(byTime);
}
/** NOAA marks a missing water level as -999. */
export const parseNoaa = json => (json?.data ?? []).filter(p => num(p.primary) !== null && p.primary > -900)
  .map(p => ({ t: Date.parse(p.validTime), level: p.primary, issued: num(Date.parse(json.issuedTime)) })).sort(byTime);
/** The Town's correction of each stored NOAA forecast. Only the newest one is kept. */
export function parseTuned(json) {
  if (json?.version !== 1 || json.gauge !== 'PVHM3' || json.units !== 'ft' || json.datum !== 'MLLW') throw new Error('The tuned forecast came back in an unexpected form');
  const run = (json.runs ?? []).reduce((a, r) => (!a || Date.parse(r.issued_at) > Date.parse(a.issued_at) ? r : a), null), issued = Date.parse(run?.issued_at);
  return (run?.points ?? []).filter(p => num(p[2]) !== null).map(p => ({ t: Date.parse(p[0]), level: p[2], issued })).sort(byTime);
}
/** The tuned forecast shows only when it says something different, in feet. */
export const TUNED_APART = .5;
/**
 * What is left of the tuned forecast, or nothing. It belongs beside the NOAA forecast it was
 * worked out from, and no other. It shows whole when the two are more than TUNED_APART from
 * each other at any hour still ahead, so it does not come and go along the line.
 */
export function matchTuned(tuned, forecast, now) {
  if (!tuned.length || !forecast.length || Math.abs(tuned[0].issued - forecast[0].issued) >= MIN) return [];
  const level = new Map(forecast.map(p => [p.t, p.level])), ahead = tuned.filter(p => p.t >= now);
  return ahead.some(p => level.has(p.t) && Math.abs(p.level - level.get(p.t)) > TUNED_APART + 1e-6) ? ahead : [];
}
export const parseTide = json => (json?.predictions ?? []).map(p => ({ t: Date.parse(p.t.replace(' ', 'T') + 'Z'), level: +p.v }))
  .filter(p => Number.isFinite(p.level)).sort(byTime);

/**
 * High tides (side 1) or low tides (side -1), leaving out the ends of the series, where
 * the real one may lie outside it. The level is the highest or lowest reading. The time
 * allows for a flat top in the gauge readings and for forecasts that are an hour apart.
 */
export function turns(points, side = 1, wait = 4 * HOUR) {
  if (points.length < 3) return [];
  const first = points[0].t, last = points.at(-1).t, found = [];
  points.forEach((p, i) => {
    if (p.t - first <= HOUR || last - p.t <= HOUR) return;
    const a = points[i - 1], b = points[i + 1];
    // Beside a gap the real turn may be missing. Then look outward, which stops at once on a slope.
    if (p.t - a.t > 1.5 * HOUR || b.t - p.t > 1.5 * HOUR) return;
    for (let j = i - 1; j >= 0 && p.t - points[j].t <= wait; j--) if (side * points[j].level >= side * p.level) return;
    for (let j = i + 1; j < points.length && points[j].t - p.t <= wait; j++) if (side * points[j].level > side * p.level) return;
    let at = p.t;
    if (b.t - p.t >= HOUR / 2 && p.t - a.t >= HOUR / 2) {
      // The top of the curve through this hour and its neighbors.
      const x0 = a.t - p.t, x2 = b.t - p.t, y0 = a.level - p.level, y2 = b.level - p.level;
      const curve = (y2 / x2 - y0 / x0) / (x2 - x0), slope = y2 / x2 - curve * x2;
      if (curve * side < 0) at += Math.min(Math.max(-slope / (2 * curve), -HOUR), HOUR);
    } else {
      const flat = [];
      for (let j = i; j >= 0 && p.t - points[j].t <= HOUR; j--) if (Math.abs(points[j].level - p.level) <= .05) flat.push(points[j]);
      for (let j = i + 1; j < points.length && points[j].t - p.t <= HOUR; j++) if (Math.abs(points[j].level - p.level) <= .05) flat.push(points[j]);
      at = flat.reduce((s, q) => s + q.t, 0) / flat.length;
    }
    found.push({ t: Math.round(at / (5 * MIN)) * 5 * MIN, level: p.level });
  });
  return found;
}
/** The older readings, then the newest ones where they begin. */
export const joinObserved = (older, observed) => [...older.filter(p => !observed.length || p.t < observed[0].t), ...observed];
/** Measured, then forecast, then tide only, as the highs or lows of one line. */
export function tideTurns({ observed = [], forecast = [], tide = [] }, side = 1) {
  const from = observed.at(-1)?.t ?? -Infinity, joined = [...observed, ...forecast.filter(p => p.t > from)], end = joined.at(-1)?.t ?? -Infinity;
  const known = turns(joined, side);
  return [...known, ...turns(tide, side).filter(p => p.t > end - HOUR && !known.some(q => Math.abs(q.t - p.t) < 4 * HOUR)).map(p => ({ ...p, only: true }))].sort(byTime);
}

/** What the notice says, or null when nothing needs one. */
export function outlook({ now, grid = [], alerts = [], water = {} }) {
  const best = (rows, key) => rows.reduce((m, p) => (p[key] !== null && !(m?.[key] >= p[key]) ? p : m), null);
  const alert = alerts.find(a => a.to > now) ?? null;
  const soon = grid.filter(p => p.t > now - HOUR && p.t < now + 5 * DAY), official = best(soon, 'gust'), gust = strongest(soon);
  const high = best((water.forecast ?? []).filter(p => p.t >= now), 'level');
  const tuned = best(matchTuned(water.tuned ?? [], water.forecast ?? [], now), 'level');
  const windy = official && Math.round(official.gust) >= 25, flood = Math.max(high?.level ?? 0, tuned?.level ?? 0) >= MINOR;
  if (!alert && !windy && !flood) return null;
  return { alert, warning: !!alert && /Warning$/.test(alert.event), title: alert ? null : flood ? 'High water ahead' : 'Strong wind ahead', gust, high, tuned };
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
  // The slider's older days. They change little, so they load apart from the newest readings.
  older: { name: 'the older water levels', every: 6 * HOUR, load: async (f, now) => some(parseGauge(await json(f, gauge(now - 31 * DAY, now))), 'The pier gauge') },
  forecast: { name: 'the water level forecast', every: 10 * MIN, load: async f => some(parseNoaa(await json(f, `${NWPS}/forecast`)), 'The water level forecast') },
  tuned: { name: 'the Provincetown-tuned forecast', every: 10 * MIN, load: async (f, now) => some(parseTuned(await json(f, `${RUNS}?start=${utc(now)}&end=${utc(now + DAY)}`)), 'The tuned forecast') },
  tide: { name: 'the tide predictions', every: 6 * HOUR, load: loadTide },
};
async function loadModels(f, now) {
  const index = await json(f, `${MODELS}/index.json`);
  const wanted = Object.values(index.datasets).filter(d => d.layer === 'wind' || d.layer === 'pressure').filter(d => Date.parse(d.expires_at) > now);
  const files = await Promise.allSettled(wanted.map(d => json(f, `${MODELS}/runs/${d.dataset}/${d.current_run}/${d.layer}/harbor.json`)));
  return some(parseModels(files.filter(r => r.status === 'fulfilled').map(r => r.value), now), 'The weather models');
}
const gauge = (from, to) => `https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items?${new URLSearchParams({ monitoring_location_id: 'USGS-420259070105600', parameter_code: '00065', statistic_id: '00011', datetime: `${utc(from)}/${utc(to)}`, limit: '10000', skipGeometry: 'true', properties: 'time_series_id,time,value', f: 'json' })}`;
async function loadObserved(f, now) {
  try {
    return some(parseGauge(await json(f, gauge(now - 26 * HOUR, now))), 'The pier gauge');
  } catch (e) {
    // NOAA republishes the same gauge, so it can stand in.
    console.warn(e);
    return some(parseNoaa(await json(f, `${NWPS}/observed`)), 'The water level');
  }
}
async function loadTide(f, now) {
  const day = t => utc(t).slice(0, 10).replaceAll('-', '');
  const q = new URLSearchParams({ product: 'predictions', station: '8446121', datum: 'MLLW', units: 'english', time_zone: 'gmt', format: 'json', interval: '15', begin_date: day(now - 31 * DAY), end_date: day(now + 8 * DAY) });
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
