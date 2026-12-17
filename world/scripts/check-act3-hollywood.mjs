import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave } from '../src/world/save.js';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { ESTATE_PRICE, ESTATE_SCENE, ESTATE_ZONES } from '../src/world/hollywood-estate.js';
import { ESTATE_PAD } from '../src/world/game/hollywood-estate-scene.js';

const [entry, out, only] = process.argv.slice(2);
const url = new URL(entry);
assert.equal(url.protocol, 'http:');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
if (out) await mkdir(out, { recursive:true });
const saveKey = 'tgg-world:qa:act2-batch-a:saves:v1';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});

async function check(mobile) {
  const variant = mobile ? 'portrait' : 'desktop';
  const viewport = mobile ? {width:390,height:844} : {width:1280,height:800};
  const context = await browser.newContext({ viewport, isMobile:mobile, hasTouch:mobile,
    deviceScaleFactor:1, reducedMotion:'reduce', serviceWorkers:'block' });
  const {save:fixture} = createCareerSave({
    profile:{id:'hollywood-'+variant,name:'Jordan Hollywood QA',careerId:'music-producer',cash:ESTATE_PRICE+3000,
      reputation:20,avatar:defaultAvatarConfig()}, stage:'chester',
  });
  const position = (sceneId,x,z) => ({version:1,sceneId,mode:'foot',player:{x,y:0,z,heading:0},vehicle:null,seatId:null});
  fixture.world.entry.starterGaragePending = false;
  fixture.world.story.flags = {'press-house-introduced':true,'crown-invited':true};
  fixture.world.day = 17;
  fixture.world.hour = 13;
  fixture.world.position = position('scene-tour-hub',0,11.5);
  fixture.world.tour = {version:1,hub:'los-angeles',flight:'charter',stage:'hub-curb',
    home:position('scene-neighborhood',7,13),soundcheck:null,completedCount:0};
  fixture.world.music = { tracks:[
    ...['Sunset Notes','Platinum Drive','From Chester'].map((title,i)=>({
      id:'chart-'+i,title,status:'released',percent:98-i,grade:'A',
      release:{day:10+i,at:100+i,channel:'independent',rate:100},
      revenue:{gross:300,net:300,paidThrough:17,days:7},
    })),
    {id:'distribution-master',title:'The Hills Master',status:'unreleased',percent:94,grade:'A',recordedDay:15},
  ] };
  const page = await context.newPage();
  const errors = [], external = [];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{
    const u=new URL(route.request().url());
    if (['http:','https:'].includes(u.protocol) && u.origin!==url.origin) {
      external.push(u.origin); return route.abort();
    }
    return route.continue();
  });
  await context.addInitScript(({fixture,saveKey})=>{
    if (!localStorage.getItem(saveKey)) localStorage.setItem(saveKey,JSON.stringify({format:'tgg-world-save',version:1,slots:[fixture]}));
    if (!localStorage.getItem('tgg-world:saves:v1')) localStorage.setItem('tgg-world:saves:v1','regular save untouched');
  },{fixture,saveKey});
  page.setDefaultTimeout(45000);
  const button = (scope,name) => scope.getByRole('button',{name,exact:typeof name==='string'});
  const tap = handle => mobile ? handle.tap() : handle.click();
  const save = () => page.evaluate(()=>window.__TGG_WORLD__?.save);
  const scene = id => page.waitForFunction(id=>window.__TGG_WORLD__?.session?.debugPose()?.scene===id,id);
  const screen = async id => { if(out) await page.screenshot({path:`${out}/${variant}-${id}.png`}); };
  const gamePhone = page.getByRole('dialog',{name:'Phone',exact:true});
  const hollywood = page.getByRole('region',{name:'Hollywood career',exact:true});
  const log = message => console.log(variant + ' · ' + message);
  async function load(where) {
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await tap(button(page,/^Continue\b/i).first());
    await scene(where);
  }
  async function openHollywood() {
    if (!await gamePhone.isVisible()) await tap(page.locator('button[title="Phone (P)"]'));
    if (!await hollywood.isVisible()) {
      const home = page.locator('button.w-home-app[data-app="hollywood"]');
      await tap(await home.isVisible() ? home : gamePhone.getByRole('tab',{name:/Hollywood/}));
    }
    await hollywood.waitFor();
  }
  async function buyEstate() {
    const balance = (await save()).profile.cash;
    await openHollywood();
    await tap(button(hollywood,/Review estate purchase/));
    await tap(button(hollywood,'Cancel estate purchase'));
    assert.equal((await save()).profile.cash,balance,'cancelling the deed charges nothing');
    await tap(button(hollywood,/Review estate purchase/));
    await tap(button(hollywood,/Confirm purchase/));
    await button(hollywood,'Take helicopter to estate').waitFor();
    assert.equal((await save()).profile.cash,balance-ESTATE_PRICE);
    await tap(button(hollywood,'Take helicopter to estate'));
    await scene(ESTATE_SCENE);
    await screen('estate');
    await openHollywood();
    const plaques = hollywood.getByRole('region',{name:'Platinum Wall'});
    assert.ok(await plaques.getByText('Platinum Drive').isVisible());
    log('deed confirmed once; helicopter landed at estate with earned plaques');
  }
  async function decorate(name, zone) {
    await openHollywood();
    await tap(button(hollywood,'Decorate '+name));
    const dialog = page.getByRole('dialog',{name:zone.label+' Build and Buy'});
    await dialog.getByLabel('Furniture catalog',{exact:true}).selectOption('side-table');
    await tap(button(dialog,'Grid '+zone.anchor.join(', ')));
    await tap(button(dialog,'Place / move'));
    await tap(button(dialog,'Apply layout'));
    await dialog.waitFor({state:'hidden'});
  }
  async function walkTo(point, within = 0.9) {
    const angle = n => Math.atan2(Math.sin(n), Math.cos(n));
    const pose = () => page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
    await page.locator('.w-game canvas').first().focus();
    for (let i=0;i<16;i++) {
      const p=await pose();
      if (Math.hypot(p.x-point.x,p.z-point.z)<=within) return;
      const target=Math.atan2(point.x-p.x,point.z-p.z);
      const delta=angle(target-p.yaw-p.orbitYaw);
      if (Math.abs(delta)>.23) {
        const key=delta>0?'a':'d';
        await page.keyboard.down(key);
        try {
          await page.waitForFunction(target=>{
            const p=window.__TGG_WORLD__.session.debugPose().player;
            const d=target-p.yaw-p.orbitYaw;
            return Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))<.23;
          },target,{timeout:14000});
        } finally { await page.keyboard.up(key); }
      }
      await page.keyboard.down('w');
      try {
        await page.waitForFunction(({point,within})=>{
          const p=window.__TGG_WORLD__.session.debugPose().player;
          const d=Math.atan2(point.x-p.x,point.z-p.z)-p.yaw-p.orbitYaw;
          return Math.hypot(p.x-point.x,p.z-point.z)<=within ||
            Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))>.65;
        },{point,within},{timeout:14000});
      } finally { await page.keyboard.up('w'); }
    }
    assert.fail('Could not reach the helipad via gameplay controls');
  }
  async function negotiate() {
    await openHollywood();
    await tap(button(hollywood,'Enter label boardroom'));
    const dialog = page.getByRole('dialog',{name:/distribution|boardroom/i});
    await dialog.waitFor();
    await screen('boardroom');
    const before = (await save()).profile.cash;
    await chooseLabel(dialog, mobile, tap);
    const current = await save();
    const state = current.world.act3Label;
    assert.equal(state.status,mobile?'independent':'major');
    assert.equal(current.profile.cash,before+(mobile?0:state.deal.advance));
    const release = current.world.music.tracks.find(track=>track.id==='distribution-master').release;
    assert.equal(release.channel,mobile?'independent':'major-partnership');
    assert.equal(release.rate,mobile?100:state.deal.royaltyPct);
    log('saved distribution decision: '+state.status);
  }
  async function galaRound() {
    await openHollywood();
    await tap(button(hollywood,'Enter awards gala'));
    const dialog = page.getByRole('dialog',{name:'Crownlight Music Awards'});
    for (const name of ['Step onto the red carpet','Walk to photo line','Pose and walk to doors','Enter the auditorium','Start the headline set']) {
      await tap(button(dialog,name));
    }
    const cue = dialog.locator('.w-act3-gala-cue[data-active=true]');
    for (let i=0;i<6;i++) {
      await cue.waitFor({timeout:5000});
      if (mobile) await cue.tap({timeout:1800});
      else await cue.press('Enter',{timeout:1800});
      await cue.waitFor({state:'hidden',timeout:3200});
    }
    await tap(button(dialog,'Shout out Chester'));
    await dialog.getByText('Saved in your career.').waitFor();
    await screen('gala');
    await tap(button(dialog,'Return to World'));
    const receipt = (await save()).world.act3Awards.records[0];
    assert.equal(receipt.speech,'city');
    assert.deepEqual(receipt.awards,['best-new-artist','album-of-the-year']);
    log('red carpet, headline and both chart-based awards saved');
  }
  try {
    await load('scene-tour-hub');
    await buyEstate();
    await decorate('mansion interior',ESTATE_ZONES.interior);
    await decorate('poolside',ESTATE_ZONES.poolside);
    const deed = (await save()).world.life.hollywoodEstate;
    assert.equal(deed.rooms.interior.items.length,1);
    assert.equal(deed.rooms.poolside.items.length,1);
    await load(ESTATE_SCENE);
    assert.deepEqual((await save()).world.life.hollywoodEstate,deed);
    await walkTo(ESTATE_PAD);
    const transfer = page.locator('.w-prompt:not(.hidden)').filter({hasText:'Board private transfer to LAX'});
    await transfer.waitFor();
    if (mobile) await transfer.tap(); else await page.keyboard.press('e');
    await scene('scene-tour-hub');
    assert.equal((await save()).world.tour.stage,'hub-curb');
    await negotiate();
    await galaRound();
    await load('scene-tour-hub');
    const persisted = await save();
    assert.equal(persisted.world.act3Label.status,mobile?'independent':'major');
    assert.equal(persisted.world.act3Awards.records.length,1);
    assert.deepEqual(persisted.world.life.hollywoodEstate,deed);
    await openHollywood();
    assert.equal(await button(hollywood,'Enter awards gala').isDisabled(),true);
    assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'regular save untouched');
    assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
    console.log('ACT3_HOLLYWOOD_PROOF',JSON.stringify({variant,...viewport,estate:true,furniture:true,helicopter:true,label:true,gala:true,continue:true,ordinarySaveUntouched:true}));
  } catch(e) {
    if (out) await page.screenshot({ path:`${out}/${variant}-failure.png` }).catch(()=>{});
    console.error('ACT3_HOLLYWOOD_FAIL',JSON.stringify({variant,errors,external}));
    throw e;
  } finally { await context.close(); }
}

async function chooseLabel(dialog, mobile, tap) {
  const button = (name) => dialog.getByRole('button',{name,exact:false});
  if (mobile) {
    await tap(button('Choose 100% Independent'));
    await tap(button('Confirm Independent'));
  } else {
    await dialog.getByLabel('Artist royalty').selectOption('65');
    await dialog.getByLabel('Creative control').selectOption('artist-final-cut');
    await dialog.getByLabel('In-game advance').selectOption('300');
    await tap(button('Send counteroffer'));
    await dialog.getByText('Current executive offer').waitFor();
    await tap(button('Accept Major Partnership'));
    await tap(button('Sign Major Partnership'));
  }
  await tap(button('Release selected master'));
  await dialog.getByText('No unreleased masters in the folder.',{exact:false}).waitFor();
  await tap(button('Leave boardroom'));
}

try {
  if (!only || only==='desktop') await check(false);
  if (!only || only==='portrait') await check(true);
} finally { await browser.close(); }
