// Run against the real published bytes. Fixtures exercise the chart even during NOAA outages.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const [base, tool] = process.argv.slice(2);
async function forecast(p) {
  await p.goto(base+'wind-and-tide/?check=1#map');
  await p.waitForURL(base+'harbormaster-forecast/?check=1#map');
  await p.waitForSelector('#scrub[aria-valuetext]',{state:'attached'});
  const before = await p.locator('#clock').textContent();
  await p.locator('#next').click();
  await p.waitForFunction(old=>document.querySelector('#clock').textContent!==old,before);
  assert.match(await p.locator('#scrub').getAttribute('aria-valuetext'), /feet with surge/);
  await p.locator('#plus').click();
}
async function water(p, live) {
  const now=Date.now(), iso=h=>new Date(now+h*3600000).toISOString();
  const points=(hours)=>hours.map((h,i)=>({validTime:iso(h),primary:2+i}));
  if(!live) {
    await p.route('https://api.water.noaa.gov/**',r=>r.fulfill({json:r.request().url().endsWith('/stageflow')?
      {observed:{data:points([-2,-1,0])},forecast:{issuedTime:iso(0),data:points([1,2,3,4])}}:{}}));
    await p.route('https://api.tidesandcurrents.noaa.gov/**',r=>r.fulfill({json:{predictions:[6,12,18,24,30].map(h=>({t:iso(h).slice(0,16).replace('T',' '),v:'3.2'}))}}));
  }
  await p.goto(base+'water-level/');
  await p.waitForSelector('#stats .stat');
  assert.match(await p.locator('#stats').innerText(),/Highest forecast/i);
  if(!live) {
    assert.match(await p.locator('#stats').innerText(),/4\.00 ft/);
    assert.match(await p.locator('#stats').innerText(),/5\.0 ft/);
  }
  await p.locator('[data-z="1"]').click();
  await p.waitForSelector('#zb [data-z="1"].on');
  assert.ok(await p.locator('#s path').count()>0);
  await p.locator('[data-z="7"]').click();
  await p.waitForSelector('#zb [data-z="7"].on');
  if(!live) {
    await p.route('https://api.water.noaa.gov/**',r=>r.fulfill({status:503}));
    await p.reload();
    await p.getByText(/Could not reach NOAA/).waitFor();
  }
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const task of tool==='water-level'?[false,true]:[false]){
      const p=await browser.newPage({serviceWorkers:'block'});
      p.setDefaultTimeout(20000);
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      if(tool==='water-level') await water(p,task);
      else {assert.equal(tool,'harbormaster-forecast');await forecast(p);}
      assert.deepEqual(errors,[]);
      await p.close();
      console.log('Verified',base,tool,task?'live NOAA':'user interaction');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
