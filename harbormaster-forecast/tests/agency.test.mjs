import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {agencyDays,agencyRows} from '../archive.mjs';

const day='2026-12-21';
const sample={valid_at:day+'T00:00:00Z',value:5};
function fixture(overrides={},fields={}) {
  const docs=new Map();
  function store(obj) {
    const body=JSON.stringify(obj);
    const sha256=createHash('sha256').update(body).digest('hex');
    docs.set(sha256,body);
    return {sha256,bytes:Buffer.byteLength(body)};
  }
  const origin={version:1,source:'agency-backfill',publication_verified:false};
  const obj=store({...origin,day,days:1,series:{'water.observed':{
    station:'PVHM3',kind:'observation',units:'ft',datum:'MLLW',epoch:'1983-2001',
    retrieved_at:'2026-12-24T00:00:00Z',status:'stale',points:[sample],...fields
  }},...overrides});
  const index=store({...origin,days:{[day]:obj}});
  return {request:async url=>new Response(docs.get(url.split('/').at(-1))),index:index.sha256};
}

test('only approved exact agency samples appear with their retrieval context',async()=>{
  const {index,request}=fixture();
  const days=await agencyDays(null,request,index);
  const [row]=await agencyRows(days,day,null,request);
  assert.match(row.points.get(sample.valid_at),/5 ft MLLW.*stale at retrieval/);
  assert(!row.points.has('2026-12-21T00:06:00Z'));
  await assert.rejects(agencyRows(days,'2026-12-22',null,request));
  await assert.rejects(agencyDays(null,request,'0'.repeat(64)));
  await assert.rejects(agencyRows(days,day,null,async()=>new Response('corrupt')));
});

test('reject original editions, wrong-day or simulated samples and absent retrieval times',async()=>{
  for (const [meta,fields] of [
    [{publication_verified:true}], [{source:'as-issued'}], [{day:'2026-12-22'}],
    [{},{points:[{...sample,valid_at:'2026-12-22T01:00:00Z'}]}],
    [{},{synthetic:true}], [{},{retrieved_at:null}]
  ]) {
    const {index,request}=fixture(meta,fields);
    const days=await agencyDays(null,request,index);
    await assert.rejects(agencyRows(days,day,null,request));
  }
});

test('a two-season archive can cross 366 days while oversized indexes stay bounded', async()=>{
  async function check(n) {
    const days={};
    for(let i=0;i<n;i++) {
      const label=new Date(Date.UTC(2025,2,1+i)).toISOString().slice(0,10);
      days[label]={sha256:'a'.repeat(64),bytes:40000};
    }
    const raw=JSON.stringify({version:1,source:'agency-backfill',publication_verified:false,days});
    const digest=createHash('sha256').update(raw).digest('hex');
    return agencyDays(null,async()=>new Response(raw),digest);
  }
  const days=await check(663);
  assert.equal(Object.keys(days).length,663);
  assert(days['2025-03-01'] && days['2026-12-23']);
  await assert.rejects(check(733));
  await assert.rejects(check(1600));
});
