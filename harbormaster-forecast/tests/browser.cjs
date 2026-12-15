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
  await p.goto(url);
  await p.waitForSelector('#scrub[aria-valuetext]',{state:'attached'});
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
  await p.selectOption('#layer-options select','2');
  await scrub(0);
  assert.match(await read('press-delta'),/Unavailable/);
  const first=await read('press-val');
  await scrub(12);
  assert.doesNotMatch(await read('press-delta'),/Unavailable/);
  assert.notEqual(first,await read('press-val'));
  await scrub(95);
  await p.press('#scrub','ArrowRight');
  assert.match(await read('clock'),/12:00 AM/);
  const before=await water();
  for(const region of ['north-atlantic','northeast','new-england','bay','harbor','town','street'])
    await click('[data-preset="'+region+'"]');
  for(const layer of ['water','wind','combined','pressure','waves']) await click('[data-layer="'+layer+'"]');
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
  await click('#layer-options button:has-text("Swell")');
  await click('[aria-label="Open guide for ECMWF WAM"]');
  await click('#close-wave-guide');
  await click('#open-wave-guide');
  await click('#close-wave-guide');
  assert.deepEqual(await water(),tide);
  await click('#next');
  assert.match(await read('clock'),/11:00 AM/);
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
