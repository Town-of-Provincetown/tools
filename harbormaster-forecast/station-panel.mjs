// The real-time station clock never follows a simulated storm or extra-water slider.
import {startWaterChart} from './station-chart.mjs';
import {stationUrls, stationReadings} from './stations.mjs';
import {convertWaterLevel, EXPOSURE_NOTICE, DEM_UNCERTAINTY_NOTICE} from './maps/flood.mjs';

const stamp = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York',
  month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short'});
const clock = iso => stamp.format(Date.parse(iso));
const rows = [
  ['obs-usgs','water.observed-usgs-macmillan','USGS MacMillan'],
  ['obs-pvhm3','water.observed','NOAA PVHM3'],
  ['obs-kpvc','wind.observed','NWS KPVC'],
  ['obs-tide','water.astronomical','NOAA 8446121 predicted tide'],
  ['obs-forecast','water.forecast','PVHM3 forecast'],
];

export function stationPanel(feeds, now, threshold, location) {
  const lines = {};
  let count = 0;
  for (const [id, key, source] of rows) {
    const series = feeds[key];
    const basis = series.datum ? ' ' + series.datum + ' (' + series.epoch + ')' : '';
    const reference = series.reference_at ? ' · ' +
      ({forecast:'issued ', astronomical:'retrieved ', observation:''}[series.kind]) + clock(series.reference_at) : '';
    const status = series.status === 'fresh' && Date.parse(series.expires_at) <= now ? 'stale' : series.status;
    if (status !== 'fresh') {
      const reason = {stale:'expired', clock_skew:'clock mismatch', missing:'missing or invalid report'}[status];
      lines[id] = source + ' · Unavailable · ' + reason + reference;
      continue;
    }
    const sample = series.kind === 'observation' ? series.points.at(-1)
      : series.points.find(p => Date.parse(p.valid_at) >= now);
    // A provider may omit a whole step rather than returning a sentinel.
    const cadence = series.kind === 'astronomical' ? 6 : 60;
    if (!Number.isFinite(sample?.value) || (series.kind !== 'observation' &&
        Date.parse(sample.valid_at) - now > cadence * 60000)) {
      lines[id] = source + ' · Unavailable · gap in coverage' + reference;
      continue;
    }
    count++;
    if (key === 'wind.observed') {
      const knots = v => (v / 1.852).toFixed(1) + ' kt';
      lines[id] = source + ' · ' + knots(sample.value) +
        (sample.gust == null ? '' : ' gusting ' + knots(sample.gust)) + ' · verified' + reference;
      continue;
    }
    const quality = sample.quality?.approval ? ' · ' + sample.quality.approval +
      (sample.quality.qualifier ? ' (' + sample.quality.qualifier + ')' : '') : ' · no quality flag';
    const station = id === 'obs-usgs' ? ' · ' + series.station : '';
    lines[id] = source + station + ' · ' + sample.value.toFixed(2) + ' ' + series.units + basis +
      (series.kind === 'observation' ? '' : ' at ' + clock(sample.valid_at)) + quality + reference;
    if (key !== 'water.forecast') continue;
    // Compare only the next verified NOAA forecast step to the selected grid cell.
    if (!location) {
      lines['obs-impact'] = 'Select a local address or grid point for a reach comparison';
      continue;
    }
    if (!Number.isFinite(threshold)) {
      lines['obs-impact'] = 'Outside local grid coverage';
      continue;
    }
    if (series.datum !== 'MLLW' || series.epoch !== '1983-2001' || series.units !== 'ft') {
      lines['obs-impact'] = 'Comparison unavailable · check vertical reference';
      continue;
    }
    try {
      const level = convertWaterLevel(sample.value, series.datum, 'MLLW', {
        epoch:series.epoch, units:series.units, lon:location.lon, lat:location.lat,
      }).value_ft;
      const gap = level - threshold;
      lines['obs-impact'] = 'Next forecast step · ' + Math.abs(gap).toFixed(2) + ' ft ' +
        (gap >= 0 ? 'above' : 'below') + ' selected reach threshold · ' +
        EXPOSURE_NOTICE + ' · ' + DEM_UNCERTAINTY_NOTICE;
    } catch {
      lines['obs-impact'] = 'Outside verified datum coverage';
    }
  }
  lines['obs-impact'] ??= 'No forecast comparison available';
  lines['obs-mode-pill'] = count + ' of ' + rows.length + ' available';
  return lines;
}

export function startStationPanel(el) {
  const draw = startWaterChart(el);
  const data = {};
  let feeds, threshold, location;
  function render() {
    if (!feeds) return;
    const lines = stationPanel(feeds, Date.now(), threshold, location);
    for (const [id, line] of Object.entries(lines)) {
      const node = el(id);
      if (node.textContent !== line) node.textContent = line;
    }
  }
  function refresh() {
    render();
    draw(feeds);
  }
  let tideFetched;
  async function poll(key, delay) {
    const start = Date.now();
    let next = delay;
    try {
      const response = await fetch(stationUrls(start)[key], {
        credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(12000),
      });
      if (response.status === 429) next = Math.max(2 * delay, Number(response.headers.get('Retry-After')) * 1000 || 0);
      data[key] = response.ok ? await response.json() : null;
      if (key === 'coops') tideFetched = start;
    } catch {
      data[key] = null;
    }
    feeds = stationReadings(data, tideFetched);
    refresh();
    setTimeout(() => poll(key, delay), next);
  }
  for (const [key, minutes] of Object.entries({usgs:10, pvhm3:10, coops:60, kpvc:5})) {
    void poll(key, minutes * 60000);
  }
  setInterval(refresh, 15000);
  document.addEventListener('visibilitychange', refresh);
  return (value, point) => {
    if (Object.is(value, threshold) && point?.lon === location?.lon && point?.lat === location?.lat) return;
    threshold = value;
    location = point;
    render();
  };
}
