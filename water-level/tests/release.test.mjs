import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNwpsStageflow, FALLBACK_CATALOG_PIN as pin} from '../catalog.mjs';

test('observed and forecast freshness are independent at their exact cutoffs', () => {
  const now = Date.parse('2026-12-15T00:00:00Z');
  const age = (seconds, delay) => new Date(now - seconds * 1000 - delay).toISOString();
  for (const ob of [0, 1]) for (const fc of [0, 1]) {
    const validTime = age(pin.services.observed_max_age_seconds, ob);
    const issuedTime = age(pin.services.forecast_max_age_seconds, fc);
    const parsed = parseNwpsStageflow({}, {
      observed: {data: [{validTime, primary: 0}]},
      forecast: {issuedTime, data: []}
    }, pin, now);
    assert.equal(parsed.obsStale, ob === 1);
    assert.equal(parsed.fcStale, fc === 1);
    assert.equal(parsed.obs[0][1], 0);
  }
});
