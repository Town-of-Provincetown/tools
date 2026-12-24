const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const url = new URL('harbormaster-forecast/', process.argv[2]).href;

async function exercise(browser, mobile) {
  const p = await browser.newPage({viewport:mobile ? {width:390,height:844} : {width:1370,height:940},
    isMobile:mobile, hasTouch:mobile, reducedMotion:mobile?'reduce':'no-preference'});
  const errors=[];
  p.on('pageerror', e=>{ errors.push(e.message); console.error(e.message); });
  p.setDefaultTimeout(6000);
  const click = s => mobile ? p.tap(s) : p.click(s);
  const read = s => p.textContent('#'+s);
  const water = () => Promise.all(['total','astro','intervals','w-GFS'].map(read));
  const scrub = n => p.locator('#scrub').evaluate((slider,n)=>{
    slider.value=n; slider.dispatchEvent(new Event('input'));
  },n);
  await p.goto(url+'?mode=simulation');
  await p.waitForSelector('#scrub[aria-valuetext]',{state:'attached'});
  assert.equal(await p.getAttribute('[data-preset="street"]','aria-pressed'),'true');
  if (!mobile) await click('#play');
  assert.equal(await read('play'),'Play');
  await p.fill('#address','361 Commercial St');
  await p.press('#address','Tab');
  const property=await read('reading');
  assert.match(property,/Footprint/);
  await click('[aria-label="Map wind GFS"]');
  await click('.guide:has-text("GFS")');
  await click('#guide button');
  await click('[data-hours="48"]');
  await click('[data-layer="pressure"]');
  await click('[data-preset="new-england"]');
  assert.equal(await p.getAttribute('[data-preset="new-england"]','aria-pressed'),'true');
  assert.equal(await p.getAttribute('[data-preset="street"]','aria-pressed'),'false');
  await click('#plus');
  assert.equal(await p.getAttribute('[data-preset="new-england"]','aria-pressed'),'false');
  await click('[data-preset="new-england"]');
  await p.selectOption('#layer-options select','2');
  assert.equal(await p.locator('#legend-bar .pressure-scale').count(),1);
  await p.locator('#layer-options label:has-text("Shading") input').click();
  assert.equal(await p.locator('#legend-bar .pressure-scale').count(),0);
  await p.locator('#layer-options label:has-text("Shading") input').click();
  assert.equal(await p.locator('#legend-bar .pressure-scale').count(),1);
  await scrub(0);
  assert.match(await read('press-delta'),/Unavailable/);
  assert.match(await read('press-val'),/mb \(hPa\) · .* inHg/);
  await scrub(11);
  assert.match(await read('press-delta'),/Unavailable/);
  const first=await read('press-val');
  await scrub(12);
  assert.doesNotMatch(await read('press-delta'),/Unavailable/);
  assert.notEqual(first,await read('press-val'));
  let sawRisingPlus=false;
  for(const step of [12,24,36,48,56,64,76,88]) {
    await scrub(step);
    const d=await read('press-delta');
    assert.doesNotMatch(d,/-0\.0 mb|-0\.00 inHg/);
    if(/\+[0-9]/.test(d)) {
      assert.match(d,/\+[0-9]+\.[0-9] mb \(\+[0-9]+\.[0-9]{2} inHg\)/);
      sawRisingPlus=true;
    }
  }
  assert.equal(sawRisingPlus,true,'Expected rising pressure step with + signs on both mb and inHg');
  await p.selectOption('#layer-options select','8');
  await scrub(12);
  await click('[data-preset="harbor"]');
  assert.match(await read('caption'),/No isobar in view \(point reading active\)/);
  assert.match(await read('press-val'),/mb \(hPa\)/);
  await scrub(95);
  await p.press('#scrub','ArrowRight');
  assert.match(await read('clock'),/12:00 AM/);
  const before=await water();
  for(const region of ['north-atlantic','northeast','new-england','bay','harbor','town','street'])
    await click('[data-preset="'+region+'"]');
  for(const layer of ['water','wind','combined','pressure','waves']) {
    await click('[data-layer="'+layer+'"]');
    if(layer==='water') assert.match(await read('legend-bar'),/ft MLLW/);
    if(layer==='wind') {
      const isoCb=p.locator('#layer-options label:has-text("Pressure isobars") input');
      await isoCb.click();
      assert.equal(await p.locator('#layer-options select').count(),1);
      assert.match(await read('legend-bar'),/Pressure \(mb \/ hPa\)/);
      assert.deepEqual(await water(),before);
      await isoCb.click();
    }
    if(layer==='combined') {
      const waveToggle=p.locator('#layer-options label:has-text("Waves") input');
      await waveToggle.click();
      assert.match(await read('legend-bar'),/color shading uses Wind/);
      assert.match(await read('legend-bar'),/Outside model coverage/);
      assert.equal(await p.locator('#legend-bar .wave-scale').count(),0);
      for(const name of ['Wind','Water','Pressure','Waves']) await p.locator(`#layer-options label:has-text("${name}") input`).click();
      assert.match(await read('legend-bar'),/No map overlays selected/);
      for(const name of ['Wind','Water','Pressure']) await p.locator(`#layer-options label:has-text("${name}") input`).click();
    }
    if(layer==='waves') assert.match(await read('legend-bar'),/Outside model coverage/);
  }
  await click('#focus');
  assert.deepEqual(await water(),before);
  assert.equal(await read('reading'),property);
  assert.match(await read('clock'),/12:00 AM/);
  await click('[data-preset="bay"]');
  if(await p.locator('#wave-action button').count()) await click('#wave-action button:first-child');
  await click('#high');
  const tide=await water(), wave=await read('wave-val');
  assert.match(wave,/ft/);
  await click('[aria-label="Map wave ECMWF WAM"]');
  assert.match(await read('wave-model-lbl'),/WAM/);
  assert.notEqual(await read('wave-val'),wave);
  await click('[aria-label="Display wave DWD GWAM"]');
  assert.equal(await read('v-GWAM'),'Hidden');
  assert.deepEqual(await water(),tide);
  await click('[aria-label="Display wave DWD GWAM"]');
  assert.notEqual(await read('v-GWAM'),'Hidden');
  await click('#layer-options button:has-text("Wind waves")');
  assert.match(await read('wave-model-lbl'),/Wind waves/);
  const windWaveVal=await read('wave-val');
  assert.match(await read('wave-detail'),/From .* → toward/);
  await click('#layer-options button:has-text("Swell")');
  assert.match(await read('wave-model-lbl'),/Swell/);
  assert.notEqual(await read('wave-val'),windWaveVal);
  await click('#layer-options button:has-text("Total")');
  await click('#layer-options button:has-text("Swell")');
  await click('[aria-label="WAM · Open guide for ECMWF WAM"]');
  await click('#close-wave-guide');
  await click('#open-wave-guide');
  await click('#close-wave-guide');
  assert.deepEqual(await water(),tide);
  await click('#next');
  assert.match(await read('clock'),/11:00 AM/);
  if (mobile) {
    for (const sel of ['#low','[data-hours="24"]']) {
      await p.locator(sel).scrollIntoViewIfNeeded();
      const mapBox = await p.locator('#map').boundingBox();
      const btnBox = await p.locator(sel).boundingBox();
      assert.ok(mapBox.y + mapBox.height <= btnBox.y + 1, `Map should not occlude ${sel} on mobile`);
    }
  }
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(mobile?'mobile':'desktop',await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),'passed');
  await p.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {for(const mobile of [false,true]) await exercise(browser,mobile);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
