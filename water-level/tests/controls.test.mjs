import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('time ranges use the shared choice treatment and expose selection', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /href="(?:\.\/)?town\.css"/);
  assert.match(html, /id="zb" class="wb-choices" data-kind="range" role="group"/);
  assert.match(html, /aria-pressed="false" data-z=/);
  assert.match(html, /setAttribute\('aria-pressed', String\(selected\)\)/);
  assert.match(html, /classList.toggle\('on',selected\)/);
  assert.doesNotMatch(html.split('</style>')[0], /#zb\s+button[^{}]*\{/);
});
