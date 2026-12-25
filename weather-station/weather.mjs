// Reads the Harbormaster Office weather station from the Data Catalog's
// observations service. Everything here is pure except loadSeries.

export const STATION = Object.freeze({
  api: 'https://observations-api-production.up.railway.app/v1/environment/stations/harbor-weather',
  records: ['weather.observed-harbor', 'weather.history-harbor'],
  edition: '2026-12-24.1',
  timezone: 'America/New_York',
  pollMs: 120000,
});

export const MIN = 60e3, HOUR = 3600e3, DAY = 864e5;

// Wind speeds, in knots, at which the National Weather Service issues marine warnings.
export const WIND_MARKS = Object.freeze([
  { kt: 25, name: 'Small craft' },
  { kt: 34, name: 'Gale' },
  { kt: 48, name: 'Storm' },
  { kt: 64, name: 'Hurricane' },
]);

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const iso = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');

const hourFmt = new Intl.DateTimeFormat('en-US', { timeZone: STATION.timezone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
/** The most recent midnight in Provincetown at or before t. Safe across clock changes. */
export function midnight(t) {
  const clock = ms => {
    const p = Object.fromEntries(hourFmt.formatToParts(ms).map(x => [x.type, +x.value]));
    return (p.hour % 24) * HOUR + p.minute * MIN;
  };
  let m = Math.floor(t / MIN) * MIN;
  m -= clock(m);
  const off = clock(m);
  if (off) m += off > DAY / 2 ? DAY - off : -off;
  return m;
}
/** The midnight that starts the day n days after (or before) the day holding t. */
export const addDays = (t, n) => midnight(midnight(t) + n * DAY + DAY / 2);

const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = deg => (num(deg) === null ? null : POINTS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16]);
export const mph = kt => kt * 1.150779;

/** Shape /latest for display. Each sensor keeps its own reading time and freshness. */
export function parseLatest(json, now = Date.now()) {
  const read = name => {
    const s = json?.sensors?.[name];
    const t = Date.parse(s?.observed_at ?? '');
    if (!Number.isFinite(t)) return { t: null, stale: true, v: {} };
    const expires = Date.parse(s.expires_at ?? '');
    return { t, stale: s.stale === true || (Number.isFinite(expires) && now > expires), v: s.values ?? {} };
  };
  return { outdoor: read('outdoor'), barometer: read('barometer') };
}

/**
 * Turn history rows into two time-ordered series.
 * The 15-minute archive is used wherever it exists. The 5-minute live readings
 * fill in only what is newer than the last archive record for that sensor.
 */
export function buildSeries(rows) {
  const out = { outdoor: [], barometer: [] };
  for (const sensor of ['outdoor', 'barometer']) {
    const byKind = { archive: new Map(), current: new Map() };
    for (const r of rows) {
      const t = Date.parse(r.observed_at);
      if (r.sensor === sensor && byKind[r.kind] && Number.isFinite(t) && !r.withdrawn) byKind[r.kind].set(t, r.values ?? {});
    }
    const sorted = m => [...m].sort((a, b) => a[0] - b[0]);
    const archive = sorted(byKind.archive);
    const last = archive.length ? archive[archive.length - 1][0] : -Infinity;
    const live = sorted(byKind.current);
    if (sensor === 'barometer') {
      const point = ([t, v]) => ({ t, pressure: num(v.bar_absolute_inhg) });
      out.barometer = [...archive.map(point), ...live.filter(([t]) => t > last).map(point)];
      continue;
    }
    out.outdoor = archive.map(([t, v]) => ({
      t,
      wind: num(v.wind_speed_kt), gust: num(v.wind_gust_kt), dir: num(v.wind_from_deg_true), gustDir: num(v.wind_gust_from_deg_true),
      temp: num(v.temp_f), hi: num(v.temp_hi_f) ?? num(v.temp_f), lo: num(v.temp_lo_f) ?? num(v.temp_f),
      dew: num(v.dew_point_f), rh: num(v.rh_pct), rain: num(v.rain_in),
    }));
    let before = null;
    for (const [t, v] of live) {
      const total = num(v.rain_day_cumulative_in);
      if (t > last) {
        // Live readings carry the day's running rain total, which resets at midnight.
        let rain = null;
        // The 10-minute gust just after midnight can still be yesterday's.
        const early = t > midnight(t) && t - midnight(t) < 10 * MIN;
        if (total !== null && before !== null) rain = total >= before ? total - before : total;
        out.outdoor.push({
          t,
          wind: num(v.wind_speed_avg_10m_kt) ?? num(v.wind_speed_avg_2m_kt), gust: num(early ? v.wind_gust_2m_kt : v.wind_gust_kt), dir: num(v.wind_from_deg_true), gustDir: num(v.wind_gust_from_deg_true),
          temp: num(v.temp_f), hi: num(v.temp_f), lo: num(v.temp_f),
          dew: num(v.dew_point_f), rh: num(v.rh_pct), rain,
        });
      }
      if (total !== null) before = total;
    }
  }
  return out;
}

/** Split into runs wherever readings are missing, so a gap is drawn as a gap. */
export function runs(points, key, maxGap = 40 * MIN) {
  const out = [];
  let run = null;
  for (const p of points) {
    if (p[key] === null) { run = null; continue; }
    if (!run || p.t - run[run.length - 1].t > maxGap) out.push((run = []));
    run.push(p);
  }
  return out;
}

/** Speed-weighted mean direction, so 350 and 10 average to 0 rather than 180. */
export function meanDirection(points) {
  let x = 0, y = 0;
  for (const p of points) {
    if (p.dir === null || !p.wind) continue;
    x += p.wind * Math.sin(p.dir * Math.PI / 180);
    y += p.wind * Math.cos(p.dir * Math.PI / 180);
  }
  return Math.hypot(x, y) < 1e-6 ? null : (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
}

/** One summary per Provincetown day, newest first. A record covers the time before it, so midnight's belongs to the day that ended. */
export function byDay(series) {
  const days = new Map();
  const day = t => {
    const d = midnight(t - 1);
    if (!days.has(d)) days.set(d, { day: d, gust: null, gustAt: null, gustDir: null, wind: null, hi: null, lo: null, rain: null, low: null });
    return days.get(d);
  };
  const max = (a, b) => (b === null ? a : a === null ? b : Math.max(a, b));
  const min = (a, b) => (b === null ? a : a === null ? b : Math.min(a, b));
  for (const p of series.outdoor) {
    const d = day(p.t);
    if (p.gust !== null && (d.gust === null || p.gust > d.gust)) { d.gust = p.gust; d.gustAt = p.t; d.gustDir = p.gustDir ?? p.dir; }
    d.wind = max(d.wind, p.wind);
    d.hi = max(d.hi, p.hi);
    d.lo = min(d.lo, p.lo);
    if (p.rain !== null) d.rain = (d.rain ?? 0) + p.rain;
  }
  for (const p of series.barometer) { const d = day(p.t); d.low = min(d.low, p.pressure); }
  return [...days.values()].sort((a, b) => b.day - a.day);
}

/** Rain summed into hourly or daily bars across [from, to]. */
export function rainBars(outdoor, from, to, daily) {
  const bars = [];
  for (let a = daily ? midnight(from) : Math.floor(from / HOUR) * HOUR; a < to;) {
    const b = daily ? addDays(a, 1) : a + HOUR;
    const hits = outdoor.filter(p => p.t > a && p.t <= b && p.t > from && p.rain !== null);
    bars.push({ a, b, rain: hits.length ? hits.reduce((s, p) => s + p.rain, 0) : null });
    a = b;
  }
  return bars;
}

export function toCsv(series, from, to) {
  const pressure = new Map(series.barometer.map(p => [p.t, p.pressure]));
  const outdoor = new Map(series.outdoor.map(p => [p.t, p]));
  const times = [...new Set([...outdoor.keys(), ...pressure.keys()])].filter(t => t >= from && t <= to).sort((a, b) => a - b);
  const local = new Intl.DateTimeFormat('sv-SE', { timeZone: STATION.timezone, dateStyle: 'short', timeStyle: 'short' });
  const n = (v, d) => (v === null || v === undefined ? '' : String(+v.toFixed(d)));
  const lines = ['time_eastern,time_utc,wind_avg_kt,wind_gust_kt,wind_from_deg_true,air_temp_f,dew_point_f,humidity_pct,station_pressure_inhg,rain_in'];
  for (const t of times) {
    const p = outdoor.get(t) ?? {};
    lines.push([local.format(t), iso(t), n(p.wind, 1), n(p.gust, 1), n(p.dir, 0), n(p.temp, 1), n(p.dew, 1), n(p.rh, 1), n(pressure.get(t), 3), n(p.rain, 2)].join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

async function getRows(fetchFn, from, to, kind) {
  const rows = [];
  let cursor = null;
  do {
    const q = new URLSearchParams({ start: iso(from), end: iso(to), kind, limit: '500' });
    if (cursor) q.set('cursor', cursor);
    const res = await fetchFn(`${STATION.api}/history?${q}`);
    if (!res.ok) throw new Error(`History request failed (${res.status})`);
    const page = await res.json();
    rows.push(...page.rows);
    cursor = page.next_cursor;
  } while (cursor);
  return rows;
}

const web = (...a) => fetch(...a);

/** Fetch archive rows in two-day pieces, each small enough for one response. */
export async function loadArchive(from, to, fetchFn = web) {
  const pieces = [];
  for (let a = from; a < to; a += 2 * DAY) pieces.push(getRows(fetchFn, a, Math.min(a + 2 * DAY, to), 'archive'));
  return (await Promise.all(pieces)).flat();
}

/** Fetch the archive, then the live readings it has not reached yet. */
export async function loadRows(from, now, fetchFn = web) {
  const archive = await loadArchive(from, now, fetchFn);
  const newest = sensor => Math.max(from, ...archive.filter(r => r.sensor === sensor).map(r => Date.parse(r.observed_at)));
  // Start a little early so the first live reading has a rain total to compare with.
  const live = await getRows(fetchFn, Math.max(now - 2 * DAY, Math.min(newest('outdoor'), newest('barometer')) - 6 * MIN), now, 'current');
  return [...archive, ...live];
}
