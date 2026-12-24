import test from 'node:test';
import assert from 'node:assert/strict';
import {loadLive,createLiveProvider} from '../live.mjs';
import {at,hour,release} from './grid-fixture.mjs';

test('hash-bound refresh reuses identical packs, rolls forward and rejects regression', async () => {
  const first = release();
  const state = await first.load();
  first.reads.length = 0;
  assert.equal(await first.load(state),state);
  assert.deepEqual(first.reads,['latest.json','index.json']);
  const next = await release(1).load(state);
  assert.notEqual(state.sha256,next.sha256);
  await assert.rejects(first.load(next), /cycle/);
  await assert.rejects(first.load(state,at+12*hour), /Expired/);
});

test('reject mixed index, modified pack, synthetic content and malformed grid', async () => {
  for (const path of ['manifest.json','index.json','weather-waves.json']) {
    const fixture = release();
    fixture.files.set(path,fixture.files.get(path)+' ');
    await assert.rejects(fixture.load(), /checksum/);
  }
  await assert.rejects(release(0,p=>{p.synthetic=true;}).load(), /Invalid/);
  await assert.rejects(release(0,p=>{if (p.layer==='wind') p.models.gfs.views.harbor.data.u10_ms=[];}).load(), /grid/);
});

test('single UTC cursor interpolates through Eastern fall-back, rejects masked and stale guidance', async t => {
  t.mock.method(Date,'now',()=>at);
  const state = await release().load();
  const provider = createLiveProvider(state,h=>at+hour*h,()=> 'harbor');
  const pt = [42.5,-70.5];
  assert.equal(provider.getWind(0,'GFS',...pt).speed,10);
  assert.equal(provider.getWind(1,'GFS',...pt).speed,12);
  const wind = provider.getWind(1.5,'GFS',...pt);
  assert.equal(wind.gust,13);
  assert.equal(wind.deg%360,0);
  assert.equal(provider.getWave(1.5,'WW3',...pt).heightFt,13);
  assert.equal(provider.getWave(1.5,'WW3',...pt,'total',true).available,false);
  assert.equal(provider.getPressure(1.5,'GFS',...pt),13);
  assert.ok(Number.isNaN(provider.getPressure(1.5,'GFS',50,-70)));
  assert.ok(Number.isNaN(provider.getWind(4,'GFS',...pt).speed));
  provider.metadata('wind','GFS').views.harbor.data.wind_speed_kt[1][0] = null;
  assert.ok(Number.isNaN(provider.getWind(1,'GFS',...pt).speed));
  Date.now.mock.mockImplementation(()=>at+12*hour);
  assert.ok(Number.isNaN(provider.getPressure(1,'GFS',...pt)));
  assert.equal(provider.getWave(1,'WW3',...pt).available,false);
  assert.ok(Number.isNaN(createLiveProvider(null).getWind(1,'GFS',...pt).speed));
});

test('MacMillan Pier uses the published point series and never substitutes grid values for gaps', async t => {
  t.mock.method(Date,'now',()=>at);
  const state = await release(0,pack=>{
    if (pack.layer !== 'wind') return;
    pack.models.gfs.views.harbor.stations = {macmillan_pier:{
      status:'available',in_coverage:true,lat:42.0497,lon:-70.1822,
      series:[{u10_ms:0,v10_ms:-2,wind_speed_kt:3.89,wind_from_deg:0,wind_gust_kt:null}, null]
    }};
  }).load();
  const provider = createLiveProvider(state,h=>at+hour*h,()=> 'harbor');
  const pier = [42.0497,-70.1822];
  const wind = provider.getWind(0,'GFS',...pier);
  assert.equal(wind.speed,3.89);
  assert.ok(Number.isNaN(wind.gust));
  assert.ok(Number.isNaN(provider.getWind(1,'GFS',...pier).speed));
  assert.equal(provider.getWind(1,'GFS',42.0499,-70.1822).speed,12);
});

test('network failure cannot produce a synthetic forecast', async () => {
  await assert.rejects(loadLive({fetchImpl:async()=>{throw new Error('offline');}}),/offline/);
  const empty = createLiveProvider(null);
  assert.ok(Number.isNaN(empty.getWaterLevel(0).total));
  assert.equal(empty.getWave(0,'WW3',42,-70).available,false);
});

test('a rollover retry refreshes both mutable URLs and still checks the manifest digest', async () => {
  const {files}=release();
  const reads=[];
  const fetchImpl=async url=>{
    const {pathname,search}=new URL(url);
    const name=pathname.split('/').pop();
    if (['latest.json','index.json'].includes(name)) reads.push(search);
    else assert.equal(search,'');
    return new Response(files.get(name));
  };
  await loadLive({fetchImpl,now:at+hour,retry:true});
  assert.equal(reads.length,3);
  assert.match(reads[0],/^\?refresh=\d+$/);
  assert.equal(new Set(reads).size,1);
  files.set('index.json',files.get('index.json')+' ');
  await assert.rejects(loadLive({fetchImpl,now:at+hour,retry:true}),/checksum/);
});
