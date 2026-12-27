// Draws the Timeline and the Wind calendar. Both keep their readings, days and
// hours in a header that stays in view while the charts scroll beneath it.
import { STATION, MIN, HOUR, DAY, midnight, addDays, compass, meanDirection, runs } from './weather.mjs';
import { FLOOD, TUNED, matchTuned, sun, tideTurns } from './forecast.mjs';

// The Harbormaster's names for the water level lines.
const SURGE = 'Surge Forecast', NORMAL = 'Normal Prediction';
const fmt = o => { const f = new Intl.DateTimeFormat('en-US', { timeZone: STATION.timezone, ...o }); return t => f.format(t); };
const fLongDay = fmt({ weekday: 'long', day: 'numeric' }), fShortDay = fmt({ weekday: 'short', day: 'numeric' });
const fDate = fmt({ weekday: 'short', month: 'short', day: 'numeric' }), fHour = fmt({ hour: 'numeric' });
const fFull = fmt({ weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const fBrief = fmt({ weekday: 'short', hour: 'numeric', minute: '2-digit' });
const fHourNumber = fmt({ hour: 'numeric', hourCycle: 'h23' }), fMinute = fmt({ minute: 'numeric' });
const fClock = fmt({ hour: 'numeric', minute: '2-digit' }), shortTime = t => fClock(t).replace(' AM', 'a').replace(' PM', 'p');
const shortHour = t => fHour(t).replace(' AM', 'a').replace(' PM', 'p');
const hourOf = t => +fHourNumber(t) % 24;
const escape = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const has = v => v !== null && v !== undefined && Number.isFinite(v);
const nearest = (rows, t, within) => { const p = rows.reduce((m, q) => (m && Math.abs(m.t - t) <= Math.abs(q.t - t) ? m : q), null); return p && Math.abs(p.t - t) <= within ? p : null; };
const highest = (rows, key) => rows.reduce((m, p) => (has(p[key]) && !(m?.[key] >= p[key]) ? p : m), null);
const list = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

// Colors change at the speeds the Weather Service uses for marine warnings.
const STRENGTH = [[0, 'Under 10'], [10, '10 to 17'], [17, '17 to 24'], [25, '25 small craft'], [34, '34 gale'], [48, '48 storm']];
const strength = kt => STRENGTH.reduce((c, s, i) => (Math.round(kt) >= s[0] ? i : c), 0);
const fill = kt => `var(--w${strength(kt)})`, inkOn = kt => (strength(kt) === 5 ? '#fff' : '#14181f');
export const legend = wind => `<span>Gusts in ${wind.name}:</span>` + STRENGTH.map((s, i) => `<span><i style="background:var(--w${i})"></i>${s[1].replace(/\d+/g, kt => wind.text(+kt))}</span>`).join('');

const cells = rows => rows.map(([label, value]) => `<div><span>${label}</span><b>${value}</b></div>`).join('');
function show(svg, width, top, height, html) {
  svg.setAttribute('viewBox', `0 ${top} ${width} ${height}`);
  svg.style.height = height + 'px';
  svg.innerHTML = html;
}

/**
 * els: { plot, body, head, read, units }. data: { units, now, outdoor, barometer, grid, alerts, models, observed, forecast, tuned, tide }.
 * Returns { read(t), step(n) } to move the reading, or null when the plot has no width yet.
 */
export function drawTimeline(els, data, days, at = null) {
  const W = els.plot.clientWidth;
  if (!W) return null;
  const { now, units: U } = data, narrow = W < 620, L = 36, R = narrow ? 8 : 92;
  const from = now - (narrow ? .5 : 1) * DAY, to = now + days * DAY;
  const X = t => L + (t - from) / (to - from) * (W - L - R);
  const inView = rows => rows.filter(p => p.t >= from && p.t <= to);
  const past = inView(data.outdoor), pressure = inView(data.barometer), ahead = data.grid.filter(p => p.t >= now - HOUR / 2 && p.t <= to);
  const models = data.models.filter(p => p.t >= now - HOUR && p.t <= to);
  const alerts = data.alerts.filter(a => a.to > from && a.from < to).slice(0, 5);
  const midnights = []; // Midnights that start each day touching the view.
  for (let d = midnight(from); d < to; d = addDays(d, 1)) midnights.push(d);

  // Stack the lanes from the top down.
  const top = 0, HEAD = 68; // The pinned header: days, hours, then the time on the line.
  let y = alerts.length ? alerts.length * 20 + 8 : 0;
  const lane = h => { const r = { a: y, b: y + h }; y += h + 30; return r; };
  y += 18;
  const wind = lane(narrow ? 170 : 210), strip = y - 24;
  y += 44;
  y += narrow ? 16 : 0; // A phone needs a second line for the names of the water lines.
  const water = lane(narrow ? 175 : 200), temp = lane(90), rain = lane(70), press = lane(80), cloud = { a: y, b: y + 22 };
  const end = y + 24;
  let g = '', head = '';

  const vertical = (x, a, b, color = 'var(--grid)', w = 2) => `<line x1="${x}" x2="${x}" y1="${a}" y2="${b}" stroke="${color}" stroke-width="${w}"/>`;
  for (const d of [addDays(from, -1), ...midnights]) {
    const a = Math.max(sun(d)[1], from), b = Math.min(sun(addDays(d, 1))[0], to);
    if (b > a) g += `<rect x="${X(a)}" width="${X(b) - X(a)}" y="${top}" height="${end - top}" fill="var(--night)"/>`;
  }
  const step = [3, 6, 12].find(h => X(from + h * HOUR) - L >= 38) ?? 12;
  for (const d of midnights) {
    const x = Math.max(X(d), L), next = addDays(d, 1), room = Math.min(X(next), W - R) - x;
    if (d >= from) { g += vertical(x, top, end); head += vertical(x, 0, 40); }
    if (room > 46) head += `<text class="t" x="${x + 6}" y="13">${room > 110 ? fLongDay(d) : fShortDay(d)}</text>`;
    for (let t = d + HOUR; t < next; t += HOUR) if (hourOf(t) && hourOf(t) % step === 0 && t >= from + HOUR / 2 && t <= to - HOUR) head += `<text x="${X(t)}" y="32" text-anchor="middle">${shortHour(t)}</text>`;
  }
  alerts.forEach((a, i) => {
    const x1 = X(Math.max(a.from, from)), x2 = X(Math.min(a.to, to)), row = top + i * 20, w = a.event.length * 6.7 + 8;
    const color = /^(Hurricane|Tropical|Storm)/.test(a.event) ? 5 : /^(High Wind|Gale)/.test(a.event) ? 4 : /^(Small Craft|Wind)/.test(a.event) ? 3 : 2;
    g += `<rect x="${x1}" width="${x2 - x1}" y="${row + 3}" height="14" rx="4" fill="var(--w${color})" opacity="${/Watch$/.test(a.event) ? .6 : 1}"/>`;
    const [x, anchor, ink] = x1 - w > L ? [x1 - 6, 'end', 'var(--ink)'] : x2 + w < W ? [x2 + 6, 'start', 'var(--ink)'] : [x1 + 6, 'start', color === 5 ? '#fff' : '#14181f'];
    g += `<text x="${x}" y="${row + 14}" text-anchor="${anchor}" style="fill:${ink}">${escape(a.event)}</text>`;
  });

  const title = (l, text) => `<text class="t" x="${L}" y="${l.a - 7}">${text}</text>`;
  const key = (l, x, items, anchor = 'start') => (narrow ? '' : `<text x="${x}" y="${l.a - 7}" text-anchor="${anchor}">${items.map(([color, name], i) => `<tspan style="fill:var(${color})"${i ? ' dx="12"' : ''}>▬</tspan> ${name}`).join('')}</text>`);
  const empty = l => { g += `<text x="${(L + W - R) / 2}" y="${(l.a + l.b) / 2 + 4}" text-anchor="middle">Not available right now</text>`; };
  const scale = (l, lo, hi, ticks, label) => {
    const Y = v => l.b - (v - lo) / (hi - lo) * (l.b - l.a);
    for (const v of ticks) g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/><text x="${L - 5}" y="${Y(v) + 4}" text-anchor="end">${label(v)}</text>`;
    return Y;
  };
  const inUnit = (unit, Y) => v => Y(unit.to(v));
  const points = (rows, k, Y) => rows.map(p => `${X(p.t).toFixed(1)} ${Y(p[k]).toFixed(1)}`);
  const line = (rows, k, Y, color, dashed, width = 2, gap = dashed ? 4 * HOUR : 40 * MIN) => runs(rows, k, gap).filter(r => r.length > 1)
    .map(r => `<path d="M${points(r, k, Y).join('L')}" fill="none" stroke="var(${color})" stroke-width="${width}" stroke-linejoin="round"${dashed ? ' stroke-dasharray="5 4"' : ''}/>`).join('');
  const between = (rows, a, b, Y, color, opacity, gap = 4 * HOUR) => runs(rows.filter(p => has(p[a]) && has(p[b])), a, gap).filter(r => r.length > 1)
    .map(r => `<path d="M${[...points(r, a, Y), ...points(r, b, Y).reverse()].join('L')}Z" fill="var(${color})" opacity="${opacity}"/>`).join('');
  const values = (rows, ...keys) => rows.flatMap(p => keys.map(k => p[k]).filter(has));

  // Wind, with the marine warning speeds and the spread between models.
  const span = Math.max(U.wind.axis.span, ...[...values([...past, ...ahead], 'wind', 'gust'), ...values(models, 'gustHigh')].map(U.wind.to)), top1 = Math.ceil(span / 10) * 10;
  g += title(wind, narrow ? 'Wind' : `Wind, ${U.wind.name}`);
  const Yw = inUnit(U.wind, scale(wind, 0, top1, list(0, top1, top1 > 80 ? 20 : 10), v => v));
  for (const [kt, name, color] of [[25, 'Small craft', 3], [34, 'Gale', 4], [48, 'Storm', 5], [64, 'Hurricane', 5]]) if (U.wind.to(kt) < top1) {
    g += `<line x1="${L}" x2="${W - R}" y1="${Yw(kt)}" y2="${Yw(kt)}" stroke="var(--w${color})" stroke-width="1.5"/>` + (narrow ? '' : `<text x="${W - R + 6}" y="${Yw(kt) + 4}">${name} ${U.wind.text(kt)}</text>`);
  }
  g += between(models, 'gustLow', 'gustHigh', Yw, '--gust', .2) + line(past, 'wind', Yw, '--wind') + line(past, 'gust', Yw, '--gust') + line(ahead, 'wind', Yw, '--wind', true) + line(ahead, 'gust', Yw, '--gust', true);
  g += key(wind, W - R, [['--gust', 'Gusts'], ['--wind', 'Average']], 'end');
  const peak = highest(ahead, 'gust');
  if (peak) {
    const right = X(peak.t) - L < 90;
    g += `<circle cx="${X(peak.t)}" cy="${Yw(peak.gust)}" r="4" fill="var(--gust)" stroke="var(--bg)" stroke-width="2"/><text class="t dodge" x="${X(peak.t) + (right ? 9 : -9)}" y="${Yw(peak.gust) - 7}" text-anchor="${right ? 'start' : 'end'}">Gusts ${U.wind.show(peak.gust)}</text>`;
  }
  const block = ([1, 2, 3, 6].find(h => X(from + h * HOUR) - L >= 23) ?? 6) * HOUR;
  for (let a = Math.floor(from / block) * block; a < to; a += block) {
    const rows = a < now ? past.filter(p => p.t > a && p.t <= a + block) : ahead.filter(p => p.t >= a && p.t < a + block);
    const gust = highest(rows, 'gust')?.gust, x1 = Math.max(X(a), L), x2 = Math.min(X(a + block), W - R), x = (x1 + x2) / 2, dir = meanDirection(rows);
    if (!has(gust) || x2 - x1 < 4) continue;
    g += `<rect x="${x1 + .5}" width="${x2 - x1 - 1}" y="${strip}" height="38" fill="${fill(gust)}"/>`;
    if (x2 - x1 <= 16) continue;
    g += `<text x="${x}" y="${strip + 14}" text-anchor="middle" style="fill:${inkOn(gust)};font-weight:650">${U.wind.text(gust)}</text>`;
    // The arrow flies with the wind, as on the dial.
    if (dir !== null) g += `<path transform="translate(${x} ${strip + 27}) rotate(${dir})" d="M0-6V6M-3.5 2.5 0 6 3.5 2.5" fill="none" stroke="${inkOn(gust)}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  // Water level. The shaded part under the line is what the weather adds to the tide.
  const observed = inView(data.observed), coming = data.forecast.filter(p => p.t >= now && p.t <= to), tide = inView(data.tide);
  const tuned = matchTuned(data.tuned, data.forecast).filter(p => p.t >= now && p.t <= to);
  const tideAt = t => { const i = data.tide.findIndex(p => p.t >= t), b = data.tide[i], a = data.tide[i - 1]; return !b ? null : !a || b.t === t ? b.level : a.level + (b.level - a.level) * (t - a.t) / (b.t - a.t); };
  const levels = values([...observed, ...coming, ...tuned, ...tide], 'level');
  let Ywater = null;
  if (levels.length) {
    const lo = Math.min(-3, Math.floor(Math.min(...levels) - 2)), hi = Math.max(17, Math.ceil(Math.max(...levels) + 2));
    const Yl = scale(water, lo, hi, list(0, Math.floor(hi / 5) * 5, 5), v => v);
    Ywater = Yl;
    let above = Infinity;
    FLOOD.forEach(({ ft, name, color }, i) => {
      const y1 = Yl(FLOOD[i + 1]?.ft ?? hi);
      g += `<rect x="${L}" width="${W - R - L}" y="${y1}" height="${Yl(ft) - y1}" fill="${color}" opacity=".13"/><line x1="${L}" x2="${W - R}" y1="${Yl(ft)}" y2="${Yl(ft)}" stroke="${color}" stroke-width="1.5"/>`;
      above = Math.min(Yl(ft) + 4, above - 13);
      if (!narrow) g += `<text x="${W - R + 6}" y="${above}">${name} ${ft}</text>`;
    });
    for (const rows of [observed, coming]) g += between(rows.map(p => ({ ...p, tide: tideAt(p.t) })), 'level', 'tide', Yl, '--wind', .16);
    g += line(tide, 'level', Yl, '--mute', false, 1.25) + `<g opacity=".5">${line(tuned, 'level', Yl, '--tuned', false, 6, 4 * HOUR)}</g>` + line(observed, 'level', Yl, '--wind') + line(coming, 'level', Yl, '--wind', true);
    // Name as many highs and lows as fit. The highest one ahead is always named.
    const room = X(from + 12.4 * HOUR) - L, best = highest(coming, 'level');
    const mark = (p, side) => {
      const ft = `${p.level.toFixed(1)} ft`, time = shortTime(p.t), x = clamp(X(p.t), L + (room >= 130 ? 38 : 22), W - R - (room >= 130 ? 38 : 22)), y = Yl(p.level);
      const text = (dy, strong, words) => `<text x="${x}" y="${y + dy}" text-anchor="middle" class="halo${strong && !p.only ? ' t' : ''}">${words}</text>`;
      g += `<circle cx="${X(p.t)}" cy="${y}" r="2.5" fill="var(--ink)"/>`;
      g += `<g class="dodge">${room >= 130 ? text(side > 0 ? -8 : 17, side > 0, `${ft}, ${time}`) : side > 0 ? text(-20, true, ft) + text(-7, false, time) : text(15, false, ft) + text(28, false, time)}</g>`;
    };
    const parts = { observed: data.observed, forecast: data.forecast.filter(p => p.t >= now), tide: data.tide };
    for (const side of [1, -1]) for (const p of tideTurns(parts, side)) {
      if (p.t >= from && p.t <= to && (room >= 58 || (side > 0 && best && Math.abs(p.t - best.t) <= HOUR))) mark(p, side);
    }
    const names = [['--wind', `Measured, then ${SURGE}`], ['--mute', NORMAL], ...(tuned.length ? [['--tuned', TUNED]] : [])];
    if (!narrow) g += key(water, L + 112, names);
    else if (tuned.length) g += `<text x="${L}" y="${water.a - 7}"><tspan style="fill:var(--tuned)">▬</tspan> ${TUNED}</text>`;
    const last = coming.at(-1)?.t;
    if (last && last < to - DAY && X(last) - L > (tuned.length ? 650 : 440)) g += `<text x="${X(last) + 6}" y="${water.a - 7}">${NORMAL} only after this</text>`;
  } else empty(water);
  g += title({ a: water.a - (narrow ? 16 : 0) }, 'Water level, ft');

  // Air temperature and dew point.
  const temps = values([...past, ...ahead], 'temp', 'dew').map(U.temp.to);
  g += title(temp, `Temperature, ${U.temp.name}`);
  if (temps.length) {
    const each = U.temp.axis.step;
    const lo = Math.floor(Math.min(...temps) / each) * each, hi = Math.max(lo + 2 * each, Math.ceil(Math.max(...temps) / each) * each);
    const Yt = inUnit(U.temp, scale(temp, lo, hi, list(lo, hi, hi - lo > 5 * each ? 2 * each : each).filter(v => v <= hi), v => v + '°'));
    g += between(past, 'temp', 'dew', Yt, '--temp', .1, 40 * MIN) + between(ahead, 'temp', 'dew', Yt, '--temp', .1);
    for (const [k, color] of [['dew', '--dew'], ['temp', '--temp']]) g += line(past, k, Yt, color) + line(ahead, k, Yt, color, true);
    g += key(temp, L + 122, [['--temp', 'Air'], ['--dew', 'Dew point (lines close together: damp air or fog)']]);
  } else empty(temp);

  // Rain, each hour. A day's total shows only when the whole day is in view.
  const bars = [];
  for (let a = Math.floor(from / HOUR) * HOUR; a < to; a += HOUR) {
    const rows = [...past.filter(p => p.t > a && p.t <= a + HOUR), ...(a + HOUR / 2 > now ? ahead.filter(p => p.t === a) : [])].filter(p => has(p.rain));
    if (rows.length) bars.push({ a, rain: rows.reduce((s, p) => s + p.rain, 0) });
  }
  g += title(rain, `Rain, ${U.rain.name} an hour`);
  if (bars.length) {
    const each = U.rain.axis.step, hi = Math.max(1, Math.ceil(U.rain.to(Math.max(...bars.map(b => b.rain))) / each - 1e-9)) * each, Yr = inUnit(U.rain, scale(rain, 0, hi, [0, hi / 2, hi], v => v.toFixed(1)));
    for (const b of bars) if (b.rain >= .005) {
      const x = Math.max(X(b.a), L), w = Math.max(1, Math.min(X(b.a + HOUR), W - R) - x - 2);
      g += `<rect x="${x + 1}" width="${w}" y="${Yr(b.rain)}" height="${rain.b - Yr(b.rain)}" rx="${Math.min(2, w / 3)}" fill="var(--wind)" opacity="${b.a < now ? 1 : .72}"/>`;
    }
    for (const d of midnights) {
      const next = addDays(d, 1), hits = bars.filter(b => b.a >= d && b.a < next), total = hits.reduce((s, b) => s + b.rain, 0), x = X(next), tag = narrow ? Math.min(x, W - 92) : x; // On a phone the units switch is at the right.
      if (d < from || next > to || hits.length < Math.round((next - d) / HOUR) - 1 || total < .05 || x - X(d) < 70) continue;
      g += `<rect x="${tag - 66}" y="${rain.a - 20}" width="62" height="17" rx="8" fill="var(--wind)"/><text x="${tag - 35}" y="${rain.a - 7}" text-anchor="middle" style="fill:light-dark(#fff,#10141c);font-weight:650">${U.rain.show(total)}</text>`;
    }
  } else empty(rain);

  // Station pressure, then the middle and spread of the models.
  const pressures = [...values(pressure, 'pressure'), ...values(models, 'low', 'high')].map(U.pressure.to);
  g += title(press, `Pressure, ${U.pressure.name}`);
  if (pressures.length) {
    const each = U.pressure.axis.step, lo = Math.floor(Math.min(...pressures) / each) * each, hi = Math.max(lo + each, Math.ceil(Math.max(...pressures) / each) * each);
    const Yp = inUnit(U.pressure, scale(press, lo, hi, list(lo, hi, each), v => v.toFixed(each < 1 ? 1 : 0)));
    g += between(models, 'low', 'high', Yp, '--wind', .2) + line(pressure, 'pressure', Yp, '--wind') + line(models, 'pressure', Yp, '--wind', true);
    if (!narrow && models.length && to - models.at(-1).t > DAY) g += `<text x="${X(models.at(-1).t) + 8}" y="${(press.a + press.b) / 2 + 4}">Model data ends here</text>`;
  } else empty(press);

  g += title(cloud, 'Cloud cover');
  for (const p of ahead) {
    const x1 = Math.max(X(p.t), X(now)), x2 = Math.min(X(p.t + HOUR), W - R);
    if (has(p.sky) && x2 > x1) g += `<rect x="${x1}" width="${x2 - x1 + .5}" y="${cloud.a}" height="22" fill="#6b7688" opacity="${p.sky / 100 * .85}"/>`;
  }
  if (!narrow) g += `<text x="${X(now) - 7}" y="${cloud.a + 15}" text-anchor="end">Not measured by the station</text>`;

  const xn = X(now);
  g += vertical(xn, top, end, 'var(--ink)', 1.5);
  if (!narrow || xn - L >= 52) g += `<text x="${xn + 5}" y="${wind.a - 7}" class="t">Forecast</text>`;
  if (!narrow && xn - L >= 170) g += `<text x="${xn - 5}" y="${wind.a - 7}" text-anchor="end" class="t">Measured</text>`;
  show(els.body, W, top, end - top, g + '<g class="hov"></g>');
  show(els.head, W, 0, HEAD, head + vertical(xn, 36, HEAD, 'var(--ink)', 1.5) + '<g class="hov"></g>');

  for (const [kind, l] of Object.entries({ wind, temp, rain, pressure: press })) els.units[kind].style.top = `${l.a - 26}px`;

  const no = '–', say = (v, f) => (has(v) ? f(v) : no);
  // Marks ride on the wind and water lines where the reading crosses them. Labels in their way step aside.
  const labels = [...els.body.querySelectorAll('.dodge')].map(el => ({ el, box: el.getBBox() }));
  const TALL = 22, APART = TALL + 2;
  const marks = (l, x, items) => {
    const top = l.a + TALL / 2, low = l.b - TALL / 2, found = items.filter(m => m && has(m.y)).sort((a, b) => a.y - b.y).map(m => ({ ...m, y: clamp(m.y, top, low) }));
    // Where lines nearly touch, their marks part just enough to stay readable, around the middle of the group.
    const groups = [];
    for (const m of found) {
      let g = { y: m.y, n: 1 };
      for (let q = groups.at(-1); q && g.y - q.y < (g.n + q.n) / 2 * APART; q = groups.at(-1)) { groups.pop(); g = { y: (g.y * g.n + q.y * q.n) / (g.n + q.n), n: g.n + q.n }; }
      groups.push(g);
    }
    const spread = groups.flatMap(g => Array.from({ length: g.n }, (_, i) => g.y + (i - (g.n - 1) / 2) * APART));
    for (let i = 0; i < spread.length; i++) spread[i] = Math.max(spread[i], i ? spread[i - 1] + APART : top);
    for (let i = spread.length - 1; i >= 0; i--) spread[i] = Math.min(spread[i], i < spread.length - 1 ? spread[i + 1] - APART : low);
    found.forEach((m, i) => { m.y = spread[i]; });
    return found.map(m => { const w = m.text.length * 7.2 + (has(m.dir) ? 36 : 18); const at = clamp(x, L + w / 2, W - R - w / 2);
      // The name sits beside the number, on the side with room. from and to are the ends of both together.
      const longest = Math.max(...found.map(q => (q.name?.length ?? 0) * 7 + 8));
      const side = m.name && at + 35 + longest > W - (narrow ? 0 : R) ? -1 : 1, name = m.name ? m.name.length * 7 + 8 : 0;
      return { ...m, w, x: at, side, from: at - w / 2 - (side < 0 ? name : 0), to: at + w / 2 + (side > 0 ? name : 0) }; });
  };
  const drawMark = m => `<g class="mark" transform="translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})"><rect x="${-m.w / 2}" y="${-TALL / 2}" width="${m.w}" height="${TALL}" rx="${TALL / 2}" fill="var(--bg)" stroke="var(${m.color})" stroke-width="2"/>` +
    (has(m.dir) ? `<path transform="translate(${15 - m.w / 2} 0) rotate(${m.dir})" d="M0-6.5V6.5M-4 2.5 0 6.5 4 2.5" fill="none" stroke="var(${m.color})" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : '') +
    `<text class="t" x="${has(m.dir) ? 9 : 0}" y="4.5" text-anchor="middle">${m.text}</text>` + (m.name ? `<text class="halo name" x="${m.side * (m.w / 2 + 6)}" y="4" text-anchor="${m.side > 0 ? 'start' : 'end'}">${m.name}</text>` : '') + '</g>';
  let current;
  const read = t => {
    current = clamp(t, from, to);
    const later = current > now, p = later ? nearest(ahead, current, HOUR) : nearest(past, current, 40 * MIN);
    const when = p?.t ?? current, x = X(clamp(when, from, to));
    const model = later ? nearest(models, when, 1.6 * HOUR) : null, bar = bars.find(b => (later ? when >= b.a && when < b.a + HOUR : when > b.a && when <= b.a + HOUR));
    const surge = nearest(later ? coming : observed, when, HOUR), level = surge?.level ?? tideAt(when);
    const town = later ? nearest(tuned, when, HOUR / 2) : null;
    const inches = later ? model?.pressure : nearest(pressure, when, 40 * MIN)?.pressure;
    // The time rides on the line, in the pinned header, so it stays in view and never covers a warning.
    const kind = later ? 'Forecast' : 'Measured', time = (narrow ? fBrief : fFull)(when), clock = els.head.querySelector('.hov');
    clock.innerHTML = `<path d="M${x - 5} 44h10l-5-6z" fill="var(--ink)"/>${vertical(x, 62, HEAD, 'var(--ink)', 1.5)}<rect y="43" height="21" rx="6" fill="var(--ink)"/><text y="58" text-anchor="middle" style="fill:var(--bg);font-size:13px;font-weight:660"><tspan style="font-weight:450">${kind}</tspan> ${time}</text>`;
    const words = clock.querySelector('text'), box = clock.querySelector('rect'), wide = words.getComputedTextLength() + 18, mid = clamp(x, wide / 2, W - wide / 2);
    words.setAttribute('x', mid); box.setAttribute('x', mid - wide / 2); box.setAttribute('width', wide);
    const feet = v => `${v.toFixed(1)} ft`, predicted = tideAt(when), shown = [
      ...marks(wind, x, [has(p?.gust) && { y: Yw(p.gust), text: U.wind.text(p.gust), dir: p.dir, color: '--gust' }, has(p?.wind) && { y: Yw(p.wind), text: U.wind.text(p.wind), dir: p.dir, color: '--wind' }]),
      ...(Ywater ? marks(water, x, [surge && { y: Ywater(surge.level), text: feet(surge.level), color: '--wind', name: later ? SURGE : 'Measured' }, town && { y: Ywater(town.level), text: feet(town.level), color: '--tuned', name: narrow ? 'Tuned (beta)' : TUNED }, has(predicted) && { y: Ywater(predicted), text: feet(predicted), color: '--mute', name: NORMAL }]) : []),
    ];
    els.body.querySelector('.hov').innerHTML = `<line x1="${x}" x2="${x}" y1="${top}" y2="${end}" stroke="var(--mute)" stroke-dasharray="2 3"/>` + shown.map(drawMark).join('');
    for (const { el, box } of labels) el.style.opacity = shown.some(m => m.from < box.x + box.width + 2 && m.to > box.x - 2 && Math.abs(m.y - box.y - box.height / 2) < (TALL + box.height) / 2) ? 0 : 1;
    els.read.innerHTML = `<p class="unseen">${kind}, ${fFull(when)}</p>` + cells([
      ['Gusts', say(p?.gust, v => U.wind.show(v))],
      ['Average', say(p?.wind, v => (narrow ? U.wind.text(v) : U.wind.show(v)) + ' ' + (compass(p.dir) ?? ''))],
      [surge || !has(level) ? (town && W >= 1000 ? `Water (tuned ${town.level.toFixed(1)})` : 'Water') : narrow ? 'Normal' : NORMAL, say(level, v => v.toFixed(1) + ' ft')],
      ['Air', say(p?.temp, v => U.temp.show(v))],
      ['Rain, 1 hour', say(bar?.rain, v => U.rain.show(v))],
      ['Pressure', say(inches, v => U.pressure.text(v))],
      ['Model gusts', has(model?.gustLow) ? `${U.wind.text(model.gustLow)} to ${U.wind.text(model.gustHigh)}` : no],
    ]);
    return current;
  };
  read(at ?? peak?.t ?? now);
  return { read, step: n => read(current + n * HOUR), at: x => from + (x - L) / (W - L - R) * (to - from) };
}

/** Strongest gust in each hour. A record covers the time before it, so midnight's belongs to the day that ended. */
export function gustHours(outdoor) {
  const found = new Map();
  for (const p of outdoor) {
    if (!has(p.gust)) continue;
    const key = `${midnight(p.t - 1)} ${hourOf(p.t - 1)}`;
    if (!(found.get(key)?.gust >= p.gust)) found.set(key, p);
  }
  return found;
}

/** The last 30 days, one row a day and one square an hour. cell is [row, hour]. */
export function drawCalendar(els, { now, outdoor, units: { wind } }, cell = null) {
  const W = els.plot.clientWidth;
  if (!W) return null;
  const narrow = W < 620, L = narrow ? 64 : 96, R = narrow ? 44 : 150, w = (W - L - R) / 24, h = narrow ? 17 : 19;
  const found = gustHours(outdoor), days = Array.from({ length: 30 }, (_, i) => addDays(now, -i)), rises = [], sets = [];
  let head = '', g = '';
  for (let i = 0; i < 24; i += narrow ? 6 : 3) head += `<text x="${L + i * w}" y="12">${i % 12 || 12}${i < 12 ? 'a' : 'p'}</text>`;
  head += `<text x="${W}" y="12" text-anchor="end">${narrow ? 'Peak' : 'Peak gust and time'}</text>`;
  days.forEach((d, r) => {
    const y = 2 + r * h, name = fDate(d);
    g += `<text x="${L - 8}" y="${y + h - 5}" text-anchor="end"${/^S/.test(name) ? ' style="fill:var(--ink)"' : ''}>${r ? (narrow ? name.replace(/^\w+, /, '') : name) : 'Today'}</text>`;
    const row = Array.from({ length: 24 }, (_, i) => found.get(`${d} ${i}`));
    row.forEach((p, i) => { g += `<rect x="${L + i * w + .75}" y="${y + .75}" width="${w - 1.5}" height="${h - 1.5}" rx="2" ${p ? `fill="${fill(p.gust)}"` : 'fill="none" stroke="var(--grid)"'}/>`; });
    const peak = highest(row.filter(Boolean), 'gust');
    if (peak) g += `<text x="${W}" y="${y + h - 5}" text-anchor="end"><tspan style="fill:var(--ink);font-weight:650">${narrow ? wind.text(peak.gust) : wind.show(peak.gust)}</tspan>${narrow ? '' : ` ${compass(peak.gustDir ?? peak.dir) ?? ''} ${fHour(peak.t - 1)}`}</text>`;
    sun(d).forEach((t, i) => { const x = (L + (hourOf(t) + fMinute(t) / 60) * w).toFixed(1); [rises, sets][i].push(`${x} ${y}`, `${x} ${y + h}`); });
  });
  for (const s of [rises, sets]) g += `<path d="M${s.join('L')}" fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 3" opacity=".7"/>`;
  show(els.body, W, 0, 6 + days.length * h, g + '<g class="hov"></g>');
  show(els.head, W, 0, 18, head);

  let current;
  const read = (r, i) => {
    current = [clamp(r, 0, days.length - 1), clamp(i, 0, 23)];
    const [row, hour] = current, p = found.get(`${days[row]} ${hour}`);
    els.body.querySelector('.hov').innerHTML = `<rect x="${L + hour * w}" y="${2 + row * h}" width="${w}" height="${h}" fill="none" stroke="var(--ink)" stroke-width="2" rx="2"/>`;
    els.read.innerHTML = cells([
      [fDate(days[row]), `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`],
      ['Gusts to', p ? wind.show(p.gust) : 'No reading'],
      ['From', compass(p?.gustDir ?? p?.dir ?? null) ?? '–'],
      ['Average', has(p?.wind) ? wind.show(p.wind) : '–'],
    ]);
    return current;
  };
  read(...(cell ?? [0, hourOf(now)]));
  return { read, step: (r, i) => read(current[0] + r, current[1] + i), at: (x, y) => [Math.floor((y - 2) / h), Math.floor((x - L) / w)] };
}
