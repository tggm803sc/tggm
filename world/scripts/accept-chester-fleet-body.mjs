import {chromium} from 'playwright';import {createServer} from 'vite';import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';import {resolve} from 'node:path';import {createHash} from 'node:crypto';
const out=resolve(process.argv[2]||'artifacts/fleet-visual');await mkdir(out,{recursive:true});
const root=resolve(process.cwd()),qa=resolve(root,'qa');await mkdir(qa,{recursive:true});
const baseline=await readFile(resolve(qa,'original-chester-traffic-fleet.js'));
assert.equal(createHash('sha256').update(baseline).digest('hex'),'b17450a21f3c5d083d3ef7040eacde59eecf43c1dd39570670939e4931eddd97');
await writeFile(resolve(qa,'fleet-visual.html'),'<html><body style="margin:0;background:#15181d"><div id="host"></div><script type="module" src="/scripts/fleet-visual-render.mjs"></script></body></html>');
const server=await createServer({root,configFile:false,server:{host:'127.0.0.1',port:4179,strictPort:true}});await server.listen();
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const receipt={status:'HOLD',scope:'actual Three.js renderer, same real HDR and fixed camera, all five authored ambient vehicles; exact previously verified body baseline; not physical TV',baselineCommit:'1fb7dc0c5fcd61b031ae15b5d54b0415773b8d06',frames:[],errors:[],external:[]};
try{const page=await browser.newPage({viewport:{width:960,height:640},serviceWorkers:'block'});
page.on('pageerror',e=>receipt.errors.push(String(e)));page.on('console',e=>{if(e.type()==='error')receipt.errors.push(e.text())});
await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin==='http://127.0.0.1:4179'||['blob:','data:'].includes(u.protocol))return r.continue();receipt.external.push(u.origin);return r.abort()});
await page.goto('http://127.0.0.1:4179/qa/fleet-visual.html');await page.waitForFunction(()=>window.fleetReady===true,null,{timeout:60000});
for(const kind of ['sedan','pickup','suv','cruiser','van'])for(const view of ['three-quarter','wheel-side']){
 const pair=[];
 for(const side of ['before','after']){
  const frame=await page.evaluate(([k,s,v])=>window.renderFleet(k,s,v),[kind,side,view]);
  const file=kind+'-'+view+'-'+side+'.png';await page.locator('canvas').screenshot({path:resolve(out,file)});
  const record={kind,view,side,file,...frame};receipt.frames.push(record);pair.push(record);
 }
 for(const f of pair){
  assert.equal(f.submissions.length,3);assert.ok(f.submissions.every(x=>!x.contextLost));
  assert.deepEqual(f.submissions[1],f.submissions[2],'two warm submissions must stabilize');
  assert.equal(f.calls,f.expected.calls,'actual warm draw count equals original mesh batches + floor');
  assert.equal(f.triangles,f.expected.triangles,'actual warm triangles equal full measured source submission + floor');
  assert.ok(f.calls-1<=13&&f.triangles-2<2200,'unchanged fleet draw and triangle budgets, floor excluded');
 }
 assert.deepEqual(pair[0].camera,pair[1].camera);assert.deepEqual(pair[0].quaternion,pair[1].quaternion);assert.equal(pair[0].calls,pair[1].calls,'actual equal warm calls, never loosened');
 }
assert.deepEqual(receipt.errors,[]);assert.deepEqual(receipt.external,[]);assert.equal(receipt.frames.length,20);receipt.status='PASS';
}finally{await browser.close();await server.close();await writeFile(resolve(out,'visual-receipt.json'),JSON.stringify(receipt,null,2));}
