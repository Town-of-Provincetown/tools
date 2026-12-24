// Serve /tools, /design-system and /woodblock on one loopback origin.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const base = process.argv[2];
const shots = process.argv[3];
(async () => {
  const { release,at,hour } = await import('./grid-fixture.mjs');
  const bundle = release();
  const browser = await chromium.launch({channel:'chrome'});
  try {
    for (const width of [1280, 390, 320]) for (const embed of [false,true]) {
      const page = await browser.newPage({viewport:{width,height:840},reducedMotion:'reduce'});
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('https://town-of-provincetown.github.io/data-catalog/data/forecasts/**', r => {
        const name = new URL(r.request().url()).pathname.split('/').pop();
        return r.fulfill({body:bundle.files.get(name),headers:{'Access-Control-Allow-Origin':'*'}});
      });
      await page.clock.install({time:new Date(at+hour)});
      await page.goto(new URL(embed?'woodblock/#/harbormaster-forecast':'tools/harbormaster-forecast/',base).href);
      const app = embed ? page.frameLocator('iframe:visible') : page;
      const find = id => app.locator('#'+id);
      await app.locator('[data-edition]:not([data-edition=""])').waitFor();
      assert.equal(await app.locator('header').isVisible(), !embed);
      assert.equal(await find('app-root').getAttribute('data-wind-mode'),'static');
      if (shots) await page.screenshot({path:shots+'/'+(embed?'embed':'standalone')+'-'+width+'.jpg',quality:84});
      const labels=await app.locator('[data-unit],button.guide[aria-label]').evaluateAll(buttons=>
        buttons.map(b=>[b.textContent,b.getAttribute('aria-label')]));
      assert(labels.length>=5);
      for (const [visible,label] of labels) assert(label.includes(visible));
      const range = find('time-cursor');
      const previous = await find('scrub').getAttribute('data-utc');
      await range.press('ArrowRight');
      const selected = await find('scrub').getAttribute('data-utc');
      assert.notEqual(selected,previous);
      assert.equal(await range.inputValue(),await find('scrub').inputValue());
      assert.equal(await range.getAttribute('aria-valuetext'),await find('scrub').getAttribute('aria-valuetext'));
      await find('toggle-readings').press('Enter');
      assert.equal(await find('readings').isVisible(),false);
      await find('toggle-readings').press('Space');
      const current = await find('reading').innerText();
      const camera = () => find('map').evaluate(n => {
        const m = n.ownerDocument.defaultView.__map;
        return m && [m.getZoom(),m.getCenter().lng,m.getCenter().lat];
      });
      const position = await camera();
      assert.equal(await find('readings').isVisible(),true);
      const compare = app.locator('#comparison summary');
      await compare.press('Enter');
      assert.equal(await find('plot').isVisible(),false);
      assert.equal(await compare.evaluate(s=>s.ownerDocument.activeElement===s),true);
      await compare.press('Space');
      assert.equal(await find('plot').isVisible(),true);
      assert.equal(await find('scrub').getAttribute('data-utc'), selected);
      assert.deepEqual(await camera(),position);
      assert.equal(await find('reading').innerText(),current);
      await find('reading').evaluate(n=>n.textContent='Location'.repeat(80));
      assert.ok(await find('app-root').evaluate(n=>n.ownerDocument.documentElement.scrollWidth<=n.ownerDocument.documentElement.clientWidth));
      assert.deepEqual(errors,[]);
      console.log(width,embed?'embedded':'standalone','passed');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
