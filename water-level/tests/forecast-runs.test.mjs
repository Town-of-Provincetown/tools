import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FALLBACK_CATALOG_PIN as pin} from '../catalog.mjs';
import {TUNED_LABEL,createForecastRuns,leadBands,nearestHigh,nearestRun,parseAccuracy,parseGauge,parseHighs,parseRuns,parts,segments,tunedFor} from '../forecast-runs.mjs';
import {missText,periodFor,shade} from '../runs-view.mjs';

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

test('a period is read in parts, and a run in two parts appears once', async () => {
  const urls = [], day = 86400e3, t0 = Date.parse('2026-11-27T00:00:00Z');
  const api = createForecastRuns(pin, {now: () => at, fetchFn: async u => {
    urls.push(u);
    const body = u.includes('/runs?') ? runs : u.includes('/highs?') ? {...head, highs: [{high_at: '2026-12-24T15:48:00Z', tide_ft: 11.5, observed_ft: 12.7, runs: []}]} : {predictions: []};
    return u.includes('usgs.gov') ? {ok: false, status: 503} : {ok: true, json: async () => body};
  }});
  const p = await api.period(t0, t0 + 33 * day);
  assert.equal(p.runs.length, 2);
  assert.equal(p.highs.length, 1);
  assert.deepEqual(p.missing, ['the pier gauge']);
  assert.ok(urls.some(u => /water-forecast\/runs\?start=2026-11-27T00:00:00Z&end=2026-12-12T00:00:00Z$/.test(u)));
  assert.deepEqual(parts(0, 33 * day).map(([a, b]) => (b - a) / day), [15, 15, 3]);
  await assert.rejects(createForecastRuns(pin, {fetchFn: async () => ({ok: false, status: 404})}).period(t0, t0 + day));
});

test('a line changes color with the hours ahead, and every hour is drawn once', () => {
  const issued = 0, official = Array.from({length: 73}, (_, h) => [h * 3600e3, h]);
  const bands = leadBands([{issued, official}], 'official', 0, 72 * 3600e3);
  assert.equal(bands.length, 12);
  assert.ok(bands[0].hours > bands[11].hours); // The newest hours are drawn last, on top.
  assert.equal(bands.flatMap(b => b.lines).reduce((n, l) => n + l.length - 1, 0), 72);
  assert.notEqual(shade(3), shade(69));
  assert.equal(shade(90), shade(72));
  assert.deepEqual(leadBands([{issued, official: [[0, 1], [5 * 3600e3, 2]]}], 'official', 0, 72 * 3600e3), []);
});

test('the pointer finds the nearest run, and the newest when runs agree', () => {
  const line = v => [[0, v], [10, v + 10]], set = [{issued: 1, official: line(0)}, {issued: 2, official: line(4)}, {issued: 3, official: line(4)}];
  assert.deepEqual([nearestRun(set, 'official', 5, 6).run.issued, nearestRun(set, 'official', 5, 8.5).run.issued], [1, 3]);
  assert.equal(nearestRun(set, 'official', 5, 6).value, 5);
  assert.equal(nearestRun(set, 'official', 50, 6), null);
});

test('recent tides share the last 30 days, and older tides get their own period', () => {
  const day = 86400e3, now = Date.parse('2026-12-27T18:00:00Z');
  assert.equal(periodFor(now - 3 * day, now).latest, true);
  const storm = Date.parse('2018-01-04T17:30:00Z'), p = periodFor(storm, now);
  assert.deepEqual([p.latest, (storm - p.from) / day, (p.to - storm) / day], [false, 15, 15]);
});

test('the page opens on Now', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /aria-pressed="true" data-v="live">Now</);
  assert.match(html, /id="rstats" data-only="runs" hidden/);
  assert.match(html, /mode='live'/);
  assert.doesNotMatch(html, /replaceState|localStorage/);
});

test('the page names the tuned forecast as a beta', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal(TUNED_LABEL, 'Provincetown-tuned forecast (beta)');
  assert.ok(html.includes(TUNED_LABEL));
  assert.match(html, /data-v="runs">Every forecast run</);
});
