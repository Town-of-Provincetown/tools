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
      const opener = app.locator('#open-views');
      const input = app.locator('#view-name');
      const saved = app.locator('#saved-views');
      const status = app.locator('#my-views-status');
      await opener.press('Enter');
      await input.fill('Private <harbor>');
      await input.press('Enter');
      assert.equal(await saved.textContent(),'Private <harbor>');
      assert.equal(await app.locator('#my-views harbor').count(),0);
      await input.fill('private <harbor>');
      await input.press('Enter');
      assert.match(await status.textContent(),/already saved/);
      await input.press('Escape');
      await app.locator('#my-views').waitFor({state:'hidden'});
      assert(await opener.evaluate(el=>el===document.activeElement));
      await page.goto(root+'?time=now&view=storm');
      await page.reload();
      await check('storm');
      await opener.click();
      await app.locator('#apply-view').press('Enter');
      await page.waitForURL(root+'?time=2026-11-01T06%3A15%3A00Z&view=marine');
      await check('marine');
      await opener.click();
      const del = app.locator('#delete-view');
      await del.press('Enter');
      assert.equal(await del.textContent(),'Confirm delete');
      await del.press('Space');
      assert.match(await status.textContent(),/deleted/);
      await input.press('Escape');
      await app.locator('#now').click();
      await page.waitForURL(root+'?time=now&view=marine');
      await page.goto(root+'?view=storm&view=marine');
      await check('harbor');
      await opener.click();
      await input.fill('Full disk');
      await input.evaluate(()=>{Storage.prototype.setItem = () => {throw Error('quota')}});
      await input.press('Enter');
      assert.match(await status.textContent(),/No changes saved/);
      assert.equal(await saved.count(),1);
      assert.equal(await saved.locator('option').count(),0);
      await input.press('Escape');
      await opener.evaluate(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}}));
      await opener.click();
      assert.match(await status.textContent(),/unavailable/);
      assert(await input.isDisabled());
      await app.locator('#my-views button').first().press('Escape');
      await view.selectOption('storm');
      await page.waitForURL(root+'?time=now&view=storm');
      assert.deepEqual(errors,[]);
      console.log(width, embedded ? 'Embedded passed' : 'Standalone passed');
      await page.close();
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
