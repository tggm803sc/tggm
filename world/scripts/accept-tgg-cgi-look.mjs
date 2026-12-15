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
      await page.locator('.w-prompt-label').filter({hasText:/get out of bed/i}).waitFor();
      await page.keyboard.press('e');
      await page.waitForFunction(()=>{
        const game=window.__TGG_WORLD__;
        return game?.save?.world?.entry?.movingDay?.done?.includes('wake') &&
          game.session?.debugPose()?.mode==='foot' && Math.abs(game.session?.debugBody()?.rx ?? Infinity)<0.1;
      },null,{timeout:45000});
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
        const label=name+'-'+shot.label;
        let last, proof;
        for(let tries=0;tries<3;tries++){
          await page.waitForFunction(()=>{
            const s=window.__TGG_WORLD__?.session;
            return s?.debugPose()?.mode==='foot';
          });
          await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
          last=await page.screenshot({timeout:60000});
          proof=await page.evaluate(async encoded=>{
            const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
            const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
            const canvas=new OffscreenCanvas(120,78);
            const ctx=canvas.getContext('2d',{willReadFrequently:true});
            ctx.drawImage(bitmap,0,0,120,78);
            const pixels=ctx.getImageData(18,14,84,45).data;
            let sharp=0,total=0;
            const lum=i=>0.2126*pixels[4*i]+0.7152*pixels[4*i+1]+0.0722*pixels[4*i+2];
            for(let y=1;y<45;y++)for(let x=1;x<84;x++){
              const i=y*84+x;
              if(Math.abs(lum(i)-lum(i-1))>8||Math.abs(lum(i)-lum(i-84))>8)sharp++;
              total++;
            }
            bitmap.close();
            return {edges:sharp,total};
          },last.toString('base64'));
          // A flat gradient plus HUD isn't a rendered room; test the center only.
          if(proof.edges>=30)break;
        }
        if(proof.edges<30){
          await writeFile(join(out,label+'-rejected.png'),last);
          throw Error(label+' has no usable rendered scene: '+JSON.stringify(proof));
        }
        await writeFile(join(out,label+'.png'),last);
        console.log('FRAME',label,JSON.stringify(proof));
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
