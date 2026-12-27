import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR } from '../weather.mjs';
import { NAVD88_TO_MLLW, highs, hours, makeForecast, outlook, parseAlerts, parseGauge, parseGrid, parseModels, parseNoaa, parseTide, sun } from '../forecast.mjs';
import { gustHours } from '../timeline.mjs';

const T = s => Date.parse(s);
const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, `${a} is not within ${d} of ${b}`);
const layer = (uom, ...values) => ({ uom, values: values.map(([validTime, value]) => ({ validTime, value })) });

test('Weather Service durations become hours', () => {
  assert.deepEqual(['PT1H', 'PT6H', 'P1DT11H', 'P2D', 'nonsense', undefined].map(hours), [1, 6, 35, 48, 0, 0]);
});

test('the forecast grid becomes hourly rows in local units, with rain shared across its hours', () => {
  const rows = parseGrid({ properties: {
    windGust: layer('wmoUnit:km_h-1', ['2026-12-28T20:00:00+00:00/PT2H', 96.304]),
    temperature: layer('wmoUnit:degC', ['2026-12-28T20:00:00+00:00/PT1H', 10]),
    quantitativePrecipitation: layer('wmoUnit:mm', ['2026-12-28T20:00:00+00:00/PT2H', 25.4]),
  } });
  assert.equal(rows.length, 2);
  near(rows[0].gust, 52); near(rows[0].temp, 50); near(rows[0].rain, .5); near(rows[1].rain, .5);
  assert.equal(rows[1].temp, null);
  assert.throws(() => parseGrid({ properties: { windGust: layer('wmoUnit:m_s-1', ['2026-12-28T20:00:00+00:00/PT1H', 1]) } }), /unit changed/);
});

test('alerts merge by event, drop cancellations and put warnings first', () => {
  const a = (event, onset, ends, more) => ({ properties: { event, onset, ends, status: 'Actual', messageType: 'Alert', ...more } });
  const rows = parseAlerts([
    { features: [a('Flood Watch', '2026-12-28T06:00:00-05:00', '2026-12-29T07:00:00-05:00'), a('High Wind Warning', '2026-12-28T10:00:00-05:00', '2026-12-28T22:00:00-05:00')] },
    { features: [a('Storm Warning', '2026-12-28T12:00:00-05:00', '2026-12-28T19:00:00-05:00'), a('Storm Warning', '2026-12-28T11:00:00-05:00', null, { expires: '2026-12-28T13:00:00-05:00' }), a('Gale Warning', '2026-12-28T11:00:00-05:00', '2026-12-28T19:00:00-05:00', { messageType: 'Cancel' })] },
  ]);
  assert.deepEqual(rows.map(r => r.event), ['Storm Warning', 'High Wind Warning', 'Flood Watch']);
  assert.equal(rows[0].from, T('2026-12-28T16:00:00Z'));
  assert.equal(rows[0].to, T('2026-12-29T00:00:00Z'));
});

test('models count only while current, and only where two or more cover the time', () => {
  const m = (expires_at, gusts, pressure = null) => ({ expires_at, valid_times: ['2026-12-28T18:00:00Z', '2026-12-28T21:00:00Z'], stations: { macmillan_pier: { status: 'available', series: gusts.map(g => ({ wind_gust_kt: g, mslp_inhg: pressure })) } } });
  const rows = parseModels([m('2026-12-29T00:00:00Z', [40, 60]), m('2026-12-29T00:00:00Z', [50, null], 29.5), m('2026-12-27T00:00:00Z', [99, 99])], T('2026-12-28T12:00:00Z'));
  assert.deepEqual(rows, [{ t: T('2026-12-28T18:00:00Z'), gustLow: 40, gustHigh: 50, low: null, pressure: null, high: null }]);
});

test('water levels share one datum and skip missing values', () => {
  const g = (value, time_series_id = '5a8911f1ef0b473dbbb3e5f0ea5618b5') => ({ properties: { time: '2026-12-27T12:00:00Z', value, time_series_id } });
  const rows = parseGauge({ features: [g('5.00'), g('9.00', 'another'), g(null)] });
  assert.equal(rows.length, 1);
  near(rows[0].level, 5 + NAVD88_TO_MLLW);
  assert.deepEqual(parseNoaa({ data: [{ validTime: '2026-12-27T12:00:00Z', primary: -999 }, { validTime: '2026-12-27T13:00:00Z', primary: 7 }] }), [{ t: T('2026-12-27T13:00:00Z'), level: 7 }]);
  assert.deepEqual(parseTide({ predictions: [{ t: '2026-12-27 12:15', v: '3.500' }] }), [{ t: T('2026-12-27T12:15:00Z'), level: 3.5 }]);
});

test('highs ignore the ends of the series and count a flat top once', () => {
  const tide = Array.from({ length: 30 }, (_, i) => ({ t: i * HOUR, level: 5 + 5 * Math.cos((i - 12.5) / 12.4 * 2 * Math.PI) }));
  assert.deepEqual(highs(tide).map(p => p.t / HOUR), [12, 25]);
  assert.deepEqual(highs(tide.slice(12, 20)), []);
  assert.deepEqual(highs([]), []);
});

test('the notice appears for alerts, strong wind or high water, and stays away otherwise', () => {
  const now = T('2026-12-27T18:00:00Z'), grid = gust => [{ t: now + HOUR, gust, dir: 70 }];
  const alerts = [{ event: 'Storm Warning', from: now + HOUR, to: now + DAY }];
  assert.equal(outlook({ now }), null);
  assert.equal(outlook({ now, grid: grid(20), water: { forecast: [{ t: now, level: 11 }] } }), null);
  assert.equal(outlook({ now, grid: grid(30) }).title, 'Strong wind ahead');
  assert.equal(outlook({ now, water: { forecast: [{ t: now, level: 13.2 }] } }).title, 'High water ahead');
  assert.equal(outlook({ now, alerts }).warning, true);
  assert.equal(outlook({ now: now + 2 * DAY, alerts }), null);
});

test('sunrise and sunset are right to within three minutes, in summer and winter', () => {
  for (const [day, rise, set] of [['2026-06-21T04:00:00Z', '2026-06-21T09:05:00Z', '2026-06-22T00:20:00Z'], ['2026-12-27T05:00:00Z', '2026-12-27T12:08:00Z', '2026-12-27T21:15:00Z']]) {
    const [a, b] = sun(T(day));
    near(a, T(rise), 3 * 60e3); near(b, T(set), 3 * 60e3);
  }
});

test('one failed source leaves the others working and keeps its last answer for a while', async () => {
  const start = T('2026-12-27T18:00:00Z');
  let up = true;
  const tide = { predictions: [{ t: '2026-12-27 18:00', v: '3' }] };
  const fetchFn = async url => (up && url.includes('tidesandcurrents') ? { ok: true, json: async () => tide } : { ok: false, status: 503 });
  const log = [console.error, console.warn];
  console.error = console.warn = () => {};
  try {
    const f = makeForecast(() => {}, fetchFn);
    await f.refresh(start);
    assert.equal(f.get('tide', start).length, 1);
    assert.deepEqual(f.get('grid', start), []);
    assert.equal(f.missing().length, 5);
    up = false;
    await f.refresh(start + 7 * HOUR);
    assert.ok(f.missing().includes('the tide predictions'));
    assert.equal(f.get('tide', start + 7 * HOUR).length, 1);
    assert.equal(f.get('tide', start + 13 * HOUR).length, 0);
  } finally { [console.error, console.warn] = log; }
});

test('the wind calendar keeps the strongest gust and gives midnight to the day that ended', () => {
  const found = gustHours([{ t: T('2026-12-27T04:45:00Z'), gust: 20 }, { t: T('2026-12-27T05:00:00Z'), gust: 30 }, { t: T('2026-12-27T05:15:00Z'), gust: null }]);
  assert.deepEqual([...found].map(([k, p]) => [k, p.gust]), [[`${T('2026-12-26T05:00:00Z')} 23`, 30]]);
});
