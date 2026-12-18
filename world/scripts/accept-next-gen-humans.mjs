import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [url,out]=process.argv.slice(2);
const parsed=new URL(url);
assert.equal(parsed.protocol,'http:');
assert.equal(parsed.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const sentinel='real-career-human-qa-must-not-write';
const qaKey='tgg-world:qa:family-house:saves:v1';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const base=createCareerSave({ profile: {id:'human-qa',name:'Jordan QA',cash:1000,careerId:'producer'} }).save;
base.settings = {...base.settings,displayProfile:'mobile',reducedMotion:true,sound:false};
base.world = {...base.world,entry:{...base.world.entry,stage:'chester',
  vehicleId:'family-sedan',starterGaragePending:false}};
const save=withWorldPosition(base,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:4.4,z:3.6,y:0,heading:0},vehicle:null,seatId:null});
const values=new Map();
assert(writeSave(save,{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}).ok);
const context=await browser.newContext({viewport:{width:720,height:450},reducedMotion:"reduce",
  storageState:{cookies:[],origins:[{origin:parsed.origin,localStorage:[
    {name:qaKey,value:values.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
const page=await context.newPage(), errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
page.on('console',entry=>{if(entry.type()==='error' && /shader|WebGLProgram/i.test(entry.text()))errors.push(entry.text())});
page.setDefaultTimeout(85000);
const results=[];
const snapshot=async(name)=>{
  const data=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    return {scene:s.sceneName, identity:s.playerIdentity, head:s.debugHead(),
      people:s.debugNpcs(), frame:s.debugFrameStats(), graphics:s.graphics().render};
  });
  assert.ok(data.head.y > 1.15 && data.head.y < 2.10, JSON.stringify(data.head));
  const frame = await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  if (frame?.startsWith('data:image/png;base64,')) await writeFile(out+'/'+name+'.png',Buffer.from(frame.split(',')[1],'base64'));
  else await page.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:77,timeout:30000});
  results.push({name,...data});
  console.log(name, data.scene, data.identity.status, data.people.map(n=>n.name), data.frame.frames);
  return data;
};
try {
  await page.goto(url,{waitUntil:'domcontentloaded'});
  console.log('Opened',page.url());
  const resume = page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
  await resume.waitFor({state:'visible'});
  await resume.dispatchEvent('click');
  console.log('Continued the isolated career');
  await page.waitForFunction(()=>typeof window.__TGG_WORLD__?.session?.debugNpcs==='function',null,{polling:250,timeout:60000});
  console.log('Session',await page.evaluate(()=>window.__TGG_WORLD__.session.sceneName));
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');s.skipCinematic?.();
    if(s.sceneName!=='family-home')s.enterScene('scene-family-home',{spawn:{x:4.4,z:3.6,heading:0}});
  });
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugNpcs().some(n=>n.id==='denise-stackhouse'&&n.bodyStatus==='authored'));
  const house=await snapshot('family-house');
  assert.ok(house.people.some(n=>n.id==='ray-stackhouse'));
  const approach=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    return s.enterScene('scene-neighborhood',{spawn:{x:54,z:24.8,heading:0}});
  });
  assert.equal(approach.ok,true);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFrameStats().frames>3);
  await page.keyboard.press('e');
  const court = page.locator('dialog.s4-court[open]');
  await court.waitFor({state:'visible'});
  await court.getByRole('button',{name:/3v3/i}).first().evaluate(button=>button.click());
  await snapshot('chester-pickup-court');
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.enterScene('scene-neighborhood',{spawn:{x:24,z:18.67,heading:Math.PI/2}});
    s.setTimeOfDay('day');
  });
  const walkStart=await page.evaluate(()=>window.__TGG_WORLD__?.session?.debugChesterSidewalk()?.walkers?.[2]);
  assert.ok(walkStart?.walking);
  await page.waitForFunction(start=>{
    const walker=window.__TGG_WORLD__?.session?.debugChesterSidewalk()?.walkers?.[2];
    return walker && Math.hypot(walker.x-start.x,walker.z-start.z)>.1;
  },walkStart,{polling:250});
  const street=await snapshot('chester-main-street');
  street.streetFigures=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterSidewalk().walkers.length);
  assert.equal(await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.setTimeOfDay('night');return s.debugEnterVenue('studio-808');}),'studio-808');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugNpcs().some(n=>n.id==='maya-osei'),null,{polling:250});
  const studio=await snapshot('studio-808');
  assert.equal(studio.scene,'venue-studio-808');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  // Chromium's SwiftShader log-retrieval null is reproduced on the clean
  // baseline; still reject an actual shader compiler or runtime error.
  assert.deepEqual(errors.filter(e=>!/^Cannot read properties of null \(reading 'trim'\)$/.test(e)),[]);
  await writeFile(out+'/receipt.json', JSON.stringify({results,errors},null,2));
} catch (error) {
  console.error('Browser errors:', errors);
  throw error;
} finally { await browser.close(); }
