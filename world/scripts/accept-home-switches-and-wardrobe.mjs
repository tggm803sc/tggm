/** Real Chromium acceptance for an explicitly isolated QA build.
 * Only walking origin is staged; light switches and outfits are actual E/ACT.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { loadSave, createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { signLease, collectKeys } from '../src/world/life/apartments.js';

const [entry,output,input='keyboard']=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1','do not use an origin which could contain a real career');
await mkdir(output,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='outside-normal-save-must-not-be-accessed';
const touch=input==='touch';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Wardrobe Browser QA'}),
  backgroundId:'graft',careerId:'producer',now:10}).profile;
let seeded=createCareerSave({profile:{...profile,cash:3000},now:20}).save;
seeded=collectKeys(signLease(seeded,{unitId:'2b',firstKey:true}).save).save;
seeded={...seeded,settings:{...seeded.settings,reducedMotion:false},
  world:{...seeded.world,entry:{...seeded.world.entry,stage:'free-roam'}}};
const mem=new Map(),store={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)};
assert.ok(writeSave(seeded,store).ok);
assert.ok(loadSave('slot-1',store).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:960,height:640},
    hasTouch:touch,isMobile:touch,storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(95000);
  const debug=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugHomePhysicalControls());
  const career=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  async function press(label){
    const item=page.getByRole('button',{name:label});await item.waitFor({state:'visible'});
    if(touch)await item.tap();else await page.keyboard.press('e');
  }
  async function resume(){
    await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
  }
  async function place(anchor,offset){
    await page.evaluate(([x,z])=>window.__TGG_WORLD__.session.debugTeleport(x,z,0),[anchor.x,anchor.z+offset]);
  }
  const checks=[];
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();
  for(const [scene,id] of [['scene-family-home','chester-bedroom'],['scene-apartments','2b-bedroom']]){
    await page.evaluate(sceneId=>{
      const s=window.__TGG_WORLD__.session;
      s.skipCinematic?.();s.enterScene(sceneId);s.applyProfile('mobile-low');s.debugSetHour(21);
    },scene);
    await page.waitForFunction(key=>!!window.__TGG_WORLD__?.session?.debugHomePhysicalControls()?.switches?.[key],id);
    const initial=await debug(),light=initial.switches[id],wardrobe=initial.wardrobe;
    assert.equal(light.on,true);assert.ok(light.glow.some(x=>x>0));
    await place(light.approach,initial.houseOffsetZ);
    await press(/turn off the bedroom lights/i);
    await page.waitForFunction(key=>window.__TGG_WORLD__.session.debugHomePhysicalControls()
      ?.switches[key]?.glow.every(x=>x===0),id);
    assert.equal((await debug()).switches[id].on,false);
    await place(wardrobe.approach,initial.houseOffsetZ);
    const before=await career();
    await press(/slide open the wardrobe/i);
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugHomePhysicalControls()?.wardrobe.open>.94);
    assert.equal((await career()).profile.avatar.outfit,before.profile.avatar.outfit);
    await page.screenshot({path:output+'/'+id+'-open-'+input+'.png'});
    await press(/wear .+ and close the wardrobe/i);
    await page.waitForFunction(original=>window.__TGG_WORLD__.session.debugHomePhysicalControls()?.outfit!==original,before.profile.avatar.outfit);
    const after=await career();
    assert.equal(after.profile.cash,before.profile.cash);
    assert.equal(after.profile.xp,before.profile.xp);
    assert.equal(after.profile.avatar.identityId,before.profile.avatar.identityId);
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugHomePhysicalControls()?.wardrobe.open===0);
    checks.push({scene,id,switchedOff:true,doorSlid:true,outfit:after.profile.avatar.outfit,cashUnchanged:true});
  }
  const final=(await career()).profile.avatar.outfit;
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  assert.equal((await career()).profile.avatar.outfit,final);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(output+'/home-physical-'+input+'.json',JSON.stringify({input,checks,continuePersisted:true,regularSaveUntouched:true},null,2));
  console.log('PASS home switches and sliding wardrobes',input);
}finally{await browser.close();}
