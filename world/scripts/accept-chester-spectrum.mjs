/** Disposable browser proof: actual HUD placement, interaction, and Continue. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { signLease, collectKeys } from '../src/world/life/apartments.js';
import { readRoom } from '../src/world/life/furniture-room.js';
import { readMusic } from '../src/world/releases.js';
import { SPECTRUM_ROUTER } from '../src/world/life/tgg-build-catalog.js';
import { withWorldPosition } from '../src/world/world-position.js';

const url=new URL(process.argv[2]), out=process.argv[3];
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
 ...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),
 args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const initial=createCareerSave({profile:{id:'spectrum-qa',name:'Spectrum QA',cash:4000,careerId:'producer'}}).save;
const signed=signLease(initial,{unitId:'2b',firstKey:true});
assert.ok(signed.ok);
const leased=collectKeys(signed.save);assert.ok(leased.ok);
const qaKey='tgg-world:qa:family-house:saves:v1', sentinel='regular-career-must-not-be-written';
const cases=[
 ['family-living','scene-family-home','Chester Family House · Living room',-2.25,6.25,-2.25,5.46],
 ['2b','scene-apartments','Apartment 2B',12.25,7,12.25,6.21],
 ['808','scene-venue-studio-808','Studio 808',5,-3.5,5.85,-3.5],
];
function tone(){
 const hz=8000, data=Buffer.alloc(44+hz*2);
 data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);
 data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(1,22);
 data.writeUInt32LE(hz,24);data.writeUInt32LE(hz*2,28);data.writeUInt16LE(2,32);data.writeUInt16LE(16,34);
 data.write('data',36);data.writeUInt32LE(hz*2,40);
 for(let i=0;i<hz;i++)data.writeInt16LE(Math.round(8000*Math.sin(i*2*Math.PI*220/hz)),44+i*2);
 return data;
}
try {
 for(const [unit,sceneId,label,x,z,px,pz] of cases){
  const mem=new Map();
  const pos={version:1,sceneId,mode:'foot',player:{x:px,z:pz,y:0,heading:Math.PI},vehicle:null,seatId:null};
  assert.ok(writeSave(withWorldPosition(leased.save,unit==='808'?null:pos),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
  const context=await browser.newContext({viewport:{width:930,height:690},reducedMotion:'reduce',
   storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
  try{
   const page=await context.newPage();page.setDefaultTimeout(18000);const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const resume=async()=>{
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose?.(),null,{timeout:45000});
    // Continue intentionally resumes outside public venues. Re-enter Studio
    // 808 on the same run, rather than injecting a new furniture/power save.
    if(unit==='808')await page.evaluate(({sceneId,px,pz})=>{
     window.__TGG_WORLD__.session.enterScene(sceneId,{spawn:{x:px,z:pz,heading:0}});
    },{sceneId,px,pz});
    await page.waitForFunction(id=>window.__TGG_WORLD__?.session?.debugPose?.().scene===id,sceneId,{timeout:35000});
   };
   await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
   await page.getByRole('button',{name:'Decorate House: Build / Buy'}).waitFor();
   await page.keyboard.press('b');
   const dialog=page.getByRole('dialog',{name:label+' Build and Buy'});await dialog.waitFor();
   await dialog.getByRole('button',{name:'2D Floor Plan',exact:true}).click();
   await dialog.getByLabel('Furniture catalog',{exact:true}).selectOption(SPECTRUM_ROUTER);
   await dialog.getByRole('button',{name:'Grid '+x+', '+z,exact:true}).click();
   await dialog.getByRole('button',{name:'Place / move',exact:true}).click();
   await dialog.getByRole('button',{name:/^Apply layout/}).click();await dialog.waitFor({state:'hidden'});
   const badge=page.getByText('TGG Spectrum Wi-Fi · 3× uploads',{exact:true});
   const placed=readRoom(await page.evaluate(()=>window.__TGG_WORLD__.save),unit).items;
   assert.equal(placed.length,1);assert.equal(placed[0].catalogId,SPECTRUM_ROUTER);
   assert.equal(await badge.isVisible(),false);
   try{
    await page.getByText('Press E to toggle tgg spectrum wi-fi',{exact:true}).waitFor();
   }catch(e){
    console.log('Expected router prompt at',await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player),
     'actual',await page.locator('.w-prompt').allTextContents());throw e;
   }
   await page.keyboard.press('e');await badge.waitFor();
   await page.reload();await resume();await badge.waitFor();
   assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
   assert.deepEqual(readRoom(await page.evaluate(()=>window.__TGG_WORLD__.save),unit).items,placed);
   await page.screenshot({path:out+'/'+unit+'-spectrum-continue.png'});
   if(unit==='808'){
    await page.evaluate(()=>{void window.__TGG_WORLD__.session.openStudioConsole();});
    await page.getByLabel('Import a beat or song').setInputFiles({name:'Spectrum QA Tone.wav',mimeType:'audio/wav',buffer:tone()});
    await page.getByText('Beat loaded. Press play, or record over it.',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Release…',exact:true}).click();
    const uploadLabel=await page.getByRole('button',{name:'Release it',exact:true}).evaluate(button=>{
     button.click();return document.querySelector('.w-console-release-line')?.textContent;
    });
    assert.equal(uploadLabel,'TGG Spectrum Wi-Fi · uploading 3× faster in game…');
    await page.getByRole('button',{name:'Released ✓',exact:true}).first().waitFor();
    const count=readMusic(await page.evaluate(()=>window.__TGG_WORLD__.save)).tracks.filter(t=>t.title==='Spectrum QA Tone').length;
    assert.equal(count,1);
   }
   assert.deepEqual(errors,[]);
   console.log(unit+': placed, connected, and restored the same router and Wi-Fi after Continue.');
  }finally{await context.close();}
 }
}finally{await browser.close();}
