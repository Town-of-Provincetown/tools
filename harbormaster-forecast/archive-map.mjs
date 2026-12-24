import {mountAgency} from './agency.mjs';
import {dayEditions,readEdition,stationRows,validTimes} from './archive.mjs';
import {labels} from './live.mjs';
import {easternHistory} from './history.mjs';

export function mountArchive({el,clear,show,windOrder,waveOrder}) {
  const day=el('archive-day'), edition=el('archive-edition'), valid=el('archive-valid');
  mountAgency(el,day);
  const wind=el('archive-wind'), wave=el('archive-wave'), link=el('archive-link');
  const panel=el('archive-stations'), sources=el('archive-credits');
  const filter=el('archive-filter');
  const prev=el('archive-prev'),next=el('archive-next');
  function step(n) {
    const i=valid.selectedIndex+n;
    if (i<0 || i>=valid.length || valid.disabled) return;
    valid.selectedIndex=i;
    render();
  }
  prev.onclick=()=>step(-1);
  next.onclick=()=>step(1);
  const pin=new URLSearchParams(location.search);
  const pinned=pin.has('archive');
  let entries=[], frame, rows, controller;
  function reset(message) {
    frame=null;
    valid.replaceChildren();
    filter.disabled=valid.disabled=prev.disabled=next.disabled=true;
    filter.value='all';
    sources.hidden=true;
    sources.replaceChildren();
    panel.textContent='Historical stations · unavailable';
    link.removeAttribute('href');
    clear(message);
  }
  function start() {
    controller?.abort();
    controller=new AbortController();
    reset('Checking archived forecasts…');
    return AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]);
  }
  function listTimes(pinTime, strict=false) {
    const retained=validTimes(frame.state,rows);
    const coverage=(asset,model)=>{
      const m=frame.state.packs[asset].models[model];
      return new Set(m.valid_times.filter(t=>Date.parse(t)>=Date.parse(m.issued_at)).map(Date.parse));
    };
    const atmosphere=coverage('weather.wind-10m',labels.wind[wind.value]);
    const waves=coverage('weather.waves',labels.waves[wave.value]);
    const observations=rows.filter(row=>row.kind==='observation');
    const matches={
      all:()=>true,
      wind:t=>atmosphere.has(Date.parse(t)),
      waves:t=>waves.has(Date.parse(t)),
      observed:t=>observations.some(row=>row.points.get(t)),
    };
    for (const option of filter.options) option.disabled=!retained.some(matches[option.value]);
    if (filter.selectedOptions[0]?.disabled) filter.value='all';
    filter.disabled=false;
    const times=retained.filter(matches[filter.value]);
    const options=times.map(at=>{
      const sources=[];
      if (atmosphere.has(Date.parse(at))) sources.push('wind');
      if (waves.has(Date.parse(at))) sources.push('waves');
      if (matches.observed(at)) sources.push('observations');
      else if (rows.some(row=>row.points.get(at))) sources.push('station guidance');
      return new Option(easternHistory(at)+' · '+(sources.join(', ') || 'other models'),at);
    });
    valid.replaceChildren(...options);
    if (!strict && pinTime && !times.includes(pinTime))
      pinTime=times.find(t=>t>=pinTime) ?? times.at(-1);
    const future=times.filter(t=>t>=frame.doc.captured_at);
    valid.value=pinTime ?? future.find(t=>atmosphere.has(Date.parse(t))) ?? future[0] ?? times.at(-1);
    if (!valid.value) return reset(pinTime?'The requested time was not retained.':'No valid times in this edition.');
    valid.disabled=false;
    render();
  }
  function render() {
    if (!frame || !valid.value) return;
    const at=valid.value;
    prev.disabled=valid.selectedIndex===0;
    next.disabled=valid.selectedIndex===valid.length-1;
    const params=new URLSearchParams({day:day.value,archive:edition.value,valid:at,wind:wind.value,wave:wave.value});
    link.href=location.pathname+'?'+params+'#history';
    if (!window.woodblockKit?.embedded) history.replaceState(history.state,'',link.href);
    const title=document.createElement('strong');
    title.textContent='Historical stations · '+easternHistory(at);
    panel.replaceChildren(title);
    for (const row of rows) {
      const line=document.createElement('p');
      line.textContent=row.name+' · '+(row.points.get(at) || 'No sample')
        +(row.issue?' · issued '+easternHistory(row.issue):'');
      if (row.retrieved) line.textContent+=' · retrieved '+easternHistory(row.retrieved);
      if (row.attribution) line.title=row.attribution;
      panel.append(line);
    }
    show({state:frame.state,valid:at,wind:wind.value,wave:wave.value,
      message:'Valid '+easternHistory(at)+' · Exact samples only. Blank areas indicate gaps.'});
  }
  // A failed or empty manual selection cannot leave a previous edition
  // in the address bar. Preserve an incoming pinned URL for retry on reload.
  function unpin() {
    if (window.woodblockKit?.embedded) return;
    const query=day.value?'?day='+day.value:'';
    history.replaceState(history.state,'',location.pathname+query+'#history');
  }
  async function chooseEdition(pinTime) {
    const signal=start();
    const entry=entries.find(e=>e.sha256===edition.value);
    if (!entry) return reset('Archived edition unavailable or expired.');
    try {
      const result=await readEdition(entry,signal);
      signal.throwIfAborted();
      frame=result;
      rows=stationRows(frame);
      const credit=new Set([...(frame.doc.attribution||[]),
        ...Object.values(frame.doc.datasets).map(x=>x.attribution),...rows.map(x=>x.attribution)].flat().filter(Boolean));
      const label=document.createElement('strong');
      label.textContent='Archived sources and attribution';
      sources.append(label);
      for (const text of credit) {
        const node=document.createElement('div');
        for (const part of text.split(/(https:\/\/[^\s]+)/g)) {
          if (part.startsWith('https://')) {
            const url=document.createElement('a');
            url.textContent=part;
            url.href=part;
            url.target='_blank';
            url.rel='noopener noreferrer';
            node.append(url);
          } else node.append(part);
        }
        sources.append(node);
      }
      sources.hidden=false;
      listTimes(pinTime,true);
    } catch {
      if (signal.reason?.name!=='AbortError') reset('Could not verify this archived edition.');
    }
  }
  async function chooseDay(restore=false, initial=false) {
    const signal=start();
    edition.replaceChildren();
    edition.disabled=true;
    entries=[];
    try {
      const result=await dayEditions(day.value,signal);
      signal.throwIfAborted();
      // Before the first UTC publication of the day, open yesterday's list.
      // Explicit dates and pins must always show their own coverage or gap.
      if (initial && !result.length) {
        day.value=new Date(Date.parse(day.value+'T00:00:00Z')-86400000).toISOString().slice(0,10);
        return chooseDay();
      }
      entries=result;
      if (!entries.length) return reset('No retained editions for this UTC day.');
      for (const e of entries) edition.add(new Option(easternHistory(e.captured_at),e.sha256));
      edition.disabled=false;
      edition.value=restore ? pin.get('archive') : entries.at(-1).sha256;
      if (restore && (!pin.get('valid') || !wind.value || !wave.value))
        return reset('Invalid historical link.');
      await chooseEdition(restore ? pin.get('valid') : undefined);
    } catch {
      if (signal.reason?.name!=='AbortError') reset('Could not verify the archive for this UTC day.');
    }
  }
  for (const id of windOrder) wind.add(new Option(id,id));
  for (const id of waveOrder) wave.add(new Option(id,id));
  day.max=new Date().toISOString().slice(0,10);
  day.value=pin.has('day') || pinned ? pin.get('day') : day.max;
  if (pinned) {
    wind.value=pin.get('wind');
    wave.value=pin.get('wave');
  }
  day.onchange=()=>{unpin();return chooseDay()};
  edition.onchange=()=>{unpin();return chooseEdition()};
  filter.onchange=wind.onchange=wave.onchange=()=>{if(frame)listTimes(valid.value)};
  valid.onchange=render;
  return chooseDay(pinned,!pinned && !pin.has('day'));
}
