import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const leanDir = path.resolve(__dirname, '..');
const pin = JSON.parse(fs.readFileSync(path.join(leanDir, 'catalog-pin.json'), 'utf8'));

test('catalog-pin.json pins v1.0.0 and 2026-12-14.1 for lean', () => {
  assert.equal(pin.schema_version, 1);
  assert.equal(pin.consumer, 'lean');
  assert.equal(pin.release_version, 'v1.0.0');
  assert.equal(pin.canonical_edition, '2026-12-14.1');
  assert.deepEqual(pin.reads, []);
  assert.deepEqual(
    pin.outputs.map(o => o.id),
    ['law.source-editions', 'demo.shellfish-cases']
  );
});

test('all 9 archived source files exist and match pinned SHA-256 checksums', () => {
  assert.equal(pin.sources.length, 9);
  for (const src of pin.sources) {
    const filePath = path.join(leanDir, src.path);
    assert.ok(fs.existsSync(filePath), `Missing archived source: ${src.path}`);
    const digest = crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
    assert.equal(digest, src.sha256, `SHA-256 mismatch for ${src.path}`);
    assert.equal(src.effective_date, null);
    assert.equal(src.effective_date_status, 'unverified');
  }
});

test('SHA256SUMS manifests and index.html match pinned sources', () => {
  const sumLines = [
    ...fs.readFileSync(path.join(leanDir, 'SHA256SUMS'), 'utf8').trim().split('\n'),
    ...fs.readFileSync(path.join(leanDir, 'regulations_source/SHA256SUMS'), 'utf8')
      .trim()
      .split('\n')
      .map(l => l.replace('  ', '  regulations_source/')),
  ];
  assert.equal(sumLines.length, 9);
  for (const line of sumLines) {
    const [sha, relPath] = line.trim().split(/\s+/);
    const match = pin.sources.find(s => s.path === relPath);
    assert.ok(match, `Missing source in catalog-pin.json: ${relPath}`);
    assert.equal(match.sha256, sha);
  }

  const html = fs.readFileSync(path.join(leanDir, 'index.html'), 'utf8');
  assert.ok(html.includes('catalog-pin.json'));
  assert.ok(html.includes('Pilot.lean'));
  assert.ok(html.includes('verification.txt'));
});
