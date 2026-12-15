import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pinPath = path.join(rootDir, 'catalog-pin.json');
const indexPath = path.join(rootDir, 'index.html');
const docPath = path.join(rootDir, 'docs', 'embed-views.md');

function loadPin() {
  return JSON.parse(fs.readFileSync(pinPath, 'utf8'));
}

function loadIndexHtml() {
  return fs.readFileSync(indexPath, 'utf8');
}

function extractInlineScript(html) {
  const match = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(match, 'index.html must include inline <script type="module">');
  return match[1];
}

async function runIndexLoader({ fetchImpl }) {
  const script = extractInlineScript(loadIndexHtml())
    .replace(/^const \{ pin, source \} = await loadCatalogPin\(\);[\s\S]*$/m, '');

  const createdElements = [];
  const listEls = {
    'launch-links': { children: [], replaceChildren(...nodes) { this.children = nodes; } },
    'saved-views': { children: [], replaceChildren(...nodes) { this.children = nodes; } },
    'catalog-status': { textContent: '' },
  };
  const mockDocument = {
    createElement(tag) {
      const el = {
        tagName: tag.toUpperCase(),
        href: '',
        textContent: '',
        rel: '',
        children: [],
        appendChild(child) { this.children.push(child); },
      };
      createdElements.push(el);
      return el;
    },
    getElementById(id) {
      return listEls[id] ?? null;
    },
  };

  const fn = new Function(
    'fetch',
    'document',
    'listEls',
    'createdElements',
    `return (async () => {
      ${script}
      const result = await loadCatalogPin();
      renderLinks(document.getElementById('launch-links'), result.pin.launch_links, false);
      renderLinks(document.getElementById('saved-views'), result.pin.saved_views, true);
      const statusEl = document.getElementById('catalog-status');
      if (statusEl) {
        statusEl.textContent = \`Catalog pin: \${result.pin.release_version} (\${result.pin.canonical_edition}) · \${result.source}\`;
      }
      return { result, listEls, createdElements };
    })();`
  );
  return fn(fetchImpl, mockDocument, listEls, createdElements);
}

test('catalog-pin.json pins v1.0.0 (2026-12-14.1) for embeds reads and migrated targets', () => {
  const pin = loadPin();
  assert.equal(pin.schema_version, 1);
  assert.equal(pin.consumer, 'embeds');
  assert.equal(pin.release_version, 'v1.0.0');
  assert.equal(pin.canonical_edition, '2026-12-14.1');
  assert.equal(
    pin.catalog_release_url,
    'https://github.com/Town-of-Provincetown/data-catalog/releases/tag/v1.0.0'
  );

  assert.deepEqual(
    pin.reads.map((r) => [r.id, r.edition]),
    [
      ['water.station-pvhm3', '2026-12-14.1'],
      ['views.waterfront', '2026-12-14.1'],
      ['views.harbor', '2026-12-14.1'],
    ]
  );

  const byId = Object.fromEntries(pin.reads.map((r) => [r.id, r]));
  assert.equal(
    byId['water.station-pvhm3'].sha256,
    'c97ef83574669a3895479dacd537199f0918ad90e51d61ec125afc7d74e5a863'
  );
  assert.equal(
    byId['views.harbor'].sha256,
    '6e5e5bb774e593c6f9126624d16ae6df78e25b969034ee256c2b888732faa311'
  );

  assert.equal(pin.migrated_targets.water.v2_issue, '#39');
  assert.equal(pin.migrated_targets.water.route, 'water-level/');
  assert.equal(pin.migrated_targets.wind.v2_issue, '#40');
  assert.equal(pin.migrated_targets.wind.linked_from_root, true);
  assert.equal(pin.migrated_targets.lean.v2_issue, '#42');
  assert.equal(pin.migrated_targets.lean.linked_from_root, false);
  assert.equal(pin.migrated_targets.macmillan.v2_issue, '#68');
  assert.equal(
    pin.migrated_targets.macmillan.public_url,
    'https://town-of-provincetown.github.io/macmillan/'
  );
});

test('index.html preserves public URLs, desktop/mobile layout, signed-out load, and third-party embed links', () => {
  const html = loadIndexHtml();
  assert.ok(html.includes('<meta name="viewport" content="width=device-width,initial-scale=1">'));
  assert.ok(html.includes('color-scheme: light dark'));
  assert.ok(html.includes('max-width: 560px'));
  assert.ok(html.includes('@media (max-width: 520px)'));
  assert.ok(html.includes('<a href="water-level/">Provincetown water level (Eastern Time)</a>'));
  assert.ok(html.includes('https://town-of-provincetown.github.io/macmillan/?map=2d'));
  assert.ok(html.includes('https://town-of-provincetown.github.io/macmillan/?mode=board'));
  assert.ok(html.includes('https://embed.windy.com'));
  assert.ok(html.includes('rel="noopener noreferrer"'));
  assert.ok(!html.includes('config.js'), 'root portal must load signed-out without config.js secrets');
  assert.ok(!html.includes('WINDY_MAP_KEY'), 'root portal must never embed WINDY_MAP_KEY');
});

test('index.html resolves from catalog-pin.json when available and valid', async () => {
  const pin = loadPin();
  const { result, listEls } = await runIndexLoader({
    fetchImpl: async () => ({
      ok: true,
      json: async () => pin,
    }),
  });
  assert.equal(result.source, 'catalog-pin.json');
  assert.equal(listEls['launch-links'].children.length, 2);
  assert.equal(listEls['launch-links'].children[1].children[0].href, 'harbormaster-forecast/');
  assert.equal(listEls['launch-links'].children[0].children[0].href, 'water-level/');
  assert.equal(listEls['saved-views'].children.length, 3);
  assert.match(listEls['catalog-status'].textContent, /v1\.0\.0 \(2026-12-14\.1\) · catalog-pin\.json/);
});

test('index.html falls back cleanly on missing, offline, or stale catalog-pin.json', async () => {
  const offline = await runIndexLoader({
    fetchImpl: async () => {
      throw new Error('network offline');
    },
  });
  assert.equal(offline.result.source, 'inline-fallback');
  assert.equal(offline.result.pin.release_version, 'v1.0.0');
  assert.equal(offline.listEls['launch-links'].children[1].children[0].href, 'harbormaster-forecast/');
  assert.equal(offline.listEls['launch-links'].children[0].children[0].href, 'water-level/');

  const missing = await runIndexLoader({
    fetchImpl: async () => ({ ok: false, status: 404 }),
  });
  assert.equal(missing.result.source, 'inline-fallback');

  const stale = await runIndexLoader({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        ...loadPin(),
        release_version: 'v0.0.0-stale',
        canonical_edition: '2020-01-01.1',
      }),
    }),
  });
  assert.equal(stale.result.source, 'inline-fallback');
  assert.equal(stale.result.pin.canonical_edition, '2026-12-14.1');
});

test('docs/embed-views.md documents before/after, saved views, third-party policy, and rollback', () => {
  const doc = fs.readFileSync(docPath, 'utf8');
  for (const required of [
    'v1.0.0',
    '2026-12-14.1',
    'water.station-pvhm3',
    'views.waterfront',
    'views.harbor',
    'https://town-of-provincetown.github.io/macmillan/',
    'https://embed.windy.com',
    'Rollback Procedure',
  ]) {
    assert.ok(doc.includes(required), `docs/embed-views.md missing ${required}`);
  }
});
