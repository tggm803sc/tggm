import {chromium} from 'playwright';import {createServer} from 'vite';import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';import {resolve} from 'node:path';import {createHash} from 'node:crypto';
const out=resolve(process.argv[2]||'artifacts/fleet-visual');await mkdir(out,{recursive:true});
const root=resolve(process.cwd()),qa=resolve(root,'qa');await mkdir(qa,{recursive:true});
const baseline=await readFile(resolve(qa,'original-chester-traffic-fleet.js'));
assert.equal(createHash('sha256').update(baseline).digest('hex'),'8f7f5490f69d14e28f22f977bf2fa37298a0e0078e5c6fc7888f7495ef9e78da');
await writeFile(resolve(qa,'fleet-visual.html'),'<html><body style="margin:0;background:#15181d"><div id="host"></div><script type="module" src="/scripts/fleet-visual-render.mjs"></script></body></html>');
const server=await createServer({root,configFile:false,server:{host:'127.0.0.1',port:4179,strictPort:true}});await server.listen();
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const receipt={status:'HOLD',scope:'actual Three.js renderer, same real HDR and fixed camera, all five authored ambient vehicles; not physical TV',frames:[],errors:[],external:[]};
try{const page=await browser.newPage({viewport:{width:960,height:640},serviceWorkers:'block'});
page.on('pageerror',e=>receipt.errors.push(String(e)));page.on('console',e=>{if(e.type()==='error')receipt.errors.push(e.text())});
await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin==='http://127.0.0.1:4179'||['blob:','data:'].includes(u.protocol))return r.continue();receipt.external.push(u.origin);return r.abort()});
await page.goto('http://127.0.0.1:4179/qa/fleet-visual.html');await page.waitForFunction(()=>window.fleetReady===true,null,{timeout:60000});
for(const kind of ['sedan','pickup','suv','cruiser','van'])for(const view of ['three-quarter','wheel-side']){
 let prior=null;for(const side of ['before','after']){const frame=await page.evaluate(([k,s,v])=>window.renderFleet(k,s,v),[kind,side,view]);assert.ok(!frame.contextLost&&frame.calls>0&&frame.triangles>0);if(prior){assert.deepEqual(frame.camera,prior.camera);assert.deepEqual(frame.quaternion,prior.quaternion);assert.equal(frame.calls,prior.calls)}else prior=frame;
 const file=kind+'-'+view+'-'+side+'.png';await page.locator('canvas').screenshot({path:resolve(out,file)});receipt.frames.push({kind,view,side,file,...frame});
 }}
assert.deepEqual(receipt.errors,[]);assert.deepEqual(receipt.external,[]);assert.equal(receipt.frames.length,20);receipt.status='PASS';
}finally{await browser.close();await server.close();await writeFile(resolve(out,'visual-receipt.json'),JSON.stringify(receipt,null,2));}
