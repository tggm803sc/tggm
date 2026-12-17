import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const root=process.env.HDR_EVIDENCE||'artifacts/mobile-night-hdr';
const [beforeUrl,afterUrl]=process.argv.slice(2);
if(!beforeUrl||!afterUrl)throw Error('Use: node scripts/check-mobile-night-hdr.mjs BEFORE_WORLD_URL AFTER_WORLD_URL');
await mkdir(root,{recursive:true});
const browser=await chromium.launch({...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const result={physicalAndroid:false,viewport:{width:390,height:844},input:'fresh normal touch workflow',cases:[]};
// SwiftShader screenshot synchronization is separate from presented gameplay.
// Record early blank captures, and require a real room frame before comparing.
async function captureRoom(page,path){
  const start=Date.now();let blankCaptures=0;
  while(Date.now()-start<18000){
    const screenshot=await page.screenshot({timeout:15000});
    const sceneVariance=await page.evaluate(async(encoded)=>{
      const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
      const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
      const sampler=new OffscreenCanvas(60,60), ctx=sampler.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(image,18,190,354,280,0,0,60,60);image.close();
      const pix=ctx.getImageData(0,0,60,60).data;
      let sum=0,square=0;
      for(let i=0;i<pix.length;i+=4){const l=(pix[i]*.2126+pix[i+1]*.7152+pix[i+2]*.0722);sum+=l;square+=l*l;}
      return square/3600-(sum/3600)**2;
    },screenshot.toString('base64'));
    if(sceneVariance>400){await writeFile(path,screenshot);return {blankCaptures,sceneVariance};}
    blankCaptures++;
    await page.waitForTimeout(850);
  }
  throw Error('No rendered opening room screenshot after '+blankCaptures+' blank captures');
}
try{
  for(const [variant,href] of [['before',beforeUrl],['after',afterUrl]]){
    const p=await browser.newPage({viewport:result.viewport,isMobile:true,hasTouch:true,serviceWorkers:'block'});
    p.setDefaultTimeout(45000);
    const pageErrors=[],warnings=[],network=[];
    p.on('pageerror',error=>pageErrors.push(error.message));
    p.on('console',e=>{if(/HDR environment unavailable/.test(e.text()))warnings.push(e.text())});
    p.on('response',r=>{
      const pathname = new URL(r.url()).pathname;
      if (/sky_night_/.test(pathname)) network.push({pathname,status:r.status()});
    });
    try{
      const begin=Date.now();
      await p.goto(href,{waitUntil:'domcontentloaded'});
      const advance=()=>p.getByRole('button',{name:/^continue$/i}).first().tap();
      await p.getByRole('button',{name:/^start a new life/i}).first().tap();
      await p.getByLabel('Character name').first().fill('Mobile QA');
      await advance();
      await p.locator('.w-card-choice').first().tap();
      await advance();await advance();
      await p.locator('.w-card-choice').filter({hasText:'Music Producer'}).tap();
      await advance();
      await p.getByRole('button',{name:/^start career$/i}).first().tap();
      await p.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
      await p.locator('.w-menu-entry:not(.is-disabled)').first().tap({noWaitAfter:true});
      await p.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-family-home',null,{timeout:90000});
      const studioStarted=Date.now()-begin;
      const skip=p.locator('.w-cinema:not([hidden]) .w-cinema-skip');
      await p.waitForFunction(()=>Boolean(document.querySelector('.w-cinema:not([hidden]) .w-cinema-skip')) ||
        /get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
      if(await skip.isVisible())await skip.tap();
      await p.waitForFunction(()=>/get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
      await p.locator('.w-touch-btn.interact').tap();
      await p.waitForFunction(()=>window.__TGG_WORLD__?.save?.world.entry.movingDay.done.includes('wake') && !window.__TGG_WORLD__.session.debugBody()?.cinematic);
      await p.waitForFunction(candidate=>{
        const g=window.__TGG_WORLD__?.graphics();
        const night = performance.getEntriesByType('resource').find(e=>e.name.includes(candidate?'sky_night_512':'sky_night_1k'));
        return g?.profile==='mobile-low' && night && night.decodedBodySize>0 &&
          (!candidate || g.environmentProbeTier==='mobile-night-512');
      },variant==='after',{timeout:45000});
      await p.waitForTimeout(750);
      const snapshot=await p.evaluate(()=>{
        const world=window.__TGG_WORLD__,g=world.graphics();
        return {scene:world.session.debugPose(),profile:g.profile,quality:g.detail,renderScale:g.renderScale,
          environment:g.environment,environmentProbeTier:g.environmentProbeTier||null,renderer:g.renderer,
          calls:g.render?.calls,triangles:g.render?.triangles,
          hdr:performance.getEntriesByType('resource').filter(e=>e.name.includes('sky_night_')).map(e=>({
            name:new URL(e.name).pathname,bytes:e.decodedBodySize,transferBytes:e.transferSize,
          })),
        };
      });
      assert.equal(snapshot.scene.scene,'scene-family-home');
      assert.equal(snapshot.profile,'mobile-low');
      assert.equal(snapshot.environment,'night');
      assert.deepEqual(warnings,[]);
      assert.deepEqual(pageErrors,[]);
      assert.equal(network.length,1);
      assert.equal(network[0].status,200);
      assert.equal(snapshot.hdr[0].bytes,variant==='after'?529539:1745132);
      const screenshot=join(root,variant+'.png');
      const capture=await captureRoom(p,screenshot);
      result.cases.push({variant,studioStarted,...snapshot,screenshot,capture});
      console.log(JSON.stringify({variant,studioStarted,...snapshot}));
    } finally{ await p.close(); }
  }
  result.passed=true;
} finally {
  await browser.close();
  await writeFile(join(root,'comparison.json'),JSON.stringify(result,null,2)+'\n');
}
