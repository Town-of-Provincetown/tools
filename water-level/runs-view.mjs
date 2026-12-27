// The "Every forecast run" view. It uses the same chart, navigator and zoom as "Now".
// This file holds what it adds: the choice of tide, the numbers for that tide, and the accuracy tables.
import { FIRST_RUN, GAUGE_URL, LONGEST_HOURS, TUNED_LABEL, nearestHigh } from './forecast-runs.mjs';

const HOUR = 3600e3, DAY = 24 * HOUR, SPAN = 15 * DAY;
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const feet = v => (v === null ? 'n/a' : v.toFixed(1) + ' ft');

export function missText(miss) {
  if (miss === null) return 'n/a';
  const ft = Math.abs(miss).toFixed(1);
  return ft === '0.0' ? 'On target' : ft + ' ft too ' + (miss > 0 ? 'high' : 'low');
}

// Pale and thin for a forecast made 3 days ahead, dark and thick for one made just before.
export function shade(hours) {
  const part = 2 * clamp(hours / LONGEST_HOURS, 0, 1), [from, to] = part < 1 ? ['new', 'mid'] : ['mid', 'old'];
  return `color-mix(in oklab,var(--run-${to}) ${Math.round(100 * (part < 1 ? part : part - 1))}%,var(--run-${from}))`;
}
export const thickness = hours => 3 - 1.6 * clamp(hours / LONGEST_HOURS, 0, 1);

// The period to load around a tide: the last 30 days up to the end of the newest forecast, or 15 days on each side.
export function periodFor(t, now) {
  return t > now - 25 * DAY ? { from: now - 30 * DAY, to: now + 3.2 * DAY, latest: true } : { from: Math.max(t - SPAN, FIRST_RUN), to: t + SPAN, latest: false };
}

export function createRunsView({ controls, stats, details, source, zone, changed }) {
  const fmt = o => new Intl.DateTimeFormat('en-US', { timeZone: zone, ...o });
  const fTide = fmt({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const fRun = fmt({ weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const fPick = fmt({ month: 'short', day: 'numeric', year: 'numeric' });
  const fDate = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
  // period: the loaded data. high: the chosen tide. run: the run under the pointer.
  const view = { period: null, high: null, run: null, kind: 'official' };
  let asked = 0, scored = false;

  controls.innerHTML = `<button type="button" class="step" id="rprev">‹ Earlier tide</button><button type="button" class="step" id="rnext">Later tide ›</button>
    <label>Date <input type="date" id="rdate" min="${fDate.format(FIRST_RUN)}"></label>
    <label id="rbigl" hidden>Highest tides <select id="rbig"></select></label>
    <span class="wb-choices" id="rkind" data-kind="range" role="group" aria-label="Forecast to show"><button type="button" data-k="official" aria-pressed="true">NWPS forecast</button><button type="button" data-k="tuned" aria-pressed="false">${TUNED_LABEL}</button></span>`;
  details.innerHTML = `<h2 id="rhead" aria-live="polite">Loading forecast runs…</h2><div class="scroll"><table id="rtable"></table></div><div id="racc"></div>
  <div class="foot">Choose a high tide on the chart to see its runs. Observed: <a href="${GAUGE_URL}" target="_blank" rel="noopener">USGS MacMillan Pier gauge</a>, converted to MLLW by the Town. Recent readings are provisional. Forecasts: NOAA National Water Prediction Service. Runs from before this page began saving them: <a href="https://mesonet.agron.iastate.edu/request/hml.php" target="_blank" rel="noopener">Iowa Environmental Mesonet</a>. Tide table: NOAA CO-OPS. The tuned forecast is Town guidance, not an official forecast. It takes out part of the average miss at the last four high tides.</div>`;
  const el = id => controls.querySelector('#' + id) || details.querySelector('#' + id);

  function fail() {
    view.period = view.high = view.run = null;
    stats.innerHTML = ''; el('rtable').innerHTML = '';
    el('rhead').textContent = 'The saved forecast runs could not be loaded. Try again in a few minutes.';
    changed('failed');
  }

  // Choose the tide nearest to t, and load its period when it is outside the one on the chart.
  async function open(t, { reload = false } = {}) {
    const ask = ++asked, now = Date.now(), p = view.period;
    let why = 'chosen';
    if (reload || !p || t < p.from + 12 * HOUR || t > p.to) {
      const next = periodFor(t, now);
      if (!p) el('rhead').textContent = 'Loading forecast runs…';
      try {
        const data = await source.period(next.from, next.to);
        if (ask !== asked) return;
        if (!data.runs.length || !data.highs.length) throw new Error('No runs are stored for this period');
        if (next.latest) next.to = Math.max(...data.runs.map(r => r.official.at(-1)[0]));
        view.period = { ...next, ...data, tides: data.tides.filter(p => p[0] <= next.to) };
        why = reload ? 'refreshed' : 'loaded';
      } catch (e) {
        if (ask === asked && !reload) fail();
        return;
      }
    }
    view.high = nearestHigh(view.period.highs, t); view.run = null;
    show();
    changed(why);
  }

  function step(by) {
    if (!view.high) return;
    const { highs, latest } = view.period, next = highs[highs.indexOf(view.high) + by];
    if (next) open(next.at); else if (by < 0 || !latest) open(view.high.at + by * 12.4 * HOUR);
  }

  function show() {
    const h = view.high, last = h.runs.at(-1)?.[view.kind], name = view.kind === 'tuned' ? 'Tuned (beta)' : 'NWPS';
    const stat = (value, text) => `<div class="stat"><b>${value}</b><span>${text}</span></div>`;
    const seen = h.observed === null ? (h.at > Date.now() - 3 * HOUR ? 'Not observed yet' : 'No gauge reading') : 'Observed';
    stats.innerHTML = stat(feet(h.observed), `${seen}, ${esc((view.period.latest ? fRun : fTide).format(h.at))}`) +
      (last ? stat(feet(last.ft), `Newest ${name} run before it${last.miss === null ? '' : ' · ' + missText(last.miss)}`) : '') + stat(feet(h.tide), 'Tide table, no surge');
    el('rhead').textContent = `Every run for high tide, ${fTide.format(h.at)}${view.period.missing.length ? ` (${view.period.missing.join(' and ')} could not be loaded)` : ''}`;
    el('rdate').value = fDate.format(h.at);
    el('rbig').value = [...el('rbig').options].some(o => +o.value === h.at) ? String(h.at) : '';
    const cell = f => `<td>${feet(f.ft)}</td><td>${missText(f.miss)}</td>`;
    const rows = h.runs.map(r => `<tr tabindex="0" data-i="${r.issued}"><td><i class="chip" style="background:${shade(r.hours)}"></i>${esc(fRun.format(r.issued))}</td><td>${Math.round(r.hours)}</td>${cell(r.official)}${cell(r.tuned)}</tr>`).reverse();
    el('rtable').innerHTML = `<caption>Newest first</caption><thead><tr><th scope="col" rowspan="2">Issued (Eastern)</th><th scope="col" rowspan="2">Hours before</th><th scope="colgroup" colspan="2">NWPS forecast</th><th scope="colgroup" colspan="2">${TUNED_LABEL}</th></tr><tr><th scope="col">High</th><th scope="col">Miss</th><th scope="col">High</th><th scope="col">Miss</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="6">No run covered this tide.</td></tr>'}</tbody>`;
  }

  // Bring one run forward on the chart and in the table.
  function mark(issued) {
    if (issued === view.run) return;
    view.run = issued;
    details.querySelectorAll('#rtable tr[data-i]').forEach(r => r.classList.toggle('on', +r.dataset.i === issued));
    changed('marked');
  }

  function accuracy(a) {
    const scopes = [['all', 'All high tides'], ['forecast_action_stage', 'Forecasts of 11.5 ft or more']];
    const rows = scopes.flatMap(([scope, name]) => a.groups.filter(g => g.scope === scope).map(g => `<tr><td>${name}</td><td>${g.hours_from} to ${g.hours_to}</td>${[g.forecast_mean_miss_ft, g.tuned_mean_miss_ft, g.tide_table_mean_miss_ft].map(v => `<td>${Number(v).toFixed(2)} ft</td>`).join('')}<td>${Number(g.highs).toLocaleString('en-US')}</td></tr>`));
    el('racc').innerHTML = `<h2>Average miss since ${esc(fPick.format(a.since + 12 * HOUR))}</h2><div class="scroll"><table><thead><tr><th scope="col">Tides</th><th scope="col">Hours before</th><th scope="col">NWPS forecast</th><th scope="col">${TUNED_LABEL}</th><th scope="col">Tide table</th><th scope="col">Tides scored</th></tr></thead><tbody>${rows.join('')}</tbody></table></div><div class="foot">${a.stored === null ? '' : `${a.stored.toLocaleString('en-US')} forecast runs are stored, from June 2017 to now. `}The tuning was set on runs from 2017 to 2023, so this table tests it on later tides. Few of them reached 13 ft, so the gain in large storms is not proven.</div>`;
    el('rbig').innerHTML = '<option value="">Choose a tide</option>' + a.biggest.map(h => `<option value="${h.at}">${h.ft.toFixed(1)} ft, ${esc(fPick.format(h.at))}</option>`).join('');
    el('rbigl').hidden = !a.biggest.length;
  }

  el('rprev').onclick = () => step(-1);
  el('rnext').onclick = () => step(1);
  // Noon Eastern is 16:00 or 17:00 UTC, so this finds a tide on the chosen day.
  el('rdate').onchange = e => { const t = Date.parse(e.target.value + 'T16:30:00Z'); if (t >= FIRST_RUN) open(Math.min(t, Date.now() + 3 * DAY)); };
  el('rbig').onchange = e => { if (e.target.value) open(+e.target.value); };
  el('rkind').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    view.kind = b.dataset.k;
    controls.querySelectorAll('#rkind button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    if (view.high) { show(); changed('kind'); }
  };
  for (const type of ['pointerover', 'focusin', 'click']) el('rtable').addEventListener(type, e => { const r = e.target.closest('tr[data-i]'); if (r) mark(+r.dataset.i); });
  for (const type of ['pointerleave', 'focusout']) el('rtable').addEventListener(type, () => mark(null));

  return Object.assign(view, {
    open, mark,
    choose: t => { if (view.period) open(nearestHigh(view.period.highs, t).at); },
    start() {
      if (!view.period) open(Date.now() - 3 * HOUR);
      if (!scored) { scored = true; source.accuracy().then(accuracy).catch(() => { scored = false; el('racc').innerHTML = '<div class="foot">The accuracy table could not be loaded.</div>'; }); }
    },
    refresh() { if (view.period?.latest && view.high) open(view.high.at, { reload: true }); },
  });
}
