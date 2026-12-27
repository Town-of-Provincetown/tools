import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FALLBACK_CATALOG_PIN as pin} from '../catalog.mjs';
import {TUNED_LABEL,createForecastRuns,nearestHigh,parseAccuracy,parseGauge,parseHighs,parseRuns,segments,tunedFor} from '../forecast-runs.mjs';
import {missText} from '../runs-view.mjs';

const head = {version: 1, gauge: 'PVHM3', units: 'ft', datum: 'MLLW', navd88_to_mllw_ft: 5.462};
const issued = '2026-12-24T09:05:00Z', at = Date.parse(issued);
const runs = {...head, runs: [
  {issued_at: issued, points: [['2026-12-24T11:00:00Z', 9.1, null], ['2026-12-24T10:00:00Z', 8, 8.4], ['2026-12-24T12:00:00Z', 10, 10.4], ['bad', 1, 1], ['2026-12-24T13:00:00Z', null, 2]]},
  {issued_at: '2026-12-23T21:06:00Z', points: [['2026-12-24T10:00:00Z', 7.5, 7.7]]},
]};
const reading = (value, extra) => ({properties: {time_series_id: '5a8911f1ef0b473dbbb3e5f0ea5618b5', time: '2026-12-24T15:48:00+00:00', value, ...extra}});

test('runs are sorted and untuned or faulty points are left out', () => {
  const [old, newest] = parseRuns(runs);
  assert.ok(old.issued < newest.issued);
  assert.deepEqual(newest.official.map(p => p[1]), [8, 9.1, 10]);
  assert.deepEqual(newest.tuned.map(p => p[1]), [8.4, 10.4]);
});

test('records with another gauge, unit or datum are refused', () => {
  for (const change of [{version: 2}, {gauge: 'BOSM3'}, {units: 'm'}, {datum: 'NAVD88'}, {runs: null}]) assert.throws(() => parseRuns({...runs, ...change}));
  assert.throws(() => parseHighs({...head}));
  assert.throws(() => parseAccuracy(null));
});

test('the tuned line shows only beside the run it was worked out from', () => {
  const parsed = parseRuns(runs), after = Date.parse('2026-12-24T10:30:00Z');
  assert.deepEqual(tunedFor(parsed, at, after).map(p => p[1]), [10.4]);
  assert.deepEqual(tunedFor(parsed, at + 3 * 3600e3, after), []);
});

test('the pier gauge is converted with the offset that the service supplies', () => {
  const points = parseGauge({features: [reading('7.25'), reading('7.25', {time_series_id: 'other'}), reading(null), reading('-999')]}, 5.462);
  assert.equal(points.length, 1);
  assert.ok(Math.abs(points[0][1] - 12.712) < 1e-9);
  assert.throws(() => parseGauge({features: [reading('7.25')]}, undefined));
  assert.throws(() => parseGauge({features: Array(5000).fill(reading('1'))}, 5.462));
});

test('a gap in the gauge readings stays a gap', () => {
  assert.deepEqual(segments([[0, 1], [6, 2], [60, 3]], 30), [[[0, 1], [6, 2]], [[60, 3]]]);
  assert.deepEqual(segments([], 30), []);
});

test('highs keep an unobserved tide unscored', () => {
  const [high] = parseHighs({...head, highs: [{high_at: '2026-12-28T19:30:00Z', tide_ft: 10.7, observed_ft: null, runs: [{issued_at: issued, hours_ahead: 34.4, forecast_ft: 12.9, miss_ft: null, tuned_ft: 13, tuned_miss_ft: null}]}]});
  assert.equal(high.observed, null);
  assert.equal(high.runs[0].official.miss, null);
  assert.equal(nearestHigh([{at: 0}, {at: 10}], 7).at, 10);
  assert.equal(nearestHigh([], 7), null);
});

test('a miss says which way the forecast was wrong', () => {
  assert.deepEqual([-0.62, 0.31, 0.04, null].map(missText), ['0.6 ft too low', '0.3 ft too high', 'On target', 'n/a']);
});

test('requests are bounded and a refused request is an error', async () => {
  const urls = [], api = createForecastRuns(pin, {fetchFn: async u => { urls.push(u); return {ok: true, json: async () => runs}; }});
  const r = await api.runs(at, at + 1500);
  assert.equal(r.offset, 5.462);
  assert.match(urls[0], /water-forecast\/runs\?start=2026-12-24T09:05:00Z&end=2026-12-24T09:05:01Z$/);
  await assert.rejects(createForecastRuns(pin, {fetchFn: async () => ({ok: false, status: 404})}).accuracy());
});

test('the page names the tuned forecast as a beta', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal(TUNED_LABEL, 'Provincetown-tuned forecast (beta)');
  assert.ok(html.includes(TUNED_LABEL));
  assert.match(html, /data-v="runs">Every forecast run</);
});
