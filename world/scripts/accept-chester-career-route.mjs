/** Native Chromium controller proof. Each named station is seeded in its own
 * disposable context using the previous station's actual saved receipt.
 * Road travel between stations is not replayed; court and park walks are. */
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { chesterCareerView } from '../src/world/chester-career-route.js';
import { CHESTER_STATE_PARK_TRAIL } from '../src/world/game/chester-state-park-trail.js';

const [entry,out='chester-career-route-proof.json']=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.protocol,'http:');
assert.equal(url.searchParams.get('qa'),'family-house');
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester route QA'}),
  backgroundId:'graft',careerId:'artist',now:20});
let career=skipMovingDay(createCareerSave({profile,now:21}).save,22).save;
career.settings={...career.settings,reducedMotion:true,sound:false,profile:'mobile-low'};
career.world.day=2;career.world.hour=16;
const startingCash=career.profile.cash,startingRep=career.profile.reputation;
const canonical='tgg-world:saves:v1',qa='tgg-world:qa:family-house:saves:v1';
const sentinel='Do not rewrite regular save from Chester route QA.';
const outcomes=[], errors=[], external=[];
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try {
  for(let index=0;index<6;index++){
    const sceneId=index===0?'scene-family-home':'scene-neighborhood';
    const row=chesterCareerView(career,{sceneId,stateParkTrail:CHESTER_STATE_PARK_TRAIL}).current;
    assert.ok(row?.point);
    const {x,z}=row.point;
    const staged=withWorldPosition(career,{version:1,sceneId,mode:'foot',player:{x,y:.12,z,heading:0},vehicle:null,seatId:null});
    const cache=new Map();
    assert.equal(writeSave(staged,{getItem:key=>cache.get(key)??null,setItem:(key,value)=>cache.set(key,value)}).ok,true);
    const context=await browser.newContext({viewport:{width:950,height:560},reducedMotion:'reduce',serviceWorkers:'block',
      storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
        {name:qa,value:cache.get(SAVE_KEY)},{name:canonical,value:sentinel},
      ]}]},
    });
    try {
      await context.addInitScript(()=>{
        const buttons=Array.from({length:17},()=>({pressed:false,value:0,touched:false}));
        const pad={index:0,connected:true,id:'QA virtual Xbox 360',mapping:'standard',axes:[0,0,0,0],buttons};
        Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
        window.__chesterRouteTestPad=pad;
      });
      await context.route('**/*',route=>{
        const dest=new URL(route.request().url());
        if(dest.origin===url.origin||['data:','blob:'].includes(dest.protocol))return route.continue();
        external.push(dest.href);return route.abort();
      });
      const page=await context.newPage();
      page.on('pageerror',err=>errors.push(err.message));
      page.setDefaultTimeout(50_000);
      const state=()=>page.evaluate(()=>window.__TGG_WORLD__?.save);
      const resume=async()=>{
        await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
        await page.waitForFunction(sceneId=>window.__TGG_WORLD__?.session?.debugPose().scene===sceneId,sceneId);
        await page.waitForFunction(()=>document.body.classList.contains('w-controller'));
      };
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      await resume();
      const card=page.getByRole('complementary',{name:'Chester Local Set'});
      await card.waitFor();
      assert.equal(await card.getAttribute('data-stage'),row.id);
      assert.match(await page.locator('.w-prompt-label').textContent(),/E \/ ACT \/ A/);
      if(index===0){
        await page.keyboard.press('p');
        const phone=page.getByRole('dialog',{name:'Phone'});
        await phone.getByRole('button',{name:'Phone home',exact:true}).click();
        await phone.getByRole('button',{name:/^Missions(?:\b|\s)/i}).first().click();
        const phoneRoute=phone.getByRole('region',{name:'Chester Local Set'});
        await phoneRoute.getByRole('button',{name:'Pin Chester stop',exact:true}).click();
        await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().navigation.target==='chester-career:collect-kit');
        assert.equal((await state()).world.chesterCareerRoute?.receipts?.['collect-kit'],undefined);
      }

      const actual=await page.evaluate(({row})=>{
        const session=window.__TGG_WORLD__.session,pad=window.__chesterRouteTestPad;
        const advance=seconds=>{for(let left=seconds;left>1e-7;){
          const step=Math.min(.075,left);session.debugTick(step);left-=step;
        }};
        const press=()=>{
          pad.buttons[0]={pressed:true,value:1,touched:true};advance(.012);
          pad.buttons[0]={pressed:false,value:0,touched:false};advance(.012);
        };
        const walk=point=>{
          const poseNow=()=>session.debugPose().player;
          for(let tries=0;tries<960;tries++){
            const pose=poseNow(),dx=point.x-pose.x,dz=point.z-pose.z,distance=Math.hypot(dx,dz);
            if(distance<=point.radius*.51){pad.axes[0]=pad.axes[1]=0;session.debugTick(.035);return pose;}
            const target=Math.atan2(dx,dz),heading=pose.yaw+pose.orbitYaw;
            const angle=Math.atan2(Math.sin(target-heading),Math.cos(target-heading));
            pad.axes[0]=Math.abs(angle)<.16?0:-Math.sign(angle)*Math.min(1,.15+Math.abs(angle)*1.1);
            pad.axes[1]=Math.abs(angle)>.37?0:distance>2?-1:-.65;
            session.debugTick(.035);
          }
          pad.axes[0]=pad.axes[1]=0;throw new Error('Walk stalled at '+JSON.stringify({point,pose:poseNow()}));
        };
        press();
        const poses=[];
        if(row.type==='beat'){
          let seconds=.012;
          for(const stamp of row.beats) {
            advance(stamp-seconds-.012);press();seconds=stamp+.012;
          }
          advance(row.seconds-seconds+.1);
        } else if(row.type==='walk'||row.type==='setup'){
          // Each waypoint is reached by the normal analog movement path and
          // actual capsule, not session relocation or a synthetic arrival.
          for(const point of row.targets)poses.push(walk(point));
          if(row.type==='setup')press();
        }
        return {pose:session.debugPose().player,poses,
          receipt:window.__TGG_WORLD__.save.world.chesterCareerRoute?.receipts?.[row.id],
          panel:document.querySelector('.w-chester-route-card')?.textContent,
        };
      },{row});
      console.log(row.id,JSON.stringify({receipt:actual.receipt,position:actual.pose,walked:actual.poses.length}));
      assert.equal(actual.receipt?.id,row.id,JSON.stringify(actual));
      career=await state();
      assert.equal(career.profile.id,profile.id);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),canonical),sentinel);
      outcomes.push({id:row.id,receipt:actual.receipt,playedWithA:true,physicalGateCount:actual.poses.length});
      if(index===0||index===4||index===5){
        await page.reload({waitUntil:'domcontentloaded'});
        await resume();
        const restored=await state();
        assert.deepEqual(restored.world.chesterCareerRoute,career.world.chesterCareerRoute);
        assert.equal(restored.profile.cash,career.profile.cash);
        assert.equal(restored.profile.reputation,career.profile.reputation);
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),canonical),sentinel);
      }
    } finally { await context.close(); }
  }
  assert.equal(career.profile.cash,startingCash+86);
  assert.equal(career.profile.reputation,startingRep+7);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await writeFile(out,JSON.stringify({outcomes,virtualXbox:true,
    fixtures:'Each station spawned from previous legitimate saved receipt; inter-station roads not replayed.',
    checkpointReload:true,regularSaveUntouched:true,noOffOriginRequests:true},null,2));
  console.log('PASS Chester local route: six native stations, grounded trail, one-time payout and ordinary Continue');
} finally { await browser.close(); }
