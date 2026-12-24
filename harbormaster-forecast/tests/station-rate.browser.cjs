// Local preview only. Simulate provider responses and verify actual requests
// across simultaneous tabs, reloads and standalone vs embedded navigation.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
(async()=>{
  const url = new URL('harbormaster-forecast/?mode=simulation',process.argv[2]);
  assert.equal(url.hostname,'127.0.0.1');
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const ctx = await browser.newContext({reducedMotion:'reduce'});
    const calls = new Map();
    await ctx.route('https://**/*',async route=>{
      const host = new URL(route.request().url()).hostname;
      if (!['api.waterdata.usgs.gov','api.water.noaa.gov','api.tidesandcurrents.noaa.gov','api.weather.gov'].includes(host)) return route.abort();
      calls.set(host,(calls.get(host)||0)+1);
      await new Promise(resolve=>setTimeout(resolve,200));
      return route.fulfill({status:host==='api.waterdata.usgs.gov'?429:200,
        headers:{'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Retry-After','Retry-After':'1800'},json:{}});
    });
    const pages=await Promise.all([ctx.newPage(),ctx.newPage()]);
    const errors=[];
    pages.forEach(p=>p.on('pageerror',e=>errors.push(e.message)));
    await Promise.all(pages.map(p=>p.goto(url.href)));
    for(const p of pages) await p.waitForFunction(()=>document.querySelector('#obs-mode-pill').textContent.includes('0 of 5'));
    for(const p of pages) await p.waitForFunction(()=>document.querySelector('#obs-usgs').textContent.includes('provider rate limit'));
    const saved=await pages[0].evaluate(async()=>{
      const cache=await caches.open('harbormaster-forecast-stations-v1');
      const key=(await cache.keys()).find(request=>request.url.endsWith('usgs'));
      return (await cache.match(key)).json();
    });
    assert.equal(saved.data,null);
    assert(saved.next-saved.start>=1800000);
    await pages[0].reload();
    await pages[1].goto(url.href+'&embed=woodblock&layout=v1');
    for(const p of pages) await p.waitForFunction(()=>document.querySelector('#obs-usgs').textContent.includes('provider rate limit'));
    const models = new URL('models.html',url).href;
    await pages[0].goto(models);
    await pages[0].waitForFunction(()=>document.querySelector('#water').textContent.includes('PVHM3 offline'));
    console.log(Object.fromEntries(calls));
    assert.equal(calls.size,4);
    for(const count of calls.values()) assert.equal(count,1);
    // An unresponsive provider cannot delay the model table on a cold visit.
    const cold = await browser.newPage();
    cold.on('pageerror',e=>errors.push(e.message));
    let release;
    const slow = new Promise(resolve=>{release=resolve});
    await cold.route('https://**/*',async route=>{
      if(new URL(route.request().url()).hostname!=='api.water.noaa.gov') return route.abort();
      await slow;
      return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{}});
    });
    await cold.goto(models);
    await cold.locator('#wind .record').first().waitFor({timeout:5000});
    assert.match(await cold.locator('#water').textContent(),/Checking PVHM3/);
    assert(await cold.locator('#refresh').isEnabled());
    release();
    await cold.waitForFunction(()=>document.querySelector('#water').textContent.includes('PVHM3 offline'));
    assert.deepEqual(errors,[]);
  } finally { await browser.close() }
})().catch(error=>{console.error(error);process.exitCode=1});
