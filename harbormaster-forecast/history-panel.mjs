// Standalone timeline component for #49. Integration must suspend live panels
// while active and resume the verified live provider on return.
import {easternHistory, playback} from './history.mjs';

const hour = 3600000;
const utc = ms => new Date(ms).toISOString().replace('.000Z','Z');
const label = r => r.kind === 'observation' ? 'PVHM3 observation' : 'GFS harbor forecast';

function describe(row) {
  if (row.status !== 'available') return row.status;
  return [row.value,row.units,row.datum,'·',row.quality,'·',row.source].filter(v=>v!=null).join(' ');
}

export function mountHistory(container, archive, onFrame) {
  container.innerHTML = `
    <h2></h2>
    <label>UTC date <input type="date" required></label>
    <p>Times below are Eastern. Only retained samples are listed.</p>
    <label>Valid time <select></select></label>
    <label>Forecast issued <select></select></label>
    <output aria-live="polite"></output>
    <details><summary>Coverage gaps</summary><ul></ul></details>
    <button type="button">Return to Live Map</button>`;
  const region = container.querySelector('output');
  const date = container.querySelector('input');
  const [valid, issue] = container.querySelectorAll('select');
  const gaps = container.querySelector('ul');
  container.querySelector('h2').textContent = archive.synthetic ? 'Test data · Playback preview' : 'Historical playback';

  const controller = playback(archive, frame => {
    if (frame.mode === 'live') container.replaceChildren();
    else if (frame.mode === 'empty') region.textContent = 'No retained samples for this UTC date.';
    else if (frame.mode === 'loading') region.textContent = 'Checking archive…';
    else if (frame.mode === 'unavailable') region.textContent = 'Could not verify these samples.';
    else region.textContent = 'PVHM3 observation · ' + describe(frame.gauge)
      + ' / GFS forecast as issued · ' + describe(frame.wind);
    onFrame(frame);
  });

  let records;
  function cursor() {
    if (valid.value) return controller.select(valid.value,issue.value || null);
    controller.clear();
  }
  function chooseIssue() {
    issue.replaceChildren();
    for (const row of records.filter(r=>r.valid_at === valid.value && r.kind === 'forecast')) {
      issue.add(new Option(easternHistory(row.issued_at),row.issued_at));
    }
    issue.disabled = issue.length === 0;
    if (issue.disabled) issue.add(new Option('No retained forecast',''));
    return cursor();
  }
  function chooseDay() {
    const start = date.valueAsNumber;
    valid.replaceChildren();
    gaps.replaceChildren();
    records = [];
    if (Number.isFinite(start) && date.validity.valid) {
      const coverage = archive.range(utc(start),utc(start + 24*hour));
      records = coverage.records;
      for (const gap of coverage.gaps) {
        const item = document.createElement('li');
        item.textContent = gap.dataset+' · '+gap.reason+' · '+easternHistory(gap.start)+' to '+easternHistory(gap.end);
        gaps.append(item);
      }
    }
    for (const at of new Set(records.map(r=>r.valid_at))) {
      const sources = new Set(records.filter(r=>r.valid_at===at).map(label));
      valid.add(new Option(easternHistory(at)+' · '+[...sources].join(', '),at));
    }
    valid.disabled = valid.length === 0;
    return chooseIssue();
  }
  date.max = archive.generated.slice(0,10);
  date.min = '0001-01-01';
  date.value = utc(Date.parse(archive.generated)-1000).slice(0,10);
  date.addEventListener('change',chooseDay);
  valid.addEventListener('change',chooseIssue);
  issue.addEventListener('change',cursor);
  container.querySelector('button').addEventListener('click',controller.live);
  chooseDay();
  return controller.live;
}
