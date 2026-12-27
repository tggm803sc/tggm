/** Actual existing Chester Annex walk/console and original keyboard audition.
 * Chromium is muted; this certifies audio node lifecycle, not physical sound. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {installDom} from '../test/fixtures/headless-dom.js';
import {createHeadlessSession} from '../test/fixtures/world-session.js';
const [address,out,policy='qa-permitted']=process.argv.slice(2),url=new URL(address),pad=true;assert.ok(['qa-permitted','default'].includes(policy));
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
let save=skipMovingDay(createCareerSave({profile:{id:'keys-qa',name:'Jordan QA',cash:950,careerId:'producer'}}).save,21).save;
save={...save,settings:{...save.settings,displayProfile:'mobile',sound:false},world:{...save.world,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
// The Annex door is generated from actual protected downtown lots, not the
// Second Spin Records fixed coordinate. Derive the disposable checkpoint from
// the existing authored headless scene (no browser debug teleport).
const dom=installDom();let seedDoor;
const probe=createHeadlessSession({dom,save,displayProfile:'mobile-low'});
try{probe.engine.settings.mobile=true;probe.session.enterScene('scene-neighborhood');seedDoor=probe.session.debugChesterArchitecture().outdoors.studioDoor;assert.ok(seedDoor);assert.equal(probe.session.debugPointBlocked(seedDoor.x,seedDoor.z),null);}
finally{probe.session.destroy();dom.restore();}
const mem=new Map(),sentinel='ordinary-career-untouched-by-sound-lab';
assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{x:seedDoor.x,z:seedDoor.z,y:.06,heading:seedDoor.heading},vehicle:null,seatId:null}),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--mute-audio',...(policy==='qa-permitted'?['--autoplay-policy=no-user-gesture-required']:[])]});
const context=await browser.newContext({viewport:{width:960,height:640},reducedMotion:'reduce',serviceWorkers:'block',
 storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:'tgg-world:qa:family-house:saves:v1',value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
const external=[];await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===url.origin||!['http:','https:'].includes(u.protocol))return r.continue();external.push(u.origin);return r.abort();});
await context.addInitScript(({pad})=>{
 if(pad){const p={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};window.__soundPad=p;Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[p]});}
 window.__oscEvidence=[];const ids=new WeakMap();let next=0;
 const proto=OscillatorNode.prototype,start=proto.start,stop=proto.stop;
 proto.start=function(...a){let id=++next;ids.set(this,id);window.__oscEvidence.push({kind:'start',id,hz:this.frequency.value,type:this.type,at:a[0]??this.context.currentTime});this.addEventListener('ended',()=>window.__oscEvidence.push({kind:'ended',id}));return start.apply(this,a);};
 proto.stop=function(...a){window.__oscEvidence.push({kind:'stop',id:ids.get(this),at:a[0]??null});return stop.apply(this,a);};
},{pad});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(80000);
const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
const snapshot=()=>page.evaluate(()=>{const s=window.__TGG_WORLD__.save;return {cash:s.profile.cash,music:s.world.music,career:s.world.entry};});
const scene=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().scene);
const prompt=pattern=>page.getByRole('button',{name:pattern});
async function walk(target){
 return page.evaluate(async mark=>{const s=window.__TGG_WORLD__.session,axes=window.__soundPad.axes,began=performance.now();try{for(;;){const p=s.debugPose().player,dx=mark.x-p.x,dz=mark.z-p.z,range=Math.hypot(dx,dz);if(range<.20)return p;if(performance.now()-began>30000)throw Error('normal Annex walk stuck');const angle=Math.atan2(dx,dz)-p.yaw-p.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;axes[1]=Math.abs(error)<.12?-Math.min(.7,Math.max(.35,range*.55)):0;await new Promise(requestAnimationFrame);}}finally{axes[0]=axes[1]=0;}},target);
}

const PAD={A:0,B:1,X:2,UP:12,DOWN:13,LEFT:14,RIGHT:15};
const read=()=>page.evaluate(()=>window.__oscEvidence.slice());
const set=(button,pressed)=>page.evaluate(([i,v])=>Object.assign(window.__soundPad.buttons[i],{pressed:v,touched:v,value:v?1:0}),[button,pressed]);
const neutralFrames=[];
const neutral=async(allow=[])=>{const proof=await page.evaluate(allow=>new Promise((resolve,reject)=>{const start=performance.now();let ticks=0;const tick=now=>{if([0,1,2,12,13,14,15].some(i=>!allow.includes(i)&&window.__soundPad.buttons[i].pressed)){reject(Error('expected neutral pad between presses'));return;}ticks++;if(now-start>=160&&ticks>=3)resolve({ticks,elapsed:now-start});else requestAnimationFrame(tick);};requestAnimationFrame(tick);}),allow);neutralFrames.push({...proof,allow});};
async function tap(button,wait,allow=[]){
 await set(button,true);
 try{if(wait)await wait();else await page.waitForTimeout(180);}
 finally{await set(button,false);}
 await neutral(allow);
}
async function focusTo(locator,max=65){
 for(let i=0;i<max;i++){
  if(await locator.count()&&await locator.evaluate(el=>document.activeElement===el))return i;
  await tap(PAD.DOWN);
 }
 throw Error('D-pad failed to focus '+locator+' actual '+await page.evaluate(()=>document.activeElement?.outerHTML?.slice(0,300)));
}
const waitEnabled=()=>page.waitForFunction(()=>document.querySelector('[data-tgg-keys-rack]')?.dataset.keysEnabled==='true');
const waitOff=()=>page.waitForFunction(()=>document.querySelector('[data-tgg-keys-rack]')?.dataset.keysEnabled==='false');
const waitNote=(name,held)=>page.waitForFunction(([name,held])=>document.querySelector('[aria-label="Play '+name+'"]')?.getAttribute('aria-pressed')===String(held),[name,held]);
const waitEnded=id=>page.waitForFunction(id=>window.__oscEvidence.some(e=>e.kind==='ended'&&e.id===id),id);
const starts=async()=> (await read()).filter(e=>e.kind==='start');
const ready=()=>page.locator('.w-console[data-studio-pad-ready]').waitFor();
const summary=()=>page.locator('[data-tgg-keys-rack] > summary');
const enable=()=>page.getByRole('button',{name:'Enable keys'});
const key=name=>page.getByRole('button',{name:'Play '+name,exact:true});
const exactKey=async name=>assert.equal(await key(name).evaluate(el=>document.activeElement===el),true);
const noteHold=async name=>{await set(PAD.A,true);await waitNote(name,true);const arr=await starts();return arr.at(-1);};
const noteRelease=async(name,id)=>{await set(PAD.A,false);await waitNote(name,false);await waitEnded(id);await neutral();};
try{
 assert.ok((await page.goto(url.href,{waitUntil:'domcontentloaded'}))?.ok());
 const continueBtn=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
 await continueBtn.waitFor();await focusTo(continueBtn);await tap(PAD.A,()=>page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugChesterArchitecture().outdoors?.studioDoor));
 await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.skipCinematic?.();s.applyProfile('mobile-low');});
 assert.equal(await scene(),'scene-neighborhood');
 const actualDoor=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterArchitecture().outdoors.studioDoor),outsidePose=await pose();
 assert.ok(Math.hypot(actualDoor.x-outsidePose.x,actualDoor.z-outsidePose.z)<actualDoor.radius);
 const before=await snapshot();
 await prompt(/Enter Studio 808 Chester Annex/).waitFor();
 await tap(PAD.X,()=>page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-chester-studio-808-annex'));
 const entrance=await pose();await walk({x:2.55,z:1.95});const consolePose=await walk({x:.05,z:1.95});
 assert.ok(Math.hypot(consolePose.x-entrance.x,consolePose.z-entrance.z)>1.5);
 await prompt(/Open the Studio 808 console/).waitFor();
 await page.screenshot({path:out+'/annex-approach.png'});
 // Keep the genuine X opener held across the first modal poll.
 await set(PAD.X,true);await page.locator('.w-console').waitFor();await page.waitForTimeout(250);
 assert.equal(await page.locator('[data-tgg-keys-rack]').getAttribute('open'),null);
 assert.equal(await page.locator('.w-console').getAttribute('data-studio-pad-ready'),null);
 await set(PAD.X,false);await ready();
 assert.equal(await summary().evaluate(el=>document.activeElement===el),true);
 await tap(PAD.A,()=>page.locator('[data-tgg-keys-rack][open]').waitFor());
 await focusTo(enable());const base=(await starts()).length;
 const browserActivation=await page.evaluate(()=>({active:navigator.userActivation?.isActive??null,ever:navigator.userActivation?.hasBeenActive??null}));
 await tap(PAD.A,()=>page.waitForFunction(()=>{const r=document.querySelector('[data-tgg-keys-rack]');return r?.dataset.keysEnabled==='true'||r?.textContent.includes('No notes started.');}));
 const enabled=await page.locator('[data-tgg-keys-rack]').getAttribute('data-keys-enabled')==='true';
 if(policy==='default'&&!enabled){
  assert.equal((await starts()).length,base);assert.ok((await page.locator('[data-tgg-keys-rack]').textContent()).includes('direct gesture'));
  await page.screenshot({path:out+'/default-gesture-hold.png'});
  await tap(PAD.B,()=>page.locator('.w-console').waitFor({state:'detached'}));
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await writeFile(out+'/receipt.json',JSON.stringify({policy,zeroPointer:true,actualAudiblePlayback:false,browserActivation,explicitPadOptIn:true,platformGestureHold:true,noOscillatorStarted:true,scene:await scene(),ordinarySaveUntouched:true},null,2));
  console.log('PASS default browser gesture policy HOLD (no sound or bypass) '+JSON.stringify({browserActivation})); 
 }else{
  assert.equal(enabled,true);
  const preset=page.getByLabel('Keys preset');await focusTo(preset);await tap(PAD.RIGHT,()=>page.waitForFunction(()=>document.querySelector('[aria-label="Keys preset"]').value==='glass'));assert.equal(await preset.inputValue(),'glass');await tap(PAD.RIGHT,()=>page.waitForFunction(()=>document.querySelector('[aria-label="Keys preset"]').value==='pulse'));assert.equal(await preset.inputValue(),'pulse');
  const volume=page.getByLabel('Keys volume');await focusTo(volume);await tap(PAD.LEFT,()=>page.waitForFunction(()=>Number(document.querySelector('[aria-label="Keys volume"]').value)===.4));assert.equal(Number(await volume.inputValue()),.4);
  await focusTo(key('C4'));await exactKey('C4');
  const c=await noteHold('C4');assert.equal(c.type,'square');assert.ok(Math.abs(c.hz-261.6256)<.01);
  await page.waitForTimeout(400);assert.equal(await key('C4').getAttribute('aria-pressed'),'true','A held longer than accessibility tap');
  assert.equal((await starts()).length,base+1);await noteRelease('C4',c.id);
  await tap(PAD.RIGHT,()=>page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Play C♯4'));await exactKey('C♯4');
  const expiry=await noteHold('C♯4');await waitNote('C♯4',false);await waitEnded(expiry.id);
  assert.ok((await read()).some(e=>e.kind==='stop'&&e.id===expiry.id&&Math.abs(e.at-expiry.at-2.005)<.02));
  await page.waitForTimeout(250);assert.equal((await starts()).length,base+2,'held expired A cannot retrigger');await set(PAD.A,false);await neutral();
  // Moving focus while holding A releases the old pitch and never starts a new one.
  const held=await noteHold('C♯4');await tap(PAD.RIGHT,()=>page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Play D4'),[PAD.A]);await exactKey('D4');await waitNote('C♯4',false);await waitEnded(held.id);
  assert.equal(await key('D4').getAttribute('aria-pressed'),'false');assert.equal((await starts()).length,base+3);
  await set(PAD.A,false);await neutral();
  const unplug=await noteHold('D4');
  await page.evaluate(()=>{window.__soundPad.connected=false;});await waitOff();await waitNote('D4',false);
  assert.ok((await read()).some(e=>e.kind==='stop'&&e.id===unplug.id&&e.at===null),'disconnect stopped owned oscillator');
  await page.evaluate(()=>{window.__soundPad.connected=true;});await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-tgg-keys-rack]').getAttribute('data-keys-enabled'),'false');
  assert.equal((await starts()).length,base+4);await set(PAD.A,false);await neutral();await ready();
  await focusTo(enable());await tap(PAD.A,waitEnabled);await focusTo(key('C4'));
  await page.screenshot({path:out+'/gamepad-keys.png'});const closing=await noteHold('C4');
  await tap(PAD.B,()=>page.locator('.w-console').waitFor({state:'detached'}),[PAD.A]);
  await set(PAD.A,false);await neutral();
  assert.ok((await read()).some(e=>e.kind==='stop'&&e.id===closing.id&&e.at===null),'B close stopped owned oscillator');
  assert.equal(await scene(),'scene-chester-studio-808-annex');
  const after=await snapshot();assert.equal(after.cash,before.cash);assert.deepEqual(after.music,before.music);assert.deepEqual(after.career,before.career);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const receipt={policy,zeroPointer:true,actualAudiblePlayback:false,mutedChromium:true,browserActivation,normalDoor:true,normalWalk:{entrance,consolePose},neutralOpening:true,neutralFrames,normalConsole:true,explicitPadOptIn:true,preset:'pulse',volume:.4,starts:[c,expiry,held,unplug,closing],holdRelease:true,heldExpiryNoRetrigger:true,focusMoveRelease:true,disconnectRelease:true,closeRelease:true,ordinarySaveUntouched:true,careerUntouched:true,errors,external};
  await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
  console.log('PASS zero-pointer standard gamepad Sound Lab '+JSON.stringify(receipt));
 }
}catch(error){try{const diagnostic={scene:await scene(),pose:await pose(),focus:await page.evaluate(()=>document.activeElement?.outerHTML?.slice(0,500)),osc:await read(),errors,external};console.error('Keys gamepad QA diagnostic '+JSON.stringify(diagnostic));await writeFile(out+'/failure-diagnostic.json',JSON.stringify(diagnostic,null,2));await page.screenshot({path:out+'/failure.png',timeout:15000});}catch{}throw error;}finally{await browser.close();}
