const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const at = new Date().toISOString();
    const validTime = new Date(Date.now() + 30 * 60000).toISOString();
    await page.route('https://**/*', route => {
      if (new URL(route.request().url()).hostname !== 'api.water.noaa.gov') return route.abort();
      return route.fulfill({json:{forecast:{primaryName:'Tide Height', primaryUnits:'ft', issuedTime:at,
        data:[{validTime, primary:10.1, secondary:-999}]}}});
    });
    await page.goto(new URL('harbormaster-forecast/', process.argv[2]).href);
    await page.locator('#station-observations summary').click();
    const impact = page.locator('#obs-impact');
    await page.waitForFunction(() => document.querySelector('#obs-impact').textContent.includes('selected reach'), null, {timeout:5000});
    const text = await impact.textContent();
    assert.match(text, /Potential exposure/);
    const scenario = page.locator('#threshold');
    const before = await scenario.textContent();
    await page.selectOption('#extra', '4');
    assert.notEqual(await scenario.textContent(), before);
    assert.equal(await impact.textContent(), text);
    await page.locator('#scrub').evaluate(slider => {
      slider.value = '99';
      slider.dispatchEvent(new Event('input'));
    });
    assert.equal(await impact.textContent(), text);
    assert.equal(await page.locator('#obs-mode-pill').textContent(), '1 of 5 available');
    assert.deepEqual(errors, []);
    console.log('Station comparison isolated from simulation controls');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
