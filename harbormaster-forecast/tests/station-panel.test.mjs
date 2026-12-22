import test from 'node:test';
import assert from 'node:assert/strict';
import {stationPanel} from '../station-panel.mjs';
import {stationReadings} from '../stations.mjs';

const at = '2026-12-21T12:00:00Z';
const now = Date.parse(at);
const pier = {lat:42.053, lon:-70.183};
const stage = (primary, validTime = at) => ({primaryName:'Tide Height', primaryUnits:'ft',
  data:[{validTime, primary, secondary:-999}]});
const forecast = { ...stage(11, '2026-12-21T12:30:00Z'), issuedTime:at };
const usgs = {features:[{properties:{monitoring_location_id:'USGS-420259070105600',
  time_series_id:'5a8911f1ef0b473dbbb3e5f0ea5618b5', parameter_code:'00065',
  statistic_id:'00011', time:at, unit_of_measure:'ft', approval_status:'Provisional',
  qualifier:'e', value:'-2.11'}}]};
const read = data => stationReadings(data, now, now);

test('USGS observation stays separate when NOAA expires or sends sentinels', () => {
  const data = read({usgs, pvhm3:{observed:stage(-999),
    forecast:{...forecast, issuedTime:'2026-12-21T06:00:00Z'}}});
  const lines = stationPanel(data, now, 10, pier);
  assert.match(lines['obs-usgs'], /USGS-420259070105600/);
  assert.match(lines['obs-usgs'], /-2.11 ft NAVD88 .*Provisional \(e\).*EST/);
  assert.match(lines['obs-pvhm3'], /Unavailable/);
  assert.match(lines['obs-forecast'], /expired/);
  assert.match(lines['obs-impact'], /No forecast comparison/);
  assert.equal(lines['obs-mode-pill'], '1 of 5 available');
  assert.match(stationPanel(data, now + 1200000, 10, pier)['obs-usgs'], /expired/);
});

test('only local MLLW guidance can be compared to the selected threshold', () => {
  const data = read({pvhm3:{forecast},coops:{predictions:[{t:'2026-12-21 12:06',v:'9.2'}]}});
  const impact = (location=pier, level=10) => stationPanel(data, now, level, location)['obs-impact'];
  assert.match(impact(), /1.00 ft above.*Potential exposure.*uncertainty/);
  assert.match(impact(pier, 12), /1.00 ft below/);
  assert.match(impact(pier, NaN), /Outside local grid/);
  assert.match(impact({lat:43,lon:-71}), /Outside verified datum/);
  assert.match(stationPanel(data, now, 10, pier)['obs-tide'], /predicted tide.*9.20 ft MLLW/);
  assert.match(stationPanel(data, now+31*60000,10,pier)['obs-forecast'], /gap/);
  data['water.forecast'].datum = 'NAVD88';
  assert.match(impact(), /check vertical reference/);
});

test('gaps at the next forecast step do not fall through to a later high tide', () => {
  const data = read({pvhm3:{forecast:{...forecast, data:[
    {validTime:at, primary:-999}, ...forecast.data]}}});
  assert.match(stationPanel(data, now, 10, pier)['obs-impact'], /No forecast comparison/);
});

test('station chart uses exact times, independent expiry and no simulated data', async () => {
  const {waterTimeline} = await import('../station-chart.mjs');
  const data = read({usgs, pvhm3:{observed:stage(4),forecast:{...forecast,data:[
    {validTime:at,primary:5},
    {validTime:'2026-12-21T13:00:00Z',primary:6},
    {validTime:'2026-12-21T14:00:00Z',primary:-999},
    {validTime:'2026-12-21T15:00:00Z',primary:8},
    {validTime:'2026-12-21T17:00:00Z',primary:9}
  ]}}, coops:{predictions:[{t:'2026-12-21 12:00',v:'4.25'}]}});
  const chart = waterTimeline(data,now);
  assert.equal(chart.end-chart.start,86400000);
  assert.deepEqual(chart.curves.map(c=>c.samples.get(now)), [4,4.25,5]);
  assert.deepEqual(chart.curves[2].paths.map(p=>p.length),[2,1,1]);
  assert.equal(chart.curves[2].samples.get(now+2*3600000),undefined);
  assert.equal(waterTimeline(data,now+1200000).curves[0].gap,'expired');
  assert.equal(waterTimeline(data,now+21600000).curves[2].samples.size,0);
  data['water.forecast'].datum='NAVD88';
  assert.equal(waterTimeline(data,now).curves[2].gap,'reference mismatch');
  assert.ok(waterTimeline(read({usgs}),now).curves.every(c=>c.samples.size===0));
});

test('omitted time steps leave the comparison empty until coverage resumes', () => {
  const data = read({pvhm3:{forecast:{...forecast, data:[
    {validTime:'2026-12-21T14:00:00Z',primary:12}
  ]}}, coops:{predictions:[{t:'2026-12-21 12:12',v:'8.4'}]}});
  const lines = stationPanel(data,now,10,pier);
  assert.match(lines['obs-tide'], /gap in coverage/);
  assert.match(lines['obs-forecast'], /gap in coverage/);
  assert.match(lines['obs-impact'], /No forecast comparison/);
  assert.match(stationPanel(data,now+360000,10,pier)['obs-tide'], /8.40 ft.*no quality flag/);
  assert.match(stationPanel(data,now+3600000,10,pier)['obs-impact'], /2.00 ft above/);
});

test('fall-back hours retain distinct times and values in the chart and panel', async () => {
  const {waterTimeline} = await import('../station-chart.mjs');
  const first = '2026-11-01T05:00:00Z';
  const second = '2026-11-01T06:00:00Z';
  const start = Date.parse(first);
  const data = stationReadings({pvhm3:{forecast:{...forecast,issuedTime:first,data:[
    {validTime:first,primary:7},{validTime:second,primary:9}
  ]}}},start,start);
  const curve = waterTimeline(data,start).curves[2];
  assert.equal(curve.samples.get(start),7);
  assert.equal(curve.samples.get(start+3600000),9);
  assert.match(stationPanel(data,start,10,pier)['obs-forecast'],/7.00 ft.*1:00 AM EDT/);
  assert.match(stationPanel(data,start+3600000,10,pier)['obs-forecast'],/9.00 ft.*1:00 AM EST/);
});
