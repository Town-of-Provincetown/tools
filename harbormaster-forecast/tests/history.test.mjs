import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {openHistory, playback, easternHistory} from '../history.mjs';

const before = '2026-11-01T04:00:00Z';
const first = '2026-11-01T05:00:00Z';
const second = '2026-11-01T06:00:00Z';
const after = '2026-11-01T07:00:00Z';
const old = '2026-10-31T19:00:00Z';
const updated = '2026-11-01T01:00:00Z';
const root = 'https://town-of-provincetown.github.io/data-catalog/data/forecasts/history/v1/';

// In-memory contract mocks only. Never populate an archive from this test.
function fixture(t, mutate=()=>{}) {
  t.mock.method(Date,'now',()=>Date.parse('2026-11-03T00:00:00Z'));
  const files = new Map();
  const records = [], gaps = [];
  const gauge = {dataset:'water.observed', station:'PVHM3', extent:null};
  const wind = {dataset:'forecast.wind.gfs', station:null, extent:'harbor'};
  for (const series of [gauge,wind]) {
    gaps.push({...series,start:before,end:first,reason:'expired'},
      {...series,start:after,end:'2026-11-01T08:00:00Z',reason:'missing'});
    for (const valid_at of [first,second]) {
      for (const issued_at of series === wind ? [old,updated] : [null]) {
        const record = {...series, valid_at, issued_at, kind:issued_at?'forecast':'observation',
          source:'mock',quality:'mock'};
        const doc = {...record,schema_version:1,synthetic:false,units:issued_at?'kt':'ft',
          datum:issued_at?null:'MLLW',value:issued_at?(issued_at===old?10:12):5};
        mutate(doc);
        const bytes = JSON.stringify(doc);
        const sha256 = createHash('sha256').update(bytes).digest('hex');
        files.set('objects/'+sha256+'.json',bytes);
        records.push({...record,sha256});
      }
    }
  }
  const index = {schema_version:1,synthetic:false,generated_at:'2026-11-02T00:00:00Z',records,gaps};
  async function request(url, options) {
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    assert(url.startsWith(root));
    const name = url.slice(root.length);
    if (name==='index.json') return Response.json(index);
    assert.match(name,/^objects\/[a-f0-9]{64}\.json$/);
    return files.has(name) ? new Response(files.get(name)) : new Response(null,{status:404});
  }
  return {request,files,index};
}

test('historical range and issue selection keep both Eastern 1 AM hours distinct',async t=>{
  const archive = await openHistory(fixture(t));
  assert.match(easternHistory(first), /1:00:00 AM EDT/);
  assert.match(easternHistory(second), /1:00:00 AM EST/);
  const range = archive.range(first,second);
  assert.equal(range.records.length,3);
  assert.deepEqual(range.gaps,[]);
  range.records[0].sha256='bad';
  const earlier = await archive.frame(first,old);
  assert.equal(earlier.wind.value,10);
  assert.equal(earlier.gauge.value,5);
  assert.equal(earlier.wind.valid_at,earlier.gauge.valid_at);
  assert.equal((await archive.frame(first,updated)).wind.value,12);
  assert.equal((await archive.frame(first)).wind.status,'unavailable');
  assert.throws(()=>archive.range(before,'2026-11-02T05:00:00Z'));
  await assert.rejects(archive.frame(first,second));
  await assert.rejects(archive.frame('2026-02-30T00:00:00Z'));
});

test('half-open expired and missing intervals and unsupported instants remain gaps',async t=>{
  const archive = await openHistory(fixture(t));
  for (const [at,status] of [[before,'expired'],[after,'missing'],['2026-11-01T05:30:00Z','unavailable']]) {
    const {wind,gauge} = await archive.frame(at,old);
    assert.deepEqual(wind,{status});
    assert.deepEqual(gauge,{status});
  }
});

test('reject changed pinned edition, duplicate issue, unsafe paths and synthetic history',async t=>{
  const f=fixture(t);
  const {sha256}=await openHistory(f);
  f.index.records.reverse();
  await assert.rejects(openHistory({...f,expected:sha256}),/checksum/);
  f.index.records.push(f.index.records[0]);
  await assert.rejects(openHistory(f));
  f.index.records.pop();
  f.index.synthetic=true;
  await assert.rejects(openHistory(f));
  f.index.synthetic=false;
  f.index.records[0].sha256='../other';
  await assert.rejects(openHistory(f));
});

test('no corrupt, oversized or missing data can enter a historical frame',async t=>{
  const f=fixture(t);
  const key='objects/'+f.index.records[0].sha256+'.json';
  const archive=await openHistory(f);
  f.files.set(key,f.files.get(key)+' ');
  await assert.rejects(archive.frame(first,old),/checksum/);
  f.files.set(key,' '.repeat(16385));
  await assert.rejects(archive.frame(first,old),/Invalid/);
  f.files.delete(key);
  await assert.rejects(archive.frame(first,old),/unavailable/);
});

for (const patch of [{datum:'NAVD88'},{value:-999},{valid_at:second},{synthetic:true}]) {
  test('reject rehashed invalid payload '+JSON.stringify(patch),async t=>{
    const archive=await openHistory(fixture(t,doc=>Object.assign(doc,patch)));
    await assert.rejects(archive.frame(first,old));
  });
}

test('late loads cannot repopulate changed selection or return-to-live',async ()=>{
  const renders=[], requests=[];
  const controller=playback({frame:()=>new Promise((resolve,reject)=>requests.push({resolve,reject}))},
    frame=>renders.push(frame.mode));
  const slow=controller.select(first,old);
  const current=controller.select(second,updated);
  requests[1].resolve({mode:'history'});
  await current;
  requests[0].resolve({mode:'history'});
  await slow;
  const broken=controller.select(before,old);
  requests[2].reject(new Error('delivery'));
  await broken;
  const pending=controller.select(first,old);
  controller.live();
  requests[3].resolve({mode:'history'});
  await pending;
  assert.deepEqual(renders,['loading','loading','history','loading','unavailable','loading','live']);
});
