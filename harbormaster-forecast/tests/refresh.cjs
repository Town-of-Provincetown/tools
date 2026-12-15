// Supply two directories containing successive catalog exports (index.json and runs/).
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const [url,baseline,updated]=process.argv.slice(2);
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844}});
    p.setDefaultTimeout(10000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    let requests=0, offline=false;
    const root='https://town-of-provincetown.github.io/data-catalog/data/forecasts/';
    await p.route('https://*.noaa.gov/**',r=>r.abort());
    await p.route(root+'**',async r=>{
      const rel=r.request().url().slice(root.length);
      if(rel==='index.json') requests++;
      if(offline) return r.abort();
      return r.fulfill({path:path.join(requests===1?baseline:updated,rel),headers:{'Access-Control-Allow-Origin':'*'}});
    });
    await p.clock.install();
    await p.goto(new URL('harbormaster-forecast/models.html',url).href);
    await p.waitForSelector('#wind .record');
    const run=()=>p.locator('#wind .record:first-child small').textContent();
    const old=await run();
    await p.press('#cursor','ArrowRight');
    const time=await p.textContent('#time');
    await p.clock.fastForward(300001);
    await p.waitForSelector('#refresh:enabled');
    assert.equal(requests,2);
    assert.notEqual(await run(),old);
    assert.match(await run(),/^Run /);
    assert.equal(await p.textContent('#time'),time);
    for(const layer of ['wind','pressure','waves']) assert.match(await p.innerText('#'+layer),/Run /);
    offline=true;
    await p.clock.fastForward(300001);
    await p.waitForSelector('#refresh:enabled');
    assert.equal(requests,3);
    assert.match(await p.innerText('#status'),/0\/11/);
    assert.deepEqual(errors,[]);
    console.log('Automatic refresh, cursor retention, offline handling passed');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
