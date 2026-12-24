// Signed-out read of an approved capture. Pass an explicit UTC day.
import {dayEditions,readEdition,stationRows,validTimes} from '../archive.mjs';
import {createHistoryProvider} from '../live.mjs';
import assert from 'node:assert/strict';
const day=process.argv[2];
const signal=AbortSignal.timeout(60000);
const editions=await dayEditions(day,signal);
assert(editions.length,'No captured editions');
const entry=editions.at(-1);
const frame=await readEdition(entry,signal);
const rows=stationRows(frame);
const times=validTimes(frame.state,rows);
const valid=times.find(t=>t>=entry.captured_at && frame.state.packs['weather.wind-10m'].models.gfs.valid_times
  .some(v=>Date.parse(v)===Date.parse(t)));
assert(valid,'No GFS step at or after capture');
const provider=createHistoryProvider(frame.state,()=>Date.parse(valid),()=> 'harbor');
assert(Number.isFinite(provider.getWind(0,'GFS',42.0497,-70.1822).speed),'Pier wind unavailable');
console.log({edition:entry.edition,sha256:entry.sha256,valid,times:times.length,
  series:rows.map(r=>[r.name,r.points.size])});
