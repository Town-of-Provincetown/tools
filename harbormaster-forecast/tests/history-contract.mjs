// Run manually against the sibling #250 fixture directory. No network access.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {openFixture,openHistory} from '../history.mjs';

const fixtureDir = process.argv[2];
assert(fixtureDir, 'Provide the path to the Catalog history/v1 fixture');
async function request(url) {
  const path = new URL(url).pathname.split('/history/v1/')[1];
  assert.match(path,/^(index|objects\/[a-f0-9]{64})\.json$/);
  return new Response(await readFile(join(fixtureDir,path)));
}
await assert.rejects(openHistory({request}),/Invalid/);
const archive=await openFixture(request);
const range=archive.range('2026-11-01T04:00:00Z','2026-11-01T08:00:00Z');
assert.equal(range.records.length,6);
assert.equal(range.gaps.length,4);
for (const row of range.records.filter(r=>r.kind==='forecast')) {
  const pair=await archive.frame(row.valid_at,row.issued_at);
  assert.equal(pair.mode,'fixture');
  assert.equal(pair.gauge.valid_at,row.valid_at);
  assert.equal(pair.wind.issued_at,row.issued_at);
  assert.equal(pair.wind.valid_at,row.valid_at);
}
console.log('Catalog fixture verified and rejected by operational reader',archive.sha256);
