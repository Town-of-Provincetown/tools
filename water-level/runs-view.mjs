// The "Every run" view: one high tide, every forecast run that covered it, and how far off each one was.
import { FIRST_RUN, GAUGE_URL, TUNED_LABEL, nearestHigh, segments } from './forecast-runs.mjs';

const HOUR = 3600e3, DAY = 24 * HOUR, SIDE = 9 * HOUR, SEARCH = 4 * DAY, LONGEST = 72;
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const feet = v => (v === null ? 'n/a' : v.toFixed(1) + ' ft');

export function missText(miss) {
  if (miss === null) return 'n/a';
  const ft = Math.abs(miss).toFixed(1);
  return ft === '0.0' ? 'On target' : ft + ' ft too ' + (miss > 0 ? 'high' : 'low');
}

export function createRunsView(root, source, cats, zone) {
  const fmt = o => new Intl.DateTimeFormat('en-US', { timeZone: zone, ...o });
  const fTide = fmt({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const fRun = fmt({ weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const fPick = fmt({ month: 'short', day: 'numeric', year: 'numeric' });
  const fHour = fmt({ hour: 'numeric' }), fClock = fmt({ hour: 'numeric', hourCycle: 'h23' });
  const fDate = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const el = id => root.querySelector('#' + id);
  let highs = [], high = null, chart = null, kind = 'official', picked = null, asked = 0, started = false, geo = null;

  root.innerHTML = `
  <div class="bar"><button type="button" class="step" id="rprev">‹ Earlier tide</button><button type="button" class="step" id="rnext">Later tide ›</button>
    <label>Date <input type="date" id="rdate" min="${fDate.format(FIRST_RUN)}"></label>
    <label id="rbigl" hidden>Highest tides <select id="rbig"></select></label></div>
  <h2 id="rhead" aria-live="polite">Loading forecast runs…</h2>
  <div class="bar"><span class="wb-choices" id="rkind" data-kind="range" role="group" aria-label="Forecast to show"><button type="button" data-k="official" aria-pressed="true">NWPS forecast</button><button type="button" data-k="tuned" aria-pressed="false">${TUNED_LABEL}</button></span></div>
  <div class="fig" id="rfig"><svg id="rs" role="img" aria-label="Every forecast run for this tide beside the observed level. The table below holds the same runs."></svg><div class="tip" id="rtip"></div></div>
  <div class="leg"><span><i style="border-color:var(--obs);border-top-width:4px"></i>Observed at the pier</span><span class="rampkey">Forecast issued: 3 days before<i class="ramp"></i>just before high tide</span><span><i style="border-color:var(--pr);border-top-style:dotted"></i>Tide table (no surge)</span></div>
  <div class="scroll"><table id="rtable"></table></div>
  <div id="racc"></div>
  <div class="foot">Observed: <a href="${GAUGE_URL}" target="_blank" rel="noopener">USGS MacMillan Pier gauge</a>, converted to MLLW by the Town. Recent readings are provisional. Forecasts: NOAA National Water Prediction Service. Runs from before this page began saving them: <a href="https://mesonet.agron.iastate.edu/request/hml.php" target="_blank" rel="noopener">Iowa Environmental Mesonet</a>. Tide table: NOAA CO-OPS. The tuned forecast is Town guidance, not an official forecast. It takes out part of the average miss at the last four high tides.</div>`;

  // Color and width follow the hours before this high tide, so they mean the same thing on every tide.
  const age = issued => clamp((high.at - issued) / (LONGEST * HOUR), 0, 1);
  const shade = issued => {
    const part = 2 * age(issued), [from, to] = part < 1 ? ['new', 'mid'] : ['mid', 'old'];
    return `color-mix(in oklab,var(--run-${to}) ${Math.round(100 * (part < 1 ? part : part - 1))}%,var(--run-${from}))`;
  };
  const thick = issued => (3.5 - 2 * age(issued)).toFixed(1);

  function fail(message) {
    high = null; chart = null; geo = null;
    el('rhead').textContent = message;
    el('rs').innerHTML = ''; el('rtable').innerHTML = '';
  }

  // step: 0 for the tide nearest t, or the one before (-1) or after (1) the tide at t.
  async function open(t, step = 0) {
    const ask = ++asked;
    picked = null;
    try {
      let list = highs, at = list.findIndex(h => h.at === t) + step;
      if (!step || at < 0 || at >= list.length) {
        list = await source.highs(t - SEARCH, t + SEARCH);
        if (ask !== asked) return;
        at = step ? list.findIndex(h => h.at === t) + step : list.indexOf(nearestHigh(list, t));
      }
      if (!list[at]) { if (!step) fail('No forecast runs are stored for this date.'); return; }
      highs = list; high = list[at]; chart = null; geo = null; el('rs').innerHTML = '';
      head(); table();
      const t0 = high.at - SIDE, t1 = high.at + SIDE;
      const { runs, offset } = await source.runs(high.at, high.at);
      const [gauge, tides] = await Promise.allSettled([source.gauge(t0, Math.min(t1, Date.now()), offset), source.tides(t0, t1)]);
      if (ask !== asked) return;
      chart = { t0, t1, runs, gauge: gauge.value ?? [], tides: tides.value ?? [], gaugeFailed: gauge.status === 'rejected' };
      head(); table(); draw();
    } catch (e) {
      if (ask === asked) fail('The saved forecast runs could not be loaded. Try again in a few minutes.');
    }
  }

  function head() {
    const seen = high.observed === null
      ? (high.at > Date.now() - 3 * HOUR ? 'not observed yet' : 'no pier gauge reading') : 'observed ' + feet(high.observed);
    el('rhead').textContent = `High tide ${fTide.format(high.at)}: ${seen}, tide table ${feet(high.tide)}${chart?.gaugeFailed ? '. The pier gauge line could not be loaded' : ''}`;
    el('rdate').value = fDate.format(high.at);
    el('rbig').value = [...el('rbig').options].some(o => +o.value === high.at) ? String(high.at) : '';
  }

  function table() {
    const cell = f => `<td>${feet(f.ft)}</td><td>${missText(f.miss)}</td>`;
    const rows = high.runs.map((r, i) => `<tr tabindex="0" data-i="${r.issued}"${r.issued === picked ? ' class="on"' : ''}><td><i class="chip" style="background:${shade(r.issued)}"></i>${esc(fRun.format(r.issued))}</td><td>${Math.round(r.hours)}</td>${cell(r.official)}${cell(r.tuned)}</tr>`).reverse();
    el('rtable').innerHTML = `<caption>Each run's high for this tide, newest first</caption><thead><tr><th scope="col" rowspan="2">Issued (Eastern)</th><th scope="col" rowspan="2">Hours before</th><th scope="colgroup" colspan="2">NWPS forecast</th><th scope="colgroup" colspan="2">${TUNED_LABEL}</th></tr><tr><th scope="col">High</th><th scope="col">Miss</th><th scope="col">High</th><th scope="col">Miss</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="6">No run covered this tide.</td></tr>'}</tbody>`;
  }

  function draw() {
    const svg = el('rs'), W = svg.clientWidth, H = svg.clientHeight;
    if (!chart || !W || !H) return;
    const { t0, t1, runs, gauge, tides } = chart, m = { l: 36, r: 10, t: 12, b: 26 };
    const inside = a => a.filter(p => p[0] >= t0 - HOUR && p[0] <= t1 + HOUR);
    const lines = runs.map(r => inside(r[kind]));
    const all = [...lines.flat(), ...inside(gauge), ...inside(tides)].map(p => p[1]);
    if (!all.length) { svg.innerHTML = ''; geo = null; return; }
    const lo = Math.floor(Math.min(...all)) - 1, hi = Math.ceil(Math.max(...all)) + 1;
    const X = t => m.l + (t - t0) / (t1 - t0) * (W - m.l - m.r), Y = v => m.t + (hi - v) / (hi - lo) * (H - m.t - m.b);
    geo = { X, Y, W, H, m, lines };
    const path = a => a.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
    let g = `<defs><clipPath id="rcp"><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></clipPath></defs>`;
    for (let v = lo; v <= hi; v += hi - lo > 12 ? 2 : 1) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
    for (let t = Math.ceil(t0 / HOUR) * HOUR; t <= t1; t += HOUR) if (fClock.format(t) % 3 === 0) g += `<line x1="${X(t)}" x2="${X(t)}" y1="${m.t}" y2="${H - m.b}" stroke="var(--grid)"/><text x="${clamp(X(t), m.l + 14, W - m.r - 14)}" y="${H - 8}" text-anchor="middle">${fHour.format(t).replace(' AM', 'a').replace(' PM', 'p')}</text>`;
    for (const c of Object.values(cats())) if (c[1] > lo && c[1] < hi) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(c[1])}" y2="${Y(c[1])}" stroke="${c[2]}" stroke-width="1.5"/><text x="${m.l + 6}" y="${Y(c[1]) - 4}" class="lab">${c[0]} ${c[1]} ft</text>`;
    g += '<g clip-path="url(#rcp)" fill="none" stroke-linejoin="round">';
    if (tides.length) g += `<path d="${path(inside(tides))}" stroke="var(--pr)" stroke-width="2" stroke-dasharray="1.5 3.5" stroke-linecap="round"/>`;
    const on = runs.findIndex(r => r.issued === picked);
    lines.forEach((a, i) => { if (a.length && i !== on) g += `<path d="${path(a)}" stroke="${shade(runs[i].issued)}" stroke-width="${thick(runs[i].issued)}"${on >= 0 ? ' opacity=".35"' : ''}/>`; });
    for (const a of segments(inside(gauge), 30 * 60e3)) g += `<path d="${path(a)}" stroke="var(--bg)" stroke-width="7"/><path d="${path(a)}" stroke="var(--obs)" stroke-width="4"/>`;
    if (on >= 0 && lines[on].length) g += `<path d="${path(lines[on])}" stroke="var(--bg)" stroke-width="6"/><path d="${path(lines[on])}" stroke="${shade(picked)}" stroke-width="5"/>`;
    svg.innerHTML = g + `</g><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="none" stroke="var(--mute)" stroke-width=".8"/>`;
  }

  function pick(issued) {
    if (issued === picked) return;
    picked = issued;
    root.querySelectorAll('#rtable tr[data-i]').forEach(r => r.classList.toggle('on', +r.dataset.i === issued));
    draw();
  }

  function accuracy(a) {
    const scopes = [['all', 'All high tides'], ['forecast_action_stage', 'Forecasts of 11.5 ft or more']];
    const rows = scopes.flatMap(([scope, name]) => a.groups.filter(g => g.scope === scope).map(g => `<tr><td>${name}</td><td>${g.hours_from} to ${g.hours_to}</td>${[g.forecast_mean_miss_ft, g.tuned_mean_miss_ft, g.tide_table_mean_miss_ft].map(v => `<td>${Number(v).toFixed(2)} ft</td>`).join('')}<td>${Number(g.highs).toLocaleString('en-US')}</td></tr>`));
    el('racc').innerHTML = `<h2>Average miss since ${esc(fPick.format(a.since + 12 * HOUR))}</h2><div class="scroll"><table><thead><tr><th scope="col">Tides</th><th scope="col">Hours before</th><th scope="col">NWPS forecast</th><th scope="col">${TUNED_LABEL}</th><th scope="col">Tide table</th><th scope="col">Tides scored</th></tr></thead><tbody>${rows.join('')}</tbody></table></div><div class="foot">${a.stored === null ? '' : `${a.stored.toLocaleString('en-US')} forecast runs are stored, from June 2017 to now. `}The tuning was set on runs from 2017 to 2023, so this table tests it on later tides. Few of them reached 13 ft, so the gain in large storms is not proven.</div>`;
    el('rbig').innerHTML = '<option value="">Choose a tide</option>' + a.biggest.map(h => `<option value="${h.at}">${h.ft.toFixed(1)} ft, ${esc(fPick.format(h.at))}</option>`).join('');
    el('rbigl').hidden = !a.biggest.length;
    if (high) head();
  }

  el('rprev').onclick = () => high && open(high.at, -1);
  el('rnext').onclick = () => high && open(high.at, 1);
  // Noon Eastern is 16:00 or 17:00 UTC, so this finds a tide on the chosen day.
  el('rdate').onchange = e => { const t = Date.parse(e.target.value + 'T16:30:00Z'); if (t >= FIRST_RUN) open(t); };
  el('rbig').onchange = e => { if (e.target.value) open(+e.target.value); };
  el('rkind').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    kind = b.dataset.k;
    root.querySelectorAll('#rkind button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    draw();
  };
  for (const type of ['pointerover', 'focusin', 'click']) el('rtable').addEventListener(type, e => { const r = e.target.closest('tr[data-i]'); if (r) pick(+r.dataset.i); });
  el('rtable').addEventListener('pointerleave', () => pick(null));
  el('rtable').addEventListener('focusout', () => pick(null));

  const fig = el('rfig'), tip = el('rtip');
  fig.onpointermove = e => {
    if (!geo) return;
    const box = fig.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, { X, Y, m, W, lines } = geo;
    const t = chart.t0 + (x - m.l) / (W - m.l - m.r) * (chart.t1 - chart.t0);
    const at = a => a.reduce((b, p) => (!b || Math.abs(p[0] - t) < Math.abs(b[0] - t) ? p : b), null);
    if (x < m.l || x > W - m.r) { tip.style.display = 'none'; pick(null); return; }
    const across = a => { for (let i = 1; i < a.length; i++) if (a[i][0] >= t && a[i - 1][0] <= t) return a[i - 1][1] + (a[i][1] - a[i - 1][1]) * (t - a[i - 1][0]) / (a[i][0] - a[i - 1][0]); return null; };
    let best = -1, gap = Infinity;
    lines.forEach((a, i) => { const v = across(a); if (v !== null && Math.abs(Y(v) - y) < gap) { gap = Math.abs(Y(v) - y); best = i; } });
    pick(best < 0 ? null : chart.runs[best].issued);
    const o = at(chart.gauge), near = o && Math.abs(o[0] - t) < 20 * 60e3;
    tip.innerHTML = `<b>${esc(fRun.format(t))}</b>${near ? `<br>Observed ${o[1].toFixed(2)} ft` : ''}${best < 0 ? '' : `<br>${kind === 'tuned' ? 'Tuned (beta)' : 'NWPS'} ${across(lines[best]).toFixed(1)} ft<br>Issued ${esc(fRun.format(chart.runs[best].issued))}`}`;
    tip.style.display = 'block';
    tip.style.left = clamp(x + 14, 0, Math.max(0, box.width - tip.offsetWidth - 4)) + 'px';
    tip.style.top = '16px';
  };
  fig.onpointerleave = () => { tip.style.display = 'none'; pick(null); };
  new ResizeObserver(draw).observe(fig);

  return {
    show() {
      if (started) { draw(); return; }
      started = true;
      open(Date.now() - 3 * HOUR);
      source.accuracy().then(accuracy).catch(() => { started = Boolean(high); el('racc').innerHTML = '<div class="foot">The accuracy table could not be loaded.</div>'; });
    },
  };
}
