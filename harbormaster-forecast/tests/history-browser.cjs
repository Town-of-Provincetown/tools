// Use the real #250 synthetic contract in an isolated, offline browser origin.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

(async()=>{
  const fixtures=path.resolve(process.argv[2]);
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const width of [390,1280]){
      const page=await browser.newPage({viewport:{width,height:800}});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',route=>{
        const {pathname}=new URL(route.request().url());
        if(pathname==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>select{max-width:100%}label,output{display:block}</style><main></main>'});
        if(/^\/history(-panel)?\.mjs$/.test(pathname)) return route.fulfill({path:path.join(__dirname,'..',pathname),contentType:'text/javascript'});
        return route.abort();
      });
      await page.goto('https://history.invalid/');
      const data=Object.fromEntries(['index.json',...fs.readdirSync(path.join(fixtures,'objects')).map(x=>'objects/'+x)].map(name=>[name,fs.readFileSync(path.join(fixtures,name),'utf8')]));
      await page.evaluate(async data=>{
        const {openFixture}=await import('/history.mjs');
        const {mountHistory}=await import('/history-panel.mjs');
        const source=await openFixture(url=>new Response(data[url.split('/history/v1/')[1]]));
        mountHistory(document.querySelector('main'),source,f=>window.frameResult=f);
      },data);
      await page.waitForFunction(()=>window.frameResult.mode==='fixture');
      assert.equal(await page.locator('li').count(),4);
      const valid=page.locator('select').first(),issue=page.locator('select').last();
      assert.match(await valid.innerText(),/EDT[\s\S]*EST/);
      await issue.selectOption({index:1});
      await page.waitForFunction(()=>window.frameResult.wind?.issued_at==='2026-11-01T01:00:00Z');
      await valid.selectOption({index:1});
      await page.waitForFunction(()=>window.frameResult.gauge?.valid_at==='2026-11-01T06:00:00Z');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.locator('input').fill('2026-10-31');
      await page.waitForFunction(()=>window.frameResult.mode==='empty');
      await page.locator('button').press('Enter');
      assert.equal(await page.evaluate(()=>window.frameResult.mode),'live');
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('History controls passed at',width);
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
