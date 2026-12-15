// forecast-client.mjs is the Town catalog reference client, pinned at e7a9193.
import {PVHM3_STAGEFLOW_URL, buildCoopsUrl, parsePvhm3Stageflow, parseCoopsPredictions,
  evaluateLayerAtCursor} from './forecast-client.mjs';

const root = 'https://town-of-provincetown.github.io/data-catalog/data/forecasts/';
const atmosphere = {gfs:'GFS', hrrr:'HRRR', 'ecmwf-ifs':'ECMWF IFS', 'dwd-icon':'DWD ICON'};
export const models = {wind:atmosphere, pressure:atmosphere,
  waves:{gfswave:'GFS-Wave', 'ecmwf-wam':'ECMWF WAM', 'dwd-gwam':'DWD GWAM'}};

async function read(url, digest) {
  const response = await fetch(url, {cache:'no-store', signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw Error('Source unavailable');
  const bytes = await response.arrayBuffer();
  if (digest) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if (Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('') !== digest) throw Error('Checksum mismatch');
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function validateRun(meta, payload, dataset) {
  if (payload?.synthetic !== false || payload.data_kind !== 'forecast' || payload.dataset !== dataset ||
      payload.layer !== dataset.split('.')[1] || payload.model_id !== dataset.split('.')[2] ||
      payload.run_id !== meta.current_run || payload.run_time !== meta.run_time ||
      payload.expires_at !== meta.expires_at || payload.issued_at !== meta.issued_at ||
      ![payload.run_time,payload.issued_at].every(t=>Date.parse(t)<=Date.now()+300000) ||
      !Number.isFinite(Date.parse(payload.expires_at))) throw Error('Invalid forecast metadata');
}

async function loadModel(index, dataset, previous) {
  const meta = index?.datasets?.[dataset];
  if (!meta || !/^\d{8}T\d{4}Z$/.test(meta.current_run)) throw Error('No published run');
  const base = root+'runs/'+dataset+'/'+meta.current_run+'/';
  const manifest = await read(base+'manifest.json');
  validateRun(meta, manifest, dataset);
  const file = manifest.subsets.harbor;
  if (!/^[a-f0-9]{64}$/.test(file.sha256) || file.path !== manifest.layer+'/harbor.json') throw Error('Invalid subset');
  const subset = previous?.digest === file.sha256 ? previous.subset : await read(base+file.path,file.sha256);
  validateRun(meta, subset, dataset);
  if (subset.region !== 'harbor') throw Error('Wrong region');
  return {manifest, subset, digest:file.sha256};
}

export async function refresh(previous={}) {
  const index = read(root+'index.json').catch(()=>null);
  const gauge = read(PVHM3_STAGEFLOW_URL).then(data=>parsePvhm3Stageflow(data)).catch(()=>null);
  const tides = read(buildCoopsUrl()).then(parseCoopsPredictions).catch(()=>null);
  const feeds = {};
  const catalog = await index;
  await Promise.all(Object.entries(models).flatMap(([layer,group])=>Object.keys(group).map(async id=>{
    const key = 'forecast.'+layer+'.'+id;
    try { feeds[key] = await loadModel(catalog,key,previous.feeds?.[key]); }
    catch (error) { feeds[key] = {error:error.message}; }
  })));
  return {feeds, gauge:await gauge, tides:await tides, checked:Date.now()};
}

export function reading(feed, cursorUtcIso) {
  if (!feed?.subset) return {reason:feed?.error || 'Waiting for data'};
  try {
    return evaluateLayerAtCursor({...feed,stationKey:'macmillan_pier',cursorUtcIso});
  } catch { return {reason:'Invalid forecast series'}; }
}
