// Isolated, read-only V1 archive adapter. No live or simulation fallback.
const root = 'https://town-of-provincetown.github.io/data-catalog/data/forecasts/history/v1/';
const day = 86400000;
const stamp = new Intl.DateTimeFormat('en-US', {
  timeZone:'America/New_York', year:'numeric', month:'short', day:'numeric',
  hour:'numeric', minute:'2-digit', second:'2-digit', timeZoneName:'short',
});
export const easternHistory = utc => stamp.format(time(utc));

function check(condition) {
  if (!condition) throw new Error('Invalid history data');
}
function time(s) {
  check(typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s));
  const ms = Date.parse(s);
  check(Number.isFinite(ms) && new Date(ms).toISOString() === s.slice(0,-1)+'.000Z');
  return ms;
}
function stream(r) {
  if (r.dataset === 'water.observed' && r.station === 'PVHM3' && r.extent === null) return 'gauge';
  if (r.dataset === 'forecast.wind.gfs' && r.station === null && r.extent === 'harbor') return 'wind';
  throw new Error('Unsupported history source');
}
const hash = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
async function read(request, name, limit, signal, expected) {
  const response = await request(root + name, {signal, cache:'no-store', credentials:'omit', redirect:'error'});
  if (!response.ok) throw new Error('History unavailable');
  const reader = response.body.getReader();
  const raw = new Uint8Array(limit);
  let length = 0;
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      check(value.length <= limit - length);
      raw.set(value,length);
      length += value.length;
    }
  } finally {
    await reader.cancel();
  }
  const bytes = raw.subarray(0,length);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const sha256 = Array.from(digest, x=>x.toString(16).padStart(2,'0')).join('');
  if (expected && expected !== sha256) throw new Error('History checksum mismatch');
  return {doc:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)), sha256};
}

function validate(index, now, fixture) {
  check(index.schema_version === 1 && index.synthetic === fixture);
  check(Object.keys(index).sort().join() === "gaps,generated_at,records,schema_version,synthetic");
  const generated = time(index.generated_at);
  check(generated <= now && Array.isArray(index.records) && index.records.length <= 512);
  check(Array.isArray(index.gaps) && index.gaps.length <= 128);
  const ids = new Set();
  for (const gap of index.gaps) {
    stream(gap);
    check(Object.keys(gap).sort().join() === 'dataset,end,extent,reason,start,station');
    check(time(gap.end) <= generated);
    check(time(gap.start) < time(gap.end) && ['expired','missing'].includes(gap.reason));
    check(!index.gaps.some(other=>gap !== other && stream(other) === stream(gap)
      && gap.start < other.end && gap.end > other.start));
  }
  for (const r of index.records) {
    const id = [stream(r), r.valid_at, r.issued_at].join('/');
    check(!ids.has(id) && hash(r.sha256) && time(r.valid_at) <= generated);
    ids.add(id);
    check([r.source,r.quality].every(s=>typeof s === 'string' && s.trim() && s.length <= 128));
    if (fixture) {
      check(r.quality === 'synthetic' && r.source === (stream(r) === 'wind' ? 'fixture-gfs' : 'fixture-pvhm3'));
    } else {
      check(r.quality !== 'synthetic' && !r.source.startsWith('fixture-'));
    }
    check(Object.keys(r).sort().join() === 'dataset,extent,issued_at,kind,quality,sha256,source,station,valid_at');
    check(stream(r) === 'gauge' ? r.kind === 'observation' && r.issued_at === null
      : r.kind === 'forecast' && time(r.issued_at) <= time(r.valid_at));
    check(!index.gaps.some(g=>stream(g) === stream(r) && r.valid_at >= g.start && r.valid_at < g.end));
  }
}

export function openHistory(options={}) {
  check(typeof options.request === 'function'); return load(options, false);
}

// Offline conformance only. Requires a supplied transport, never falls back
// to the public service, and cannot return a historical frame.
export function openFixture(request) {
  check(typeof request === 'function');
  return load({request}, true);
}

async function load({request, signal=AbortSignal.timeout(15000), expected}, fixture) {
  if (expected !== undefined) check(hash(expected));
  const {doc:index, sha256} = await read(request, 'index.json', 256*1024, signal, expected);
  validate(index, Date.now(), fixture);

  function range(start, end) {
    const size = time(end) - time(start);
    check(size > 0 && size <= day);
    const records = index.records.filter(r=>start <= r.valid_at && r.valid_at < end);
    const gaps = index.gaps.filter(g=>g.start < end && g.end > start);
    // Only advertised samples are selectable. A sparse sequence is not a continuous record.
    records.sort((a,b)=>a.valid_at.localeCompare(b.valid_at) ||
      (a.issued_at ?? '').localeCompare(b.issued_at ?? ''));
    return structuredClone({synthetic:fixture, records, gaps:gaps.map(g=>({...g,
      start:g.start < start ? start : g.start, end:g.end > end ? end : g.end}))});
  }

  async function sample(kind, valid, issued, signal) {
    const rows = index.records.filter(r=>stream(r) === kind && r.valid_at === valid);
    const selected = rows.find(r=>r.issued_at === issued);
    if (!selected) {
      const gap = index.gaps.find(g=>stream(g) === kind && g.start <= valid && valid < g.end);
      return {status:gap?.reason ?? 'unavailable'};
    }
    const {sha256:digest,...metadata} = selected;
    const {doc} = await read(request, 'objects/'+digest+'.json', 16384, signal, digest);
    check(doc.schema_version === 1 && doc.synthetic === fixture);
    check(Object.keys(doc).sort().join() ===
      'dataset,datum,extent,issued_at,kind,quality,schema_version,source,station,synthetic,units,valid_at,value');
    check(Object.entries(metadata).every(([key,value])=>doc[key] === value));
    check(Number.isFinite(doc.value) && doc.value > -999 && doc.value < 999);
    check(kind === 'gauge' ? doc.units === 'ft' && doc.datum === 'MLLW'
      : doc.units === 'kt' && doc.value >= 0 && doc.datum === null);
    return {status:'available', ...metadata, units:doc.units, datum:doc.datum, value:doc.value};
  }

  async function frame(valid, issued=null, signal=AbortSignal.timeout(15000)) {
    check(time(valid) <= Date.now());
    if (issued !== null) check(time(issued) <= time(valid));
    // Never silently pick another issue. Return both surfaces together.
    const [gauge, wind] = await Promise.all([
      sample('gauge', valid, null, signal), sample('wind', valid, issued, signal),
    ]);
    signal.throwIfAborted();
    return {mode:fixture?'fixture':'history', synthetic:fixture, sha256, valid, issued, gauge, wind};
  }
  return {synthetic:fixture, range, frame, sha256, generated:index.generated_at};
}

// Clear every surface while loading. A late response cannot overwrite a newer
// selection, or put an archive reading back after the user returns to Live.
export function playback(archive, render) {
  let active;
  async function select(valid, issued) {
    active?.abort();
    const current = active = new AbortController();
    const signal = AbortSignal.any([current.signal, AbortSignal.timeout(15000)]);
    render({mode:'loading', valid, issued});
    let result;
    try {
      result = await archive.frame(valid, issued, signal);
    } catch {
      result = {mode:'unavailable', valid, issued};
    }
    if (active === current) render(result);
  }
  function cancel() {
    active?.abort();
    active = null;
  }
  return {select, live() { cancel(); render({mode:'live'}); },
    clear() { cancel(); render({mode:'empty'}); }};

}
