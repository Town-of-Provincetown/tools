// Run against a local integrated site with approved Catalog objects, or signed out in production.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const [base,folder,scope]=process.argv.slice(2);
  const {archiveOrigin}=await import('../archive.mjs');
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for (const width of [320,390,1280]) for(const embedded of [false,true]){
      if (scope==='direct' && embedded) continue;
      const page=await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce'});
      const errors=[];
      page.setDefaultTimeout(20000);
      page.on('pageerror',e=>errors.push(e.message));
      if(folder && folder!=='-') await page.route(/^https:/,r=>{
        const url=new URL(r.request().url());
        const headers={'Access-Control-Allow-Origin':'*'};
        const hash=url.pathname.split('/').pop();
        if(url.origin!==archiveOrigin) return r.abort();
        if(url.pathname.startsWith('/v1/days/')) return r.fulfill({headers,body:'{"version":1,"editions":[]}'});
        assert.match(hash,/^[0-9a-f]{64}$/);
        return r.fulfill({headers,body:fs.readFileSync(folder+'/'+hash)});
      });
      const app=embedded?page.frameLocator('main iframe[src*="harbormaster-forecast"]:not([hidden]):visible'):page;
      const get=id=>app.locator('#'+id);
      const url=new URL(embedded?'woodblock/#/harbormaster-forecast/history':'tools/harbormaster-forecast/?day=2026-12-21#history',base);
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      await get('open-agency:enabled').waitFor();
      if(embedded) await get('archive-day').fill('2026-12-21');
      await get('forecast-status').filter({hasText:/No retained/}).waitFor();
      await get('open-agency').press('Enter');
      await get('agency-time:enabled').waitFor();
      assert.equal(await get('agency-day').inputValue(),'2026-12-21');
      const months=await get('agency-month').locator('option').evaluateAll(opts=>opts.map(o=>o.value));
      assert.deepEqual(months,Array.from({length:22},(_,i)=>new Date(Date.UTC(2026,11-i,1)).toISOString().slice(0,7)));
      const dates=Array.from({length:23},(_,i)=>'2026-12-'+String(23-i).padStart(2,'0'));
      assert.deepEqual(await get('agency-day').locator('option').allTextContents(),dates);
      for(const date of dates.slice(0,17)){
        await get('agency-day').selectOption(date);
        await get('agency-time:enabled').waitFor();
        const value=await get('agency-time').inputValue();
        assert.equal(value,date+'T00:00:00Z');
        const readings=await get('agency-readings').innerText();
        assert.match(readings,/MLLW/);
        assert.match(readings,/NAVD88.*Provisional/);
        assert.match(readings,/Retrieved/);
        assert.match(readings,/stale at retrieval/);
        assert.match(readings,/No sample/);
        assert(await get('agency').evaluate(d=>d.matches(':modal')&&d.scrollWidth<=d.clientWidth));
        const wind=get('agency-series').locator('option').filter({hasText:'KPVC observation'});
        if(date<'2026-12-17'){
          assert(await wind.evaluate(option=>option.disabled),date);
          continue;
        }
        await get('agency-series').selectOption({label:'KPVC observation'});
        assert.match(await get('agency-readings').innerText(),/km\/h verified speed/);
      }
      await get('agency-month').selectOption('2025-03');
      await get('agency-day').selectOption('2025-03-01');
      await get('agency-time:enabled').waitFor();
      assert.equal(await get('agency-time').inputValue(),'2025-03-01T00:00:00Z');
      const first=await get('agency-readings').innerText();
      assert.match(first,/-4\.03 ft NAVD88 1988 Approved/);
      assert.match(first,/0\.475 ft MLLW/);
      assert.equal(await get('agency-day').locator('option').count(),31);
      assert(await get('agency').evaluate(d=>d.scrollWidth<=d.clientWidth));
      await get('agency-day').selectOption('2025-03-31');
      await get('agency-month').selectOption('2026-02');
      await get('agency-time:enabled').waitFor();
      assert.equal(await get('agency-day').inputValue(),'2026-02-28');
      assert.equal(await get('agency-time').inputValue(),'2026-02-28T00:00:00Z');
      await get('agency-time').press('Escape');
      await get('agency').waitFor({state:'hidden'});
      assert(await get('open-agency').evaluate(n=>n.ownerDocument.activeElement===n));
      assert.equal(await get('archive-day').inputValue(),'2026-12-21');
      assert.equal(await get('archive-link').getAttribute('href'),null);
      assert.deepEqual(errors,[]);
      console.log(width,embedded?'embedded':'standalone','passed');
      await page.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
