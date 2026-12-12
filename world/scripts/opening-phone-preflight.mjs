/**
 * Short, staged Android-size browser preflight for the existing opening-career
 * fixture. This proof does not drive the route, wait for venue hours or pay a
 * gig. The full fresh-save chapter and Continue checks remain release gates.
 */
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const REVISION = /^[0-9a-f]{40}$/;
const SCENES = ['scene-family-home','scene-apartments','scene-corridor','scene-neighborhood','scene-district'];
const TABS = ['TGG OS','Records','Jobs','Map','Profile','Garage','Messages','Contacts','Alerts'];
const RECEIPT = 'preflight-receipt.json';

function bounded(ms, action) {
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error('Preflight stage deadline');
      error.code = 'PREFLIGHT_DEADLINE';
      reject(error);
    }, ms);
  });
  return Promise.race([deadline, Promise.resolve().then(action)]).finally(() => clearTimeout(timer));
}

async function readRevision(base) {
  try {
    const stamp = await fetch(new URL('tgg-preview-build.json',base),{signal:AbortSignal.timeout(4000),cache:'no-store'});
    const {commit} = stamp.ok ? await stamp.json() : {};
    return REVISION.test(commit ?? '') ? commit : null;
  } catch {
    return null;
  }
}

function safeFailure(error) {
  if(error?.code==='PREFLIGHT_DEADLINE' || error?.name==='TimeoutError') return 'timeout';
  if(error?.code==='ERR_ASSERTION') return 'assertion';
  if(/strict mode violation/i.test(error?.message ?? '')) return 'ambiguous-control';
  return 'browser-error';
}

export async function runOpeningPhonePreflight({base,out,page,startCareer,stageApartment,pageErrors}){
  const begin=performance.now();
  const report={
    version:1, mode:'staged-opening-phone', revision:null, status:'running', releaseGate:false,
    renderer:'Chromium SwiftShader, emulated touch', receipt:RECEIPT, stages:[],
  };
  const phone=page.getByRole('dialog',{name:'Phone',exact:true});
  const jobs=phone.getByRole('tab',{name:/\bJobs$/});
  const card=phone.locator('[aria-label="First career gig"]');
  const save=()=>page.evaluate(()=>({
    cash:window.__TGG_WORLD__.save.profile.cash,
    firstGigPaid:Boolean(window.__TGG_WORLD__.save.world.career?.completedGigs?.['producer-vault-pitch']),
  }));
  const write=()=>writeFile(join(out,RECEIPT),JSON.stringify({...report,
    elapsedMs:Math.round(performance.now()-begin),pageErrorCount:pageErrors.length,
  },null,2)+'\n');
  const observe=async()=>bounded(3000,()=>page.evaluate(({scenes,tabs})=>{
    const scene=window.__TGG_WORLD__?.session.debugState.sceneId;
    const dialog=document.querySelector('.w-phone');
    const visible=Boolean(dialog&&!dialog.hidden && dialog.getClientRects().length);
    const active=visible?dialog.querySelector('.w-phone-appbar-title')?.textContent?.trim():null;
    const selected=visible?dialog.querySelector('[role="tab"][aria-selected="true"] .w-tab-label')?.textContent?.trim():null;
    const card=visible?dialog.querySelector('[aria-label="First career gig"]'):null;
    return {
      scene:scenes.includes(scene)?scene:null,
      phoneVisible:visible,
      activePhoneTab:tabs.includes(active)?active:!visible?null:dialog.querySelector('.w-phone-shell.is-home')?'Home':'Other',
      selectedPhoneTab:tabs.includes(selected)?selected:null,
      careerCard:Boolean(card&&card.getClientRects().length),
      meridianRoute:visible&&[...dialog.querySelectorAll('.w-destination-row.is-active')].some(node=>/Meridian/i.test(node.textContent)&&/Live route/.test(node.textContent)),
    };
  },{scenes:SCENES,tabs:TABS})).catch(()=>null);
  async function stage(step, expected, timeoutMs, action){
    const started=performance.now();
    const row={step,expected,status:'running',elapsedMs:0,timeoutMs};
    const publish=()=>console.log('TGG_PREVIEW_STAGE',JSON.stringify({revision:report.revision,...row}));
    report.stages.push(row); publish(); await write();
    try {
      await bounded(timeoutMs,action);
      row.status='passed';
      row.observed=await observe();
    } catch(error) {
      row.status='failed';
      row.reason=safeFailure(error);
      row.observed=await observe();
      const screenshot='phone-preflight-failure.png';
      try{await page.screenshot({path:join(out,screenshot),timeout:4000});row.screenshot=screenshot;}catch{/* browser unavailable */}
      report.status='failed';
      process.exitCode=1;
    } finally {
      row.elapsedMs=Math.round(performance.now()-started);
      publish(); await write();
    }
    return row.status==='passed';
  }
  const wantRevision=process.env.TGG_PREFLIGHT_REVISION || null;
  if(!await stage('build-identity','Exact checked-out production stamp in CI; optional for local builds.',6000,async()=>{
    report.revision=await readRevision(base);
    if(wantRevision) assert.ok(REVISION.test(wantRevision)&&report.revision===wantRevision);
  }))return;
  if(!await stage('fresh-career','A new Music Producer career starts inside Stackhouse.',95000,startCareer))return;
  page.setDefaultTimeout(12000);
  if(!await stage('stage-721-east','Known fixture: owns 2B keys and starter studio; no paid gig.',16000,async()=>{
    await stageApartment({car:false});
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugState.sceneId==='scene-apartments');
    assert.equal((await save()).firstGigPaid,false);
  }))return;
  const openPhone=()=>page.getByRole('button',{name:/^Phone(?:,|$)/}).tap();
  if(!await stage('open-records','Phone is visible with Records selected.',18000,async()=>{
    await openPhone();
    await phone.getByRole('button',{name:'Phone home',exact:true}).tap();
    await phone.getByRole('button',{name:/^Records(?:,|$)/}).tap();
    await phone.locator('.w-phone-appbar-title').filter({hasText:/^Records$/}).waitFor();
    const tab=phone.getByRole('tab',{name:/\bRecords$/});
    assert.equal(await tab.getAttribute('aria-selected'),'true');
  }))return;
  if(!await stage('records-to-jobs','Jobs selected; the real Pitch the next session card is visible.',18000,async()=>{
    await jobs.tap();
    await jobs.and(phone.locator('[aria-selected="true"]')).waitFor();
    await card.getByText('Pitch the next session',{exact:true}).waitFor();
    await card.getByRole('button',{name:'Route to The Vault',exact:true}).waitFor();
    await page.screenshot({path:join(out,'phone-jobs.png'),timeout:4000});
    report.stages.at(-1).screenshot='phone-jobs.png';
  }))return;
  let before;
  if(!await stage('start-career-route','Route to The Vault is accepted and closes Phone.',18000,async()=>{
    before=await save();
    await card.getByRole('button',{name:'Route to The Vault',exact:true}).tap();
    await phone.waitFor({state:'hidden'});
  }))return;
  if(!await stage('map-career-route','The Phone Dock Map shows the live Meridian leg with no payout.',18000,async()=>{
    await openPhone();
    await phone.getByRole('button',{name:'Phone home',exact:true}).tap();
    // Map appears both in World apps and in the phone dock. Exercise the
    // accessible dock shortcut rather than ambiguous text matching.
    await phone.getByRole('group',{name:'Dock',exact:true}).getByRole('button',{name:'Map',exact:true}).tap();
    // At 2B this button pins the regional leg. The venue marker appears only
    // after the real Meridian drive, which is deliberately outside this smoke.
    const meridian=phone.locator('.w-destination-row.is-active').filter({hasText:/Meridian/i});
    await meridian.getByText('Live route',{exact:true}).waitFor();
    assert.deepEqual(await save(),before);
    assert.equal(before.firstGigPaid,false);
    assert.equal(pageErrors.length,0);
  }))return;
  report.status='passed';
  await write();
  console.log('TGG_PREFLIGHT_PASS',JSON.stringify({revision:report.revision,receipt:RECEIPT,elapsedMs:Math.round(performance.now()-begin),releaseGate:false}));
}
