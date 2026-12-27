/** Actual existing identity viewer: original licensed female-suit and compatible
 * eight-part review on the same browser renderer. No game/save mutation. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { SAVE_KEY } from '../src/world/save.js';
const [entry,out,mode='qa']=process.argv.slice(2),url=new URL(entry);
assert.equal(url.hostname,'127.0.0.1');assert.ok(['qa','production'].includes(mode));await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:1240,height:900},serviceWorkers:'block',deviceScaleFactor:1});
const errors=[],external=[],consoleErrors=[];
await context.route('**/*',route=>{const target=new URL(route.request().url());if(target.origin===url.origin||['data:','blob:'].includes(target.protocol))return route.continue();external.push(target.origin);return route.abort();});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});page.setDefaultTimeout(90000);
async function load(q){
 const target=new URL(url);target.search=q;
 await page.goto(target.href,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__identityEvidence!==undefined);
 const result=await page.evaluate(()=>window.__identityEvidence);
 assert.equal(result.loaded,true,JSON.stringify(result));assert.equal(result.asset,'female-suit');assert.equal(result.license,'CC0-1.0');
 return result;
}
const receipt={mode,actualBrowser:true,viewer:'identity.html',screenshots:[],renders:[]};
try{
 const original=await load('?asset=female-suit');assert.equal(await page.evaluate(()=>typeof window.__femaleSuitBatchQA),'undefined');
 const defaultParts=await page.evaluate(()=>{let count=0;window.__identityFigure.model.traverse(n=>{if(n.isSkinnedMesh)count++;});return count;});
 assert.equal(defaultParts,10);receipt.original=original;receipt.defaultParts=defaultParts;
 receipt.originalInventory=await page.evaluate(()=>{const rows=[];window.__identityFigure.model.traverse(n=>{if(n.isSkinnedMesh)rows.push({name:n.name,parent:n.parent?.name,material:n.material?.name,surface:n.material?.userData?.tggCastVisual,vertices:n.geometry.attributes.position.count,triangles:n.geometry.index.count/3,joints:n.skeleton.bones.length,attributes:Object.entries(n.geometry.attributes).map(([name,a])=>({name,interleaved:!!a.isInterleavedBufferAttribute,typed:(a.isInterleavedBufferAttribute?a.data.array:a.array).constructor.name,normalized:a.normalized,stride:a.data?.stride??null,offset:a.offset??null,itemSize:a.itemSize})),bind:n.bindMatrix.toArray()});});return rows;});
 console.log('ACTUAL FEMALE INVENTORY '+JSON.stringify(receipt.originalInventory));
 await load('?asset=female-suit&qa=female-suit-batch');
 if(mode==='production'){
   assert.equal(await page.evaluate(()=>typeof window.__femaleSuitBatchQA),'undefined','production query never activates QA');
 }else{
   const report=await page.evaluate(()=>({batch:window.__femaleSuitBatchQA?.report,poses:window.__femaleSuitBatchQA?.poseReport}));
   assert.ok(report.batch);assert.equal(report.batch.beforeParts,10);assert.equal(report.batch.afterParts,8);assert.equal(report.batch.triangles,6482);
   assert.equal(report.poses.length,9);
   for(const p of report.poses){assert.ok(p.vertices>0&&p.maxPosition<=1e-4&&p.maxNormal<=1e-4);}
   assert.deepEqual([...new Set(report.poses.map(x=>x.role))],['idle','walk','talk']);
   receipt.bindAndSkin=report;
   for(const role of ['idle','walk','talk']){
     const render=await page.evaluate(role=>window.__femaleSuitBatchQA.compareRender(role,.45),role);
     assert.equal(render.beforePose.clip,render.afterPose.clip);assert.equal(render.beforePose.time,render.afterPose.time);
     assert.equal(render.pairs.length,3);
     for(const row of render.pairs){
       assert.ok(row.nonBackground>500,'actual nonblank rendered view');
       assert.equal(row.beforeCalls-row.afterCalls,2,'two real draw calls removed');
       assert.equal(row.beforeTriangles,row.afterTriangles,'same rendered triangles');
       assert.ok(row.beforeTriangles>=6482,'full authored model rendered');
       assert.ok(row.meanAbs<=.1&&row.changedFraction<=.001,'actual pixel parity '+JSON.stringify(row));
     }
     receipt.renders.push(render);
     for(const state of ['before','after']){
       await page.evaluate(({state,role})=>window.__femaleSuitBatchQA.showPose(state,role,.45),{state,role});
       const img=await page.screenshot({path:out+'/'+role+'-'+state+'.jpg',type:'jpeg',quality:90});
       const hash=createHash('sha256').update(img).digest('hex');receipt.screenshots.push({role,state,hash});
       if(role==='walk'){const raw=img.toString('base64');for(let i=0;i<raw.length;i+=10000)console.log('FEMALE FRAME '+state+' '+i+' '+raw.slice(i,i+10000));}
     }
   }
   assert.deepEqual(await page.evaluate(()=>window.__femaleSuitBatchQA.restore()),{originalParts:10,restored:true});
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 if(mode==='qa')assert.ok(consoleErrors.some(x=>/InterleavedBufferAttributes are not supported/.test(x)),'actual original utility rejection retained');
 receipt.consoleErrors=consoleErrors;
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),null);
 await writeFile(out+'/'+mode+'-receipt.json',JSON.stringify(receipt,null,2));
 console.log('FEMALE ACTUAL '+JSON.stringify(receipt));
}catch(error){console.log('FEMALE HOLD '+JSON.stringify({error:String(error),evidence:await page.evaluate(()=>window.__identityEvidence),status:await page.locator('#status').innerText(),errors,external,consoleErrors}));await page.screenshot({path:out+'/'+mode+'-failure.jpg',type:'jpeg'});throw error;}
finally{await browser.close();}
