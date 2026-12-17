import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { stanceProfile } from '../src/world/ui/vehicle-stance-profile.js';

const [address,out]=process.argv.slice(2);
const url=new URL(address);
assert.match(url.origin,/^http:\/\/127\.0\.0\.1:\d+$/);
await mkdir(out,{recursive:true});
const key='tgg-world:saves:v1';
const save=await readFile(new URL('../test/fixtures/garage-before-load.json',import.meta.url),'utf8');
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:key,value:save}]}]}});
  const page=await context.newPage();
  page.setDefaultTimeout(45000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Game Modes\b/}).tap();
  await page.getByRole('button',{name:'Vehicles',exact:true}).tap();
  await page.locator('canvas.sr-canvas').waitFor();
  const trigger=page.getByRole('button',{name:'Stance Lab',exact:true});
  const original=await page.evaluate(k=>localStorage.getItem(k),key);
  await trigger.tap();
  const panel=page.getByRole('region',{name:'Vehicle Stance Lab'});
  await panel.waitFor();
  assert.equal(await trigger.getAttribute('aria-expanded'),'true');
  const first=await page.evaluate(()=>window.__SHOWROOM__.stageId);
  const expected=stanceProfile(first);
  assert.ok(expected);
  for(const n of [expected.wheelbase,expected.tire,expected.width]){
    assert.match(await panel.locator('dl').innerText(),new RegExp(n.toLocaleString('en-US')+' mm'));
  }
  const drawing=panel.locator('.sr-stance-body');
  const stock=await drawing.getAttribute('transform');
  await panel.getByRole('button',{name:/^Low/}).tap();
  assert.notEqual(await drawing.getAttribute('transform'),stock);
  assert.match(await panel.getByRole('status').innerText(),/-40 mm/);
  await panel.getByRole('button',{name:/^High/}).tap();
  assert.match(await panel.getByRole('status').innerText(),/\+40 mm/);
  await panel.getByRole('combobox',{name:'Stance Lab paint preview'}).selectOption('electric');
  assert.equal(await drawing.getAttribute('fill'),'#3f63c8');
  assert.equal(await page.evaluate(()=>window.__SHOWROOM__.coherent),true);
  const bounds=await panel.boundingBox();
  assert.ok(bounds.x>=0&&bounds.x+bounds.width<=390&&bounds.y+bounds.height<=844);
  await page.screenshot({path:join(out,'01-stance-lab-phone.png'),timeout:30000}).catch(e=>console.log('Optional screenshot:',e.name));
  await panel.getByRole('button',{name:'Close Stance Lab'}).tap();
  await panel.waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Preview next vehicle'}).tap();
  await trigger.tap();
  await panel.waitFor();
  const second=await page.evaluate(()=>window.__SHOWROOM__.stageId);
  assert.notEqual(second,first);
  assert.equal(await page.evaluate(()=>window.__SHOWROOM__.coherent),true);
  assert.match(await panel.locator('dl').innerText(),new RegExp(stanceProfile(second).wheelbase.toLocaleString('en-US')+' mm'));
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),original);
  await panel.getByRole('button',{name:'Close Stance Lab'}).tap();
  await page.getByRole('button',{name:'Back',exact:true}).tap();
  await page.locator('canvas.sr-canvas').waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('PASS: 390x844 Vehicle Studio part source dimensions, stock/low/high schematic, paint, browse, Back; same career bytes');
} finally {await browser.close();}
