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
const [address,out,profile='keyboard']=process.argv.slice(2),url=new URL(address),touch=profile==='touch',pad=profile==='gamepad';
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');assert.ok(['keyboard','touch','gamepad'].includes(profile));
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
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--mute-audio']});
const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:960,height:640},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',serviceWorkers:'block',
 storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:'tgg-world:qa:family-house:saves:v1',value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
const external=[];await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===url.origin||!['http:','https:'].includes(u.protocol))return r.continue();external.push(u.origin);return r.abort();});
await context.addInitScript(({pad})=>{
 if(pad){const p={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};window.__soundPad=p;Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[p]});}
 window.__oscEvidence=[];const ids=new WeakMap();let next=0;
 const proto=OscillatorNode.prototype,start=proto.start,stop=proto.stop;
 proto.start=function(...a){let id=++next;ids.set(this,id);window.__oscEvidence.push({kind:'start',id,hz:this.frequency.value,type:this.type});this.addEventListener('ended',()=>window.__oscEvidence.push({kind:'ended',id}));return start.apply(this,a);};
 proto.stop=function(...a){window.__oscEvidence.push({kind:'stop',id:ids.get(this),at:a[0]??null});return stop.apply(this,a);};
},{pad});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(80000);
const cdp=touch?await context.newCDPSession(page):null;
const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
const snapshot=()=>page.evaluate(()=>{const s=window.__TGG_WORLD__.save;return {cash:s.profile.cash,music:s.world.music,career:s.world.entry};});
const scene=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().scene);
const prompt=pattern=>page.getByRole('button',{name:pattern});
async function act(pattern,condition){
 const p=prompt(pattern);await p.waitFor({state:'visible'});
 if(touch){await p.tap();await page.waitForFunction(condition);}
 else if(pad){await page.evaluate(()=>Object.assign(window.__soundPad.buttons[2],{pressed:true,touched:true,value:1}));try{await page.waitForFunction(condition);}finally{await page.evaluate(()=>Object.assign(window.__soundPad.buttons[2],{pressed:false,touched:false,value:0}));}}
 else{await page.keyboard.press('e');await page.waitForFunction(condition);}
}
async function walk(target){
 if(pad)return page.evaluate(async mark=>{const s=window.__TGG_WORLD__.session,axes=window.__soundPad.axes,began=performance.now();try{for(;;){const p=s.debugPose().player,dx=mark.x-p.x,dz=mark.z-p.z,range=Math.hypot(dx,dz);if(range<.20)return p;if(performance.now()-began>30000)throw Error('normal Annex walk stuck');const angle=Math.atan2(dx,dz)-p.yaw-p.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;axes[1]=Math.abs(error)<.12?-Math.min(.7,Math.max(.35,range*.55)):0;await new Promise(requestAnimationFrame);}}finally{axes[0]=axes[1]=0;}},target);
 let point=null;const start=Date.now();
 if(touch){const b=await page.locator('.w-stick').boundingBox();assert.ok(b);point={x:b.x+b.width/2,y:b.y+b.height/2,id:1};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});}
 try{for(;;){const p=await pose(),dx=target.x-p.x,dz=target.z-p.z,gap=Math.hypot(dx,dz);if(gap<.20)return p;if(Date.now()-start>30000)throw Error('normal Annex walk stuck '+JSON.stringify(p));const yaw=p.yaw+p.orbitYaw;
 if(touch){const right=(-Math.cos(yaw)*dx+Math.sin(yaw)*dz)/gap,forward=(Math.sin(yaw)*dx+Math.cos(yaw)*dz)/gap,scale=gap<.38?15:24;await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,x:point.x+right*scale,y:point.y-forward*scale}]});await page.waitForTimeout(80);}
 else{const angle=Math.atan2(dx,dz)-yaw,error=Math.atan2(Math.sin(angle),Math.cos(angle)),key=Math.abs(error)>.26?(error>0?'a':'d'):'w';await page.keyboard.down(key);await page.waitForTimeout(65);await page.keyboard.up(key);await page.waitForTimeout(35);}
 }}finally{if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
}
const click=async loc=>touch?loc.tap():loc.click();
const read=()=>page.evaluate(()=>window.__oscEvidence.slice());
try{
 assert.ok((await page.goto(url.href,{waitUntil:'domcontentloaded'}))?.ok());
 await click(page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first());
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugChesterArchitecture().outdoors?.studioDoor);
 await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.skipCinematic?.();s.applyProfile('mobile-low');});
 assert.equal(await scene(),'scene-neighborhood');
 const actualDoor=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterArchitecture().outdoors.studioDoor),outsidePose=await pose();
 console.log('Actual Annex checkpoint '+JSON.stringify({seedDoor,actualDoor,outsidePose}));
 assert.ok(Math.hypot(actualDoor.x-outsidePose.x,actualDoor.z-outsidePose.z)<actualDoor.radius,'disposable fixture must resume within actual Annex entry radius');
 const before=await snapshot();await act(/Enter Studio 808 Chester Annex/,()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-chester-studio-808-annex');
 const entrance=await pose();await walk({x:2.55,z:1.95});const consolePose=await walk({x:.05,z:1.95});
 assert.ok(Math.hypot(consolePose.x-entrance.x,consolePose.z-entrance.z)>1.5);
 await prompt(/Open the Studio 808 console/).waitFor();
 await page.screenshot({path:out+'/annex-approach.png'});
 await act(/Open the Studio 808 console/,()=>!!document.querySelector('.w-console'));
 const consolePane=page.getByRole('dialog',{name:'TGG Studio console'}),rack=consolePane.locator('details[aria-label="TGG Sound Lab Keys"]');
 await click(rack.locator('summary'));await rack.getByRole('button',{name:'Enable keys'}).waitFor();
 const initial=await read();assert.equal(await rack.getAttribute('data-keys-enabled'),'false');
 await click(rack.getByRole('button',{name:'Enable keys'}));await page.waitForFunction(()=>document.querySelector('[aria-label="TGG Sound Lab Keys"]').dataset.keysEnabled==='true');
 const c=rack.getByRole('button',{name:'Play C4',exact:true});await c.scrollIntoViewIfNeeded();
 const pos=await c.boundingBox();assert.ok(pos);
 if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pos.x+pos.width/2,y:pos.y+pos.height/2,id:2}]});
 else await page.mouse.move(pos.x+pos.width/2,pos.y+pos.height/2),await page.mouse.down();
 await page.waitForFunction(()=>document.querySelector('[aria-label="Play C4"]').getAttribute('aria-pressed')==='true');
 const started=(await read()).slice(initial.length).find(e=>e.kind==='start'&&Math.abs(e.hz-261.6256)<.01&&e.type==='sine');assert.ok(started,'actual WebAudio C4 oscillator start');
 if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.mouse.up();
 await page.waitForFunction(id=>window.__oscEvidence.some(e=>e.kind==='ended'&&e.id===id),started.id);
 assert.equal(await c.getAttribute('aria-pressed'),'false');
 await rack.getByLabel('Keys preset').selectOption('pulse');
 await rack.getByLabel('Keys volume').fill('0.3');
 const a=rack.getByRole('button',{name:'Play A4',exact:true});await a.scrollIntoViewIfNeeded();
 if(touch){const b=await a.boundingBox();await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2,id:4}]});}
 else{await a.focus();await page.keyboard.down('h');}
 await page.waitForFunction(()=>document.querySelector('[aria-label="Play A4"]').getAttribute('aria-pressed')==='true');
 const pulse=(await read()).find(e=>e.kind==='start'&&e.hz===440&&e.type==='square');assert.ok(pulse);
 if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.keyboard.up('h');
 await page.waitForFunction(id=>window.__oscEvidence.some(e=>e.kind==='ended'&&e.id===id),pulse.id);
 await page.screenshot({path:out+'/sound-lab.png'});
 assert.equal(await rack.getAttribute('data-active-notes'),'0');
 // A real UI focus transfer out of rack, then the original transport/beat lab.
 await click(consolePane.getByRole('button',{name:'Play original beat preview'}));
 await page.waitForFunction(()=>document.querySelector('[aria-label="TGG Sound Lab Keys"]').dataset.keysEnabled==='false');
 await click(consolePane.getByRole('button',{name:'Stop preview'}));
 await click(rack.getByRole('button',{name:'Enable keys'}));
 await page.waitForFunction(()=>document.querySelector('[aria-label="TGG Sound Lab Keys"]').dataset.keysEnabled==='true');
 await click(consolePane.getByRole('button',{name:'Leave the console'}));
 await consolePane.waitFor({state:'detached'});
 assert.equal(await scene(),'scene-chester-studio-808-annex');
 const after=await snapshot();assert.equal(after.cash,before.cash);assert.deepEqual(after.music,before.music);assert.deepEqual(after.career,before.career);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(out+'/receipt.json',JSON.stringify({profile,physicalAudiblePlayback:false,mutedChromium:true,normalDoor:true,normalWalk:{entrance,consolePose},normalConsole:true,keysDefaultOff:true,starts:[started,pulse],noteRelease:true,beatPreviewInterlock:true,close:true,ordinarySaveUntouched:true,careerUntouched:true,errors,external},null,2));
 console.log('PASS original Sound Lab keys, normal Annex walk, local oscillator lifecycle, preset, volume, beat interlock and cleanup · '+profile);
}catch(error){try{const diagnostic={scene:await scene(),pose:await pose(),architecture:await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterArchitecture()),errors,external};console.error('Keys QA diagnostic '+JSON.stringify(diagnostic));await writeFile(out+'/failure-diagnostic.json',JSON.stringify(diagnostic,null,2));await page.screenshot({path:out+'/failure.png',timeout:15000});}catch{}throw error;}finally{await browser.close();}
