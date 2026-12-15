import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const root='http://127.0.0.1:4173/world.html';
const out=process.env.TGG_CGI_EVIDENCE || 'artifacts/tgg-cgi-look';
const sentinel='cgi-visual-test-regular-save-untouched';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const evidence=[];
async function run(name,{cgi=false,mobile=false}={}) {
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1200,height:780},
    hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1});
  try{
    const page=await ctx.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const url=new URL(root);
    url.searchParams.set('mission-preview','digital-mindset');
    if(cgi)url.searchParams.set('look','cgi');
    await page.goto(url.href);
    await page.evaluate(v=>localStorage.setItem('tgg-world:saves:v1',v),sentinel);
    const click=name=>page.getByRole('button',{name}).first().click();
    await click(/^start a new life/i);
    await page.getByLabel('Character name').first().fill('Jordan');
    await click(/^continue$/i);
    await page.getByRole('button',{name:/Conservatory Dropout/i}).first().click();
    await click(/^continue$/i);
    await page.getByRole('button',{name:/Leaving parents/i}).first().click();
    await click(/^continue$/i);
    await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).first().click();
    await click(/^continue$/i);
    await click(/^start career$/i);
    await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
    await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose()?.scene==='scene-family-home',null,{timeout:90000});
    const profile=await page.evaluate(()=>window.__TGG_WORLD__.graphics());
    assert.equal(profile.artLook,cgi&&!mobile?'warm-cgi':'standard');
    if(!mobile){
      for(const shot of [
        {label:'chester-bedroom',scene:'scene-family-home',hour:11,cam:{x:-6.7,y:1.45,z:-2.44,tx:-5.01,ty:1.44,tz:-5.85}},
        {label:'meridian-street',scene:'scene-district',hour:19,spawn:{x:-124,z:-107,heading:Math.PI},cam:{x:-126,y:3,z:-103,tx:-124,ty:1.55,tz:-114}},
        {label:'studio-808',scene:'scene-venue-studio-808',hour:20,spawn:{x:0,z:6.2,heading:Math.PI},cam:{x:2.1,y:2.15,z:5.6,tx:0,ty:1.4,tz:-4.4}},
      ]){
        await page.evaluate(({scene,hour,spawn,cam})=>{
          const s=window.__TGG_WORLD__.session;
          if(spawn) s.enterScene(scene,{spawn});
          s.debugSetHour(hour);
          s.debugObserve(cam);
        },shot);
        await page.waitForFunction(scene=>window.__TGG_WORLD__.session.debugPose().scene===scene,shot.scene);
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        await page.screenshot({path:join(out,name+'-'+shot.label+'.png'),timeout:60000});
      }
    }
    assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),sentinel);
    assert.deepEqual(errors,[]);
    evidence.push({name,artLook:profile.artLook,profile:profile.profile,emulatedMobile:mobile,visualOnly:true});
    console.log('PASS',name,profile.artLook);
  } finally {await ctx.close();}
}
try { await run('standard'); await run('cgi',{cgi:true}); await run('mobile-fallback',{cgi:true,mobile:true}); }
finally {await writeFile(join(out,'cgi-receipt.json'),JSON.stringify({build:process.env.GITHUB_SHA,evidence},null,2));await browser.close();}
