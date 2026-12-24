import {agencyDays,agencyRows} from './archive.mjs';
import {easternHistory} from './history.mjs';

export function mountAgency(el,archiveDay) {
  const modal=el('agency'), day=el('agency-day'), series=el('agency-series'), time=el('agency-time');
  const status=el('agency-status'), panel=el('agency-readings');
  const month=el('agency-month');
  let days, rows, controller;

  function showMonth(preferred) {
    const dates=Object.keys(days).filter(d=>d.startsWith(month.value+'-')).sort().reverse();
    day.replaceChildren(...dates.map(d=>new Option(d,d)));
    if (dates.includes(preferred)) day.value=preferred;
  }

  function clear() {
    rows=[];
    series.replaceChildren();
    time.replaceChildren();
    series.disabled=time.disabled=true;
    panel.replaceChildren();
  }

  function render() {
    panel.replaceChildren();
    for (const row of rows) {
      const section=document.createElement('section');
      const label=document.createElement('strong');
      label.textContent=row.name;
      const value=document.createElement('p');
      value.textContent=row.points.get(time.value) || 'No sample at this time';
      const note=document.createElement('small');
      note.textContent=[row.issue && 'Issued '+easternHistory(row.issue),
        row.retrieved && 'Retrieved '+easternHistory(row.retrieved),row.attribution].filter(Boolean).join(' · ');
      section.append(label,value,note);
      panel.append(section);
    }
  }

  function times() {
    const prior=time.value;
    const selected=series.value==='all'?rows:[rows[Number(series.value)]];
    const instants=new Set();
    for (const row of selected)
      for (const [at,value] of row.points) if (value) instants.add(at);
    time.replaceChildren(...[...instants].sort().map(at=>new Option(easternHistory(at),at)));
    if (instants.has(prior)) time.value=prior;
    time.disabled=!instants.size;
    status.textContent=instants.size?'Choose a series to filter the times. Each row shows only an exact sample.':'No samples for this day.';
    render();
  }

  async function load(initial) {
    controller?.abort();
    controller=new AbortController();
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]);
    clear();
    status.textContent='Checking agency records…';
    try {
      if (initial) {
        month.disabled=day.disabled=true;
        month.replaceChildren();
        day.replaceChildren();
        const index=await agencyDays(signal);
        signal.throwIfAborted();
        days=index;
        const dates=Object.keys(days).sort().reverse();
        const months=[...new Set(dates.map(d=>d.slice(0,7)))];
        const label=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
        month.replaceChildren(...months.map(m=>new Option(label.format(new Date(m+'-01T00:00:00Z')),m)));
        const preferred=dates.includes(archiveDay.value)?archiveDay.value:dates[0];
        month.value=preferred.slice(0,7);
        showMonth(preferred);
        month.disabled=day.disabled=false;
      }
      const loaded=await agencyRows(days,day.value,signal);
      signal.throwIfAborted();
      rows=loaded;
      series.add(new Option('All samples','all'));
      rows.forEach((row,i)=>{
        const option=new Option(row.name,String(i));
        option.disabled=![...row.points.values()].some(Boolean);
        series.add(option);
      });
      series.disabled=false;
      times();
    } catch {
      if (signal.reason?.name==='AbortError') return;
      clear();
      status.textContent='Agency records could not be verified. Close and reopen to retry.';
    }
  }

  month.onchange=()=>{
    showMonth(month.value+day.value.slice(7));
    load(false);
  };
  day.onchange=()=>load(false);
  series.onchange=times;
  time.onchange=render;
  modal.addEventListener('close',()=>controller?.abort());
  modal.addEventListener('keydown',event=>event.stopPropagation());
  el('open-agency').disabled=false;
  el('open-agency').onclick=()=>{
    modal.showModal();
    load(true);
  };
}
