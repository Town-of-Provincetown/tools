// Test local branches with the proposed shell schema enabled only inside Chrome.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
(async()=>{
  const origin = process.argv[2];
  const {schema, recipes} = await import('../public-views.mjs');
  const {release, at, hour} = await import('./grid-fixture.mjs');
  const data = release();
  const browser = await chromium.launch({channel:'chrome'});
  try {
    for (const width of [390,1280]) for (const embedded of [false,true]) {
      const root = origin + (embedded ? '/woodblock/#/harbormaster-forecast' : '/tools/harbormaster-forecast/');
      const page = await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
      page.setDefaultTimeout(6500);
      const errors = [];
      page.on('pageerror', e=>{errors.push(e.message);console.error(e.message)});
      await page.clock.install({time:new Date(at+hour)});
      await page.route('https://**',r=>r.abort());
      await page.route('https://town-of-provincetown.github.io/data-catalog/data/forecasts/**', r =>
        r.fulfill({body:data.files.get(new URL(r.request().url()).pathname.split('/').pop()),headers:{'Access-Control-Allow-Origin':'*'}}));
      await page.route('**/woodblock/woodblock.js*',async r=>{
        const response = await r.fetch();
        const body = (await response.text()).replace('const publicSchemas = new Map()',
          'const publicSchemas = new Map([["harbormaster-forecast/home",' + JSON.stringify(schema) + ']])');
        await r.fulfill({response,body});
      });
      const app = embedded ? page.frameLocator('main iframe') : page;
      const view = app.locator('#public-view');
      const check = async id=>{
        await app.locator('#public-view option[value="'+id+'"]:checked').waitFor({state:'attached'});
        await app.locator('#app-root[data-edition]:not([data-edition=""])').waitFor();
        assert.equal(await app.locator('[data-layer][aria-pressed=true]').getAttribute('data-layer'),recipes[id].layer);
        assert(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      };
      for (const id of schema.view) {
        await page.goto(root+'?time=now&view='+id);
        await page.reload();
        await check(id);
      }
      await view.selectOption('marine');
      await page.waitForURL(root+'?time=now&view=marine');
      await app.locator('#next').click();
      await page.waitForURL(root+'?time=2026-11-01T06%3A15%3A00Z&view=marine');
      await page.goBack();
      await check('storm');
      await page.goForward();
      await check('marine');
      assert.equal(await app.locator('#scrub').getAttribute('data-utc'),'2026-11-01T06:15:00Z');
      await app.locator('#now').click();
      await page.waitForURL(root+'?time=now&view=marine');
      await page.goto(root+'?view=storm&view=marine');
      await check('harbor');
      assert.deepEqual(errors,[]);
      console.log(width, embedded ? 'Embedded passed' : 'Standalone passed');
      await page.close();
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
