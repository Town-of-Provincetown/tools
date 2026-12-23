import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupsFor, decodeOverlays, inspectionFields, applyGroup, overlays } from '../overlays.mjs';

test('overlay controls cover all four pinned styles without duplicate targets', () => {
  const { assets } = JSON.parse(readFileSync(new URL('../maps/manifest.json', import.meta.url)));
  const seen = new Set();
  for (const style of ['forecast', 'nautical', 'satellite', 'terrain']) {
    const targets = new Set();
    for (const g of groupsFor(style)) {
      seen.add(g.id);
      assert(g.min < g.max);
      for (const l of g.members) {
        assert(assets.some((a) => a.id === l.source));
        assert(!targets.has(l.id));
        targets.add(l.id);
      }
    }
  }
  assert.deepEqual(seen, new Set(overlays.map((g) => g.id)));
});
test('shared overlays ignore unrecognized controls and out-of-range opacity', () => {
  assert.deepEqual(
    [...decodeOverlays('aids:1:56,grass:2:50,roads:0:101,other:0:5')],
    [['aids', { visible: true, opacity: 56 }]],
  );
});
test('imagery outage keeps raster paint masked even after slider changes', () => {
  const group = groupsFor('satellite').find((g) => g.id === 'aerial');
  const map = {
    getLayer: () => true,
    setLayoutProperty() {},
    setPaintProperty() {
      assert.fail();
    },
  };
  applyGroup(map, group, { visible: true, opacity: 100 }, { imageryUnavailable: true });
});
test('generic feature details expose only public scalar fields', () => {
  assert.deepEqual(
    inspectionFields({ loc_id: 'M_123', other: 'private', name: { extra: 'hidden' } }),
    { loc_id: 'M_123' },
  );
});
