/** Actual Chester court renderer and modal in an isolated Vite fixture, with a synthetic Gamepad actuator. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';


const url=new URL(process.argv[2]||'http://127.0.0.1:41979/world.html');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname));
const fixture=new URL('/__tgg_court_qa__',url);
const SAVE_KEY='tgg-world:saves:v1';
const out=process.argv[3]||'artifacts/xbox-basketball';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox','--single-process','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:920,height:560},serviceWorkers:'block'});
 page.setDefaultTimeout(23000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({sentinel})=>{
   window.__basketRumble=[];
   const pad={index:0,connected:true,mapping:'standard',id:'Xbox QA simulated standard pad',axes:[0,0,0,0],
     buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false})),
     vibrationActuator:{playEffect:(kind,options)=>{window.__basketRumble.push({kind,...options});return Promise.resolve('complete');}}};
   window.__basketPad=pad;
   Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad,null]});
   localStorage.setItem('tgg-world:saves:v1',sentinel);
 },{sentinel:'regular career untouched'});
 await page.route(fixture.href,route=>route.fulfill({contentType:'text/html',body:`
   <!doctype html><meta charset="utf-8"><title>Chester Xbox court fixture</title>
   <style>html,body{margin:0;font:14px system-ui;background:#111922;color:white}
   canvas{display:block}button{font:inherit}#open{position:absolute;top:1rem;left:1rem;z-index:2}
   dialog::backdrop{background:transparent}dialog{margin:auto 12px 12px auto;background:#0c1523dd;color:#fff;border:1px solid #6a777d;width:255px;border-radius:10px;padding:10px}
   dialog [data-streetball-board]{width:110px}dialog p{margin:4px auto}dialog button{margin:2px}</style>
   <button id="open" type="button" disabled>Open Chester court</button>
   <script type="module">
   import * as THREE from '/node_modules/three/build/three.module.js';
   import { CHESTER_COURT, buildStreetballCourt } from '/src/world/game/streetball-venues.js';
   import { openStreetballCourt } from '/src/world/ui/streetball-court.js';
   const scene=new THREE.Scene(); scene.background=new THREE.Color('#15202a');
   scene.add(new THREE.HemisphereLight('#e9f4ff','#665543',2.25));
   const light=new THREE.DirectionalLight('#ffeaba',1.9);light.position.set(38,25,38);scene.add(light);
   const venue=buildStreetballCourt(scene,CHESTER_COURT);
   const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(920,560);
   document.body.append(renderer.domElement);
   const camera=new THREE.PerspectiveCamera(47,920/560,.1,130);
   camera.position.set(CHESTER_COURT.x+6.5,11, CHESTER_COURT.z+11.2);
   camera.lookAt(CHESTER_COURT.x,1.15,CHESTER_COURT.z);
   function draw(){renderer.render(scene,camera);}
   venue.life.update(.16);draw();
   const opener=document.querySelector('#open');
   opener.disabled=false;
   opener.addEventListener('click',()=>openStreetballCourt({courtId:'chester',label:'Chester Outdoor Court',
     save:{world:{},profile:{}},live3d:true,onMatch:(game,dt)=>{venue.life.setGame(game,dt);draw();},
     onFinish:()=>({ok:true}),onClose:draw}));
   </script>`}));
 await page.goto(fixture.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Open Chester court',exact:true}).waitFor();
 const board=page.locator('[data-streetball-board]');
 const dialog=page.locator('dialog.s4-live-3d[open]');
 const waitFrames=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const pad=(button,pressed)=>page.evaluate(([id,down])=>{
   Object.assign(window.__basketPad.buttons[id],{pressed:down,value:Number(down)});
 },[button,pressed]);
 const holdA=async()=>await pad(0,true);
 const liftA=async()=>await pad(0,false);
 const goal=async x=>page.evaluate(value=>{window.__basketPad.axes[0]=value;},x);
 const waitZ=z=>page.waitForFunction(target=>Number(document.querySelector('[data-actor="jordan"]')?.dataset.z)<=target,z);
 const waitOwner=()=>page.waitForFunction(()=>document.querySelector('[data-streetball-board]')?.dataset.ballOwner==='jordan');
 async function open(){
   const setup=page.getByRole('button',{name:'Play 3v3',exact:true});
   await page.getByRole('button',{name:'Open Chester court',exact:true}).click();
   await setup.dispatchEvent('click');
   await dialog.waitFor();
   await waitOwner();
 }
 async function shut(){
   await dialog.getByRole('button',{name:'Leave court',exact:true}).dispatchEvent('click');
   await dialog.waitFor({state:'hidden'});
 }
 async function getNearHoop(){
   await goal(-.95);
   await waitZ(-9.3);
   await goal(0);
 }
 await open();
 await page.waitForFunction(()=>document.querySelector('[data-streetball-board]')?.dataset.reboundMode==='automatic');
 const before=Number(await board.locator('[data-actor="jordan"]').getAttribute('data-z'));
 await pad(1,true);
 await waitFrames();
 await pad(1,false);
 await page.waitForFunction(()=>document.querySelector('[data-streetball-board]')?.dataset.stepBack==='jump-shot');
 const after=Number(await board.locator('[data-actor="jordan"]').getAttribute('data-z'));
 assert.ok(after-before>.85,'B moved backwards before the art and simulation released one real shot');
 assert.equal(await board.getAttribute('data-rebound-mode'),'manual');
 await page.screenshot({path:join(out,'chester-step-back.png')});
 await page.waitForFunction(()=>!!document.querySelector('[data-streetball-board]')?.dataset.shotResult);
 await page.keyboard.press('j');
 await page.waitForFunction(()=>document.querySelector('[data-streetball-board]')?.dataset.reboundMode==='automatic');
 await shut();

 // Try a short, poor release close to the hoop, then use live position
 // feedback to reach the carom with the stick and press physical-style A.
 // Repeat entire disposable one-possession trials if chance makes that shot.
 let rebound=null;
 for(let attempt=0;attempt<4&&!rebound;attempt++){
   await open();
   await getNearHoop();
   await holdA();
   await waitFrames();
   await liftA();
   const picked=await page.evaluate(()=>new Promise(resolve=>{
     let frames=0,jumping=false;
     const read=()=>document.querySelector('[data-streetball-board]');
     const a=window.__basketPad.buttons[0];
     const finish=(result)=>{window.__basketPad.axes[0]=window.__basketPad.axes[1]=0;
       Object.assign(a,{pressed:false,value:0});resolve(result);};
     function frame(){
       const b=read(), body=b?.querySelector('[data-actor="jordan"]');
       if(!b||!body||frames++>520)return finish(null);
       if(Number(b.dataset.rebounds)>0)return finish({count:+b.dataset.rebounds,owner:b.dataset.ballOwner});
       if(b.dataset.shotResult==='made'||(b.dataset.shotResult==='miss'&&!b.dataset.rebound))return finish(null);
       const loose=b.dataset.rebound==='loose';
       const dx=(loose?+b.dataset.ballX:0)-Number(body.dataset.x), dz=(loose?+b.dataset.ballZ:-12.1)-Number(body.dataset.z);
       const gap=Math.hypot(dx,dz);
       window.__basketPad.axes[0]=gap>.15?dz/gap*.94:0;
       window.__basketPad.axes[1]=gap>.15?-dx/gap*.94:0;
       if(loose&&!jumping&&gap<1.3){
         jumping=true;Object.assign(a,{pressed:true,value:1});
       }
       requestAnimationFrame(frame);
     }
     requestAnimationFrame(frame);
   }));
   if(picked){rebound=picked;await page.screenshot({path:join(out,'chester-rebound.png')});}
   await shut();
 }
 assert.deepEqual(rebound,{count:1,owner:'jordan'},'A manually claims a live 3D carom');
 let swish=null;
 for(let attempt=0;attempt<4&&!swish;attempt++){
   await open();
   await getNearHoop();
   const prior=await page.evaluate(()=>window.__basketRumble.length);
   await page.evaluate(()=>new Promise(resolve=>{
     const a=window.__basketPad.buttons[0], meter=document.querySelector('.s4-live-3d progress[aria-label="Shot meter"]');
     Object.assign(a,{pressed:true,value:1});
     let n=0;
     function check(){
       if(Number(meter.value)>=.62||n++>280){Object.assign(a,{pressed:false,value:0});resolve();return;}
       requestAnimationFrame(check);
     }
     requestAnimationFrame(check);
   }));
   await page.waitForFunction(()=>!!document.querySelector('[data-streetball-board]')?.dataset.shotResult);
   const kind=await board.getAttribute('data-shot-result');
   const pulses=await page.evaluate(index=>window.__basketRumble.slice(index),prior);
   if(kind==='made')swish=pulses.find(p=>p.kind==='dual-rumble'&&p.duration===138&&p.weakMagnitude===.54);
   if(swish)await page.screenshot({path:join(out,'chester-swish.png')});
   await shut();
 }
 assert.ok(swish,'a genuine scored basket sent the distinct swish actuator call');
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),'regular career untouched');
 assert.deepEqual(errors,[]);
 await writeFile(join(out,'receipt.json'),JSON.stringify({stepBack:after-before,rebound,swish,keyboardRecoversAutomaticRebound:true,errors,hardware:false},null,2));
 console.log('CHESTER_XBOX_BASKETBALL_PASS',JSON.stringify({stepBack:after-before,rebound,swish}));
}finally{await browser.close();}
