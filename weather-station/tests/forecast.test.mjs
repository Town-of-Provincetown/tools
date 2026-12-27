import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR } from '../weather.mjs';
import { strongest, withRange, joinObserved, NAVD88_TO_MLLW, hours, makeForecast, matchTuned, outlook, parseAlerts, parseGauge, parseGrid, parseModels, parseNoaa, parseTide, parseTuned, sun, tideTurns, turns } from '../forecast.mjs';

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
  assert.deepEqual(rows, [{ t: T('2026-12-28T18:00:00Z'), gustLow: 40, gustHigh: 50, windLow: null, windHigh: null, low: null, pressure: null, high: null }]);
});

test('water levels share one datum and skip missing values', () => {
  const g = (value, time_series_id = '5a8911f1ef0b473dbbb3e5f0ea5618b5') => ({ properties: { time: '2026-12-27T12:00:00Z', value, time_series_id } });
  const rows = parseGauge({ features: [g('5.00'), g('9.00', 'another'), g(null)] });
  assert.equal(rows.length, 1);
  near(rows[0].level, 5 + NAVD88_TO_MLLW);
  assert.deepEqual(parseNoaa({ issuedTime: '2026-12-27T09:05:00Z', data: [{ validTime: '2026-12-27T12:00:00Z', primary: -999 }, { validTime: '2026-12-27T13:00:00Z', primary: 7 }] }), [{ t: T('2026-12-27T13:00:00Z'), level: 7, issued: T('2026-12-27T09:05:00Z') }]);
  assert.deepEqual(parseTide({ predictions: [{ t: '2026-12-27 12:15', v: '3.500' }] }), [{ t: T('2026-12-27T12:15:00Z'), level: 3.5 }]);
});

const wave = (from, to, step, peak, top = 10) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step).map(h => ({ t: h * HOUR, level: top / 2 + top / 2 * Math.cos((h - peak) / 12.4 * 2 * Math.PI) }));

test('highs and lows ignore the ends of the series, and hourly points still give the time between them', () => {
  const tide = wave(0, 30, 1, 12.4);
  assert.deepEqual(turns(tide).map(p => p.t / HOUR).map(h => +h.toFixed(1)), [12.4, 24.8]);
  assert.deepEqual(turns(tide, -1).map(p => p.t / HOUR).map(h => +h.toFixed(1)), [6.2, 18.6]);
  assert.equal(turns(tide)[0].level, tide[12].level);
  assert.deepEqual(turns(tide.slice(12, 20)), []);
  assert.deepEqual(turns([]), []);
  // A flat top in the gauge readings counts once, at its middle.
  const flat = wave(0, 12, .1, 6).map(p => ({ ...p, level: Math.min(p.level, 9.9) }));
  assert.equal(turns(flat).length, 1);
  near(turns(flat)[0].t, 6 * HOUR, 5 * 60e3);
});

test('measured, forecast and tide-only water join into one set of highs', () => {
  const observed = wave(0, 13, .1, 12.4, 12), forecast = wave(10, 34, 1, 12.4, 13), tide = wave(0, 60, .1, 12.4, 10);
  const rows = tideTurns({ observed, forecast, tide });
  assert.deepEqual(rows.map(p => [+(p.t / HOUR).toFixed(1), !!p.only]), [[12.4, false], [24.8, false], [37.2, true], [49.6, true]]);
  near(rows[0].level, 12, .05); near(rows[1].level, 13, .1); near(rows[2].level, 10, .05);
  assert.deepEqual(tideTurns({}), []);
});

test('the tuned forecast is the newest one, and shows only beside the NOAA forecast it came from', () => {
  const doc = { version: 1, gauge: 'PVHM3', units: 'ft', datum: 'MLLW', runs: [
    { issued_at: '2026-12-27T09:05:00Z', points: [['2026-12-28T20:00:00Z', 12.9, 13.6], ['2026-12-28T21:00:00Z', 12, null]] },
    { issued_at: '2026-12-26T21:05:00Z', points: [['2026-12-28T20:00:00Z', 12.5, 12.6]] },
  ] };
  const tuned = parseTuned(doc), forecast = [{ t: T('2026-12-28T20:00:00Z'), level: 12.9, issued: T('2026-12-27T09:05:00Z') }];
  assert.deepEqual(tuned, [{ t: T('2026-12-28T20:00:00Z'), level: 13.6, issued: T('2026-12-27T09:05:00Z') }]);
  const now = T('2026-12-27T19:00:00Z');
  assert.equal(matchTuned(tuned, forecast, now).length, 1);
  assert.deepEqual(matchTuned(tuned, [{ ...forecast[0], issued: T('2026-12-27T21:05:00Z') }], now), []);
  assert.deepEqual(matchTuned([], [], now), []);
  assert.throws(() => parseTuned({ ...doc, datum: 'NAVD88' }), /unexpected form/);
  near(outlook({ now, water: { forecast: [{ ...forecast[0], level: 13 }], tuned } }).tuned.level, 13.6);
  assert.equal(outlook({ now, water: { forecast: [{ ...forecast[0], level: 13.1 }], tuned } }).tuned, null);
});

test('the tuned forecast shows whole when any hour ahead is more than half a foot apart, and not at all otherwise', () => {
  const now = T('2026-12-28T12:00:00Z'), rows = levels => levels.map((level, i) => ({ t: now + (i - 1) * HOUR, level, issued: 0 })), noaa = rows([9, 10, 11, 12]);
  assert.deepEqual(matchTuned(rows([9, 10.1, 11.6, 12.1]), noaa, now).map(p => p.level), [10.1, 11.6, 12.1]);
  assert.equal(matchTuned(rows([9, 9.4, 11, 12]), noaa, now).length, 3); // Lower counts too.
  assert.deepEqual(matchTuned(rows([9, 10.5, 11.5, 11.5]), noaa, now), []); // Exactly half a foot is not more.
  assert.deepEqual(matchTuned(rows([10, 10, 11, 12]), noaa, now), []); // An hour that has passed does not count.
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

test('forecast wind is a range of every forecast, and stays a single number where the models do not reach', () => {
  const t0 = T('2026-12-28T18:00:00Z'), row = (h, gust, wind = null) => ({ t: t0 + h * HOUR, gust, wind });
  const models = [{ t: t0, gustLow: 40, gustHigh: 50, windLow: 20, windHigh: 30 }, { t: t0 + 3 * HOUR, gustLow: 46, gustHigh: 62, windLow: null, windHigh: null }];
  const rows = withRange([row(-1, 30), row(0, 45, 35), row(1, 41), row(3, 70), row(4, 20)], models);
  assert.deepEqual(rows.map(r => [r.gustLow, r.gustHigh]), [[null, null], [40, 50], [41, 54], [46, 70], [null, null]]);
  assert.deepEqual([rows[1].windLow, rows[1].windHigh], [20, 35]);
  assert.equal(strongest(rows).t, t0 + 3 * HOUR);
  assert.equal(strongest([]), null);
  assert.deepEqual(withRange([row(1, 41)], [models[0], { ...models[1], t: t0 + 6 * HOUR }]).map(r => r.gustLow), [null]);
  assert.deepEqual(withRange([row(1, null)], models).map(r => r.gustHigh), [null]);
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
    assert.equal(f.missing().length, 7);
    up = false;
    await f.refresh(start + 7 * HOUR);
    assert.ok(f.missing().includes('the tide predictions'));
    assert.equal(f.get('tide', start + 7 * HOUR).length, 1);
    assert.equal(f.get('tide', start + 13 * HOUR).length, 0);
  } finally { [console.error, console.warn] = log; }
});

test('a gap in the gauge readings never passes for a high or a low', () => {
  const rows = wave(0, 40, .1, 12.4).filter(p => p.t < 11 * HOUR || p.t > 17 * HOUR);
  assert.deepEqual(turns(rows).map(p => +(p.t / HOUR).toFixed(1)), [24.8, 37.2]);
});

test('a month of gauge readings is quick to search for tides', () => {
  const start = performance.now(), found = turns(wave(0, 24 * 31, .1, 6));
  assert.equal(found.length, 60);
  assert.ok(performance.now() - start < 250);
});

test('older water levels stop where the newest ones begin', () => {
  const p = t => ({ t, level: t });
  assert.deepEqual(joinObserved([p(1), p(2), p(3)], [p(2), p(4)]).map(q => q.t), [1, 2, 4]);
  assert.deepEqual(joinObserved([p(1)], []).map(q => q.t), [1]);
});
