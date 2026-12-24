const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
  const {archiveFixture}=await import('./archive-fixture.mjs');
  const {archiveOrigin}=await import('../archive.mjs');
  const {release,at,hour}=await import('./grid-fixture.mjs');
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for (const width of [390,1280]) for(const embedded of [false,true]){
      const {entry,data}=archiveFixture();
      const {files}=release();
      let live=0;
      const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
      const errors=[];
      page.setDefaultTimeout(9000);
      page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
      await page.clock.install({time:new Date(at+hour)});
      await page.route(/^https:/,r=>{
        const url=new URL(r.request().url());
        const headers={'Access-Control-Allow-Origin':'*'};
        if (url.origin===archiveOrigin) return r.fulfill({headers,body:data.get(url.pathname.split('/v1/')[1])||'{"version":1,"editions":[]}'});
        if (url.pathname.startsWith('/data-catalog/data/forecasts/')) {
          live++;
          return r.fulfill({headers,body:files.get(url.pathname.split('/').pop())});
        }
        if(url.hostname.startsWith('api.')) live++;
        return r.abort();
      });
      const app=embedded?page.frameLocator('main iframe[src*="harbormaster-forecast"]:not([hidden]):visible'):page;
      const get=id=>app.locator('#'+id);
      const url=new URL(embedded?'woodblock/#/harbormaster-forecast/history':'tools/harbormaster-forecast/#history',process.argv[2]);
      await page.goto(url.href);
      await get('archive-valid:enabled').waitFor();
      assert.equal(live,0);
      assert.match(await get('wind-value').textContent(),/16.00 kt/);
      await get('archive-prev').click();
      assert.equal(await get('archive-valid').inputValue(),entry.captured_at);
      assert.match(await get('archive-stations').innerText(),/8.1 ft MLLW/);
      assert.equal(await get('wind-value').textContent(),'Unavailable');
      assert(!await get('station-observations').isVisible());
      assert(await get('app-root').evaluate(e=>e.ownerDocument.documentElement.scrollWidth<=e.ownerDocument.documentElement.clientWidth));
      await get('archive-next').click();
      assert.match(await get('wind-value').textContent(),/16.00 kt/);
      assert.doesNotMatch(await get('archive-stations').innerText(),/8.1 ft/);
      await get('archive-filter').selectOption('observed');
      assert.equal(await get('archive-valid').inputValue(),entry.captured_at);
      assert.equal(await get('archive-valid option').count(),1);
      assert(await get('archive-next').isDisabled());
      await get('archive-filter').selectOption('wind');
      assert.match(await get('wind-value').textContent(),/16.00 kt/);
      const href=await get('archive-link').getAttribute('href');
      assert(href.includes(entry.sha256));
      if(!embedded){
        await page.reload();
        await get('archive-valid:enabled').waitFor();
        assert.match(await get('wind-value').textContent(),/16.00 kt/);
      }
      await get('archive-day').fill('2026-10-31');
      await get('forecast-status').filter({hasText:/No retained/}).waitFor();
      assert.equal(await get('wind-value').textContent(),'Unavailable');
      assert.equal(live,0);
      if (!embedded) {
        assert.equal(new URL(page.url()).search,'?day=2026-10-31');
        await page.reload();
        await get('forecast-status').filter({hasText:/No retained/}).waitFor();
        assert.equal(await get('archive-link').getAttribute('href'),null);
      }
      await app.locator('#history-controls [data-section=home]').click();
      await app.locator('#app-root:not([data-archive])[data-edition]:not([data-edition=""])').waitFor();
      assert(live>0);
      assert.deepEqual(errors,[]);
      console.log(width,embedded?'embedded':'standalone','passed');
      await page.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
