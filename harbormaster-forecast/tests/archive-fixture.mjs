// Bound mock responses only. Never publish or contact the public archive.
import {createHash} from 'node:crypto';
import {release,at,hour} from './grid-fixture.mjs';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export function archiveFixture() {
  const {files} = release();
  const read = name => JSON.parse(files.get(name));
  const generated_at = new Date(at+hour).toISOString().replace('.000Z','Z');
  const captured_at = generated_at;
  const {edition} = read('manifest.json');
  const doc = {version:1,generated_at,captured_at,edition,datasets:{},files:{}};
  const data = new Map();
  for (const [id,row] of Object.entries(read('index.json').datasets))
    doc.datasets[id] = {...row,run_id:row.current_run,attribution:['Source credit']};
  files.set('stations.json',JSON.stringify({'water.observed':{
    station:'PVHM3',kind:'observation',units:'ft',datum:'MLLW',epoch:'1983-2001',status:'stale',
    points:[{valid_at:generated_at,value:8.1,quality:null}]
  }}));
  for (const [name,body] of files) {
    const path = name==='latest.json' ? 'spatial/latest.json' : ['index.json','stations.json'].includes(name) ? name
      : 'spatial/editions/'+read('latest.json').sha256+'/'+name;
    doc.files[path]={sha256:hash(body),bytes:Buffer.byteLength(body)};
    data.set('objects/'+hash(body),body);
  }
  const bytes=JSON.stringify(doc);
  const entry={sha256:hash(bytes),captured_at,generated_at,edition};
  data.set('editions/'+entry.sha256+'.json',bytes);
  data.set('days/2026-11-01.json',JSON.stringify({version:1,editions:[entry]}));
  return {data,entry,request:async url=>new Response(data.get(url.split('/v1/')[1]))};
}
