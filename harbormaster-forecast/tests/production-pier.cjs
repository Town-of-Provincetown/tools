// Signed-out comparison against the live public release. No intercepted responses.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const [expected,target]=process.argv.slice(2);
assert.match(expected,/^[a-f0-9]{64}$/);
assert.match(target,/^\d{4}-\d\d-\d\dT\d\d:(00|15|30|45):00Z$/);
const origin='https://town-of-provincetown.github.io/',direct=origin+'tools/harbormaster-forecast/',shell=origin+'woodblock/#/harbormaster-forecast';
(async()=>{
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
const results=[];
const m=await b.newPage();
const errors=[];
m.on('pageerror',e=>errors.push(e.message));
await m.goto(direct+'models.html',{waitUntil:'domcontentloaded'});
await m.waitForFunction(()=>document.querySelector('#wind .record')&&document.querySelector('#wind').innerText.includes(' kt'));
const start=await m.evaluate(()=>Math.floor(Date.now()/900000)*900000);
assert.equal(await m.locator('#cursor').inputValue(),'0');
const steps=(Date.parse(target)-start)/900000;
assert(steps>=0&&steps<=192);
await m.locator('#cursor').fill(String(steps));
const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
assert.equal(await m.textContent('#time'),fmt.format(new Date(target)));
const rows=await m.locator('#wind .record,#waves .record,#pressure .record').allInnerTexts();
const nums=str=>str.split('\n')[1].match(/-?\d+(\.\d+)?/g).map(Number);
const speed=nums(rows.find(r=>r.startsWith('ECMWF IFS')&&r.includes(' kt')))[0];
const press=nums(rows.find(r=>r.startsWith('ECMWF IFS')&&r.includes(' hPa')))[0];
const waves=nums(rows.find(r=>r.startsWith('GFS-Wave')))[0];

for(const url of [direct,shell]){
 const p=await b.newPage({viewport:{width:1360,height:960},reducedMotion:'reduce'});
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url+'?time='+encodeURIComponent(target)+'&view=harbor',{waitUntil:'domcontentloaded'});
 const a=url===shell?p.frameLocator('main iframe[src*="harbormaster-forecast"]:not([hidden]):visible'):p;
 const q=s=>a.locator(s);
 await q('#app-root[data-edition="'+expected+'"]').waitFor({timeout:45000});
 await q('#scrub[data-utc="'+target+'"]').waitFor({state:'attached'});
 const vals=await q('#app-root').evaluate(n=>Object.fromEntries(['wind-value','press-val','wave-val','reading','sim-badge','run-details'].map(id=>[id,n.ownerDocument.getElementById(id).innerText])));
 assert.match(vals.reading,/MacMillan Pier/);
 assert.equal(vals['sim-badge'],'Live forecast');
 assert.equal(Number(vals['wind-value'].match(/([.\d]+) kt/)[1]),speed);
 assert.ok(Math.abs(parseFloat(vals['press-val'])-press)<0.051);
 assert.ok(Math.abs(parseFloat(vals['wave-val'])-waves)<0.051);
 results.push({url,vals});

}
assert.deepEqual(errors,[]);
const report={at:new Date().toISOString(),target,expected,speed,press,waves,results,rows};
console.log(JSON.stringify(report,null,2));
} finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
