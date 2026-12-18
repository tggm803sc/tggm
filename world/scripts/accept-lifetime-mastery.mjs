/** Local rendered proof; authentic prerequisite fields are staged, not replayed. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';

const [entry,out]=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Mastery QA'}),backgroundId:'graft',careerId:'artist',now:10}).profile;
const raw=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
raw.settings={...raw.settings,reducedMotion:true,sound:false,profile:'mobile-low'};
raw.world.life={...raw.world.life,plazaCypher:{plays:9,wins:7,lastSerial:9},family:{checkIn:{day:2,count:1}}};
raw.world.music={tracks:Array.from({length:5},(_,i)=>({id:'master-'+(i+1),title:'QA take '+(i+1),
  sessionId:'studio-808:d'+(i+1),recordedDay:i+1,recordedAt:110+i,coverage:'desk',beatId:'808',percent:66}))};
raw.world.streetball={games:2,wins:1,stats:{makes:4,assists:1,steals:1}};
raw.world.sideHustles={sequence:1,settled:1,completed:{'studio-equipment':1}};
const saved=withWorldPosition(raw,{version:1,sceneId:'scene-district',mode:'foot',
  player:{x:-124,y:0,z:-113.2,heading:Math.PI},vehicle:null,seatId:null});
const mem=new Map();
assert.ok(writeSave(saved,{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)}).ok);
const sentinel='never overwrite this regular career';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try{
  const ctx=await browser.newContext({viewport:{width:900,height:690},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  const errors=[],offOrigin=[];
  await ctx.route('**/*',route=>{
    const dest=new URL(route.request().url());
    if(dest.origin===url.origin||['blob:','data:'].includes(dest.protocol))return route.continue();
    offOrigin.push(dest.origin);return route.abort();
  });
  const page=await ctx.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(33000);
  const phone=page.getByRole('dialog',{name:'Phone',exact:true});
  const card=phone.getByRole('region',{name:'Skills and Lifetime Aspirations'});
  const button=(name,within=page)=>within.getByRole('button',{name,exact:true});
  const proof=()=>page.evaluate(()=>window.__TGG_WORLD__.save.world.life?.mastery);
  async function openProfile(){
    await page.keyboard.press('p');await phone.waitFor();
    await button('Phone home',phone).click();
    await button('Profile',phone.getByRole('group',{name:'Life apps'})).click();
    await card.waitFor();
  }
  async function resume(){
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='district');
  }
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();await openProfile();
  for(const name of ['Lyricism','Beat Production','Driving','Streetball','Charisma','Fitness'])
    await card.getByText(name,{exact:true}).first().waitFor();
  await card.getByText('Independent Voice · 0/3',{exact:true}).click();
  await button('Pursue Independent Voice',card).click();
  await card.getByText('Career badge earned: Independent Voice',{exact:true}).waitFor();
  const earned=await proof();
  assert.equal(earned.milestones['independent-voice'].length,3);
  assert.equal(new Set(earned.milestones['independent-voice']).size,3);
  await page.screenshot({path:out+'/mastery-and-aspiration.png'});
  await card.getByText('Road & Court · 0/3',{exact:true}).click();
  await button('Pursue Road & Court',card).click();
  await card.getByText('Road & Court · 2/3',{exact:true}).waitFor();
  const switched=await proof();
  assert.equal(switched.picked,'road-and-court');
  assert.deepEqual(switched.milestones['independent-voice'],earned.milestones['independent-voice']);
  await page.reload({waitUntil:'domcontentloaded'});await resume();await openProfile();
  assert.deepEqual(await proof(),switched);
  await card.getByText('Road & Court · 2/3',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),raw.profile.cash);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(offOrigin,[]);
  await writeFile(out+'/mastery-proof.json',JSON.stringify({stagedReceipts:true,sixSkillsVisible:true,firstBadge:'Independent Voice',
    switched:'Road & Court',switchedMilestones:2,retainedOldBadge:true,ordinaryContinue:true,
    regularSaveUnchanged:true,cashUnchanged:true,errors,offOrigin},null,2));
  console.log('PASS six skills, exact-once milestone badge, switched aspiration, and ordinary Continue');
}finally{await browser.close();}
