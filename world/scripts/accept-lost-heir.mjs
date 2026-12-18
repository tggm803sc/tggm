/** Local Chromium proof of the standalone bonus and exact career isolation. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { LOST_HEIR_CHAPTERS, LOST_HEIR_SAVE_KEY } from '../src/world/story/lost-heir.js';

const [entry, output] = process.argv.slice(2);
const url = new URL(entry);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
assert.ok(output);
await mkdir(output,{recursive:true});
const tmp=new Map();
const makeStore={getItem:key=>tmp.get(key)??null,setItem:(key,value)=>tmp.set(key,value)};
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Jordan · QA'}),backgroundId:'graft',careerId:'artist',now:10}).profile;
const save=createCareerSave({profile,now:12}).save;
save.world.mystic={...save.world.mystic,discovered:true};
assert.ok(writeSave(save,makeStore).ok);
const jordan=tmp.get(SAVE_KEY);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const viewport={width:1000,height:740};
const reports=[];
const bonus='The Lost Heir Bonus Episode';

async function testRoute({withCareer,blocked=false}){
  const mysticKey='tgg-world:qa:mystic-separate-sentinel';
  const mysticBytes='Mystic save is not the Lost Heir checkpoint';
  const context=await browser.newContext({serviceWorkers:'block',viewport:withCareer?viewport:{width:400,height:720},
    reducedMotion:'reduce',hasTouch:!withCareer,isMobile:!withCareer,storageState:{
      cookies:[],origins:[{origin:url.origin,localStorage:[
        {name:mysticKey,value:mysticBytes},...(withCareer?[{name:SAVE_KEY,value:jordan}]:[]),
      ]}],
    }});
  try{
    const errors=[],offOrigin=[],inBonusMedia=[];
    let checkMedia=false;
    await context.addInitScript(({career,episode,block})=>{
      const set=Storage.prototype.setItem;
      window.__lostHeirWriteLog=[];
      Storage.prototype.setItem=function(key,value){
        if(key===career||key===episode)window.__lostHeirWriteLog.push(key);
        if(block&&key===episode)throw new DOMException('Simulated quota');
        return set.call(this,key,value);
      };
    },{career:SAVE_KEY,episode:LOST_HEIR_SAVE_KEY,block:blocked});
    await context.route('**/*',route=>{
      const request=route.request(),target=new URL(request.url());
      if(checkMedia&&request.resourceType()==='media')inBonusMedia.push(target.pathname);
      if(target.origin===url.origin||['data:','blob:'].includes(target.protocol))return route.continue();
      offOrigin.push(target.origin);return route.abort();
    });
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(35000);
    const btn=name=>page.getByRole('button',{name,exact:true});
    const booking=()=>page.evaluate(key=>localStorage.getItem(key),LOST_HEIR_SAVE_KEY);
    async function unchanged(){
      const values=await page.evaluate(([career,mystic])=>({
        career:localStorage.getItem(career),mystic:localStorage.getItem(mystic),
        careerWrites:window.__lostHeirWriteLog.filter(key=>key===career),
      }),[SAVE_KEY,mysticKey]);
      assert.equal(values.career,withCareer?jordan:null,'Jordan byte-for-byte unchanged/missing');
      assert.equal(values.mystic,mysticBytes);
      assert.deepEqual(values.careerWrites,[]);
    }
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await btn(bonus).click();
    checkMedia=true;
    assert.equal(await booking(),null);
    await btn('Start Bonus Episode').click();
    if(blocked){
      await page.getByText('Bonus progress could not be saved. You can still play this visit.').waitFor();
      await btn(LOST_HEIR_CHAPTERS[0].clues[0].label).tap();
      await page.getByText(LOST_HEIR_CHAPTERS[0].clues[0].text).waitFor();
      assert.equal(await booking(),null);await unchanged();
      reports.push({path:'storage denied',stillPlayable:true,noCareerCreated:true,errors,offOrigin,inBonusMedia});
      return;
    }
    for(const [i,chapter] of LOST_HEIR_CHAPTERS.entries()){
      await page.getByRole('heading',{name:chapter.title,exact:true}).waitFor();
      if(withCareer&&i===2)await page.screenshot({path:output+'/chapter-3-letter.png'});
      if(!withCareer&&i===3)await page.screenshot({path:output+'/chapter-4-touch.png'});
      const choose=chapter.choices[i%2];
      await assert.rejects(()=>btn(choose.label).click({timeout:180}));
      for(const [j,clue] of chapter.clues.entries()){
        if(withCareer&&j===0){await btn(clue.label).focus();await page.keyboard.press('Enter');}
        else if(!withCareer)await btn(clue.label).tap();
        else await btn(clue.label).click();
        await page.getByText(clue.text,{exact:true}).waitFor();
      }
      await btn(choose.label).click();
      await page.getByText(choose.outcome,{exact:true}).waitFor();
      if(i===1){
        await unchanged();
        if(withCareer){
          // Reload while inside the bonus; the global beforeunload must not write Jordan.
          checkMedia=false;
          await page.reload({waitUntil:'domcontentloaded'});await unchanged();
        }else{
          checkMedia=false;
          await btn('Back to Main Menu').tap();
        }
        await btn(bonus).click();
        checkMedia=true;
        await btn('Continue Bonus Episode').click();
        await page.getByText(choose.outcome,{exact:true}).waitFor();
      }
      await btn(i===3?'Finish Bonus Episode':'Next Chapter').click();
    }
    await page.getByRole('heading',{name:'Chapters 1–4 complete',exact:true}).waitFor();
    assert.equal(JSON.parse(await booking()).complete,true);
    await page.screenshot({path:output+'/'+(withCareer?'existing-career':'new-device')+'.png'});
    await unchanged();
    checkMedia=false;
    if(withCareer)await page.keyboard.press('Escape');
    else await btn('Return to Main Menu').tap();
    await btn(bonus).waitFor();
    await page.reload({waitUntil:'domcontentloaded'});
    await unchanged();
    if(withCareer){await btn(bonus).focus();await page.keyboard.press('Enter');}
    else await btn(bonus).tap();
    await btn('Review Episode').click();
    await page.getByRole('heading',{name:'Chapters 1–4 complete',exact:true}).waitFor();
    await unchanged();
    assert.deepEqual(errors,[]);
    assert.deepEqual(offOrigin,[]);
    assert.deepEqual(inBonusMedia,[]);
    console.log('Passed four chapters and resume: '+(withCareer?'existing career':'no-career touch'));
    reports.push({path:withCareer?'existing career keyboard + pointer':'new device touch',chapters:4,
      ordinaryContinue:true,reload:true,careerBytesUnchanged:withCareer,noCareerCreated:!withCareer,
      mysticUnaffected:true,errors,offOrigin,inBonusMedia});
  }finally{await context.close();}
}
try{
  await testRoute({withCareer:true});
  await testRoute({withCareer:false});
  await testRoute({withCareer:false,blocked:true});
  await writeFile(output+'/lost-heir-proof.json',JSON.stringify(reports,null,2));
  console.log(JSON.stringify(reports));
  console.log('PASS Lost Heir §10 chapters 1–4, saved Continue, and standalone storage');
}finally{await browser.close();}
