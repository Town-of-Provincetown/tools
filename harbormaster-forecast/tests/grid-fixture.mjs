import {createHash} from 'node:crypto';
import {loadLive} from '../live.mjs';
import {SPATIAL_WEATHER_VIEWS} from '../maps/weather.mjs';
import {models} from '../feeds.mjs';

export const hour = 3600000;
export const at = Date.parse('2026-11-01T05:00:00Z'); // Eastern clocks repeat 1 AM.
const iso = h => new Date(at+h*hour).toISOString();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const units = {
  wind:{u10_ms:'m/s',v10_ms:'m/s',wind_speed_kt:'kn',wind_gust_kt:'kn',wind_from_deg:'deg_true'},
  pressure:{mslp_hpa:'hPa',delta_3h_hpa:'hPa/3h'},
  waves:{wave_height_ft:'ft',wave_period_s:'s',wave_from_deg:'deg_true',
    swell_height_ft:'ft',swell_period_s:'s',swell_from_deg:'deg_true',
    wind_wave_height_ft:'ft',wind_wave_period_s:'s',wind_wave_from_deg:'deg_true'}
};

export function release(start=0, alter=()=>{}) {
  const files = new Map(), reads = [];
  const datasets = {}, runs = {}, assets = [];
  const run = iso(start).replace(/[-:]/g,'').slice(0,13)+'Z';
  for (const [layer,group] of Object.entries(models)) {
    const id = 'weather.'+({wind:'wind-10m',pressure:'mslp',waves:'waves'})[layer];
    const pack = {models:{},units:units[layer],layer,synthetic:false,data_kind:'forecast',asset_id:id,edition:run};
    for (const model of Object.keys(group)) {
      const dataset = 'forecast.'+layer+'.'+model;
      runs[dataset] = run;
      const meta = {dataset,model_id:model,run_time:iso(start),issued_at:iso(start),expires_at:iso(start+12)};
      datasets[dataset] = {...meta,layer,current_run:run,synthetic:false,data_kind:'forecast'};
      const views = {};
      for (const region of SPATIAL_WEATHER_VIEWS) {
        const data = {};
        for (const key of Object.keys(pack.units)) {
          data[key] = (key.endsWith('_deg') ? [350,10] : [10,16]).map(v=>Array(4).fill(v));
        }
        views[region] = {region,grid:{latitudes:[42,43],longitudes:[-71,-70],crs:'EPSG:4326'},data,coverage:{status:'full'}};
      }
      pack.models[model] = {...meta,run_id:run,native_step_seconds:10800,valid_times:[iso(start),iso(start+3)],views};
    }
    alter(pack);
    const path = id.replace('.','-')+'.json';
    files.set(path,JSON.stringify(pack));
    assets.push({id,path,sha256:hash(files.get(path))});
  }
  files.set('index.json',JSON.stringify({datasets}));
  files.set('manifest.json',JSON.stringify({edition:run,schema_version:1,index_sha256:hash(files.get('index.json')),runs,assets}));
  files.set('latest.json',JSON.stringify({schema_version:1,sha256:hash(files.get('manifest.json')),previous_sha256:null}));
  const fetchImpl = async url => {
    const file = url.split('/').pop();
    reads.push(file);
    return new Response(files.get(file));
  };
  return {files,reads,load:(previous,now=at+hour)=>loadLive({fetchImpl,previous,now})};
}
