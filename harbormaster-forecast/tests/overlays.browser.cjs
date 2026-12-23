const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const url = new URL('harbormaster-forecast/', process.argv[2]).href;

async function exercise(browser, mobile, fallback = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  const click = (sel) => (mobile ? page.tap(sel) : page.click(sel));
  if (fallback) await page.route('**/maplibre-gl.js', (route) => route.abort());
  await page.route('**/*.pmtiles', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.goto(url);
  await page.waitForSelector('#scrub[aria-valuetext]', { state: 'attached' });
  await click('#overlays summary');
  if (fallback) {
    await page.waitForLoadState('networkidle');
    assert.match(await page.textContent('#overlay-status'), /require WebGL/);
    await click('#inspect-center');
  } else {
    await page.waitForSelector('#overlay-grass');
    const mapState = () =>
      page.evaluate(() => {
        const c = window.__map.getCenter();
        return [
          c.lng.toFixed(5),
          c.lat.toFixed(5),
          window.__map.getZoom().toFixed(2),
          document.querySelector('#reading').innerText,
          document.querySelector('#clock').innerText,
        ];
      });
    await page.fill('#address', '361 Commercial St');
    await page.press('#address', 'Tab');
    const before = await mapState();
    if (mobile) await click('#overlay-grass');
    else await page.press('#overlay-grass', 'Space');
    await page.press('[aria-label="Eelgrass opacity"]', 'ArrowLeft');
    assert.equal(
      await page.evaluate(() => window.__map.getLayoutProperty('forecast-eelgrass', 'visibility')),
      'visible',
    );
    assert.equal(
      await page.evaluate(() => window.__map.getPaintProperty('forecast-eelgrass', 'fill-opacity')),
      (0.32 * 99) / 100,
    );
    for (const [style, group] of [
      ['nautical', 'depth'],
      ['satellite', 'aerial'],
      ['terrain', 'relief'],
      ['forecast', 'shore'],
    ]) {
      await click('[data-style="' + style + '"]');
      await page.waitForSelector('#overlay-' + group);
      if (style === 'nautical')
        assert.match(await page.textContent('#style-warning'), /not for navigation/i);
      if (style === 'terrain') assert.match(await page.textContent('#style-warning'), /NAVD88/);
    }
    assert.deepEqual(await mapState(), before);
    await click('#share-view');
    assert.equal(new URL(page.url()).searchParams.get('overlays'), 'grass:1:99');
    await page.reload();
    await page.waitForSelector('#overlay-grass', { state: 'attached' });
    assert(await page.isChecked('#overlay-grass'));
    assert.equal(await page.inputValue('[aria-label="Eelgrass opacity"]'), '99');
    assert.match(await page.textContent('#inspector-fields'), /Parcel Link/);
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log({ mobile, fallback }, 'passed');
  await page.close();
}
(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    await exercise(browser, false);
    await exercise(browser, true);
    await exercise(browser, true, true);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
