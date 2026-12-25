#!/usr/bin/env node
// Run against a local disposable World preview: node scripts/accept-browser-window-viewport.mjs http://127.0.0.1:4173/world.html
// Chromium window resize is not a physical Windows/TV or live-career test.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEngine, VIEWPORTS } from '../tools/tgg-browser/src/engine.mjs';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const base = new URL(process.argv[2] || 'http://127.0.0.1:4173/world.html');
assert.ok(['http:', 'https:'].includes(base.protocol) && ['localhost','127.0.0.1','[::1]'].includes(base.hostname), 'local disposable preview only');
const evidenceDir = await mkdtemp(join(tmpdir(), 'tgg-window-viewport-'));
const ordinary='do-not-modify-ordinary-career-native-window';
const start=createCareerSave({profile:{id:'native-window-qa',name:'Jordan Window QA',cash:1200,careerId:'producer'}}).save;
start.world.hour=12;
const checked=withWorldPosition(start,{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:37.8,z:34.84,y:0,heading:0},vehicle:null,seatId:null});
const mem=new Map();
assert(writeSave(checked,{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)}).ok);
const storageState={cookies:[],origins:[{origin:base.origin,localStorage:[{name:SAVE_KEY,value:mem.get(SAVE_KEY)}]}]};
const engine = await createEngine({ evidenceDir, windowViewport:true, headless:true, executablePath:process.env.TGG_CHROME });
const read = (page) => page.evaluate(() => {
  const rect = selector => {
    const box = document.querySelector(selector)?.getBoundingClientRect();
    return box ? { x:box.x, y:box.y, width:box.width, height:box.height } : null;
  };
  return { innerWidth, innerHeight, root:rect('.w-game'), host:rect('.w-canvas-host'), canvas:rect('.w-canvas-host canvas'), fullscreen:!!document.fullscreenElement };
});
function assertFills(dimensions) {
  assert.equal(dimensions.fullscreen,false,'no programmatic Fullscreen API required');
  for (const key of ['root','host','canvas']) {
    const box=dimensions[key];
    assert.ok(box,key+' mounted');
    assert.ok(Math.abs(box.x)<2 && Math.abs(box.y)<2,key+' starts at browser origin');
    assert.ok(Math.abs(box.width-dimensions.innerWidth)<2 && Math.abs(box.height-dimensions.innerHeight)<2,key+' fills browser client area');
  }
}
async function setWindow(page,width,height) {
  const cdp=await page.context().newCDPSession(page);
  try {
    const {windowId}=await cdp.send('Browser.getWindowForTarget');
    await cdp.send('Browser.setWindowBounds',{windowId,bounds:{width,height}});
    await page.waitForFunction(expected=>Math.abs(innerWidth-expected)<100,width);
  } finally { await cdp.detach(); }
}
try {
  // This independent context stands for the ordinary career. The test never
  // navigates it or connects to the user's installed browser.
  const sentinel=await engine.session({name:'ordinary-sentinel',viewport:{viewport:{width:1440,height:900}},storageState:{cookies:[],origins:[{origin:base.origin,localStorage:[{name:SAVE_KEY,value:ordinary}]}]}});
  assert.deepEqual(sentinel.page.viewportSize(),{width:1440,height:900});
  const native=await engine.session({name:'native-window',viewport:'desktop',storageState});
  await native.context.route('**/*',route=>new URL(route.request().url()).origin===base.origin?route.continue():route.abort());
  const page=native.page;
  page.setDefaultTimeout(90000);
  assert.equal(page.viewportSize(),null,'context does not emulate a fixed viewport');
  assert.equal(native.evidence().viewport,'window');
  await setWindow(page,1000,720);
  assert.equal((await native.goto(base.href)).status,200);
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session));
  await page.evaluate(()=>{const session=window.__TGG_WORLD__.session;session.skipCinematic?.();session.applyProfile('mobile-low');});
  await page.locator('.w-canvas-host canvas').waitFor({state:'visible',timeout:90000});
  const before=await read(page); assertFills(before);
  await setWindow(page,1500,850);
  await page.waitForFunction(previous=>{const canvas=document.querySelector('.w-canvas-host canvas')?.getBoundingClientRect();return innerWidth>previous+300 && canvas && Math.abs(canvas.width-innerWidth)<2 && Math.abs(canvas.height-innerHeight)<2;},before.innerWidth);
  const expanded=await read(page); assertFills(expanded);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session));
  await page.locator('.w-canvas-host canvas').waitFor({state:'visible',timeout:90000});
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.id),'native-window-qa','Continue preserves the disposable profile');
  const restored=await read(page); assertFills(restored);
  assert.equal(restored.innerWidth,expanded.innerWidth,'expanded dimensions survive reload in same context');
  assert.equal(restored.innerHeight,expanded.innerHeight);
  const sentinelState=await sentinel.context.storageState();
  assert.equal(sentinelState.origins.find(origin=>origin.origin===base.origin).localStorage.find(entry=>entry.name===SAVE_KEY).value,ordinary,'ordinary save sentinel preserved');
  await sentinel.close();
  await native.close();

  const fixed=await engine.session({name:'phone',viewport:'pixel7'});
  assert.deepEqual(fixed.page.viewportSize(),VIEWPORTS.pixel7.viewport,'explicit emulated mobile remains separate');
  await fixed.close();
  console.log(JSON.stringify({mode:'headless Chromium native-window bounds, actual local World entrypoint and ephemeral career',before,expanded,restored,phoneEmulation:true,ordinarySentinelPreserved:true},null,2));
} finally {
  await engine.close();
  await rm(evidenceDir,{recursive:true,force:true});
}
