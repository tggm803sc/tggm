/** Real keyboard/touch proof on a disposable family-house QA origin. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';

const [entry,out,input='keyboard']=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const key='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-unchanged';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Crew QA'}),backgroundId:'graft',
  careerId:'producer',now:10}).profile;
const save=createCareerSave({profile,now:11,stage:'chester'}).save;
const mem=new Map(),storage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)};
assert.ok(writeSave(save,storage).ok);
const touch=input==='touch';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let page=null;
try{
  const context=await browser.newContext({hasTouch:touch,isMobile:touch,
    viewport:touch?{width:390,height:844}:{width:960,height:640},
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:key,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  page=await context.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(100000);
  const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  async function resume(){
    await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
  }
  const interact=prompt=>touch?prompt.tap():page.keyboard.press('e');
  async function panel(){
    await page.getByRole('button',{name:/^phone(?:,|$)/i}).click();
    const phone=page.locator('.w-phone');
    await phone.getByRole('button',{name:/^contacts$/i}).click();
    await phone.getByRole('button',{name:'Crew Loyalty',exact:true}).click();
    await phone.locator('meter[aria-label="Denise Stackhouse loyalty"]').waitFor({state:'visible'});
    return phone;
  }
  await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.skipCinematic?.();s.enterScene('scene-family-home',{spawn:{x:4.4,z:3.6,heading:0}});
    s.applyProfile('mobile-low');s.debugTeleport(4.4,3.6,0);s.debugSetHour(18);
  });
  // Only the approach is staged and all dialogue/save actions go through E
  // or ACT. The real family actor may wait beside the range or dining table.
  const before=await read();
  assert.ok(!before.world.life?.crewRelationships?.['denise-stackhouse']);
  const prompt=page.getByRole('button',{name:/talk to your mother|talk to mom|talk to denise/i});
  await prompt.waitFor({state:'visible'});console.log('Denise greeting ready');await interact(prompt);
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life?.crewRelationships?.['denise-stackhouse']?.events===1);
  const after=await read();console.log('Denise encounter saved');
  assert.equal(after.profile.cash,before.profile.cash);
  assert.deepEqual(after.world.relationships,before.world.relationships);
  const phone=await panel();
  assert.equal(await phone.locator('meter').count(),5);
  const meter=n=>phone.locator('meter[aria-label="'+n+' loyalty"]');
  assert.equal(await meter('Denise Stackhouse').getAttribute('value'),'1');
  assert.equal(await meter('Maya Osei').getAttribute('value'),'0');
  assert.equal(await meter('Ray Stackhouse').getAttribute('value'),'0');
  await page.screenshot({path:out+'/crew-contact-'+input+'.png'});
  await page.reload({waitUntil:'domcontentloaded'});await resume();
  assert.equal((await read()).world.life.crewRelationships['denise-stackhouse'].events,1);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/crew-contact-'+input+'.json',JSON.stringify({input,deniseEvents:1,
    meters:5,bookingTrustUntouched:true,cashUnchanged:true,continued:true,regularSaveUntouched:true},null,2));
  console.log('PASS Crew Loyalty Contact panel',input);
}catch(error){
  console.error(await page?.evaluate(()=>({prompt:document.querySelector('.w-prompt-label')?.textContent,
    pose:window.__TGG_WORLD__?.session?.debugPose?.(),subject:document.querySelector('.w-phone-content')?.textContent?.slice(0,350)}))
    ?.catch(()=>null));
  throw error;
}finally{await browser.close();}
