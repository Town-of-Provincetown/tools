import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {evalTideSurge, evalWind, FALLBACK_CATALOG_PIN} from '../catalog.mjs';

test('old Wind and Tide URLs preserve the selected view and query', () => {
  const html = readFileSync(new URL('../../wind-and-tide/index.html', import.meta.url), 'utf8');
  const redirects = [];
  vm.runInNewContext(html.match(/<script>([^<]*)<\/script>/)[1], {
    location: {search: '?hours=12', hash: '#map', replace: url => redirects.push(url)}
  });
  assert.deepEqual(redirects, ['../harbormaster-forecast/?hours=12#map']);
});

test('forecast controls produce finite readings across model and time changes', () => {
  for (const m of Object.keys(FALLBACK_CATALOG_PIN.simulation.models)) {
    for (const t of [0, 4.5, 10.75, 12, 24, 48]) {
      const {height, surge, total} = evalTideSurge(t);
      const {speed, deg} = evalWind(t, m, {x: -260, z: -280});
      assert.ok([height, surge, total, speed, deg].every(Number.isFinite));
      assert.equal(total, height + surge);
      assert.ok(speed > 0);
    }
  }
});
