/** Rendered Chester trail, normal synthetic Xbox axes, one staged start.
 * The test never changes the player pose after staging the trail approach. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {CHESTER_STATE_PARK_TRAIL} from '../src/world/game/chester-state-park-trail.js';

const [entry,out]=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Local Park QA'}),backgroundId:'graft',careerId:'producer',now:10});
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.settings={...save.settings,sound:false,reducedMotion:true,profile:'mobile-low'};
const memory=new Map(),sentinel='ordinary-save-do-not-write-state-park';
assert.ok(writeSave(save,{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||process.env.TGG_CHROMIUM,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try{
  const context=await browser.newContext({viewport:{width:900,height:640},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  await context.addInitScript(()=>{
    const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox for park QA',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
    window.__parkTestAxes=pad.axes;
  });
  const external=[],errors=[];
  await context.route('**/*',route=>{
    const req=new URL(route.request().url());
    if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();
    external.push(req.origin);return route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(75_000);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(id=>window.__TGG_WORLD__?.save?.profile?.id===id&&window.__TGG_WORLD__?.session,profile.id);
  const [start,...marks]=CHESTER_STATE_PARK_TRAIL;
  const staged=await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.restoreWorldPosition({
    version:1,sceneId:'scene-neighborhood',mode:'foot',
    player:{x,z,y:.13,heading:0},vehicle:null,seatId:null,
  }),start);
  assert.equal(staged.restored,true);
  const reached=await page.evaluate(async marks=>{
    const results=[],session=window.__TGG_WORLD__.session,axes=window.__parkTestAxes;
    try {
      for(const mark of marks){
        const start=performance.now();
        for(;;){
          const {x,z,y,yaw,orbitYaw}=session.debugPose().player;
          const dx=mark.x-x,dz=mark.z-z,range=Math.hypot(dx,dz);
          if(range<.7){results.push({id:mark.id,x,y,z});axes[0]=axes[1]=0;break;}
          if(performance.now()-start>70_000)throw Error('Forward walk timed out near '+mark.id+' at '+x+'/'+z);
          const error=Math.atan2(Math.sin(Math.atan2(dx,dz)-yaw-orbitYaw),Math.cos(Math.atan2(dx,dz)-yaw-orbitYaw));
          axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;
          axes[1]=Math.abs(error)<.42?-Math.min(1,Math.max(.50,range*.55)):0;
          await new Promise(requestAnimationFrame);
        }
      }
      return results;
    }finally{axes[0]=axes[1]=0;}
  },marks);
  assert.equal(reached.at(-1).id,'park-lookout');
  assert.ok(Math.max(...reached.map(x=>x.y))<.35,'The walk remains grounded');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  await page.screenshot({path:out+'/chester-state-park-lookout.png'});
  await writeFile(out+'/chester-state-park-trail.json',JSON.stringify({startStaged:true,movement:'ordinary gamepad frames',reached,regularSaveUntouched:true,external,errors},null,2));
  console.log('PASS State Park: normal synthetic Xbox walk from Main Street to the lakeside lookout');
}finally{await browser.close();}
