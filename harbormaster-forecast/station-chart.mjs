// Public water levels use their own clock and MLLW scale, independent of the storm.
const hour = 3600000;
const eastern = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York',
  month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const sources = [
  ['water.observed', 'PVHM3 observed', '#00695c', '', 6],
  ['water.astronomical', '8446121 predicted', '#46597a', '3 3', 6],
  ['water.forecast', 'PVHM3 forecast', '#ab4908', '8 3', 60],
];

export function waterTimeline(feeds, now) {
  const current = Math.floor(now / hour) * hour;
  const start = current - 6 * hour;
  const end = start + 24 * hour;
  const curves = sources.map(([key,label,color,dash,minutes]) => {
    const feed = feeds[key];
    const paths = [];
    const samples = new Map();
    let gap = '';
    if (feed.units !== 'ft' || feed.datum !== 'MLLW' || feed.epoch !== '1983-2001') gap = 'reference mismatch';
    else if (feed.status === 'stale' || Date.parse(feed.expires_at) <= now) gap = 'expired';
    else if (feed.status !== 'fresh' || !(Date.parse(feed.expires_at) > now)) gap = 'unavailable';
    else {
      let last;
      for (const point of feed.points) {
        const time = Date.parse(point.valid_at);
        if (!(time >= start && time <= end) || (feed.kind === 'observation' && time > now)) continue;
        if (!Number.isFinite(point.value)) { last = undefined; continue; }
        // Never bridge a missing native time step or reuse an adjacent value.
        if (last == null || time - last > minutes * 60000) paths.push([]);
        paths.at(-1).push([time,point.value]);
        samples.set(time,point.value);
        last = time;
      }
    }
    return {label,color,dash,paths,samples,gap};
  });
  return {start,end,current,curves};
}

function svg(tag, attrs, text) {
  const element = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [k,v] of Object.entries(attrs)) element.setAttribute(k,v);
  if (text != null) element.textContent = text;
  return element;
}

export function startWaterChart(el) {
  const details = el('water-details');
  const plot = el('station-chart');
  const slider = el('station-hour');
  const values = el('station-values');
  let feeds, timeline, selected, marker;
  const x = t => 24 + (t - timeline.start) / hour * 11;

  function inspect() {
    if (!timeline) return;
    const time = timeline.start + Number(slider.value) * hour;
    const title = eastern.format(time);
    el('station-time').textContent = title;
    slider.setAttribute('aria-valuetext', title);
    marker.setAttribute('x', x(time) - 1);
    const lines = timeline.curves.map(c => {
      const line = document.createElement('div');
      const value = c.samples.get(time);
      line.style.color = c.color;
      const swatch = svg('svg',{width:24,height:10,'aria-hidden':true});
      swatch.append(svg('path',{d:'M0 5 H21',stroke:c.color,'stroke-width':2,'stroke-dasharray':c.dash}));
      line.append(swatch,c.label + ' · ' + (value == null ? c.gap || 'no sample' : value.toFixed(2) + ' ft'));
      return line;
    });
    values.replaceChildren(...lines);
  }

  function draw() {
    if (!feeds || !details.open) return;
    timeline = waterTimeline(feeds, Date.now());
    slider.disabled = false;
    const {curves,start,end,current} = timeline;
    if (selected < start || selected > end) selected = undefined;
    slider.value = ((selected ?? current) - start) / hour;
    const levels = curves.flatMap(c => [...c.samples.values()]);
    const lo = Math.floor(Math.min(0,...levels));
    const hi = Math.ceil(Math.max(1,...levels));
    const y = v => 99 - 88 * (v - lo) / (hi - lo);
    const shapes = [];
    const ticks = [lo,hi];
    if (lo < 0 && Math.min(y(lo)-y(0),y(0)-y(hi)) >= 13) ticks.push(0);
    for (const level of ticks) {
      shapes.push(svg('text',{x:20,y:y(level)+3,'text-anchor':'end'}, level),
        svg('path',{d:'M24 ' + y(level) + ' H288',stroke:'#b7c9d3'}));
    }
    for (const n of [-6,0,6,12,18]) {
      shapes.push(svg('text',{x:x(current+n*hour),y:116,'text-anchor':'middle'},
        n === 0 ? '0h' : (n > 0 ? '+' : '') + n + 'h'));
    }
    for (const c of curves) {
      for (const path of c.paths) {
        if (path.length === 1) {
          shapes.push(svg('circle',{cx:x(path[0][0]),cy:y(path[0][1]),r:2,fill:c.color}));
        } else {
          shapes.push(svg('polyline',{points:path.map(([t,v]) => [x(t),y(v)].join(',')).join(' '),
            stroke:c.color,'stroke-width':2,'stroke-dasharray':c.dash,fill:'none'}));
        }
      }
    }
    marker = svg('rect',{y:5,height:99,width:2,fill:'#15384d'});
    shapes.push(marker);
    if (!levels.length) shapes.push(svg('text',{x:156,y:58,'text-anchor':'middle'},'No current NOAA water data'));
    plot.replaceChildren(...shapes);
    inspect();
  }

  slider.addEventListener('input', () => {
    if (!timeline) return;
    selected = timeline.start + Number(slider.value) * hour;
    inspect();
  });
  el('station-current').addEventListener('click', () => { selected = undefined; draw(); });
  details.addEventListener('toggle',draw);
  return currentFeeds => { feeds = currentFeeds; draw(); };
}
