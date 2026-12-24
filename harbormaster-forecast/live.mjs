// Operational model editions are independent of the fixed basemap release.
import { WIND_MODELS, WAVE_MODELS, WAVE_MODEL_GUIDES, mbToInHg } from './provider.js';
import { SPATIAL_WEATHER_VIEWS, evaluateModelTimeBracket, sampleGridBilinear, circularLerpDeg, isOutsideModelCoverage } from './maps/weather.mjs';
import { evaluateCursorSeries } from './forecast-client.mjs';
import { isInLocalDemCoverage } from './geo.js';

const ROOT = 'https://town-of-provincetown.github.io/data-catalog/data/forecasts/';
const assets = {wind:'weather.wind-10m', pressure:'weather.mslp', waves:'weather.waves'};
const atmosphere = {GFS:'gfs', ECMWF:'ecmwf-ifs', HRRR:'hrrr', ICON:'dwd-icon'};
export const labels = {wind:atmosphere, pressure:atmosphere, waves:{WW3:'gfswave', WAM:'ecmwf-wam', GWAM:'dwd-gwam'}};
const units = {
  wind:{u10_ms:'m/s', v10_ms:'m/s', wind_speed_kt:'kn', wind_gust_kt:'kn', wind_from_deg:'deg_true'},
  pressure:{mslp_hpa:'hPa', delta_3h_hpa:'hPa/3h'},
  waves:Object.fromEntries(['wave','wind_wave','swell'].flatMap(prefix => [
    [prefix+'_height_ft','ft'], [prefix+'_period_s','s'], [prefix+'_from_deg','deg_true']
  ]))
};
const hash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
function requireValid(ok, message) {
  if (!ok) throw new Error(message);
}
function ascending(values) {
  return values.length > 1 && values.every((v,i) => Number.isFinite(v) && (!i || v > values[i-1]));
}

function verifyModel(m, layer, id, edition, index, previous, now) {
  const key = 'forecast.' + layer + '.' + id;
  const row = index.datasets[key];
  const run = edition.runs[key];
  requireValid(row?.dataset === key && row.synthetic === false && row.data_kind === 'forecast'
    && row.model_id === id && row.layer === layer && row.current_run === run
    && m?.dataset === key && m.model_id === id && m.run_id === run
    && ['run_time','issued_at','expires_at'].every(k => m[k] === row[k])
    && Date.parse(m.run_time) <= now && Date.parse(m.issued_at) <= now
    && new Date(m.run_time).toISOString().replace(/[-:]/g,'').slice(0,13)+'Z' === run
    && (!previous || run >= previous.runs[key])
    && (layer !== 'pressure' || run === edition.runs['forecast.wind.'+id]), 'Inconsistent forecast cycle: '+key);
  requireValid(Date.parse(m.expires_at) > now, 'Expired forecast: '+key);
  const times = m.valid_times.map(Date.parse);
  requireValid(ascending(times) && times.every((v,i) => !i || v-times[i-1] === m.native_step_seconds*1000), 'Invalid forecast horizon');
  for (const region of SPATIAL_WEATHER_VIEWS) {
    const view = m.views[region];
    const {latitudes, longitudes, crs} = view.grid;
    requireValid(view.region === region && crs === 'EPSG:4326' && ascending(latitudes) && ascending(longitudes)
      && ['full','partial','unavailable','none'].includes(view.coverage.status), 'Invalid forecast grid');
    for (const field of Object.keys(units[layer])) {
      const grids = view.data[field];
      requireValid(grids?.length === times.length && grids.every(g =>
        Array.isArray(g) && g.length === latitudes.length*longitudes.length
        && g.every(v => v === null || Number.isFinite(v))), 'Invalid grid field: '+field);
    }
  }
}

export async function loadLive({signal = AbortSignal.timeout(30000), fetchImpl = fetch, now, previous, retry = false} = {}) {
  // Pages can serve the mutable index and pointer from different cache
  // generations during a rollout. Retry both with one fresh request key.
  const suffix = retry ? '?refresh=' + Date.now() : '';
  async function read(path, digest) {
    if (path === 'index.json' || path === 'spatial/latest.json') path += suffix;
    const response = await fetchImpl(ROOT+path, {cache:'no-store', credentials:'omit', signal, redirect:'error'});
    requireValid(response.ok, 'Forecast request failed: '+response.status);
    const bytes = await response.arrayBuffer();
    if (digest !== undefined) {
      const actual = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      requireValid(Array.from(actual,b=>b.toString(16).padStart(2,'0')).join('') === digest, 'Forecast checksum mismatch');
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  const pointer = await read('spatial/latest.json');
  const {sha256, previous_sha256} = pointer;
  requireValid(pointer.schema_version === 1 && hash(sha256) && previous_sha256 !== sha256
    && (previous_sha256 === null || hash(previous_sha256)), 'Invalid spatial pointer');
  const base = 'spatial/editions/'+sha256+'/';
  const reuse = previous?.sha256 === sha256;
  const doc = reuse ? previous.manifest : await read(base+'manifest.json',sha256);
  requireValid(doc.schema_version === 1 && hash(doc.index_sha256) && doc.assets.length === 3
    && Object.keys(doc.runs).length === 11, 'Invalid spatial manifest');
  const index = await read('index.json',doc.index_sha256);
  requireValid(Object.keys(index.datasets).length === 11, 'Incomplete model index');
  const packs = {};
  await Promise.all(Object.entries(assets).map(async ([layer,id]) => {
    const asset = doc.assets.find(a => a.id === id);
    requireValid(asset?.path === id.replace('.','-')+'.json' && hash(asset.sha256), 'Invalid spatial asset');
    const pack = reuse ? previous.packs[id] : await read(base+asset.path,asset.sha256);
    const models = Object.values(labels[layer]);
    requireValid(pack.synthetic === false && pack.data_kind === 'forecast' && pack.asset_id === id
      && pack.edition === doc.edition && pack.layer === layer && Object.keys(pack.models).length === models.length
      && Object.entries(units[layer]).every(([field,unit]) => pack.units[field] === unit), 'Invalid model pack');
    if (!reuse) for (const model of models) verifyModel(pack.models[model],layer,model,doc,index,previous,now ?? Date.now());
    packs[id] = pack;
  }));
  if (!reuse) requireValid((await read('spatial/latest.json')).sha256 === sha256,'Spatial edition changed during refresh');
  const expiresAt = Math.min(...Object.values(index.datasets).map(row => Date.parse(row.expires_at)));
  requireValid(expiresAt > (now ?? Date.now()), 'Expired forecast');
  return reuse ? previous : {sha256, packs, runs:doc.runs, manifest:doc, edition:doc.edition, expiresAt};
}

const missingWind = Object.freeze({speed:NaN, deg:NaN, gust:NaN});
const missingWave = Object.freeze({available:false, reason:'No wave guidance for this location and time'});
const guide = Object.fromEntries(Object.entries(WAVE_MODEL_GUIDES).map(([id,g]) =>
  [id,{...g, source:g.source.replace(' (simulated scenario)','')}]));
export function createLiveProvider(state, getUtcMs, getRegion) {
  return gridProvider(state,getUtcMs,getRegion,false);
}

// Historical frames are checked at publication. Never serve a pre-issue
// step or interpolate through a gap in an archived series.
export function createHistoryProvider(state,getUtcMs,getRegion) {
  return gridProvider(state,getUtcMs,getRegion,true);
}
function gridProvider(state,getUtcMs,getRegion,historical) {
  const metadata = (layer,model) => state?.packs[assets[layer]]?.models[labels[layer][model]] ?? null;
  // The raster and particles sample thousands of points at one cursor. Parse
  // the time series once per model and cursor, never once per pixel.
  const cache = new Map();
  function sample(layer, model, t, lat, lon) {
    const m = metadata(layer,model);
    if (!m || (!historical && Date.now() >= state.expiresAt) || isOutsideModelCoverage(m.model_id,lon,lat)) return null;
    const at = getUtcMs(t);
    if (!Number.isFinite(at)) return null;
    let frame = cache.get(m);
    if (frame?.at !== at) {
      const iso = new Date(at).toISOString();
      const bracket = evaluateModelTimeBracket(m.valid_times, iso, m.native_step_seconds);
      if (historical && (Date.parse(m.issued_at) > at || !m.valid_times.some(v => Date.parse(v) === at))) {
        frame = {at, iso, bracket:{available:false}};
      } else frame = {at, iso, bracket};
      cache.set(m,frame);
    }
    const {i0,i1,alpha,available} = frame.bracket;
    if (!available) return null;
    const station = m.views.harbor.stations?.macmillan_pier;
    if (station && Math.abs(lat-station.lat) < 1e-7 && Math.abs(lon-station.lon) < 1e-7) {
      if (station.status !== 'available' || !station.in_coverage) return null;
      if (!frame.station) {
        const kind = {wind:'wind_vector',pressure:'pressure',waves:'wave_vector'}[layer];
        frame.station = evaluateCursorSeries(m.valid_times,station.series,frame.iso,kind,m.native_step_seconds);
      }
      if (!frame.station.available) return null;
      const values = frame.station.value;
      return field => {
        if (field.startsWith('swell_')) return values.swell?.[field.slice(6)] ?? NaN;
        if (field.startsWith('wind_wave_')) return values.wind_waves?.[field.slice(10)] ?? NaN;
        return values[field] ?? NaN;
      };
    }
    // Widen the extent only at a grid boundary. Never fill masked cells.
    const start = SPATIAL_WEATHER_VIEWS.indexOf(getRegion());
    if (start < 0) return null;
    for (let i=start; i<SPATIAL_WEATHER_VIEWS.length; i++) {
      const view = m.views[SPATIAL_WEATHER_VIEWS[i]];
      const {longitudes:x,latitudes:y} = view.grid;
      if (lon < x[0] || lon > x[x.length-1] || lat < y[0] || lat > y[y.length-1]) continue;
      if (view.coverage.status !== 'full' && view.coverage.status !== 'partial') return null;
      return field => {
        const options = {isCircularDeg:field.endsWith('_deg')};
        const grids = view.data[field];
        const a = sampleGridBilinear(x,y,grids[i0],lon,lat,options);
        if (a == null || i0 === i1) return a ?? NaN;
        const b = sampleGridBilinear(x,y,grids[i1],lon,lat,options);
        if (b == null) return NaN;
        return options.isCircularDeg ? circularLerpDeg(a,b,alpha) : a + (b-a)*alpha;
      };
    }
    return null;
  }
  function getWind(t, model, lat, lon) {
    const field = sample('wind',model,t,lat,lon);
    const speed = field?.('wind_speed_kt');
    if (!Number.isFinite(speed) || !Number.isFinite(field('u10_ms')) || !Number.isFinite(field('v10_ms'))) return missingWind;
    return {speed, deg:field('wind_from_deg'), gust:field('wind_gust_kt')};
  }
  function getWave(t, model, lat, lon, component='total', isLand=false) {
    if (isLand) return {available:false, reason:'Unavailable on land'};
    const field = sample('waves',model,t,lat,lon);
    if (!field) return missingWave;
    const prefix = component === 'wind' ? 'wind_wave' : component === 'swell' ? 'swell' : 'wave';
    const heightFt = field(prefix+'_height_ft');
    if (!Number.isFinite(heightFt)) return missingWave;
    const fromDeg = field(prefix+'_from_deg');
    return {available:true, model, component, heightFt, periodSec:field(prefix+'_period_s'), fromDeg, towardDeg:Math.round(((fromDeg+180)%360)*10)/10};
  }
  function getPressure(t, model, lat, lon) {
    return sample('pressure',model,t,lat,lon)?.('mslp_hpa') ?? NaN;
  }
  function getPressureReading(t, model, lat, lon) {
    const field = sample('pressure',model,t,lat,lon);
    const mb = field?.('mslp_hpa') ?? NaN;
    const delta = field?.('delta_3h_hpa');
    const delta3h = Number.isFinite(mb) && Number.isFinite(delta) ? delta : null;
    const tendency = delta3h === null ? 'unavailable' : delta3h < -0.5 ? 'falling' : delta3h > 0.5 ? 'rising' : 'steady';
    const tendencyLabel = tendency[0].toUpperCase()+tendency.slice(1)+(Math.abs(delta3h)>=3 ? ' rapidly' : '');
    return {mb, inHg:mbToInHg(mb), delta3h, tendency, tendencyLabel};
  }
  return {
    meta:{simulated:false,label:'Model guidance',sourceNotice:'Data Catalog'},
    windModels:WIND_MODELS, waveModels:WAVE_MODELS, waveModelGuides:guide,
    metadata, getWind, getWave, getPressure, getPressureReading,
    getWaterLevel:()=>({height:NaN,surge:NaN,total:NaN}),
    getLowTrack:()=>[], getPressureCenters:()=>[],
    getCoverage(lat,lon,x,z,isLand) {
      const wind = Number.isFinite(getWind(0,'GFS',lat,lon).speed);
      const pressure = Number.isFinite(getPressure(0,'GFS',lat,lon));
      const waveInDomain = getWave(0,'WW3',lat,lon).available;
      return {localDem:isInLocalDemCoverage(x,z), wind, pressure, waveInDomain, wave:waveInDomain&&!isLand};
    }
  };
}
