// Local QA career only. Drive the actual session's walking solver with a
// simulated Xbox stick; never dispatch a cast checkpoint or edit progress.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import { skipMovingDay } from '../src/world/entry.js';
import { LORD_G_RUN as route } from '../src/world/game/lord-g-midnight-run.js';
import { I277_EXIT_PATH } from '../src/world/data/i277-connector.js';
import { i277RampPoints } from '../src/world/game/i277-connector.js';

const [address,out]=process.argv.slice(2),url=new URL(address);
assert.equal(url.origin,`http://127.0.0.1:${url.port}`);
await mkdir(out,{recursive:true});
const marker='ordinary-career-untouched-lord-g-midnight-run';
const qa='tgg-world:qa:family-house:saves:v1';
const save=skipMovingDay(createCareerSave({profile:{id:'midnight-run-qa',name:'Jordan',nickname:'Local',cash:1400,careerId:'producer'}}).save,21).save;
save.world.hour=22;save.world.timeOfDay='night';
save.world.entry={...save.world.entry,stage:'corridor',vehicleId:'family-sedan',starterGaragePending:false,movingDay:{...save.world.entry?.movingDay,firstNightClosed:true}};
save.settings={...save.settings,displayProfile:'mobile-low',sound:false,reducedMotion:true};
const storage=new Map();
assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:route.startScene,mode:'foot',
  player:{x:-9.25,y:.113,z:46.8,heading:0},vehicle:{...route.leaveBay,id:'family-sedan'},seatId:null}),
{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:880,height:520},storageState:{cookies:[],origins:[
  {origin:url.origin,localStorage:[{name:qa,value:storage.get(SAVE_KEY)},{name:SAVE_KEY,value:marker}]},
]}});
await context.addInitScript(()=>{
  window.__TGG_GEO__=false; // No optional geographic downloads in this disposable replay.
  window.lordPad={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.lordPad]});
});
const page=await context.newPage();page.setDefaultTimeout(60_000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const snapshot=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugCarolinasCast().progress);
// The menu poll is throttled to 70 ms even on a 60 Hz display.
const frames=()=>page.evaluate(()=>new Promise(resolve=>{const start=performance.now();const frame=t=>t-start<100?requestAnimationFrame(frame):resolve();requestAnimationFrame(frame);}));
const dialog=page.locator('.w-dialogue[data-pad-choice]');
async function press(index,until){
  if((index===2||index===0)&&await dialog.isVisible())
    await page.locator('.w-dialogue[data-pad-choice][data-pad-ready]').waitFor();
  const set=pressed=>page.evaluate(([n,on])=>Object.assign(window.lordPad.buttons[n],{pressed:on,value:Number(on)}),[index,pressed]);
  await set(true);try{if(until)await until();else await frames();}finally{await set(false);await frames();}
}
async function resume(){
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene);
  await page.locator('.w-loadscreen').waitFor({state:'hidden'});
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.();});
}
async function walk(x,z){
  for(let attempt=0;attempt<12;attempt++){
    const pose=await page.evaluate(({x,z})=>{
      const s=window.__TGG_WORLD__.session;
      for(let i=0;i<24;i++){
        const p=s.debugPose().player,gap=Math.hypot(x-p.x,z-p.z);
        if(gap<.21)break;
        s.debugFace(Math.atan2(x-p.x,z-p.z));
        window.lordPad.axes[1]=gap<.7?-.54:-1;s.debugTick(.042);
      }
      window.lordPad.axes[1]=0;s.debugTick(.042);
      return s.debugPose();
    },{x,z});
    assert.ok([route.startScene,route.endScene].includes(pose.scene));
    if(Math.hypot(pose.player.x-x,pose.player.z-z)<.29)return;
    await frames();
  }
  assert.fail('Jordan could not walk to '+x+','+z);
}
const open=label=>press(2,()=>dialog.getByRole('button',{name:label,exact:true}).waitFor());
const close=()=>dialog.waitFor({state:'hidden'});
async function choose(label){
  const option=dialog.getByRole('button',{name:label,exact:true});
  for(let i=0;i<6;i++){
    if(await option.evaluate(el=>el===document.activeElement)){await press(2,close);return;}
    const current=await page.evaluate(()=>document.activeElement.textContent.trim());
    await press(13,()=>page.waitForFunction(text=>document.activeElement.textContent.trim()!==text,current));
  }
  assert.fail('Xbox focus did not reach: '+label);
}

const pose=()=>page.evaluate(()=>{const s=window.__TGG_WORLD__.session;return {scene:s.debugPose().scene,car:s.debugDriveState(),progress:s.debugCarolinasCast().progress};});
const waitStep=n=>page.waitForFunction(n=>window.__TGG_WORLD__.session.debugCarolinasCast().progress.active?.step===n,n);
const prompt=page.locator('.w-prompt:not(.hidden)');
function samples(vertices,maxGap=1.7){
  const out=[{x:vertices[0][0],z:vertices[0][1]}];
  for(let i=1;i<vertices.length;i++){
    const [x,z]=vertices[i-1],[tx,tz]=vertices[i],n=Math.ceil(Math.hypot(tx-x,tz-z)/maxGap);
    for(let f=1;f<=n;f++)out.push({x:x+(tx-x)*f/n,z:z+(tz-z)*f/n});
  }
  return out;
}
async function drive(points,{scene,otherScene,limit=12,stop=false,finishZ=null}={}){
  let cursor=0,state;
  for(let batch=0;batch<140;batch++){
    state=await page.evaluate(({points,cursor,scene,otherScene,limit,stop,finishZ})=>{
      const s=window.__TGG_WORLD__.session,pad=window.lordPad;
      const input=(steer,gas,brake)=>{
        pad.axes[0]=steer;
        pad.buttons[7].value=gas;pad.buttons[7].pressed=gas>0;
        pad.buttons[6].value=brake;pad.buttons[6].pressed=brake>0;
      };
      let i=cursor,car=s.debugDriveState(),sceneId=s.debugPose().scene,finished=false,error=null;
      for(let frame=0;frame<45;frame++){
        sceneId=s.debugPose().scene;car=s.debugDriveState();
        if(otherScene&&sceneId===otherScene){finished=true;break;}
        if(sceneId!==scene||!car.canDrive){error='Unexpected scene or not driving';break;}
        let distance=Infinity;
        for(let j=i;j<Math.min(points.length,i+18);j++){
          const d=Math.hypot(points[j].x-car.x,points[j].z-car.z);
          if(d<distance){distance=d;i=j;}
        }
        const last=points.at(-1),remaining=Math.hypot(last.x-car.x,last.z-car.z);
        if(distance>5.9){error='Left the authored road path';break;}
        if(finishZ!=null&&car.z>=finishZ){finished=true;break;}
        if(stop&&remaining<1.05&&Math.abs(car.speed)<.28){finished=true;break;}
        const target=points[Math.min(points.length-1,i+Math.max(2,Math.floor(2+car.speed*.24)))];
        const e=Math.atan2(target.x-car.x,target.z-car.z)-car.heading,yaw=Math.atan2(Math.sin(e),Math.cos(e));
        const steer=Math.abs(yaw)<.034?0:-Math.sign(yaw)*Math.max(.17,Math.min(.78,Math.abs(yaw)*1.8));
        const targetSpeed=stop?Math.min(limit,Math.max(.8,Math.sqrt(5*Math.max(0,remaining-.27)))):limit;
        const shouldBrake=car.speed>targetSpeed+.35||(stop&&remaining<.85&&car.speed>.22);
        const gas=!shouldBrake&&car.speed<targetSpeed-.20?.65:0;
        input(steer,gas,shouldBrake&&car.speed>.28?.74:0);
        s.debugTick(1/40);
      }
      input(0,0,0);
      return {i,car,sceneId,finished,error};
    },{points,cursor,scene,otherScene,limit,stop,finishZ});
    if(state.error)assert.fail(JSON.stringify(state));
    if(state.finished)return state;
    cursor=state.i;
  }
  assert.fail('Drive timed out '+JSON.stringify(state));
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCarolinasCast().actors.some(a=>a.id==='lord-g'&&a.authored));
  await walk(-9.6,47.9);
  await open('Start Midnight Run to South End');await press(1,close);
  assert.equal((await snapshot()).active,null);
  await open('Start Midnight Run to South End');await choose('Start Midnight Run to South End');await waitStep(0);
  await walk(-8.95,44.6);
  await prompt.getByText(/Get in for the South End delivery/).waitFor();
  await press(2,()=>page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive));
  const start=(await pose()).car;
  assert.ok(Math.hypot(start.x-route.leaveBay.x,start.z-route.leaveBay.z)<.7,JSON.stringify(start));
  const merge=await drive(samples([[start.x,start.z],[-7.8,52],[-7.2,56],[-4.7,62],[-1.4,68],[1.8,76],[2.6,89],[2.6,147]]),{scene:route.startScene,limit:7.2,finishZ:141});
  await waitStep(1);
  console.log('Exit 65 northbound marker crossed',JSON.stringify(merge.car));
  const ramp=await drive(samples([[merge.car.x,merge.car.z],[2.6,200],[2.6,360],[2.6,510],[2.6,660],[2.6,725],[2.6,751]]),{scene:route.startScene,limit:20,finishZ:747});
  const exitPath=i277RampPoints(I277_EXIT_PATH,88).map(p=>({x:p.x,z:p.z}));
  const city=await drive([{x:ramp.car.x,z:ramp.car.z},...exitPath],{scene:route.startScene,otherScene:route.endScene,limit:6.5});
  await waitStep(2);
  assert.equal((await snapshot()).redeemed[route.id],undefined,'Uptown arrival alone is not the South End drop');
  console.log('Actual Exit 9 connector handoff',JSON.stringify(city.car));
  const bay=await drive(samples([[city.car.x,city.car.z],[-117,67.3],[-109,67],[-103,65.4],[-99.4,62],[-96.6,56],[-96,49],[-96,18],[-96,-20],[-96,-65],[-96,-86],[-97,-93],[-100,-97],[-106,-99.4],[-114,-100.5],[-123,-101.7],[-127.5,-102]]),{scene:route.endScene,limit:6.3,stop:true});
  await waitStep(3);
  console.log('South End curb bay parked',JSON.stringify(bay.car));
  await press(1,()=>page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot'));
  await walk(route.drop.x,route.drop.z);
  await open('Log the reference');await press(1,close);
  assert.equal((await snapshot()).active.step,3);
  await open('Log the reference');await choose('Log the reference');
  await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugCarolinasCast().progress.redeemed[id]===true,route.id);
  const progress=await snapshot();
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(frame?.startsWith('data:image/png;base64,')&&frame.length>6000);
  await writeFile(out+'/south-end-drop.png',Buffer.from(frame.split(',')[1],'base64'));
  await page.reload({waitUntil:'domcontentloaded'});await resume();
  assert.deepEqual(await snapshot(),progress);
  assert.equal((await pose()).scene,route.endScene);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),marker);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/receipt.json',JSON.stringify({progress,merge,city,bay,ordinarySaveUntouched:true,roadHandoffsNotTeleported:true,errors},null,2));
  console.log('PASS Lord-G: Xbox dispatch, physical Exit 65 and Exit 9, actual South End parking and on-foot delivery, Continue');
}finally{await browser.close();}
