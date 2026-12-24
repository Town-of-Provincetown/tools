import {models, refresh, reading} from './feeds.mjs';
import {watchStations} from './station-poll.mjs';
import {alignWaterAtCursor, parsePvhm3Stageflow, parseCoopsPredictions} from './forecast-client.mjs';

const el = id=>document.getElementById(id);
const quarter = 900000;
const anchor = ()=>Math.floor(Date.now()/quarter)*quarter;
const eastern = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',
  hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const stamp = t=>eastern.format(new Date(t));
let gauge, tides, tideFetched;
let snapshot, start = anchor(), loading = false;

function row(group, label, value, note) {
  const div = document.createElement('div');
  div.className='record';
  for(const [tag,text] of [['b',label],['span',value??'Unavailable'],['small',note]]) {
    const part=document.createElement(tag);
    part.textContent=text;
    if(value==null && tag==='span') part.className='warn';
    div.append(part);
  }
  el(group).append(div);
}

const fields = {
  wind:[['wind_speed_kt','kt'], ['wind_from_deg','° from'], ['wind_gust_kt','kt gust']],
  waves:[['wave_height_ft','ft'], ['wave_period_s','s'], ['wave_from_deg','° from']],
  pressure:[['mslp_hpa','hPa'], ['mslp_inhg','inHg'], ['delta_3h_hpa','hPa in 3h']]
};

function render() {
  const time=start+Number(el('cursor').value)*quarter;
  const iso=new Date(time).toISOString();
  el('time').textContent=stamp(time);
  el('cursor').setAttribute('aria-valuetext',stamp(time));
  if(!snapshot) return;
  const {feeds,checked}=snapshot;
  let count=0;
  for(const [layer,group] of Object.entries(models)) {
    el(layer).replaceChildren();
    for(const [id,label] of Object.entries(group)) {
      const result=reading(feeds['forecast.'+layer+'.'+id],iso);
      const values=result.cursor?.value;
      if (!result.available || !Number.isFinite(values?.[fields[layer][0][0]])) {
        const note=result.status==='expired' ? 'Expired '+stamp(result.expires_at)
          : (result.reason||'Missing data').replaceAll('_',' ');
        row(layer,label,null,note);
        continue;
      }
      const text=fields[layer].filter(([key])=>Number.isFinite(values[key]))
        .map(([key,unit])=>values[key]+' '+unit).join(' · ');
      row(layer,label,text,'Run '+stamp(result.run_time)+' · '+(result.cursor.interpolated?'Interpolated':'Native step'));
      count++;
    }
  }
  el('water').replaceChildren();
  const w=alignWaterAtCursor(gauge,tides,iso);
  const obs=w.observed_latest;
  const fresh=(date,age)=>Date.parse(date)>Date.now()-age && Date.parse(date)<=Date.now()+300000;
  const ft=v=>Number.isFinite(v)?v.toFixed(2)+' ft':null;
  row('water','Latest gauge',fresh(obs?.valid_time,1200000)?ft(obs.stage_ft_mllw):null,
    gauge===undefined?'Checking PVHM3…':obs?'Last observation '+stamp(obs.valid_time):'PVHM3 offline');
  row('water','Tide + surge',fresh(w.forecast_issued_at,21600000)?ft(w.forecast_stage_ft_mllw):null,
    gauge===undefined?'Checking PVHM3…':w.forecast_issued_at?'PVHM3 issued '+stamp(w.forecast_issued_at):'Missing NOAA issuance time');
  row('water','Predicted tide',Date.now()-tideFetched<86400000?ft(w.astro_tide_ft_mllw):null,
    tides===undefined?'Checking NOAA 8446121…':'NOAA 8446121 · astronomical');
  el('status').textContent=(loading?'Checking…':'Checked '+stamp(checked))+' · '+count+'/11 model readings';
}

async function reload() {
  if(loading) return;
  loading=true;
  el('refresh').disabled=true;
  render();
  try { snapshot=await refresh(snapshot); }
  finally {
    loading=false;
    el('refresh').disabled=false;
    if(el('cursor').value==='0') start=anchor();
    render();
  }
}
el('cursor').oninput=render;
el('refresh').onclick=reload;
el('now').onclick=()=>{start=anchor();el('cursor').value=0;render();};
setInterval(render,30000);
// The model table never waits for a slow station. Both Forecast views
// share the same station cadence and keep the original tide request clock.
watchStations((key,{data,start:requestedAt})=>{
  let parsed=null;
  if (data && !data.synthetic) {
    try { parsed=key==='pvhm3'?parsePvhm3Stageflow(data):parseCoopsPredictions(data); }
    catch { /* Invalid agency data stays unavailable. */ }
  }
  if (key==='pvhm3') gauge=parsed;
  else {
    tides=parsed;
    tideFetched=requestedAt;
  }
  render();
},['pvhm3','coops']);
setInterval(()=>{if(!document.hidden) reload()},300000);
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden && (!snapshot || Date.now()-snapshot.checked>=300000)) reload();
});
reload();
