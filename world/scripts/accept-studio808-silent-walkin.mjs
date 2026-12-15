import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
const url=new URL(process.argv[2] || 'http://127.0.0.1:4196/world.html');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Only the isolated test build is supported');
url.searchParams.set('mission-preview','digital-mindset');
const out=process.env.TGG_EVIDENCE_DIR || 'artifacts/studio808-silent-walkin';
await mkdir(out,{recursive:true});
const proof={stagedAt:'Studio Row public sidewalk outside Studio 808',input:'emulated Android touch',drivingVerified:false,physicalDevice:false,steps:[]};
const note=(name,row={})=>{ proof.steps.push({name,...row}); console.log('STEP',name,JSON.stringify(row)); };
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try {
 const page=await browser.newPage({viewport:{width:640,height:480},hasTouch:true,isMobile:true});
 page.setDefaultTimeout(30000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const tap=(name)=>page.getByRole('button',{name,exact:typeof name==='string'}).first().tap();
 const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
 const ready=()=>page.waitForFunction(()=>!!window.__TGG_WORLD__?.session,null,{timeout:90000});
 const next=()=>tap(/^continue$/i);
 const cdp=await page.context().newCDPSession(page);
 async function walk(x,z,label,tolerance=0.65) {
   const limit=Date.now()+45000;
   let held=false;
   try {
     while(Date.now()<limit) {
       const {player}=await pose();
       const dx=x-player.x,dz=z-player.z,range=Math.hypot(dx,dz);
       if(range<=tolerance){note('walk:'+label,{x:player.x,z:player.z});return;}
       const heading=player.yaw+player.orbitYaw;
       const power=Math.min(.9,Math.max(.40,range*.50));
       const sx=(-dx*Math.cos(heading)+dz*Math.sin(heading))*power/range;
       const sy=-(dx*Math.sin(heading)+dz*Math.cos(heading))*power/range;
       const r=await page.locator('.w-stick').boundingBox();
       assert.ok(r,'The normal touch stick must be visible');
       await cdp.send('Input.dispatchTouchEvent',{type:held?'touchMove':'touchStart',
         touchPoints:[{id:1,x:r.x+r.width/2+sx*r.width*.38,y:r.y+r.height/2+sy*r.width*.38}]});
       held=true;
       await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     }
     throw Error(label+' timed out at '+JSON.stringify((await pose()).player));
   } finally {
     if(held) await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }
 }

 await page.goto(url.href);
 await page.evaluate(()=>localStorage.setItem('tgg-world:saves:v1','untouched-live-save-sentinel'));
 await tap(/^start a new life/i);
 await page.getByLabel('Character name').first().fill('Jordan');
 await next();
 await page.getByRole('button',{name:/Conservatory Dropout/i}).tap();
 await next();
 await page.getByRole('button',{name:/Leaving parents/i}).tap();
 await next();
 await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).tap();
 await next();
 await tap(/^start career$/i);
 await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
 await page.locator('.w-menu-entry:not(.is-disabled)').first().tap();
 await ready();
 assert.equal((await pose()).scene,'scene-family-home');
 await tap('Studio text · Digital Mindset');
 await tap('Accept studio invite');
 await tap('Close');
 // One explicit setup boundary: stage outside the venue, not inside or at the desk.
 // This does not count any part of the drive or parking as executed.
 await page.evaluate(()=>{
   const s=window.__TGG_WORLD__.session;
   s.enterScene('scene-district',{spawn:{x:-123.36,z:-113.5,heading:Math.PI}});
   s.debugSetHour(20);
 });
 assert.equal((await pose()).scene,'scene-district');
 note('fixture:outside Studio 808');
 // The real venue entrance may offer the studio's own posted job on a fresh
 // career. The normal ACT tap accepts that invitation and enters the room;
 // unrelated interactions must never satisfy the entrance check.
 const studioDoor=/(enter Studio 808|Cut the hook at Studio 808)/i;
 let door='';
 for(const [x,z] of [[-124,-115],[-125.6,-114.5],[-123.5,-116.7]]) {
   await walk(x,z,'Studio 808 entrance approach',.42);
   const deadline=Date.now()+4000;
   do {
     door=await page.evaluate(()=>document.querySelector('.w-prompt-label')?.textContent?.trim()||'');
     if (studioDoor.test(door)) break;
     await new Promise(resolve=>setTimeout(resolve,250));
   } while(Date.now()<deadline);
   note('entrance:observed prompt',{prompt:door,pose:await pose()});
   if(studioDoor.test(door))break;
 }
 await page.screenshot({path:join(out,'studio-808-door-prompt.png')});
 assert.match(door,studioDoor,'Expected the real Studio 808 walk-in prompt or its own posted job');
 await page.locator('.w-touch-btn.interact').tap();
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-venue-studio-808');
 note('real entrance:Studio 808');
 await page.screenshot({path:join(out,'studio-808-walk-in.png')});
 await walk(3.1,3.1,'right aisle');
 await walk(3.1,-4.9,'back aisle');
 // Stop on the accessible side of the desk collision; the game's own atDesk check still gates the interaction.
 await walk(0,-4.55,'Maya desk approach',.42);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.digitalMindsetContext().atDesk);
 await tap('Digital Mindset · open desk');
 await tap('Sit at the desk');
 await tap('Tell her: I know what happens when I go back');
 await page.getByLabel('Session cue in seconds').fill('36');
 await page.getByLabel('Session direction').selectOption('raw');
 await tap('Save Session');
 await page.getByText('Jordan · Digital Mindset',{exact:true}).waitFor();
 await page.screenshot({path:join(out,'jordan-silent-session.png')});
 const savedBeforeReload=await page.evaluate(()=>JSON.parse(localStorage.getItem('tgg-world:qa:digital-mindset:saves:v1')).slots[0].world.musicMissions['digital-mindset']);
 assert.equal(savedBeforeReload.session.title,'Jordan · Digital Mindset');
 note('silent session written',{title:savedBeforeReload.session.title,cue:savedBeforeReload.session.cue});
 await page.reload();
 // Main-menu Continue includes the career subtitle in its accessible name.
 const resume=page.getByRole('navigation',{name:'Main menu'}).getByRole('button',{name:/^Continue\b/i});
 await resume.tap();
 await ready();
 await tap('Digital Mindset · saved');
 await page.getByText('Jordan · Digital Mindset',{exact:true}).waitFor();
 const retained=await page.evaluate(()=>({
   live:localStorage.getItem('tgg-world:saves:v1'),
   mission:JSON.parse(localStorage.getItem('tgg-world:qa:digital-mindset:saves:v1')).slots[0].world.musicMissions['digital-mindset'],
 }));
 assert.equal(retained.live,'untouched-live-save-sentinel');
 assert.equal(retained.mission.step,'complete');
 assert.equal(retained.mission.session.title,'Jordan · Digital Mindset');
 assert.equal(retained.mission.session.artist,'Yung Superstar');
 assert.equal(retained.mission.session.cue,36);
 assert.equal(retained.mission.session.direction,'raw');
 assert.deepEqual(errors,[]);
 proof.passed=true;
 note('silent session saved and restored',{title:retained.mission.session.title});
} catch(error) {
 proof.passed=false;proof.error=String(error);throw error;
} finally {
 await writeFile(join(out,'walk-in-receipt.json'),JSON.stringify(proof,null,2));
 await browser.close();
}
