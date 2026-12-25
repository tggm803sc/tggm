/** Existing City Hall exterior path: normal synthetic Xbox walk from disposable
 * Continue to outdoor historical marker and back. No portal/teleport/interior. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {OPERA_EXTERIOR_ID} from '../src/world/game/chester-opera-exterior-approach.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const world=buildConnectedChester({settings:{mobile:true,detail:'low'},streetFrame:true});
const plan=world.root.getObjectByName('chester-opera-exterior-approach').userData.plan;
assert.ok(plan&&plan.length>=7.5);
const heading=Math.atan2(plan.view.x-plan.start.x,plan.view.z-plan.start.z);
const profileResult=createPlayerProfile({avatar:defaultAvatarConfig({name:'Civic QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(profileResult.profile,JSON.stringify(profileResult));
const {profile}=profileResult;
const created=createCareerSave({profile:{...profile,cash:500},now:20});assert.ok(created.save);
const later=skipMovingDay(created.save,21);assert.ok(later.save);let save=later.save;
save={...save,settings:{...save.settings,sound:false,reducedMotion:true},world:{...save.world,hour:11,day:3}};
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{...plan.start,y:0,heading},vehicle:null,seatId:null});
const memory=new Map(),sentinel='ordinary-save-do-not-touch-opera-exterior';
assert.ok(writeSave(save,{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:960,height:640},reducedMotion:'reduce',serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
  {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}
 ]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox civic exterior QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__civicPad=pad;window.__TGG_GEO__=true;
 });
 const external=[],errors=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.setDefaultTimeout(95000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(id=>window.__TGG_WORLD__?.save?.profile?.id===id&&window.__TGG_WORLD__?.session?.sceneName==='neighborhood',profile.id);
 await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.()});
 await page.waitForFunction(()=>window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok&&r.parts?.some(p=>p.name==='census-rail-context'&&p.draws===2)),null,{timeout:95000});
 const before=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,position:window.__TGG_WORLD__.session.debugPose().player}));
 assert.ok(Math.hypot(before.position.x-plan.start.x,before.position.z-plan.start.z)<.30);
 const registered=await page.evaluate(id=>window.__TGG_WORLD__.session.debugChesterHeritage().find(p=>p.id===id),OPERA_EXTERIOR_ID);
 assert.ok(registered&&Math.hypot(registered.x-plan.view.x,registered.z-plan.view.z)<.02);
 async function walk(marks){
  return page.evaluate(async targets=>{
   const result=[],s=window.__TGG_WORLD__.session,axes=window.__civicPad.axes;
   try{
    for(const mark of targets){
     const began=performance.now();let maxY=-100,minY=100;
     for(;;){
      const {x,z,y,yaw,orbitYaw}=s.debugPose().player,dx=mark.x-x,dz=mark.z-z,range=Math.hypot(dx,dz);
      maxY=Math.max(maxY,y);minY=Math.min(minY,y);
      if(range<.18){axes[0]=axes[1]=0;result.push({id:mark.id,x,z,y,maxY,minY});break;}
      if(performance.now()-began>75000)throw Error('Normal exterior walk stuck near '+mark.id+' · '+x+'/'+z);
      const angle=Math.atan2(dx,dz)-yaw-orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
      axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;
      axes[1]=Math.abs(error)<.12?-Math.min(.8,Math.max(.35,range*.55)):0;
      await new Promise(requestAnimationFrame);
     }
    }
    return result;
   }finally{axes[0]=axes[1]=0;}
  },marks);
 }
 const mark=t=>({id:'civic-'+t,x:plan.start.x+(plan.view.x-plan.start.x)*t,z:plan.start.z+(plan.view.z-plan.start.z)*t});
 const outward=await walk([.2,.4,.6,.8,1].map(mark));
 await page.waitForFunction(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('Read City Hall exterior marker'),null,{timeout:15000});
 await page.evaluate(()=>Object.assign(window.__civicPad.buttons[2],{pressed:true,value:1,touched:true}));
 try{await page.getByText(/Built in 1890.91 in the Romanesque Revival style/i).first().waitFor({state:'visible',timeout:15000});}
 finally{await page.evaluate(()=>Object.assign(window.__civicPad.buttons[2],{pressed:false,value:0,touched:false}));}
 const jpeg=await page.screenshot({type:'jpeg',quality:72});await writeFile(out+'/city-hall-exterior-marker.jpg',jpeg);
 const returned=await walk([.8,.6,.4,.2,0].map(mark));
 assert.ok([...outward,...returned].every(p=>p.maxY<.35&&p.minY>-.2),'grounded route, no stair or terrain jump');
 const final=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,scene:window.__TGG_WORLD__.session.sceneName,position:window.__TGG_WORLD__.session.debugPose().player}));
 assert.equal(final.scene,'neighborhood');assert.equal(final.cash,before.cash);assert.deepEqual(final.entry,before.entry);
 assert.ok(Math.hypot(final.position.x-plan.start.x,final.position.z-plan.start.z)<.30);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={actualBrowser:true,normalSyntheticXbox:true,initialContinueOnly:true,exteriorOnly:true,geoEnabled:true,plan,outward,returned,cashUnchanged:true,entryUnchanged:true,regularSaveUntouched:true,externalRequests:0,pageErrors:0,screenshotSha256:createHash('sha256').update(jpeg).digest('hex')};
 await writeFile(out+'/city-hall-exterior-receipt.json',JSON.stringify(receipt,null,2));
 console.log('PASS Chester City Hall exterior walk '+JSON.stringify(receipt));
}finally{await browser.close();}
