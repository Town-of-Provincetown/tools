import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUR, DAY } from '../weather.mjs';
import { ZOOMS, dragged, fit, gustBins, limits, zoomed } from '../range.mjs';

const now = Date.parse('2026-12-27T19:00:00Z'), max = limits(now), length = w => w.b - w.a;

test('the slider covers 30 days back, from midnight, and 7 days ahead', () => {
  assert.equal(max.a, Date.parse('2026-11-27T05:00:00Z'));
  assert.equal(max.b, now + 7 * DAY);
});

test('every zoom shows now and stays inside the slider', () => {
  for (const [name] of ZOOMS) for (const narrow of [false, true]) {
    const w = zoomed(name, now, narrow);
    assert.ok(w.a >= max.a && w.b <= max.b && w.a < now && w.b > now, name);
  }
  assert.deepEqual(zoomed('2d', now), { a: now - DAY, b: now + 2 * DAY });
  assert.deepEqual(zoomed('2d', now, true), { a: now - DAY / 2, b: now + 2 * DAY });
  assert.deepEqual(zoomed('All', now), max);
});

test('dragging moves the window, and an edge changes its length', () => {
  const w = zoomed('2d', now);
  assert.deepEqual(dragged('move', w, -DAY, max), { a: w.a - DAY, b: w.b - DAY });
  assert.deepEqual(dragged('start', w, -DAY, max), { a: w.a - DAY, b: w.b });
  assert.deepEqual(dragged('end', w, DAY, max), { a: w.a, b: w.b + DAY });
});

test('the window stops at the ends without shrinking, and never gets shorter than six hours', () => {
  const w = zoomed('2d', now);
  for (const dt of [-99 * DAY, 99 * DAY]) assert.equal(length(dragged('move', w, dt, max)), length(w));
  assert.equal(dragged('move', w, -99 * DAY, max).a, max.a);
  assert.equal(length(dragged('start', w, 99 * DAY, max)), 6 * HOUR);
  assert.equal(length(dragged('end', w, -99 * DAY, max)), 6 * HOUR);
  assert.equal(length(fit(now, now + HOUR, max)), 6 * HOUR);
});

test('the slider keeps the strongest gust, and gives midnight to the day that ended', () => {
  const T = Date.parse, bins = gustBins([{ t: T('2026-12-27T04:45:00Z'), gust: 20 }, { t: T('2026-12-27T05:00:00Z'), gust: 30 }, { t: T('2026-12-27T05:15:00Z'), gust: null }], [{ t: now - DAY, gust: 99 }, { t: now, gust: 12 }], now, HOUR);
  assert.deepEqual(bins, [{ t: T('2026-12-27T04:00:00Z'), gust: 30 }, { t: now, gust: 12 }]);
});
