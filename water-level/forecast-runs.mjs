// Every stored NWPS forecast run and its accuracy, read from the Data Catalog observation service.
// The service origin is fixed, never supplied in a link.
import { DAY_MS, buildCoopsPredictionsUrl, parseCoopsPredictions } from './catalog.mjs';

export const RUNS_API = 'https://observations-api-production.up.railway.app/v1/environment/water-forecast/';
export const TUNED_LABEL = 'Provincetown-tuned forecast (beta)';
export const FIRST_RUN = Date.UTC(2017, 5, 14);
export const GAUGE_URL = 'https://waterdata.usgs.gov/monitoring-location/USGS-420259070105600/';
const GAUGE_API = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items';
const GAUGE_SERIES = '5a8911f1ef0b473dbbb3e5f0ea5618b5';
const GAUGE_LIMIT = 5000;
const HOUR = 3600e3;

const number = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const iso = t => new Date(t).toISOString().slice(0, 19) + 'Z';

function check(doc, field) {
  if (doc?.version !== 1 || doc.gauge !== 'PVHM3' || doc.units !== 'ft' || doc.datum !== 'MLLW' || !Array.isArray(doc[field])) {
    throw new Error('Forecast run service returned an unexpected record');
  }
  return doc[field];
}

// Returns runs, oldest first, as {issued, official: [[time, ft]], tuned: [[time, ft]]}.
export function parseRuns(doc) {
  return check(doc, 'runs').map(r => {
    const points = (Array.isArray(r.points) ? r.points : [])
      .map(p => [Date.parse(p[0]), number(p[1]), number(p[2])])
      .filter(p => Number.isFinite(p[0]) && p[1] !== null)
      .sort((a, b) => a[0] - b[0]);
    return {
      issued: Date.parse(r.issued_at),
      official: points.map(p => [p[0], p[1]]),
      tuned: points.filter(p => p[2] !== null).map(p => [p[0], p[2]]),
    };
  }).filter(r => Number.isFinite(r.issued) && r.official.length).sort((a, b) => a.issued - b.issued);
}

export function parseHighs(doc) {
  return check(doc, 'highs').map(h => ({
    at: Date.parse(h.high_at), tide: number(h.tide_ft), observed: number(h.observed_ft), provisional: h.provisional === true,
    runs: (Array.isArray(h.runs) ? h.runs : []).map(r => ({
      issued: Date.parse(r.issued_at), hours: number(r.hours_ahead),
      official: { ft: number(r.forecast_ft), miss: number(r.miss_ft) },
      tuned: { ft: number(r.tuned_ft), miss: number(r.tuned_miss_ft) },
    })).filter(r => Number.isFinite(r.issued) && r.official.ft !== null).sort((a, b) => a.issued - b.issued),
  })).filter(h => Number.isFinite(h.at)).sort((a, b) => a.at - b.at);
}

export function parseAccuracy(doc) {
  return {
    since: Date.parse(doc?.since),
    groups: check(doc, 'groups'),
    biggest: check(doc, 'biggest_highs').map(h => ({ at: Date.parse(h.high_at), ft: number(h.observed_ft) })).filter(h => Number.isFinite(h.at) && h.ft !== null),
    stored: number(doc.stored?.runs),
  };
}

// The pier gauge reports ft NAVD88. The service supplies the offset that the Town approved.
export function parseGauge(doc, offset) {
  if (!Array.isArray(doc?.features) || number(offset) === null) throw new Error('Pier gauge returned an unexpected record');
  if (doc.features.length >= GAUGE_LIMIT) throw new Error('Pier gauge response is incomplete');
  return doc.features.map(f => f?.properties)
    .filter(p => p?.time_series_id === GAUGE_SERIES && /^-?\d+(\.\d+)?$/.test(String(p.value)))
    .map(p => [Date.parse(p.time), Number(p.value) + offset])
    .filter(p => Number.isFinite(p[0]) && Math.abs(p[1]) < 30)
    .sort((a, b) => a[0] - b[0]);
}

// Splits a line where readings are missing, so that a gap stays a gap.
export function segments(points, maxGap) {
  const out = [];
  points.forEach((p, i) => { if (!i || p[0] - points[i - 1][0] > maxGap) out.push([]); out[out.length - 1].push(p); });
  return out;
}

// The tuned points that belong with the forecast now on the page, or [] when that run is not stored yet.
export function tunedFor(runs, issued, after) {
  const run = runs.find(r => Math.abs(r.issued - issued) < 60e3);
  return run ? run.tuned.filter(p => p[0] > after) : [];
}

export const nearestHigh = (highs, t) => highs.reduce((a, h) => (!a || Math.abs(h.at - t) < Math.abs(a.at - t) ? h : a), null);

// Each forecast line is cut by how far ahead it looked, so that a color means the same on every part of the chart.
// Returns one list of lines for each step of hours, farthest ahead first.
export const LONGEST_HOURS = 72;
export function leadBands(runs, kind, t0, t1, step = 6) {
  const bands = Array.from({ length: LONGEST_HOURS / step }, (_, i) => ({ hours: LONGEST_HOURS - (i + 0.5) * step, lines: [] }));
  for (const run of runs) {
    let last = -1;
    const points = run[kind];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      if (b[0] < t0 || a[0] > t1 || b[0] - a[0] > 1.5 * HOUR) { last = -1; continue; }
      const ahead = Math.min(Math.max(((a[0] + b[0]) / 2 - run.issued) / HOUR, 0), LONGEST_HOURS - 0.01);
      const band = bands.length - 1 - Math.floor(ahead / step), { lines } = bands[band];
      if (band === last) lines[lines.length - 1].push(b); else lines.push([a, b]);
      last = band;
    }
  }
  return bands.filter(b => b.lines.length);
}

// The run whose line passes nearest to a height at time t.
export function nearestRun(runs, kind, t, ft) {
  let best = null;
  for (const run of runs) {
    const points = run[kind], i = points.findIndex(p => p[0] >= t);
    if (i < 0 || (!i && points[0][0] > t)) continue;
    const b = points[i], a = points[i - 1] ?? b;
    const value = b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);
    if (!best || Math.abs(value - ft) <= Math.abs(best.value - ft)) best = { run, value };
  }
  return best;
}

// Services limit how much one request can return.
export function parts(t0, t1, size = 15 * DAY_MS) {
  const out = [];
  for (let t = t0; t < t1; t += size) out.push([t, Math.min(t + size, t1)]);
  return out;
}

const merge = (lists, key) => [...new Map(lists.flat().map(x => [key(x), x])).values()].sort((a, b) => key(a) - key(b));

export function createForecastRuns(pin, { fetchFn = (...a) => fetch(...a), now = Date.now } = {}) {
  async function read(url) {
    const res = await fetchFn(url, { credentials: 'omit' });
    if (!res.ok) throw new Error('Request returned ' + res.status);
    return res.json();
  }
  const range = (route, t0, t1) => read(RUNS_API + route + '?start=' + iso(t0) + '&end=' + iso(t1));
  const each = (t0, t1, work) => Promise.all(parts(t0, t1).map(([a, b]) => work(a, b)));
  async function runs(t0, t1) {
    const docs = await each(t0, t1, (a, b) => range('runs', a, b));
    return { runs: merge(docs.map(parseRuns), r => r.issued), offset: number(docs[0]?.navd88_to_mllw_ft) };
  }
  async function gauge(t0, t1, offset) {
    return merge(await each(t0, t1, async (a, b) => parseGauge(await read(GAUGE_API + '?' + new URLSearchParams({
      monitoring_location_id: 'USGS-420259070105600', parameter_code: '00065', statistic_id: '00011',
      datetime: iso(a) + '/' + iso(b), limit: String(GAUGE_LIMIT), f: 'json',
    })), offset)), p => p[0]);
  }
  const tides = async (t0, t1) => merge(await each(t0, t1, async (a, b) => parseCoopsPredictions(await read(buildCoopsPredictionsUrl(pin, a, b - DAY_MS)), a, b)), p => p[0]);
  return {
    runs,
    accuracy: async () => parseAccuracy(await read(RUNS_API + 'accuracy')),
    // Everything the chart needs for a period. The gauge and the tide table are extra, the runs are not.
    async period(t0, t1) {
      const [found, highs, table] = await Promise.all([
        runs(t0, t1), each(t0, t1, (a, b) => range('highs', a, b)).then(docs => merge(docs.map(parseHighs), h => h.at)),
        tides(t0, t1).catch(() => null),
      ]);
      const observed = await gauge(t0, Math.min(t1, now()), found.offset).catch(() => null);
      return { runs: found.runs, highs, tides: table ?? [], observed: observed ?? [], missing: [!observed && 'the pier gauge', !table && 'the tide table'].filter(Boolean) };
    },
  };
}
