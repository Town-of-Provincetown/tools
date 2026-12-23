// Exercise the actual UI with deterministic, checksum-bound editions.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const url = new URL('harbormaster-forecast/', process.argv[2]).href;
(async () => {
  const {release,at,hour} = await import('./grid-fixture.mjs');
  const browser = await chromium.launch({channel:'chrome'});
  try {
    for (const mobile of [false,true]) {
      const p = await browser.newPage({viewport: mobile ? {width:390,height:844} : {width:1370,height:940},
        isMobile:mobile,hasTouch:mobile,reducedMotion:mobile?'reduce':'no-preference'});
      const errors = [];
      p.on('pageerror',e=>errors.push(e.message));
      p.setDefaultTimeout(15000);
      let bundle = release();
      let failedPointers = 2;
      const read = id => p.textContent('#'+id);
      const ready = () => p.waitForSelector('#app-root[data-edition] #refresh-grid:enabled');
      await p.route('https://town-of-provincetown.github.io/data-catalog/data/forecasts/**', r => {
        if (!bundle) return r.abort();
        const name = new URL(r.request().url()).pathname.split('/').pop();
        if (name === 'latest.json' && failedPointers > 0) {
          failedPointers--;
          return r.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'}});
        }
        return r.fulfill({body:bundle.files.get(name),headers:{'Access-Control-Allow-Origin':'*'}});
      });
      await p.clock.install({time:new Date(at+hour)});
      await p.goto(url);
      await ready();
      assert.equal(failedPointers,0);
      assert.equal(await read('sim-badge'),'Forecast unavailable');
      await p.clock.fastForward(5001);
      await p.waitForFunction(()=>document.querySelector('#app-root').dataset.edition);
      if (mobile) assert.equal(await p.getAttribute('#app-root','data-wind-mode'),'static');
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.equal(await read('zone'),'EST');
      assert.match(await read('wind-value'),/12.00 kt/);
      await p.click('#next');
      const cursor = await read('clock');
      assert.match(await read('wind-value'),/12.50 kt/);
      bundle = release(1,pack=>{
        if (pack.layer==='wind') pack.models.gfs.views.harbor.data.wind_speed_kt[0].fill(null);
      });
      await p.clock.fastForward(300001);
      await ready();
      assert.equal(cursor,await read('clock'));
      assert.match(await read('wind-value'),/10.50 kt/);
      assert.equal(await read('w-GFS'),'Unavailable');
      await p.click('[data-layer="pressure"]');
      await p.click('[data-preset="new-england"]');
      await p.click('[data-layer="waves"]');
      await p.click('#share-view');
      assert.equal(new URL(p.url()).searchParams.get('mode'),'live');
      await p.reload();
      await ready();
      assert.equal(await read('clock'),cursor);
      assert.equal(await p.getAttribute('[data-layer="waves"]','aria-pressed'),'true');
      bundle = null;
      await p.click('#refresh-grid');
      await ready();
      assert.equal(await read('sim-badge'),'Saved forecast');
      await p.clock.fastForward(13*hour);
      await p.waitForFunction(()=>document.querySelector('#sim-badge').textContent==='Forecast unavailable');
      assert.equal(await read('press-val'),'Unavailable');
      assert.doesNotMatch(await p.locator('body').innerText(),/NaN|Infinity/);
      // A production rollover may arrive just after expiry. Recover without a click.
      await ready();
      bundle = release(14);
      await p.clock.fastForward(20001);
      await p.waitForFunction(()=>document.querySelector('#app-root').dataset.edition);
      assert.equal(await read('sim-badge'),'Live forecast');
      bundle = null;
      await p.goto(url+'?time=2026-11-01T05:45:00Z');
      await ready();
      assert.equal(await read('zone'),'EDT');
      await p.click('#next');
      assert.equal(await read('clock'),'1:00 AM');
      assert.equal(await read('zone'),'EST');
      assert.equal(await read('wind-value'),'Unavailable');
      await p.click('#switch-mode');
      await p.waitForSelector('#app-root[data-mode=simulation]');
      await p.click('#share-view');
      assert.equal(new URL(p.url()).searchParams.get('mode'),'simulation');
      await p.reload();
      await p.waitForSelector('#scrub[aria-valuetext]',{state:'attached'});
      assert.match(await read('sim-badge'),/Simulation/);
      // Detached iframe links still provide the standalone header and normal navigation.
      await p.goto(url+'?embed=woodblock&layout=v1#simulation');
      await p.waitForSelector('#app-root[data-mode=simulation] h1');
      assert.equal(new URL(p.url()).search,'');
      await p.click('#switch-mode');
      await p.waitForSelector('#app-root[data-mode=live]');
      await p.goto(url+'models.html?embed=woodblock&layout=v1');
      await p.getByRole('link',{name:/Live Map/}).click();
      await p.waitForSelector('#app-root[data-mode=live] h1');
      await p.goto(url+'#unknown');
      await p.waitForSelector('#app-root[data-mode=live]');
      assert.deepEqual(errors,[]);
      console.log(mobile?'Mobile':'Desktop','grid journey passed');
      await p.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
