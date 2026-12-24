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
      const app = embed ? page.frameLocator('main iframe[src*="harbormaster-forecast"]:not([hidden]):visible') : page;
      const find = id => app.locator('#'+id);
      await app.locator('[data-edition]:not([data-edition=""])').waitFor();
      assert.equal(await app.locator('header').isVisible(), !embed);
      assert.equal(await find('app-root').getAttribute('data-wind-mode'),'static');
      if (shots) await page.screenshot({path:shots+'/'+(embed?'embed':'standalone')+'-'+width+'.jpg',quality:84});
      const labels=await app.locator('[data-unit],button.guide[aria-label]').evaluateAll(buttons=>
        buttons.map(b=>[b.textContent,b.getAttribute('aria-label')]));
      assert(labels.length>=5);
      for (const [visible,label] of labels) assert(label.includes(visible));
      const waves = app.locator('[data-layer="waves"]');
      await app.locator('[data-layer="pressure"]').focus();
      // Start with the next button half visible, as after scrolling by touch.
      await waves.evaluate(button => {
        const row = button.closest('.row');
        row.scrollLeft += button.getBoundingClientRect().left + button.offsetWidth/2 - row.getBoundingClientRect().right;
      });
      await page.keyboard.press('Tab');
      assert(await waves.evaluate(button => {
        const row = button.closest('.row').getBoundingClientRect();
        const bounds = button.getBoundingClientRect();
        return button.matches(':focus-visible') && Math.round(bounds.left - row.left) >= 5 &&
          Math.round(row.right - bounds.right) >= 5;
      }), 'Waves and its focus ring fit inside the scrollable layer row');
      for (const name of ['Layer options', 'Base map attribution and notices']) {
        assert.equal(await app.getByRole('group',{name,exact:true}).count(),1);
      }
      const ratios = await find('plot').evaluate(plot => {
        function luminance(rgb) {
          const [r,g,b] = rgb.match(/\d+/g).map(v => v/255).map(
            c => c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4);
          return 0.2126*r + 0.7152*g + 0.0722*b;
        }
        function ratio(text,background) {
          const a = luminance(text), b = luminance(background);
          return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
        }
        return [
          ...Array.from(plot.querySelectorAll('.model-row .guide'), guide =>
            ratio(getComputedStyle(guide).color,'rgb(238,249,250)')),
          ...Array.from(plot.querySelectorAll('#chart rect + g > text'), text =>
            ratio(getComputedStyle(text).fill,getComputedStyle(text.parentNode.previousElementSibling).fill)),
        ];
      });
      // Narrow layouts can skip every sample of the short fixture.
      assert(ratios.length >= (width === 1280 ? 8 : 7) && Math.min(...ratios) >= 4.5, 'Model names and chart cells meet AA text contrast');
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
