import test from 'node:test';
import assert from 'node:assert/strict';
import {intervals, stationPoller} from '../station-poll.mjs';
import {stationReadings} from '../stations.mjs';

const at = Date.parse('2026-12-24T12:00:00Z');
const minute = 60000;
const limited = value => new Response(null,{status:429,headers:{'Retry-After':value}});
function fixture(...responses) {
  let time = at;
  const saved = new Map(), calls = [];
  const settings = {
    locks:null, now:() => time,
    storage:() => ({getItem:k=>saved.get(k), setItem:(k,v)=>saved.set(k,v)}),
    request:async (url,options) => {
      calls.push({url,options});
      return responses.shift();
    },
  };
  return {settings,calls,advance:ms=>{time+=ms},page:()=>stationPoller(settings)};
}

test('429 survives reload, respects both Retry-After forms, backs off per provider and resets',async()=>{
  const f = fixture(limited('1800'), Response.json({}), limited(new Date(at+80*minute).toUTCString()),
    limited('n/a'), Response.json({features:[]}), limited('0'));
  const first = await f.page()('usgs');
  assert.equal(first.next,at+30*minute);
  assert.equal(first.data,null);
  assert.equal(f.calls[0].options.credentials,'omit');
  assert.match(f.calls[0].url,/api\.waterdata\.usgs\.gov/);
  assert.deepEqual((await f.page()('kpvc')).data,{});
  f.advance(29*minute);
  assert.deepEqual(await f.page()('usgs'),first);
  assert.equal(f.calls.length,2);
  f.advance(minute);
  assert.equal((await f.page()('usgs')).next,at+80*minute);
  f.advance(50*minute);
  assert.equal((await f.page()('usgs')).next,at+160*minute);
  f.advance(80*minute);
  assert.equal((await f.page()('usgs')).limits,0);
  f.advance(10*minute);
  assert.equal((await f.page()('usgs')).next,at+190*minute);
  assert.equal(f.calls.length,6);
});

test('cached samples retain source clocks and a failed refresh cannot revive a prior value',async()=>{
  const f = fixture(Response.json({predictions:[{t:'2026-12-24 13:00',v:'4.3'}]}),
    Response.json({observed:{primaryName:'Tide Height',primaryUnits:'ft',
      data:[{validTime:'2026-12-24T11:43:00Z',primary:5}]}}),limited('5'));
  await f.page()('coops');
  await f.page()('pvhm3');
  f.advance(5*minute);
  const tide = await f.page()('coops');
  const gauge = await f.page()('pvhm3');
  const feeds = stationReadings({coops:tide.data,pvhm3:gauge.data},tide.start,f.settings.now());
  assert.equal(feeds['water.observed'].status,'stale');
  assert.deepEqual(feeds['water.observed'].points,[]);
  assert.equal(feeds['water.astronomical'].reference_at,new Date(at).toISOString());
  assert.equal(f.calls.length,2);
  f.advance(5*minute);
  assert.equal((await f.page()('pvhm3')).data,null);
  assert.equal((await f.page()('pvhm3')).data,null);
  assert.equal(f.calls.length,3);
});

test('simultaneous tabs recheck the shared schedule after acquiring the provider lock',async()=>{
  const f = fixture(Response.json({features:[]}));
  let tail=Promise.resolve();
  f.settings.locks={request:(name,task)=>tail=tail.then(task)};
  const [a,b]=await Promise.all([f.page()('usgs'),f.page()('usgs')]);
  assert.equal(f.calls.length,1);
  assert.deepEqual(a,b);
});

test('blocked storage, denied locks and CORS failure preserve per-page throttling',async()=>{
  const f=fixture(undefined,Response.json({}));
  f.settings.storage=()=>{throw Error('blocked')};
  f.settings.locks={request:async()=>{throw Error('denied')}};
  const read=f.page();
  assert.equal((await read('kpvc')).data,null);
  assert.equal((await read('kpvc')).data,null);
  assert.equal(f.calls.length,1);
  f.advance(intervals.kpvc);
  assert.deepEqual((await read('kpvc')).data,{});
});
