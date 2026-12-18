import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { validateUniverseProfile } from '../src/world/universe-profile-export.js';

const [entry,out]=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-must-not-change';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({
  name:'Existing QA Career',heightScale:1.08,wingspanScale:1.06,drip:{top:'808-bomber'},
}),backgroundId:'graft',careerId:'producer',now:10});
const {save}=createCareerSave({profile,now:20,stage:'city'});
save.settings={...save.settings,profile:'mobile-low',sound:false,reducedMotion:true};
const m=new Map();
assert.ok(writeSave(save,{getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}).ok);
const seeded=m.get(SAVE_KEY);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||process.env.TGG_CHROMIUM,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try{
  const context=await browser.newContext({viewport:{width:1120,height:760},reducedMotion:'reduce',
    serviceWorkers:'block',acceptDownloads:true,storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:seeded},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  const external=[],errors=[],nativeDialogs=[];
  await context.route('**/*',route=>{
    const req=new URL(route.request().url());
    if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();
    external.push(req.origin);return route.abort();
  });
  await context.addInitScript(()=>{
    const pad={index:0,connected:true,mapping:'standard',id:'Next Avatar QA pad',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
    window.__avatarQA={pad,reads:0};
    Object.defineProperty(navigator,'getGamepads',{value:()=>{window.__avatarQA.reads++;return [pad];}});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(65_000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',d=>{nativeDialogs.push(d.type());d.dismiss();});
  const press=index=>page.evaluate(async index=>{
    const {pad}=window.__avatarQA,key=pad.buttons[index];
    const frames=async()=>{
      const start=performance.now();let count=0;
      do{await new Promise(requestAnimationFrame);count++;}while(count<4||performance.now()-start<240);
    };
    await frames();key.pressed=key.touched=true;key.value=1;
    try{await frames();}finally{key.pressed=key.touched=false;key.value=0;}
    await frames();
  },index);
  const button=(name,within=page)=>within.getByRole('button',{name,exact:true});
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const link=button('Download private Unreal avatar profile');
  await link.waitFor();
  let download;
  try {
    [download]=await Promise.all([page.waitForEvent('download',{timeout:24_000}),link.press('Enter',{timeout:18_000})]);
  } catch (error) {
    const detail=await page.evaluate(()=>({active:document.activeElement?.getAttribute('aria-label'),
      warning:document.querySelector('.w-save-warning')?.textContent}));
    throw new Error('Private export did not download: '+JSON.stringify({detail,errors,external})+'\n'+error.message);
  }
  assert.equal(download.suggestedFilename(),'tgg-universe-profile.json');
  const stream=await download.createReadStream();
  const chunks=[];for await(const part of stream)chunks.push(part);
  const exported=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  assert.equal(validateUniverseProfile(exported),true);
  assert.equal(exported.appearance.body.heightScale,1.08);
  assert.equal(exported.appearance.body.wingspanScale,1.06);
  assert.equal(exported.outfit.equipped.top,'808-bomber');
  assert.ok(!JSON.stringify(exported).includes('Existing QA Career'));
  console.log('Private export preserved approved cosmetic IDs and omitted the career name.');
  const newLife=button('Start a New Life');
  const modal=page.getByRole('dialog',{name:'Start a new life?'});
  await newLife.click();
  await modal.waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Keep my career');
  await press(0);
  await modal.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),qaKey),seeded);
  console.log('Existing-save Xbox Cancel left the QA career unchanged.');
  await newLife.click();
  await modal.waitFor();
  await press(13);
  await page.waitForFunction(()=>document.activeElement.textContent==='Continue to Character Studio');
  await press(0);
  await page.getByLabel('Character name',{exact:true}).waitFor();
  console.log('Xbox confirmed into the real Character Studio.');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),qaKey),seeded);
  const stage=page.locator('.w-create-preview');
  await stage.locator('canvas').waitFor();
  await page.waitForFunction(()=>Number(document.querySelector('.w-create-preview')?.dataset.avatarHeight)>1);
  const standing=Number(await stage.getAttribute('data-avatar-height'));
  await page.getByText('Body proportions',{exact:true}).click();
  const height=page.getByRole('slider',{name:'Height',exact:true});
  await height.press('End');
  assert.equal(Number(await height.inputValue()),1.15);
  await page.waitForFunction(before=>Number(document.querySelector('.w-create-preview')?.dataset.avatarHeight)>before+.035,standing);
  const wings=page.getByRole('slider',{name:'Wingspan',exact:true});
  await wings.press('End');
  assert.equal(Number(await wings.inputValue()),1.10);
  await page.getByText('Hair, ink and style layers',{exact:true}).click();
  const tops=page.getByRole('combobox',{name:'Tops, hoodies & jackets',exact:true});
  await tops.selectOption('808-bomber');
  await page.getByText('Face Scan & Sculpt',{exact:true}).click();
  await page.getByText('Manual controls and fine-tuning',{exact:true}).click();
  const brow=page.getByRole('slider',{name:'Brow ridge',exact:true});
  await brow.press('End');
  await page.getByRole('slider',{name:'Freckles',exact:true}).press('End');
  await button('Apply appearance').click();
  await page.waitForFunction(()=>document.querySelector('.w-create-preview')?.dataset.facePreview==='sculpted');
  await page.screenshot({path:out+'/character-studio.png'});
  await page.locator('[data-creator-continue]').click();
  for(const step of ['Background options','Origin options','Career options']){
    await page.getByRole('group',{name:step,exact:true}).getByRole('button').first().click();
    await page.locator('[data-creator-continue]').click();
  }
  await button('Start career').click();
  await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.slots?.[0]?.profile?.avatar?.heightScale===1.15,qaKey);
  const current=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).slots[0].profile.avatar,qaKey);
  assert.equal(current.wingspanScale,1.1);
  assert.equal(current.faceRig.browRidge,1.35);
  assert.equal(current.faceRig.freckles,1);
  assert.equal(current.drip.top,'808-bomber');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(nativeDialogs,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await writeFile(out+'/creator-proof.json',JSON.stringify({privateExport:true,existingSaveCancel:true,
    existingSaveUnchangedUntilConfirm:true,syntheticPad:true,realHeight:standing,
    bodyPersisted:true,sculptPersisted:true,stylePersisted:true,noNativeDialog:true,ordinarySaveUntouched:true},null,2));
  console.log('PASS QA: private export, Xbox Cancel and Continue, rendered body/face changes, and all five creator steps saved.');
}finally{await browser.close();}
