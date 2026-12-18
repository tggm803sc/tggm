import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

export async function exerciseBuildBuy({page,resume}) {
 const button=(name,root=page)=>root.getByRole('button',{name,exact:typeof name==='string'}).first();
 const press=async(name,root=page)=>button(name,root).click();
 const stage=(scene,x,z)=>page.evaluate(({scene,x,z})=>{
  window.__TGG_WORLD__.session.enterScene(scene,{spawn:{x,z,heading:0}});
  window.__TGG_WORLD__.session.debugSetHour(12);
 },{scene,x,z});
 const act=async pattern=>{
  await page.waitForFunction(source=>new RegExp(source,'i').test(document.querySelector('.w-prompt-label')?.textContent),pattern.source);
  await page.keyboard.press('e');
 };
 const state=()=>page.evaluate(()=>{
  const {save}=window.__TGG_WORLD__;
  return {cash:save.profile.cash,apartment:save.world.life?.apartment?.furnitureRoom,studio:save.world.life?.studioFurniture?.room};
 });
 const open=async name=>{
  await act(name.startsWith('Studio') ? /build \/ buy.*furnish Studio 808/ : /build \/ buy.*furnish your apartment/);
  const dialog=page.getByRole('dialog',{name});await dialog.waitFor();
  await press('2D Floor Plan',dialog);return dialog;
 };
 await stage('scene-apartments',5.2,-9.9);
 await act(/speak to the leasing office/);
 await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life?.apartment?.keys);
 await stage('scene-apartments',12.5,5.2);
 const initial=await state();
 let dialog=await open('Apartment 2B Build and Buy');
 await dialog.getByLabel('Furniture catalog',{exact:true}).selectOption('side-table');
 await press('Grid 11.75, 6',dialog);
 await dialog.getByText(/doorway and walking route clear/).waitFor();
 await press('Place / move',dialog);
 assert.equal(await button('Apply layout',dialog).isEnabled(),false);
 await press('Grid snapping: On',dialog);
 await button('Free-placement: On',dialog).click();
 await button('Grid 13, 6.75',dialog).click({modifiers:['Alt']});
 await press('Meridian teal',dialog);
 await dialog.getByLabel('Smooth rotation').focus();
 await page.keyboard.press('End');
 await page.keyboard.press('ArrowLeft');
 await dialog.getByText(/Side table fits here/).waitFor();
 await press('Place / move',dialog);
 assert.equal(await button('Apply layout',dialog).isEnabled(),true);
 await page.keyboard.press('Control+z');
 assert.equal(await button('Apply layout',dialog).isEnabled(),false);
 await page.keyboard.press('Control+y');
 assert.equal(await button('Apply layout',dialog).isEnabled(),true);
 await page.keyboard.press('e');
 assert.equal(await button('Meridian teal',dialog).getAttribute('aria-pressed'),'true');
 assert.deepEqual(await state(),initial,'Draft moves, undo and eyedropper cannot alter career.');
 await press('Apply layout',dialog);await dialog.waitFor({state:'hidden'});
 const apartment=(await state()).apartment;
 assert.equal(apartment.items.length,1);assert.equal(apartment.items[0].swatch,'meridian-teal');
 assert.notEqual(apartment.items[0].rotation%90,0);
 assert.notEqual(apartment.items[0].x*4,Math.round(apartment.items[0].x*4));
 assert.equal((await state()).cash,initial.cash-65);
 console.log('Apartment 2B layout bought with persisted material and rotation; opening Studio 808.');
 await stage('scene-venue-studio-808',5,-2.1);
 dialog=await open('Studio 808 Build and Buy');
 await dialog.getByLabel('Furniture catalog',{exact:true}).selectOption('side-table');
 await press('Grid 5, -3.5',dialog);
 await press('Amber oak',dialog);await press('Place / move',dialog);await press('Apply layout',dialog);
 await dialog.waitFor({state:'hidden'});
 const booked=await state();
 console.log('Both layouts saved; checking Continue hydration.');
 assert.equal(booked.studio.items[0].swatch,'amber-oak');
 assert.deepEqual(booked.apartment,apartment);
 assert.equal(booked.cash,initial.cash-130);
 await resume();
 assert.deepEqual(await state(),booked);
 console.log('PASS: New Life, leased 2B Build/Buy, blocked doorway, non-grid placement, smooth rotation, material, Undo/Redo/Eyedropper, Studio 808 purchase, Continue.');
 return booked;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const target=new URL(process.argv[2]||'http://127.0.0.1:4297/world.html');
 assert.match(target.origin,/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/,'Always run against a loopback test build.');
 const browser=await chromium.launch({chromiumSandbox:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1250,height:800}});
  page.setDefaultTimeout(40000);
  const press=name=>page.getByRole('button',{name}).first().click();
 await page.goto(target.href,{waitUntil:'domcontentloaded'});
 await press(/^start a new life/i);
 await page.getByLabel('Character name').first().fill('Build Buy Pro QA');
 await press(/^continue$/i);await page.locator('.w-card-choice').first().click();
 await press(/^continue$/i);await press(/^continue$/i);
 await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
 await press(/^continue$/i);await press(/^start career$/i);
 await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
 await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__),null,{timeout:90000});
  await exerciseBuildBuy({page,resume:async()=>{
   await page.reload({waitUntil:'domcontentloaded'});
   await press(/^continue$/i);
   await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__),null,{timeout:90000});
  }});
 }finally{await browser.close();}
}
