// Hold ancillary map requests open, then exercise recovery and partial failure.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
  const {release,at,hour}=await import('./grid-fixture.mjs');
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const fail of [true,false]){
      const page=await browser.newPage({reducedMotion:'reduce'});
      const errors=[],bundle=release();
      page.on('pageerror',e=>errors.push(e.message));
      let unblock,buildings=0,grids=0,pointers=0;
      const gate=new Promise(resolve=>unblock=resolve);
      await page.route(/^https:/,r=>{
        const url=new URL(r.request().url());
        if(!url.pathname.startsWith('/data-catalog/data/forecasts/'))return r.abort();
        const name=url.pathname.split('/').pop();
        if(name==='latest.json')pointers++;
        const body=bundle.files.get(name);
        return r.fulfill({body,headers:{'Access-Control-Allow-Origin':'*'}});
      });
      await page.route(/\/maps\/(buildings-index\.json|flood\/.*\.bin)$/,async r=>{
        if(r.request().url().endsWith('.bin'))grids++;else buildings++;
        if(fail)return r.fulfill({status:503});
        await gate;
        return r.continue();
      });
      await page.clock.install({time:new Date(at+hour)});
      await page.goto(new URL('harbormaster-forecast/',process.argv[2]).href,{waitUntil:'commit'});
      try {
        await page.locator('#app-root[data-edition]:not([data-edition=""])').waitFor({timeout:8000});
        assert.match(await page.innerText('#wind-value'),/12.00 kt/);
        assert.equal(pointers,2);
        assert(buildings && grids);
      } finally {unblock();console.log({fail,pointers,buildings,grids,errors});}
      if(fail){
        await page.locator('#map-data-status').filter({hasText:/unavailable/}).waitFor();
        assert(await page.locator('#address').isDisabled());
      }else{
        await page.waitForFunction(()=>window.__harbormasterCoastalImpact.getGrids().coreReachGrid && document.querySelector('#addresses option'));
        assert(await page.locator('#address').isEnabled());
      }
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
