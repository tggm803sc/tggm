import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, writeSave, SAVE_KEY } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { readActivities,writeActivities } from '../src/world/life/city-activities.js';
import {walkFamilyShowerTray} from './family-shower-walk.mjs';
import { CHESTER_BED_REST } from '../src/world/game/home-detail-effects.js';

const [entry,out]=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
await mkdir(out,{recursive:true});
const sentinel='A regular career must never be touched by Needs QA';
const profile=createPlayerProfile({backgroundId:'graft',careerId:'producer',now:10,
  avatar:defaultAvatarConfig({name:'Needs QA'})}).profile;
const base=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
const before=writeActivities(base,{stats:{...readActivities(base).stats,energy:18,hygiene:21}},'needs-qa');
const start={x:-6.72,z:2.60,heading:Math.PI,y:0};
const seeded=withWorldPosition(before,{version:1,sceneId:'scene-family-home',mode:'foot',player:start,vehicle:null,seatId:null});
const mem=new Map();
assert.ok(writeSave(seeded,{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const context=await browser.newContext({
  viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'no-preference',serviceWorkers:'block',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]},
});
const page=await context.newPage();
page.setDefaultTimeout(110000);
const issues=[];
page.on('pageerror',e=>issues.push(e.message));
const locate=name=>page.locator('.w-needs meter[aria-label="'+name+'"]');
const value=async name=>Number(await locate(name).getAttribute('value'));
const bodyCare=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save.world.life?.bodyCare??{}));
async function resume(){
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugHomeDetails);
}
async function near({x,z,heading}){
  await page.evaluate(({x,z,heading})=>{
    const {session}=window.__TGG_WORLD__;
    session.skipCinematic?.();session.applyProfile('mobile-low');session.debugTeleport(x,z,heading);
  },{x,z,heading});
}
try{
  await page.goto(url.href,{waitUntil:'load'});
  await resume();
  for(const label of ['Hunger','Energy','Hygiene','Social','Inspiration'])await locate(label).waitFor({state:'visible'});
  const overlap=await page.locator('.w-needs').evaluate(panel=>{
    const a=panel.getBoundingClientRect();
    return [...document.querySelectorAll('.w-stats,.w-hud-buttons button,.w-decorate-house,.w-spectrum-status')]
      .filter(el=>{
        const b=el.getBoundingClientRect(),style=getComputedStyle(el);
        return style.visibility!=='hidden'&&b.width>0&&b.height>0&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
      }).map(el=>el.className||el.getAttribute('aria-label')||el.tagName);
  });
  assert.deepEqual(overlap,[],'existing controls do not cover the visible need meters');

  assert.equal(await value('Energy'),18);
  assert.equal(await value('Hygiene'),21);
  await near(start);
  await page.getByRole('button',{name:/turn on the shower/i}).tap();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugHomeDetails().water?.steam>0);
  assert.deepEqual(await bodyCare(),{},'opening the shower is not a hygiene reward');
  await walkFamilyShowerTray(page);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugHomeDetails().water?.entered);
  await page.waitForFunction(()=>!!window.__TGG_WORLD__.save.world.life?.bodyCare?.shower);
  assert.ok(await value('Hygiene')>=58);
  await page.screenshot({path:out+'/needs-shower.png'});
  await near({x:CHESTER_BED_REST.approachX,z:CHESTER_BED_REST.approachZ,heading:Math.PI});
  await page.getByRole('button',{name:/sleep in your bed/i}).tap();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().player?.phase==='seated');
  assert.ok(!('sleep' in await bodyCare()),'entering the bed is not a completed rest yet');
  await page.waitForFunction(()=>!!window.__TGG_WORLD__.save.world.life?.bodyCare?.sleep);
  assert.ok(await value('Energy')>=53);
  await page.screenshot({path:out+'/needs-bed.png'});
  const actions=await bodyCare();
  await page.reload({waitUntil:'load'});await resume();
  assert.deepEqual(await bodyCare(),actions);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(issues,[]);
  await writeFile(out+'/visible-needs-touch.json',JSON.stringify({visible:true,shower:true,rest:true,continue:true,regularSaveUntouched:true,actions},null,2));
  console.log('PASS visible needs, physical care and Continue in touch Chromium');
}finally{await browser.close();}
