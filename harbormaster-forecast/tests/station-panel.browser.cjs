const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    for (const mode of ["live", "simulation"]) {
      const page = await browser.newPage({reducedMotion:'reduce'});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const at = '2026-12-23T18:15:00Z';
      await page.clock.setFixedTime(new Date(at));
      const nextHour = (Math.floor(Date.parse(at)/3600000)+1)*3600000;
      const validTime = new Date(nextHour).toISOString();
      await page.route('https://**/*', route => {
        if (new URL(route.request().url()).hostname !== 'api.water.noaa.gov') return route.abort();
        return route.fulfill({json:{forecast:{primaryName:'Tide Height', primaryUnits:'ft', issuedTime:at,
          data:[{validTime, primary:10.1, secondary:-999},
            {validTime:new Date(nextHour+3600000).toISOString(),primary:11.2}]}}});
      });
      await page.goto(new URL('harbormaster-forecast/?mode=' + mode, process.argv[2]).href);
      await page.waitForSelector("#scrub[aria-valuetext]", {state:"attached"});
      if (mode === "live") {
        await page.waitForFunction(() => document.querySelector("#obs-impact").textContent.includes("Select a local address"), null, {timeout:5000});
      }
      await page.fill('#address', '361 Commercial St');
      await page.press('#address', 'Tab');
      await page.locator('#station-observations summary').click();
      const impact = page.locator('#obs-impact');
      await page.waitForFunction(() => document.querySelector('#obs-impact').textContent.includes('selected reach'), null, {timeout:5000});
      const chart = page.locator('#station-hour');
      const values = page.locator('#station-values');
      await page.waitForSelector("#station-hour:enabled");
      await chart.focus();
      await page.keyboard.press('ArrowRight');
      assert.match(await values.textContent(),/10.10 ft/);
      assert.equal(await page.locator('#station-chart polyline').count(),1);
      await page.keyboard.press('ArrowRight');
      assert.match(await values.textContent(),/11.20 ft/);
      const text = await impact.textContent();
      assert.match(text, /Potential exposure/);
      if (mode === 'simulation') {
        const scenario = page.locator('#threshold');
        const before = await scenario.textContent();
        await page.selectOption('#extra', '4');
        assert.notEqual(await scenario.textContent(), before);
        assert.equal(await impact.textContent(), text);
      }
      await page.locator('#scrub').evaluate(slider => {
        slider.value = '99';
        slider.dispatchEvent(new Event('input'));
      });
      assert.equal(await impact.textContent(), text);
      assert.equal(await page.locator('#obs-mode-pill').textContent(), '1 of 5 available');
      assert.match(await values.textContent(),/11.20 ft/);
      await page.setViewportSize({width:390,height:844});
      // The map redraws in the next frame after a viewport change.
      await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth,
        null, {timeout:3000});
      await page.locator('#station-current').click();
      assert.match(await values.textContent(),/forecast · no sample/);
      assert.equal(await chart.inputValue(),'6');
      assert.deepEqual(errors, []);
      await page.close();
      console.log(mode, 'station comparison isolated from map controls');
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
