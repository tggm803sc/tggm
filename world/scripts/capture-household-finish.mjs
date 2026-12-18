/** Matched staging inside the actual family home. No normal-controls or physical hardware claim. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, prefix, out] = process.argv.slice(2);
assert(url && prefix && out);
const origin=new URL(url).origin;
assert(['127.0.0.1','localhost'].includes(new URL(url).hostname),'Use an isolated loopback build.');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const saveKey='tgg-world:saves:v1',sentinel='regular-career-must-not-change';
  const page = await browser.newPage({ viewport: { width: 900, height: 560 }, hasTouch:true,
    storageState:{cookies:[],origins:[{origin,localStorage:[{name:saveKey,value:sentinel}]}]} });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (/THREE\.WebGLProgram|shader error|VALIDATE_STATUS/i.test(msg.text())) errors.push(msg.text());
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Household QA');
  const next = () => page.getByRole('button', { name: /^continue$/i }).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({ hasText: 'Meridian Horizon' }).first().click();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session));
  await page.waitForFunction(() => {
    const s=window.__TGG_WORLD__.session;
    return s.debugState.sceneId==='scene-family-home' && s.debugNpcs().filter(n=>n.bodyStatus==='authored').length===3;
  });
  // Use the real bedside prompt before staging matched observer cameras.
  await page.getByText(/press E to get out of bed/i).first().waitFor({state:'visible'});
  await page.locator('.w-touch-btn.interact').tap();
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('wake'),null,{timeout:45000});
  await page.waitForFunction(()=>!window.__TGG_WORLD__.session.cinematicActive,null,{timeout:45000});
  // Let the accessibility overlay and end-of-cinematic fade clear before matching shots.
  await page.waitForTimeout(1800);
  await page.evaluate(() => window.__TGG_WORLD__.session.debugSetHour(10));
  // Keep real game rendering and HUD identity; hide only controls that cross a face.
  await page.addStyleTag({content:'.w-prompt,.w-touch-controls{visibility:hidden!important}'});
  const rows=await page.evaluate(()=>window.__TGG_WORLD__.session.debugNpcs());
  const IDs=['denise-stackhouse','ray-stackhouse','nia-stackhouse'];
  const frames=[];
  for(const id of IDs){
    const npc=rows.find(n=>n.id===id);
    assert.equal(npc.bodyStatus,'authored');
    const head=await page.evaluate(npcId=>window.__TGG_WORLD__.session.debugHead(npcId),id);
    assert.ok(head && head.y > .75);
    const yaw=Math.atan2(head.fx,head.fz)-.18;
    const pose={x:head.x+Math.sin(yaw)*.77,y:head.y-.015,z:head.z+Math.cos(yaw)*.77,
      tx:head.x,ty:head.y-.10,tz:head.z};
    const actual=await page.evaluate(p=>window.__TGG_WORLD__.session.debugObserve(p),pose);
    await page.waitForTimeout(750);
    const stats=await page.evaluate(()=>{
      const s=window.__TGG_WORLD__.session;
      const f=s.debugFrameStats();
      return {scene:s.debugState.sceneId,frame:s.debugState.perf,deviceP50Ms:f.p50Ms,deviceP95Ms:f.p95Ms};
    });
    assert.equal(stats.scene,'scene-family-home');
    assert.ok(stats.frame.drawCalls>10);
    await page.screenshot({path:join(out,prefix+'-'+id+'.png')});
    frames.push({npc,actual,draws:stats.frame.drawCalls,triangles:stats.frame.triangles,
      rollingSoftwareP50Ms:stats.deviceP50Ms,rollingSoftwareP95Ms:stats.deviceP95Ms});
  }
  // The same live player, with their licensed identity and colorways, after
  // the actual bedside wake interaction. Observer poses are framed only;
  // they don't move Jordan or his family or exercise a browser screenshot rig.
  const jordan=await page.evaluate(()=>{
    const session=window.__TGG_WORLD__.session;
    const {player}=session.debugPose();
    return {player,head:session.debugHead(),identity:session.playerIdentity};
  });
  assert.equal(jordan.identity.status,'licensed');
  const { x,y,z,yaw }=jordan.player;
  const head=jordan.head;
  assert.ok(head && head.y>1.25);
  const heading=Math.atan2(head.fx,head.fz)+.20;
  for(const [name,pose] of [
    ['jordan-head',{x:head.x+Math.sin(heading)*.68,y:head.y-.01,z:head.z+Math.cos(heading)*.68,
      tx:head.x,ty:head.y-.09,tz:head.z}],
    ['jordan-fit',{x:x+Math.sin(yaw+.3)*2.8,y:y+1.41,z:z+Math.cos(yaw+.3)*2.8,
      tx:x,ty:y+1.02,tz:z}],
  ]){
    const actual=await page.evaluate(p=>window.__TGG_WORLD__.session.debugObserve(p),pose);
    await page.waitForTimeout(750);
    await page.screenshot({path:join(out,prefix+'-'+name+'.png')});
    frames.push({jordan,name,actual});
  }
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),saveKey),sentinel);
  await writeFile(join(out,prefix+'.json'),JSON.stringify({staged:true,touchViewport:true,wakeViaTouch:true,frames},null,2));
  console.log(JSON.stringify(frames));
} finally {await browser.close();}
