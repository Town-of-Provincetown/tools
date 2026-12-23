import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from '../summary.mjs';

const data = {built: 1000, obs: [[0,1],[900,2]], fc: [[950,12],[1100,10],[1200,9]], preds: [[1100,9.4]]};

test('uses only future guidance and compares the same time', () => {
  assert.deepEqual(summarize(data), {trend:'Rising', peak:[1100,10], surge:0.6});
  assert.equal(summarize({...data,preds:[[1101,9]]}).surge,null);
  assert.equal(summarize({...data,preds:[[1100,11]]}).surge,-1);
});

test('missing and stale data never substitute an observation for a peak', () => {
  assert.deepEqual(summarize({...data,fc:[],obsStale:true}), {trend:'', peak:null, surge:null});
  assert.equal(summarize({...data,fcStale:true}).surge,null);
  assert.equal(summarize({...data,obs:[[0,1],[1800000,3]]}).trend,'');
});
