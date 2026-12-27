import test from 'node:test';
import assert from 'node:assert/strict';
import { UNITS, pick } from '../units.mjs';
import { legend } from '../timeline.mjs';

const us = pick(), other = pick({ wind: 'mph', temp: 'c', rain: 'mm', pressure: 'mb' });

test('each reading shows in either unit', () => {
  assert.deepEqual([us.wind.show(52), other.wind.show(52)], ['52 kt', '60 mph']);
  assert.deepEqual([us.temp.show(50), other.temp.show(50), other.temp.show(14)], ['50°F', '10°C', '-10°C']);
  assert.deepEqual([us.rain.show(2.54), other.rain.show(1)], ['2.54 in', '25.4 mm']);
  assert.deepEqual([us.pressure.show(29.92), other.pressure.show(29.92)], ['29.92 inHg', '1013.2 mb']);
});

test('zero never shows a minus sign', () => {
  assert.deepEqual([other.temp.text(31.6), us.temp.text(-.3), other.temp.text(31.98, 1)], ['0', '0', '0.0']);
});

test('a missing or unknown choice falls back to the station units', () => {
  for (const bad of [undefined, null, {}, { wind: 'knots', temp: 4 }]) assert.deepEqual(pick(bad), us);
  assert.equal(pick({ temp: 'c' }).wind, UNITS.wind[0]);
});

test('warning speeds in the legend match the Weather Service speeds in mph', () => {
  assert.match(legend(us.wind), /Gusts in knots.*Under 10<.*25 small craft.*34 gale.*48 storm/);
  assert.match(legend(other.wind), /Gusts in mph.*Under 12<.*29 small craft.*39 gale.*55 storm/);
});

test('a forecast range is short, and one forecast alone reads as about', () => {
  const [kt, mph] = UNITS.wind;
  assert.equal(kt.range(51.6, 63.2, 52), '52–63');
  assert.equal(mph.range(52, 63, 52), '60–72');
  assert.equal(kt.range(null, null, 28), '~28');
  assert.equal(kt.range(6.6, 7.4, 7), '~7');
});
