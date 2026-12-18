import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const address = new URL(process.argv[2] || 'http://127.0.0.1:48871/world.html');
assert.equal(address.hostname,'127.0.0.1','Use a disposable local game only.');
const privateKit = process.argv.includes('--private-kit');
const browser = await chromium.launch({ executablePath:process.env.TGG_CHROMIUM, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
 const context = await browser.newContext({viewport:{width:1050,height:720},serviceWorkers:'block'});
 const unexpected = [];
 await context.route('**/*',route=>{
   const url = new URL(route.request().url());
   if (url.origin !== address.origin) { unexpected.push(url.origin); return route.abort(); }
   if (!privateKit && url.pathname.includes('/face-scan-kit/')) return route.fulfill({status:404,body:'Not installed'});
   assert.equal(route.request().method(),'GET','No upload or other write request is allowed');
   return route.continue();
 });
 await context.addInitScript(()=>{
   window.__faceCameraCalls = 0;
   window.__faceCameraStreams = [];
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async constraints=>{
     if (constraints.audio !== false) throw new Error('Audio must be disabled');
     window.__faceCameraCalls++;
     const canvas = document.createElement('canvas');
     canvas.width=400; canvas.height=400;
     const painter=canvas.getContext('2d');
     painter.fillStyle='#202020'; painter.fillRect(0,0,400,400);
     const stream=canvas.captureStream(5);
     const timer=setInterval(()=>{painter.fillRect(0,0,400,400); if (stream.getTracks().every(track=>track.readyState==='ended')) clearInterval(timer);},70);
     window.__faceCameraStreams.push(stream);
     return stream;
   }});
 });
 const page = await context.newPage();
 page.on('console',msg=>{ if (msg.type()==='error' || msg.text().includes('Local face engine')) console.error(msg.text()); });
 await page.goto(address.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{ name:'Start a New Life',exact:true }).click();
 await page.getByLabel('Character name').first().waitFor();
 const pane=page.locator('[data-face-studio]');
 const hair=pane.getByLabel('Hair style',{exact:true});
 assert.equal(await hair.count(),0,'Default creator has no hidden sculpt fields');
 await pane.locator(':scope > summary').click();
 assert.equal(await page.evaluate(()=>window.__faceCameraCalls),0);
 await pane.getByRole('button',{ name:'Check local scan kit' }).click();
 if (privateKit) {
   await pane.getByText(/Verified local scan is available/).waitFor();
   assert.equal(await page.evaluate(()=>window.__faceCameraCalls),0);
   await pane.getByRole('button',{ name:'Enable camera' }).click();
   await pane.locator('.w-face-camera-oval').waitFor({state:'visible'});
   await pane.getByRole('button',{ name:'Capture and analyze' }).click();
   await pane.getByText('Use a frame with exactly one face.',{exact:true}).waitFor({timeout:24000}).catch(async error=>{ throw new Error((await pane.getByRole('status').textContent()) + '\n' + error.message); });
   assert.equal(await page.evaluate(()=>window.__faceCameraStreams[0].getTracks()[0].readyState),'ended');
   await pane.getByRole('button',{ name:'Enable camera' }).click();
   await pane.getByRole('button',{ name:'Capture and analyze' }).waitFor();
   await page.keyboard.press('Escape');
   assert.equal(await pane.evaluate(el=>el.open),false);
   assert.equal(await page.evaluate(()=>window.__faceCameraStreams.at(-1).getTracks()[0].readyState),'ended');
   await pane.locator(':scope > summary').click();
   const png = await page.evaluate(()=>{
     const canvas=document.createElement('canvas'); canvas.width=180; canvas.height=180;
     canvas.getContext('2d').fillRect(0,0,180,180);
     return canvas.toDataURL('image/png').split(',')[1];
   });
   await pane.getByLabel('Choose a local face photo',{ exact:true }).setInputFiles({name:'synthetic-no-face.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
   await pane.getByText('Use a frame with exactly one face.',{exact:true}).waitFor({timeout:24000});
   assert.equal(await page.evaluate(()=>window.__faceCameraCalls),2,'File analysis does not request camera');
   console.log('Private kit: blank synthetic video and photo both reached real isolated inference; both were rejected. Capture and Escape released the synthetic camera tracks.');
 } else {
   await pane.getByText(/Verified local scan kit is unavailable/).waitFor();
   assert.equal(await pane.getByRole('button',{ name:'Enable camera' }).isDisabled(),true);
   assert.equal(await page.evaluate(()=>window.__faceCameraCalls),0);
 }
 const manual=pane.getByText('Manual controls and fine-tuning',{exact:true});
 assert.equal(await hair.count(),0,'Opening the scanner does not open the manual editor');
 await manual.click();
 await hair.waitFor();
 const jaw=pane.getByRole('slider',{ name:'Jaw width',exact:true });
 await jaw.focus();
 await page.keyboard.press('End');
 assert.equal(await jaw.inputValue(),'1.2');
 await manual.click();
 await hair.waitFor({state:'detached'});
 await manual.click();
 await hair.waitFor();
 assert.equal(await jaw.inputValue(),'1.2','Closing the editor retains the current draft');
 await page.locator('[data-face-preview="sculpted"]').waitFor();
 await pane.getByRole('button',{ name:'Apply appearance' }).click();
 await pane.getByText(/Appearance applied to this profile/).waitFor();
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('[data-face-studio]')?.open);
 await hair.waitFor({state:'detached'});
 assert.deepEqual(unexpected,[]);
 assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),null,'Preview must not create a career save');
 if (privateKit) {
   await pane.locator(':scope > summary').click();
   await pane.getByRole('button',{ name:'Enable camera' }).click();
   await page.waitForFunction(()=>window.__faceCameraStreams.length===3);
   await page.getByRole('button',{ name:'Continue',exact:true }).click();
   await page.waitForFunction(()=>window.__faceCameraStreams.at(-1).getTracks()[0].readyState==='ended');
 }
 console.log('Pass: actual Character Studio Step 01 renders editable sculpt, applies numeric appearance only, and sends no network writes or off-origin requests.');
} finally {
 await browser.close();
}
