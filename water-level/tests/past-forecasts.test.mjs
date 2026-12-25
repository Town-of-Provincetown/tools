import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { FALLBACK_CATALOG_PIN as pin } from '../catalog.mjs';
import {
  ARCHIVE, createPastForecasts, dayAheadForecast, dayAheadRuns, interpolate, parseArchivedForecast, pickEditions,
} from '../past-forecasts.mjs';

const HOUR = 3600e3;
const at = s => Date.parse(s);
const flat = (issued, value, hours = 72) =>
  ({ issued: at(issued), points: Array.from({ length: hours }, (_, i) => [at(issued) + i * HOUR, value]) });

test('uses the newest forecast that is at least 24 hours old', () => {
  const list = [flat('2026-12-24T09:00:00Z', 1), flat('2026-12-24T21:00:00Z', 2)];
  assert.equal(dayAheadForecast(list, at('2026-12-25T08:59:00Z')), null);
  assert.equal(dayAheadForecast(list, at('2026-12-25T09:00:00Z')).value, 1);
  assert.equal(dayAheadForecast(list, at('2026-12-25T20:59:00Z')).value, 1);
  assert.equal(dayAheadForecast(list, at('2026-12-25T21:00:00Z')).value, 2);
});

test('leaves a gap when the only forecast is more than 48 hours old', () => {
  const list = [flat('2026-12-24T09:00:00Z', 1), flat('2026-12-27T09:00:00Z', 2)];
  assert.equal(dayAheadForecast(list, at('2026-12-26T10:00:00Z')), null);
  assert.equal(dayAheadRuns(list, at('2026-12-25T00:00:00Z'), at('2026-12-29T00:00:00Z')).length, 2);
});

test('follows a tide curve between hourly points and does not bridge missing hours', () => {
  const tide = t => 5 + 5 * Math.sin(2 * Math.PI * t / (12.42 * HOUR));
  const points = Array.from({ length: 40 }, (_, i) => [i * HOUR, tide(i * HOUR)]);
  for (let t = HOUR; t < 38 * HOUR; t += HOUR / 10) {
    assert.ok(Math.abs(interpolate(points, t) - tide(t)) < 0.05);
  }
  assert.equal(interpolate([[0, 1], [2 * HOUR, 3]], HOUR), null);
  assert.equal(interpolate(points, -1), null);
});

test('keeps the last capture in each 6-hour slot and ignores bad entries', () => {
  const e = (captured_at, c) => ({ captured_at, sha256: c.repeat(64) });
  assert.deepEqual(pickEditions([
    e('2026-12-24T05:00:00Z', 'b'), e('2026-12-24T01:00:00Z', 'a'), e('2026-12-24T06:00:00Z', 'c'),
    e('bad', 'd'), { captured_at: '2026-12-24T13:00:00Z', sha256: '../x' },
  ]), ['b'.repeat(64), 'c'.repeat(64)]);
});

const record = (issued, over = {}) => ({ 'water.forecast': {
  station: 'PVHM3', kind: 'forecast', units: 'ft', datum: 'MLLW', issued_at: issued,
  points: [{ valid_at: '2026-12-25T00:00:00Z', value: 3 }, { valid_at: '2026-12-25T01:00:00Z', value: -999 }], ...over,
} });

test('rejects a record with another station, unit or datum, and drops missing values', () => {
  const issued = '2026-12-24T09:05:00Z';
  assert.deepEqual(parseArchivedForecast(record(issued), pin).points, [[at('2026-12-25T00:00:00Z'), 3]]);
  for (const over of [{ units: 'm' }, { datum: 'NAVD88' }, { station: 'X' }, { synthetic: true }, { issued_at: null }]) {
    assert.equal(parseArchivedForecast(record(issued, over), pin), null);
  }
  assert.equal(parseArchivedForecast({}, pin), null);
});

function fakeArchive() {
  const files = new Map(), calls = [];
  const put = (kind, value, ext = '') => {
    const body = JSON.stringify(value), sha = createHash('sha256').update(body).digest('hex');
    files.set(kind + '/' + sha + ext, body);
    return sha;
  };
  const object = put('objects', record('2026-12-24T09:05:00Z'));
  const sha256 = put('editions', { files: { 'stations.json': { sha256: object } } }, '.json');
  files.set('days/2026-12-23.json', '{"editions":[]}');
  files.set('days/2026-12-24.json', JSON.stringify({ editions: [{ sha256, captured_at: '2026-12-24T10:00:00Z' }] }));
  const fetchFn = async url => {
    const path = url.slice(ARCHIVE.length);
    calls.push(path);
    return files.has(path) ? new Response(files.get(path)) : new Response('', { status: 503 });
  };
  return { files, calls, fetchFn, object };
}
const window1 = [at('2026-12-25T00:00:00Z'), at('2026-12-25T12:00:00Z')];
const now = () => at('2026-12-28T00:00:00Z');

test('loads each needed day once and retries a day that failed', async () => {
  const a = fakeArchive(), past = createPastForecasts(pin, { fetchFn: a.fetchFn, now });
  assert.equal(await past.ensure(...window1), 1); // 2026-12-25 is not there yet.
  assert.equal(past.list().length, 1);
  a.files.set('days/2026-12-25.json', '{"editions":[]}');
  assert.equal(await past.ensure(...window1), 0);
  const count = a.calls.length;
  assert.equal(await past.ensure(...window1), 0);
  assert.equal(a.calls.length, count);
  assert.equal(a.calls.filter(c => c === 'days/2026-12-24.json').length, 1);
});

test('refuses archive content that does not match its hash', async () => {
  const a = fakeArchive(), past = createPastForecasts(pin, { fetchFn: a.fetchFn, now });
  a.files.set('objects/' + a.object, JSON.stringify(record('2026-12-24T09:05:00Z', { points: [] })));
  assert.equal(await past.ensure(...window1), 2);
  assert.deepEqual(past.list(), []);
});

test('the page reads past forecasts from the module', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /from '\.\/past-forecasts\.mjs'/);
  // Beside an observed reading, the current forecast is taken at the same minute, not the nearest hour.
  assert.match(html, /fv=o\?interpolate\(fc,o\[0\]\):null/);
});
