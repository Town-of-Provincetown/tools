import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR, MIN, addDays, buildSeries, byDay, compass, loadRows, meanDirection, midnight, parseLatest, rainBars, runs, toCsv } from '../weather.mjs';

const T = s => Date.parse(s);
const row = (sensor, kind, at, values) => ({ sensor, kind, observed_at: at, values });

test('midnight follows the Provincetown clock, including both clock changes', () => {
  assert.equal(midnight(T('2026-12-25T03:55:00Z')), T('2026-12-24T05:00:00Z'));
  assert.equal(midnight(T('2026-12-24T05:00:00Z')), T('2026-12-24T05:00:00Z'));
  assert.equal(midnight(T('2026-03-08T20:00:00Z')), T('2026-03-08T05:00:00Z'));
  assert.equal(midnight(T('2026-11-01T20:00:00Z')), T('2026-11-01T04:00:00Z'));
  assert.equal(addDays(T('2026-03-08T12:00:00Z'), 1), T('2026-03-09T04:00:00Z'));
  assert.equal(addDays(T('2026-11-01T12:00:00Z'), 1), T('2026-11-02T05:00:00Z'));
  assert.equal(addDays(T('2026-11-03T12:00:00Z'), -7), T('2026-10-27T04:00:00Z'));
});

test('compass points and mean direction wrap through north', () => {
  assert.equal(compass(192), 'SSW');
  assert.equal(compass(359), 'N');
  assert.equal(compass(null), null);
  const d = meanDirection([{ wind: 10, dir: 350 }, { wind: 10, dir: 10 }]);
  assert.ok(Math.min(d, 360 - d) < 1e-6);
  assert.equal(meanDirection([{ wind: 0, dir: 90 }]), null);
});

test('a reading is stale once its expiry passes, whatever the service said', () => {
  const json = { sensors: { outdoor: { observed_at: '2026-12-25T03:55:00Z', expires_at: '2026-12-25T04:10:00Z', stale: false, values: { temp_f: 58 } } } };
  assert.equal(parseLatest(json, T('2026-12-25T04:00:00Z')).outdoor.stale, false);
  assert.equal(parseLatest(json, T('2026-12-25T04:11:00Z')).outdoor.stale, true);
  assert.deepEqual(parseLatest(json).barometer, { t: null, stale: true, v: {} });
});

test('live readings only extend the archive, and rain comes from the running total', () => {
  const s = buildSeries([
    row('outdoor', 'current', '2026-12-25T04:55:00Z', { rain_day_cumulative_in: 0.77 }),
    row('outdoor', 'archive', '2026-12-25T04:45:00Z', { wind_speed_kt: 36, rain_in: 0.03 }),
    row('outdoor', 'current', '2026-12-25T04:45:00Z', { wind_speed_avg_10m_kt: 99, rain_day_cumulative_in: 0.75 }),
    row('outdoor', 'current', '2026-12-25T05:05:00Z', { wind_gust_kt: 60, wind_gust_2m_kt: 45, rain_day_cumulative_in: 0.01 }),
    row('barometer', 'archive', '2026-12-25T04:45:00Z', { bar_absolute_inhg: 29.6, bar_sea_level_inhg: 30 }),
  ]);
  assert.deepEqual(s.outdoor.map(p => p.wind), [36, null, null]);
  assert.deepEqual(s.outdoor.map(p => +p.rain.toFixed(2)), [0.03, 0.02, 0.01]);
  assert.equal(s.outdoor.at(-1).gust, 45);
  assert.deepEqual(s.barometer, [{ t: T('2026-12-25T04:45:00Z'), pressure: 29.6 }]);
});

test('missing readings break the line instead of being bridged', () => {
  const p = (m, wind) => ({ t: m * MIN, wind });
  assert.deepEqual(runs([p(0, 1), p(15, 2), p(90, 3), p(105, null), p(120, 4)], 'wind').map(r => r.length), [2, 1, 1]);
});

test('the midnight record counts toward the day that just ended', () => {
  const s = buildSeries([
    row('outdoor', 'archive', '2026-12-24T05:00:00Z', { wind_gust_kt: 50, wind_from_deg_true: 200, rain_in: 0.5, temp_hi_f: 60, temp_lo_f: 40 }),
    row('outdoor', 'archive', '2026-12-24T05:15:00Z', { wind_gust_kt: 20, rain_in: 0.1 }),
  ]);
  const [today, yesterday] = byDay(s);
  assert.deepEqual([today.gust, today.rain, today.hi], [20, 0.1, null]);
  assert.deepEqual([yesterday.gust, yesterday.rain, yesterday.hi, yesterday.lo], [50, 0.5, 60, 40]);
  assert.equal(yesterday.day, T('2026-12-23T05:00:00Z'));
});

test('rain bars keep dry hours apart from hours with no readings', () => {
  const at = (t, rain) => ({ t: T(t), rain });
  const bars = rainBars([at('2026-12-24T12:15:00Z', 0), at('2026-12-24T14:00:00Z', 0.2)], T('2026-12-24T12:00:00Z'), T('2026-12-24T15:00:00Z'), false);
  assert.deepEqual(bars.map(b => b.rain), [0, 0.2, null]);
});

test('CSV gives Eastern and UTC times and leaves missing values blank', () => {
  const s = buildSeries([row('outdoor', 'archive', '2026-12-25T03:15:00Z', { wind_speed_kt: 36.853, rain_in: 0.03 })]);
  const lines = toCsv(s, 0, Infinity).trim().split('\r\n');
  assert.equal(lines[1], '2026-12-24 22:15,2026-12-25T03:15:00Z,36.9,,,,,,,0.03');
});

test('history loads in pieces, follows cursors, and asks for live readings after the archive', async () => {
  const now = T('2026-12-25T04:00:00Z'), calls = [];
  const rows = await loadRows(now - 3 * DAY, now, async url => {
    const q = new URL(url).searchParams;
    calls.push(q);
    const first = q.get('kind') === 'archive' && calls.length === 1;
    const at = q.get('kind') === 'archive' ? '2026-12-25T03:00:00Z' : '2026-12-25T03:55:00Z';
    return { ok: true, json: async () => ({ rows: ['outdoor', 'barometer'].map(s => row(s, q.get('kind'), at, {})), next_cursor: first ? 'more' : null }) };
  });
  assert.deepEqual(calls.map(q => q.get('kind')), ['archive', 'archive', 'archive', 'current']);
  assert.equal(calls.filter(q => q.get('cursor') === 'more').length, 1);
  assert.equal(calls.at(-1).get('start'), '2026-12-25T02:54:00Z');
  assert.equal(rows.length, 8);
  await assert.rejects(loadRows(now - HOUR, now, async () => ({ ok: false, status: 429 })), /429/);
});
