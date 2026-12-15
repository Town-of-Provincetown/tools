import test from 'node:test';
import assert from 'node:assert/strict';
import {reading,validateRun} from '../feeds.mjs';

const dataset='forecast.wind.gfs';
const run_time='2026-01-01T00:00:00Z';
const meta={current_run:'20260101T0000Z',run_time,issued_at:run_time,expires_at:'2026-01-01T13:00:00Z'};
const subset={...meta,run_id:meta.current_run,dataset,layer:'wind',model_id:'gfs',synthetic:false,data_kind:'forecast'};

test('rejects synthetic, mismatched or unmarked data',()=>{
  validateRun(meta,subset,dataset);
  for(const patch of [{synthetic:true},{synthetic:null},{run_id:'other'},{layer:'waves'},
    {model_id:'hrrr'},{data_kind:'simulation'},{expires_at:null}])
    assert.throws(()=>validateRun(meta,{...subset,...patch},dataset));
});

test('unavailable feeds and expired runs never produce simulated readings',()=>{
  assert.equal(reading({error:'Offline'},run_time).reason,'Offline');
  const result=reading({manifest:subset,subset},run_time);
  assert.equal(result.status,'expired');
  assert.equal(result.available,false);
});
