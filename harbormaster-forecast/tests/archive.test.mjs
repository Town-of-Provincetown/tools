import test from 'node:test';
import assert from 'node:assert/strict';
import {dayEditions,readEdition,stationRows,validTimes} from '../archive.mjs';
import {createHistoryProvider,createLiveProvider} from '../live.mjs';
import {archiveFixture} from './archive-fixture.mjs';
import {at,hour} from './grid-fixture.mjs';

test('historical cursor shares exact times across station and spatial evidence',async()=>{
  const {request,entry}=archiveFixture();
  assert.deepEqual(await dayEditions('2026-11-01',null,request),[entry]);
  const frame=await readEdition(entry,null,request);
  const rows=stationRows(frame);
  assert.match(rows[0].points.get(entry.captured_at),/8.1 ft MLLW.*stale at capture/);
  assert.deepEqual(validTimes(frame.state,rows),['2026-11-01T05:00:00Z',entry.captured_at,'2026-11-01T08:00:00Z']);
  const options=[frame.state,t=>at+t*hour,()=> 'harbor'];
  const history=createHistoryProvider(...options);
  assert.equal(history.getWind(0,'GFS',42,-71).speed,10);
  assert(Number.isNaN(history.getWind(1,'GFS',42,-71).speed));
  assert.equal(history.getWind(3,'GFS',42,-71).speed,16);
  assert.equal(createLiveProvider(...options).metadata('wind','GFS').run_time,history.metadata('wind','GFS').run_time);
  frame.stations['water.observed'].datum='NAVD88';
  assert.equal(stationRows(frame)[0].points.size,0);
});

test('reject cross-day, mixed-edition, corrupt and unbounded requests',async()=>{
  const {request,entry,data}=archiveFixture();
  await assert.rejects(dayEditions('../latest',null,request));
  await assert.rejects(dayEditions('2026-11-02',null,async()=>request('/v1/days/2026-11-01.json')));
  await assert.rejects(readEdition({...entry,edition:'another'},null,request));
  await assert.rejects(readEdition({...entry,sha256:'../latest'},null,request));
  const key=[...data.keys()].find(k=>k.startsWith('objects/'));
  data.set(key,data.get(key)+'!');
  await assert.rejects(readEdition(entry,null,request));
  data.set('editions/'+entry.sha256+'.json','{}');
  await assert.rejects(readEdition(entry,null,request));
});
