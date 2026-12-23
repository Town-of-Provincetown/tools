import test from 'node:test';
import assert from 'node:assert/strict';
import {decode, recipes} from '../public-views.mjs';

test('public view links preserve fixed UTC and Now across canonical selections', () => {
  for (const view of Object.keys(recipes)) {
    assert.deepEqual(decode('view='+view),{view,time:'now'});
    const time='2026-11-01T06:15:00Z';
    assert.deepEqual(decode(new URLSearchParams({time,view}).toString()),{view,time});
  }
});

test('reject invalid dates, private identifiers, arbitrary labels and ambiguous keys', () => {
  for (const input of ['view=harbor&view=storm','view=__proto__','view=harbor&sample=42',
    'view=custom','time=2026-02-30T00%3A00%3A00Z','time=now&view=storm&key=abc',
    'view=marine&time=now','view='+'a'.repeat(513)]) assert.equal(decode(input), null);
});

import {readLibrary} from '../public-views.mjs';
test('local saved views accept only bounded names and public values', () => {
  const item = {name:'Home', view:'marine', time:'now'};
  assert.deepEqual(readLibrary(null),[]);
  assert.deepEqual(readLibrary(JSON.stringify([{...item,extra:'ignore'}])),[item]);
  for (const raw of ['bad', '{}',JSON.stringify(Array(25).fill(item)),
    ...[{map:'a'.repeat(1025)},{map:[]},{name:''},{name:'x'.repeat(49)},{time:'today'},{view:'private'},{view:['marine']}]
      .map(extra=>JSON.stringify([{...item,...extra}]))]) assert.throws(()=>readLibrary(raw));
});
