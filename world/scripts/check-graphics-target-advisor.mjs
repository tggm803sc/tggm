/** Uses the actual Graphics Studio entry and bundled concrete sample. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const url=new URL('/graphics.html',process.argv[2]||'http://127.0.0.1:4173').href;
const out=process.env.TGG_EVIDENCE_DIR||'artifacts/graphics-target-advisor';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const evidence=[];
try{
 for(const device of ['desktop','phone']){
  const touch=device==='phone';
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1250,height:850},hasTouch:touch,isMobile:touch,acceptDownloads:true});
  const errors=[],downloads=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('download',download=>downloads.push(download.suggestedFilename()));
  try{
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const target=page.getByLabel('Compare target');
   if(touch)assert.equal(await target.inputValue(),'mobile');
   const tap=button=>touch?button.tap():button.click();
   await tap(page.getByRole('button',{name:'Load textured sample',exact:true}));
   const preview=()=>page.locator('#gx-advisor-preview');
   await page.waitForFunction(()=>!document.querySelector('#gx-advisor-preview').disabled);
   const summary=page.locator('#gx-advisor-summary');
   const rows=page.locator('#gx-advisor-rows');
   await target.selectOption('pc');
   assert.match(await summary.innerText(),/Desktop PC.*Source asset.*Within measured limits/);
   await target.selectOption('mobile');
   assert.match(await summary.innerText(),/Android phone.*Source asset.*Over target limits/);
   assert.equal(await rows.locator('[data-metric="texture"]').getAttribute('data-status'),'over');
   assert.match(await rows.locator('[data-metric="texture"]').innerText(),/1,?024px.*512px/s);
   const originalProfile=await page.locator('#gx-profile .active').getAttribute('data-profile');
   await tap(preview());
   await page.waitForFunction(()=>/Android phone.*re-imported/.test(document.querySelector('#gx-advisor-summary').textContent));
   assert.equal(await page.locator('#gx-profile .active').getAttribute('data-profile'),originalProfile);
   assert.ok(await page.locator('#gx-lod-levels [data-active]').count());
   evidence.push({device,android:await summary.innerText(),measurements:await rows.innerText(),originalProfile});
   await page.screenshot({path:join(out,device+'-android-lod.png')});
   await target.selectOption('pc');
   await tap(preview());
   await page.waitForFunction(()=>/Desktop PC.*re-imported/.test(document.querySelector('#gx-advisor-summary').textContent));
   evidence.at(-1).desktop=await summary.innerText();
   assert.deepEqual(downloads,[],'advisor never automatically downloads');
   assert.deepEqual(errors,[]);
  }finally{await page.close();}
 }
}finally{await browser.close();await writeFile(join(out,'device-target-advisor.json'),JSON.stringify({revision:process.env.GITHUB_SHA||null,evidence},null,2)+'\n');}
