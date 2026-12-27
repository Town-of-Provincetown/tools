// The time slider above the Timeline, as on Water Level: drag the box to move it, drag an
// edge to change its length, or press anywhere else to jump there.
import { MIN, HOUR, DAY, midnight, addDays } from './weather.mjs';

const BACK = 30, AHEAD = 7, SHORTEST = 6 * HOUR, PAD = 10, TOP = 4, FLOOR = 40;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

/** Everything the slider covers: 30 days of readings, then the 7 days the forecasts reach. */
export const limits = now => ({ a: addDays(now, -BACK), b: now + AHEAD * DAY });

/** Keep a window inside the limits, and at least six hours long. */
export function fit(a, b, max) {
  const length = clamp(b - a, SHORTEST, max.b - max.a), from = clamp(a, max.a, max.b - length);
  return { a: from, b: from + length };
}

// Each zoom starts from now. The number is how far ahead it reaches. The longer two add more of the past.
export const ZOOMS = Object.freeze([['1d', 1, 1], ['2d', 2, 1], ['7d', 7, 1], ['14d', 7, 7], ['All', AHEAD, BACK]]);
export function zoomed(name, now, narrow = false) {
  const [, ahead, back] = ZOOMS.find(z => z[0] === name);
  // A phone shows half a day of the past with the short zooms, so the forecast stays readable.
  return fit(name === 'All' ? -Infinity : now - (narrow && ahead <= 2 ? .5 : back) * DAY, name === 'All' ? Infinity : now + ahead * DAY, limits(now));
}

/** What a drag does to the window. grab is 'move', 'start' or 'end', and dt is how far it went. */
export function dragged(grab, from, dt, max) {
  if (grab === 'start') return { a: clamp(from.a + dt, max.a, from.b - SHORTEST), b: from.b };
  if (grab === 'end') return { a: from.a, b: clamp(from.b + dt, from.a + SHORTEST, max.b) };
  return fit(from.a + dt, from.b + dt, max);
}

/** The strongest gust in each stretch of the slider, measured first and then forecast. */
export function gustBins(outdoor, grid, now, size) {
  const bins = new Map(), put = (t, gust) => { if (Number.isFinite(gust) && gust !== null) { const a = Math.floor(t / size) * size; bins.set(a, Math.max(bins.get(a) ?? 0, gust)); } };
  for (const p of outdoor) put(p.t - 1, p.gust);
  for (const p of grid) if (p.t >= now - HOUR / 2) put(p.t, p.gust);
  return [...bins].map(([t, gust]) => ({ t, gust })).sort((a, b) => a.t - b.t);
}

/**
 * el holds the slider. color(gust) gives a bar's color. dates(t) and words(win) name a day and a window.
 * onMove(win) runs on every change made here.
 */
export function makeRange(el, { color, dates, words, onMove }) {
  el.innerHTML = '<svg aria-hidden="true"><g class="bars"></g><g class="box"></g></svg>';
  const svg = el.firstChild, bars = svg.querySelector('.bars'), box = svg.querySelector('.box');
  let win = null, max = null, W = 0, drag = null;
  const X = t => PAD + (t - max.a) / (max.b - max.a) * (W - 2 * PAD), span = px => px / (W - 2 * PAD) * (max.b - max.a);
  const place = () => {
    const a = X(win.a), b = X(win.b), h = FLOOR - TOP;
    box.innerHTML = `<rect x="${PAD}" y="${TOP}" width="${Math.max(0, a - PAD)}" height="${h}" fill="var(--bg)" opacity=".6"/><rect x="${b}" y="${TOP}" width="${Math.max(0, W - PAD - b)}" height="${h}" fill="var(--bg)" opacity=".6"/>` +
      `<rect x="${a}" y="${TOP}" width="${Math.max(1, b - a)}" height="${h}" fill="var(--wind)" fill-opacity=".1" stroke="var(--wind)" stroke-width="1.5"/>` +
      [a, b].map(x => `<rect x="${x - 5}" y="${TOP + 6}" width="10" height="${h - 12}" rx="3" fill="var(--bg)" stroke="var(--wind)" stroke-width="1.5"/><path d="M${x - 1.5} ${TOP + 12}V${FLOOR - 12}M${x + 1.5} ${TOP + 12}V${FLOOR - 12}" stroke="var(--wind)"/>`).join('');
    el.setAttribute('aria-valuemin', 0);
    el.setAttribute('aria-valuemax', 100);
    el.setAttribute('aria-valuenow', Math.round((win.a - max.a) / Math.max(1, max.b - max.a - (win.b - win.a)) * 100));
    el.setAttribute('aria-valuetext', words(win));
  };
  const move = next => { win = next; place(); onMove(win); };
  const at = e => e.clientX - el.getBoundingClientRect().left;
  const part = x => {
    // Inside a narrow box the edges give way, so its middle still moves it.
    const a = X(win.a), b = X(win.b), inside = Math.min(14, (b - a) / 4);
    return x < a - 14 || x > b + 14 ? null : x <= a + inside ? 'start' : x >= b - inside ? 'end' : 'move';
  };
  el.addEventListener('pointerdown', e => {
    if (!win || e.button) return;
    const x = at(e);
    let grab = part(x);
    if (!grab) { const t = max.a + span(x - PAD), half = (win.b - win.a) / 2; move(fit(t - half, t + half, max)); grab = 'move'; }
    drag = { grab, x, win };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', e => {
    if (!win) return;
    const x = at(e);
    if (drag) move(dragged(drag.grab, drag.win, span(x - drag.x), max));
    else el.style.cursor = { start: 'ew-resize', end: 'ew-resize', move: 'grab' }[part(x)] ?? 'pointer';
  });
  for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, () => { drag = null; });
  el.addEventListener('keydown', e => {
    const n = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -4, PageUp: 4 }[e.key];
    if (!win || (!n && e.key !== 'Home' && e.key !== 'End')) return;
    e.preventDefault();
    const by = n ? n * (win.b - win.a) / 4 : e.key === 'Home' ? -Infinity : Infinity;
    move(Number.isFinite(by) ? dragged('move', win, by, max) : by < 0 ? fit(max.a, max.a + win.b - win.a, max) : fit(max.b - win.b + win.a, max.b, max));
  });
  return {
    get dragging() { return Boolean(drag); },
    draw({ now, outdoor, grid }, next) {
      win = next; max = limits(now); W = el.clientWidth;
      if (!W) return;
      const size = ([1, 2, 3, 6].find(h => span(1.4) <= h * HOUR) ?? 12) * HOUR, bins = gustBins(outdoor, grid, now, size), top = Math.max(40, ...bins.map(b => b.gust));
      let g = `<rect x="${PAD}" y="${TOP}" width="${W - 2 * PAD}" height="${FLOOR - TOP}" fill="var(--night)"/>`;
      for (const b of bins) {
        const x = clamp(X(b.t), PAD, W - PAD), w = clamp(X(b.t + size), PAD, W - PAD) - x, h = b.gust / top * (FLOOR - TOP);
        if (w > 0) g += `<rect x="${x.toFixed(1)}" y="${(FLOOR - h).toFixed(1)}" width="${w.toFixed(2)}" height="${h.toFixed(1)}" fill="${color(b.gust)}"/>`;
      }
      const every = Math.max(1, Math.ceil(58 / (X(max.a + DAY) - X(max.a))));
      let n = 0;
      for (let d = midnight(max.a + MIN); d < max.b; d = addDays(d, 1), n++) {
        const x = X(d);
        if (n % every === 0 && x > PAD + 16 && x < W - PAD - 16) g += `<line x1="${x}" x2="${x}" y1="${FLOOR}" y2="${FLOOR + 4}" stroke="var(--mute)"/><text x="${x}" y="${FLOOR + 16}" text-anchor="middle">${dates(d)}</text>`;
      }
      g += `<line x1="${X(now)}" x2="${X(now)}" y1="${TOP - 4}" y2="${FLOOR}" stroke="var(--ink)" stroke-width="1.5"/>`;
      bars.innerHTML = g;
      place();
    },
  };
}
