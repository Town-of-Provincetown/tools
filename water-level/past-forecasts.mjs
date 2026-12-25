// Past NWPS forecasts, read from the Data Catalog forecast archive.
// NOAA's own feed holds only the current forecast. The archive origin is fixed, never supplied in a link.
export const ARCHIVE = 'https://forecast-history-reader-production.up.railway.app/v1/';
export const ARCHIVE_START = Date.UTC(2026, 11, 23);

const HOUR = 3600e3, DAY = 24 * HOUR;
export const LEAD_MS = 24 * HOUR; // Show the newest forecast that was at least this old.
export const MAX_LEAD_MS = 48 * HOUR; // Leave a gap instead of showing one older than this.
const CAPTURE_DELAY_MS = 12 * HOUR; // An issuance can reach the archive some hours later.
const SLOT_MS = 6 * HOUR;
const PARALLEL = 6;

const isHash = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);

async function read(path, fetchFn, hash) {
  const res = await fetchFn(ARCHIVE + path, { credentials: 'omit' });
  if (!res.ok) throw new Error('Forecast archive returned ' + res.status);
  const bytes = await res.arrayBuffer();
  if (hash) {
    const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    if (Array.from(sum, b => b.toString(16).padStart(2, '0')).join('') !== hash) {
      throw new Error('Forecast archive content does not match its hash');
    }
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

// Forecasts come about twice a day, but the archive captures the same one many times.
// The last capture in each 6-hour slot finds each regular issuance with at most 4 reads a day.
export function pickEditions(editions) {
  const slots = new Map();
  for (const e of editions) {
    const at = Date.parse(e?.captured_at);
    if (!isHash(e?.sha256) || !Number.isFinite(at)) continue;
    const slot = Math.floor(at / SLOT_MS), held = slots.get(slot);
    if (!held || at > held.at) slots.set(slot, { at, sha256: e.sha256 });
  }
  return [...slots.values()].sort((a, b) => a.at - b.at).map(e => e.sha256);
}

// Returns {issued, points} or null when the record is not the Provincetown forecast in ft MLLW.
export function parseArchivedForecast(stations, pin) {
  const s = stations?.['water.forecast'];
  const issued = Date.parse(s?.issued_at);
  if (!s || s.synthetic || s.kind !== 'forecast' || s.station !== pin.station.nwps_lid ||
    s.units !== pin.station.units || s.datum !== pin.station.datum ||
    !Number.isFinite(issued) || !Array.isArray(s.points)) return null;
  const points = s.points
    .filter(p => !p.synthetic && Number.isFinite(p.value) && p.value > pin.station.missing_stage_threshold)
    .map(p => [Date.parse(p.valid_at), p.value])
    .filter(p => Number.isFinite(p[0]))
    .sort((a, b) => a[0] - b[0]);
  return points.length ? { issued, points } : null;
}

// Points are hourly and the tide can move 2 ft in an hour, so follow the curve between them.
export function interpolate(points, t) {
  let lo = 0, hi = points.length - 1;
  if (hi < 0 || t < points[0][0] || t > points[hi][0]) return null;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (points[mid][0] <= t) lo = mid; else hi = mid; }
  const [t1, v1] = points[lo], [t2, v2] = points[hi];
  if (t === t1) return v1;
  if (t === t2) return v2;
  const span = t2 - t1;
  if (span > 1.5 * HOUR) return null;
  const slope = (a, b) => (b[1] - a[1]) / (b[0] - a[0]) * span;
  const before = points[lo - 1], after = points[hi + 1];
  const m1 = before ? slope(before, points[hi]) : v2 - v1;
  const m2 = after ? slope(points[lo], after) : v2 - v1;
  const x = (t - t1) / span, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * v1 + (x3 - 2 * x2 + x) * m1 + (3 * x2 - 2 * x3) * v2 + (x3 - x2) * m2;
}

// The forecast for time t that was issued about a day before it.
export function dayAheadForecast(issuances, t) {
  for (let i = issuances.length - 1; i >= 0; i--) {
    const { issued, points } = issuances[i];
    if (issued > t - LEAD_MS) continue;
    if (issued < t - MAX_LEAD_MS) return null;
    const value = interpolate(points, t);
    return value === null ? null : { value, issued };
  }
  return null;
}

// The day-ahead line from t0 to t1, as unbroken runs of [time, feet].
export function dayAheadRuns(issuances, t0, t1, step = HOUR / 6) {
  const runs = [];
  let run = null;
  for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) {
    const f = dayAheadForecast(issuances, t);
    if (!f) { run = null; continue; }
    if (!run) runs.push(run = []);
    run.push([t, f.value]);
  }
  return runs;
}

// Loads only the archive days that a time window needs, and each of them once.
export function createPastForecasts(pin, { fetchFn = (...a) => fetch(...a), now = Date.now } = {}) {
  const issuances = new Map(), days = new Map(), editions = new Map(), waiting = [];
  let busy = 0;
  async function limited(work) {
    if (busy >= PARALLEL) await new Promise(go => waiting.push(go)); else busy++;
    try { return await work(); } finally { const next = waiting.shift(); if (next) next(); else busy--; }
  }
  function once(cache, key, work) {
    if (!cache.has(key)) cache.set(key, work().catch(e => { cache.delete(key); throw e; }));
    return cache.get(key);
  }
  const loadEdition = sha256 => once(editions, sha256, async () => {
    const doc = await limited(() => read('editions/' + sha256 + '.json', fetchFn, sha256));
    const object = doc.files?.['stations.json']?.sha256;
    if (!isHash(object)) return; // The first editions did not hold station records.
    const f = parseArchivedForecast(await limited(() => read('objects/' + object, fetchFn, object)), pin);
    // A later capture of the same issuance has fewer hours left in it. Keep the fuller one.
    if (f && !(issuances.get(f.issued)?.points.length >= f.points.length)) issuances.set(f.issued, f);
  });
  async function loadDay(day) {
    const name = new Date(day).toISOString().slice(0, 10);
    const list = await limited(() => read('days/' + name + '.json', fetchFn));
    if (!Array.isArray(list?.editions)) throw new Error('Forecast archive day is not valid');
    const results = await Promise.allSettled(pickEditions(list.editions).map(loadEdition));
    const failed = results.find(r => r.status === 'rejected');
    if (failed) throw failed.reason;
    if (now() < day + DAY + HOUR) days.delete(day); // The day is not complete. Read it again next time.
  }
  return {
    // Resolves to the number of days that failed. A failed day is tried again on the next call.
    async ensure(t0, t1) {
      const first = Math.max(ARCHIVE_START, Math.floor((t0 - MAX_LEAD_MS) / DAY) * DAY);
      const last = Math.min(now(), t1 - LEAD_MS + CAPTURE_DELAY_MS), work = [];
      for (let day = first; day <= last; day += DAY) work.push(once(days, day, () => loadDay(day)));
      return (await Promise.allSettled(work)).filter(r => r.status === 'rejected').length;
    },
    list: () => [...issuances.values()].sort((a, b) => a.issued - b.issued),
  };
}
