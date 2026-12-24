// Read only archived objects. The archive origin is fixed, never supplied in a link.
import {loadLive} from './live.mjs';

export const archiveOrigin = 'https://forecast-history-reader-production.up.railway.app';
const iso = ms => new Date(ms).toISOString().replace('.000Z','Z');
const hash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const instant = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && iso(Date.parse(value)) === value;
const date = value => instant(value + 'T00:00:00Z');
function requireValid(condition) {
  if (!condition) throw new Error('Archive unavailable or invalid');
}

async function read(request,path,signal,limit,expected) {
  const response = await request(archiveOrigin+'/v1/'+path,{signal,redirect:'error',credentials:'omit',cache:'no-store'});
  requireValid(response.ok);
  const reader = response.body.getReader();
  let size = 0;
  const chunks = [];
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.length;
      requireValid(size <= limit);
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  const bytes = await new Blob(chunks).arrayBuffer();
  if (expected) {
    const raw = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    requireValid(Array.from(raw,x=>x.toString(16).padStart(2,'0')).join('') === expected);
  }
  return new Response(bytes,{headers:{'Content-Length':String(size)}});
}

export async function dayEditions(day,signal,request=fetch) {
  requireValid(date(day));
  const data = await (await read(request,'days/'+day+'.json',signal,262144)).json();
  requireValid(data.version===1 && Array.isArray(data.editions) && data.editions.length<=512);
  const seen = new Set();
  for (const e of data.editions) {
    requireValid(hash(e.sha256) && !seen.has(e.sha256) && instant(e.captured_at) &&
      e.captured_at.slice(0,10)===day && instant(e.generated_at) && e.generated_at<=e.captured_at);
    seen.add(e.sha256);
  }
  return data.editions.sort((a,b)=>a.captured_at.localeCompare(b.captured_at));
}

export async function readEdition(entry, signal, request=fetch) {
  requireValid(hash(entry.sha256));
  const doc = await (await read(request,'editions/'+entry.sha256+'.json',signal,524288,entry.sha256)).json();
  requireValid(doc.version===1 && !doc.synthetic && instant(doc.generated_at) && instant(doc.captured_at)
    && doc.generated_at<=doc.captured_at && doc.captured_at===entry.captured_at
    && doc.generated_at===entry.generated_at && doc.edition===entry.edition);
  async function object(path,limit) {
    const f = doc.files[path];
    requireValid(hash(f.sha256) && Number.isSafeInteger(f.bytes) && f.bytes>0 && f.bytes<=limit);
    const result = await read(request,'objects/'+f.sha256,signal,f.bytes,f.sha256);
    requireValid(Number(result.headers.get('Content-Length'))===f.bytes);
    return result;
  }
  const state = await loadLive({
    signal,now:Date.parse(doc.generated_at),
    fetchImpl(url) {
      const path = new URL(url).pathname.split('/data/forecasts/')[1];
      requireValid(path && Object.hasOwn(doc.files,path));
      return object(path,8388608);
    }
  });
  requireValid(state.edition===doc.edition);
  for (const pack of Object.values(state.packs)) {
    for (const m of Object.values(pack.models)) {
      const source = doc.datasets[m.dataset];
      requireValid(['run_id','run_time','issued_at','expires_at'].every(k=>source[k]===m[k]));
    }
  }
  const stations = doc.files['stations.json'] ? await (await object('stations.json',2097152)).json() : {};
  return {state,doc,stations};
}

const stationTypes = {
  'water.observed':['PVHM3','observation','ft','MLLW','1983-2001'],
  'water.forecast':['PVHM3','forecast','ft','MLLW','1983-2001'],
  'water.astronomical':['8446121','astronomical','ft','MLLW','1983-2001'],
  'water.observed-usgs-macmillan':['USGS-420259070105600','observation','ft','NAVD88','1988'],
  'wind.observed':['KPVC','observation','km/h',null],
};

export function stationRows({doc,stations}, agency=false) {
  return Object.entries(stationTypes).map(([key,[station,kind,units,datum,epoch]])=>{
    const s = stations[key];
    const points = new Map();
    const name = station+' '+(kind==='astronomical'?'predicted tide':kind);
    const issue = kind==='forecast' ? s?.issued_at : null;
    const retrieved=instant(s?.retrieved_at) ? s.retrieved_at : doc.captured_at;
    if (!s || s.synthetic || s.station!==station || s.kind!==kind || s.units!==units
      || s.datum!==datum || (epoch && s.epoch!==epoch) || !Array.isArray(s.points)
      || !['fresh','stale'].includes(s.status) || (kind==='forecast' && (!instant(issue) || issue>retrieved)))
      return {name,kind,points};
    for (const p of s.points) {
      if (!instant(p.valid_at) || (kind==='observation' && p.valid_at>retrieved)
        || (issue && p.valid_at<issue)) continue;
      if (p.synthetic || !Number.isFinite(p.value) || p.value<=-999 || points.has(p.valid_at)) {
        points.set(p.valid_at,null);
        continue;
      }
      const quality = typeof p.quality==='string' ? p.quality : p.quality?.approval ?? (p.quality?.speed==='V'?'verified speed':null);
      points.set(p.valid_at,[p.value,units,datum,epoch,quality || 'quality unreported',
        p.quality?.qualifier, s.status==='stale'?(agency?'stale at retrieval':'stale at capture'):''].filter(v=>v!==undefined && v!==null && v!=='').join(' '));
    }
    return {name,kind,points,issue,retrieved,attribution:s.attribution};
  });
}

export function validTimes(state,rows) {
  const times = new Set();
  for (const pack of Object.values(state.packs)) for (const m of Object.values(pack.models))
    for (const t of m.valid_times) if (Date.parse(t)>=Date.parse(m.issued_at)) times.add(iso(Date.parse(t)));
  for (const {points} of rows) for (const [time,value] of points) if (value) times.add(time);
  return [...times].sort();
}

// A pinned, separate index. Never treat later retrieval as an original capture.
export const agencyIndex = '33b15b104330fc55150c8b33ea225f5c2db70b6a971f6f991afc103ba7f9dbbf';

function checkAgency(doc) {
  requireValid(doc.version===1 && doc.source==='agency-backfill' &&
    doc.publication_verified===false && !doc.synthetic);
}

export async function agencyDays(signal,request=fetch,indexHash=agencyIndex) {
  requireValid(hash(indexHash));
  const doc=await (await read(request,'objects/'+indexHash,signal,131072,indexHash)).json();
  checkAgency(doc);
  const days=Object.keys(doc.days);
  requireValid(days.length>0 && days.length<=732);
  for (const day of days) {
    const f=doc.days[day];
    requireValid(date(day) && hash(f.sha256) && Number.isSafeInteger(f.bytes)
      && f.bytes>0 && f.bytes<=2097152);
  }
  return doc.days;
}

export async function agencyRows(days,day,signal,request=fetch) {
  requireValid(date(day) && Object.hasOwn(days,day));
  const f=days[day];
  const response=await read(request,'objects/'+f.sha256,signal,f.bytes,f.sha256);
  requireValid(Number(response.headers.get('Content-Length'))===f.bytes);
  const doc=await response.json();
  checkAgency(doc);
  requireValid(doc.day===day && doc.days===1);
  for (const [key,s] of Object.entries(doc.series)) {
    requireValid(Object.hasOwn(stationTypes,key) && !s.synthetic && instant(s.retrieved_at)
      && Array.isArray(s.points) && s.points.every(p=>instant(p.valid_at) && p.valid_at.startsWith(day+'T')));
  }
  return stationRows({doc,stations:doc.series},true);
}
