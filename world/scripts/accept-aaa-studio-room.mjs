import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { completeMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';

const url=new URL(process.argv[2]);
assert.equal(url.origin,'http://127.0.0.1:'+url.port);
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Console Fixture'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const base=completeMovingDay(createCareerSave({profile,now:20}).save,'wake',21).save;
const fixture=withWorldPosition(base,{version:1,sceneId:'scene-studio',mode:'foot',
  player:{x:0,z:1.6,y:0,heading:0},vehicle:null,seatId:null});
const cache=new Map();
assert(writeSave(fixture,{getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)}).ok);
const regular='untouched-studio-sentinel';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
let page;
try {
  const context=await browser.newContext({ viewport:{width:1000,height:720},storageState:{cookies:[],origins:[{
    origin:url.origin,localStorage:[{name:'tgg-world:qa:family-house:saves:v1',value:cache.get(SAVE_KEY)},{name:SAVE_KEY,value:regular}],
  }]}});
  await context.route('**/*', route => new URL(route.request().url()).origin===url.origin ? route.continue() : route.abort());
  page=await context.newPage();
  page.setDefaultTimeout(25000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.enterScene,null,{timeout:55000});
  await page.evaluate(()=>{
    const session=window.__TGG_WORLD__.session;
    session.applyProfile('mobile-low');
    session.skipCinematic?.();
    session.enterScene('scene-studio',{spawn:{x:0,z:1.6,heading:0}});
    session.debugTeleport(0,1.6,0);
  });
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugRoomMixer());
  const read=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugRoomMixer());
  const start=await read();
  await page.keyboard.press('k');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugRoomMixer().gainDb===1);
  assert.notEqual((await read()).travel[0],start.travel[0]);
  await page.keyboard.press('i'); await page.keyboard.press('n');
  await page.waitForFunction(()=>{const m=window.__TGG_WORLD__.session.debugRoomMixer(); return m.lowDb===1&&m.highDb===-1;});
  await page.keyboard.press('e');
  await page.getByLabel('Import a beat or song').waitFor({state:'attached'});
  assert.equal(await page.getByLabel('Trim dB').inputValue(),'1');
  assert.equal(await page.getByLabel('Low dB',{exact:true}).inputValue(),'1');
  assert.equal(await page.getByLabel('High dB',{exact:true}).inputValue(),'-1');
  const n=11025*4, wave=Buffer.alloc(44+2*n);
  wave.write('RIFF',0); wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);
  wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(11025,24);wave.writeUInt32LE(22050,28);
  wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(2*n,40);
  for(let i=0;i<n;i++) wave.writeInt16LE(Math.round(6800*Math.sin(i*2*Math.PI*233/11025)),44+i*2);
  await page.getByLabel('Import a beat or song').setInputFiles({name:'Generated QA Tone.wav',mimeType:'audio/wav',buffer:wave});
  await page.getByRole('button',{name:/play/i,exact:false}).filter({hasText:'▶ Play'}).click();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugRoomMixer().livePeak>.025);
  const signal=await read();
  assert(signal.livePeak>.025);
  await page.getByRole('button',{name:'Leave the console'}).click();
  await page.getByLabel('Import a beat or song').waitFor({state:'detached'});
  const staged = await page.evaluate(()=>{
    const {session,hud}=window.__TGG_WORLD__;
    session.debugTeleport(2.8,1.4,0);
    void hud.playDialogue({lines:[
      {speakerId:'maya-osei',line:'Let the beat breathe when it comes back around, then leave room for the next line and let the drums finish the thought.',expression:'focused'},
      {speakerId:'you',line:'I hear it now. Let’s cut the whole hook while the room is listening.',expression:'confident'},
    ],speakerFor:id=>id==='maya-osei'?'Maya':'Player'});
    return session.debugLiveDialogue();
  });
  assert.equal(staged?.npcId,'maya-osei');
  const watch = kind => page.waitForFunction(kind=>window.__TGG_WORLD__.session.debugLiveDialogue()?.kind===kind,kind);
  await watch('over-the-shoulder');
  await watch('two-shot');
  await watch('reaction-close');
  await page.getByRole('button',{name:/^Continue ▸/}).click();
  await watch('reverse-shoulder');
  await page.getByRole('button',{name:/^Continue ▸/}).click();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugLiveDialogue()===null);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),regular);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ before:start,after:signal, syntheticAudio:true, realDialogueFourAngles:true, regularSaveUntouched:true }));
} catch(error) {
  console.error(await page?.evaluate(()=>({snapshot:window.__TGG_WORLD__?.session?.debugRoomMixer?.(),body:document.body.innerText.slice(-1500)})).catch(()=>null));
  throw error;
} finally {
  await browser.close();
}
