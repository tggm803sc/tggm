import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';

const base=new URL(process.argv[2]);assert.equal(base.hostname,'127.0.0.1');base.hash='debug';
const proof=process.argv[3];
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='regular-career-device-targets-probe';
assert.notEqual(qaKey,SAVE_KEY);
const pose={x:-22,z:10,y:0,heading:-Math.PI/2};
const browser=await chromium.launch({
  ...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const reports=[];
try{
  for(const [profile,layout,width,height] of [
    ['mobile-balanced','portrait',390,640],
    ['mobile-balanced','landscape',820,390],
    ['pc-high','desktop',868,560],
  ].filter(([,layout])=>!process.env.TGG_QUALITY_LAYOUT||process.env.TGG_QUALITY_LAYOUT===layout)){
    const mobile=profile==='mobile-balanced';
    const avatar=createPlayerProfile({avatar:defaultAvatarConfig({name:'Quality tier proof'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
    const seed=skipMovingDay(createCareerSave({profile:avatar,now:20}).save,21).save;
    seed.settings={...seed.settings,sound:mobile,reducedMotion:true,profile,displayProfile:mobile?'mobile':'desktop'};
    seed.world.hour=18.8;
    seed.world.entry={...seed.world.entry,stage:'chester',starterGaragePending:false,movingDay:{...seed.world.entry.movingDay,firstNightClosed:true}};
    const career=withWorldPosition(seed,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:pose,vehicle:null,seatId:null});
    const memory=new Map();
    assert.ok(writeSave(career,{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
    const ctx=await browser.newContext({
      viewport:{width,height},deviceScaleFactor:mobile?3:1.25,hasTouch:mobile,isMobile:mobile,
      serviceWorkers:'block',
      storageState:{cookies:[],origins:[{origin:base.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]},
    });
    const page=await ctx.newPage();
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    if(mobile)await page.addInitScript(()=>{
      const Native=window.AudioContext;
      window.__qualityAudio=[];
      // Exercise the prefixed constructor path with real Chromium audio nodes.
      window.AudioContext=undefined;
      window.webkitAudioContext=class extends Native{
        createGain(){
          const gain=super.createGain(),connect=gain.connect;
          gain.connect=(target,...args)=>{
            if(target===this.destination && gain.gain.value===.5 &&
              !window.__qualityAudio.includes(this))window.__qualityAudio.push(this);
            return connect.call(gain,target,...args);
          };
          return gain;
        }
      };
    });
    await page.goto(base.href,{waitUntil:'domcontentloaded'});
    const play=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
    if(mobile)await play.tap({timeout:60000});else await play.click({timeout:60000});
    try{
      await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session?.debugPose?.()),null,{timeout:155000,polling:500});
      const launch=await page.evaluate(p=>{
        const s=window.__TGG_WORLD__.session;
        if(s.debugPose().scene==='scene-neighborhood')return {ok:true};
        return s.enterScene('scene-neighborhood',{spawn:p});
      },pose);
      assert.equal(launch.ok,true);
      await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose()?.scene==='scene-neighborhood',null,{timeout:45000,polling:500});
    }catch(err){
      const diagnostic=await page.evaluate(()=>({scene:window.__TGG_WORLD__?.session?.debugPose?.().scene,
        menu:document.querySelector('h1,h2')?.textContent,
        path:location.href,save:window.__TGG_WORLD__?.save?.world?.entry?.stage,
        load:document.querySelector('.w-loadscreen')?.textContent?.slice(0,120)}));
      throw Error('Could not reach test scene: '+JSON.stringify({profile,diagnostic,errors}),{cause:err});
    }
    await page.locator('.w-loadscreen').waitFor({state:'hidden',timeout:90000});
    await page.evaluate(profile=>{const s=window.__TGG_WORLD__.session;s.applyProfile(profile);s.skipCinematic?.();s.debugSetHour(20);},profile);
    if(mobile){
      const tap=page.locator('.w-stick');
      await tap.tap({timeout:30000});
      await page.waitForFunction(()=>window.__qualityAudio?.some(c=>c.state==='running'),null,{timeout:30000});
      await page.addStyleTag({content:'.w-game{--w-safe-left:32px;--w-safe-right:41px;--w-safe-bottom:25px}'});
      try {
        await page.waitForFunction(({width,height})=>{
          const l=document.querySelector('.w-stick')?.getBoundingClientRect();
          const r=document.querySelector('.w-touch-btn.interact')?.getBoundingClientRect();
          return l&&r&&l.left>=31&&r.right<=width-40&&l.bottom<=height-24&&r.bottom<=height-24;
        },{width,height},{timeout:12000});
      } catch (error) {
        const details=await page.evaluate(()=>{
          const el=document.querySelector('.w-touch-controls'),s=getComputedStyle(el);
          return {viewport:[innerWidth,innerHeight],padding:s.padding,cutout:s.getPropertyValue('--w-safe-bottom'),
            stick:document.querySelector('.w-stick')?.getBoundingClientRect()?.toJSON(),
            button:document.querySelector('.w-touch-btn.interact')?.getBoundingClientRect()?.toJSON()};
        });
        throw Error('Safe-area geometry '+JSON.stringify({layout,details}),{cause:error});
      }
    }
    const graphics=await page.evaluate(()=>window.__TGG_WORLD__.graphics());
    console.log('PROFILE_SAMPLE',profile,layout,JSON.stringify({profile:graphics.profile,buffer:graphics.buffer,shadows:graphics.shadows,draw:graphics.drawDistance,fps:graphics.frameRateTarget}));
    assert.equal(graphics.profile,profile,JSON.stringify(graphics));
    assert.equal(graphics.drawDistance,mobile?130:220);
    assert.equal(graphics.frameRateTarget,mobile?30:60);
    assert.equal(graphics.shadows,!mobile);
    const buffer=graphics.buffer;
    assert.ok(buffer.width>0&&buffer.height>0&&Math.max(buffer.width,buffer.height)<=(mobile?1920:2560)
      &&Math.min(buffer.width,buffer.height)<=(mobile?1080:1440));
    assert.equal(buffer.width>buffer.height,width>height);
    const {frames,p50Ms,p95Ms}=await page.evaluate(()=>window.__TGG_WORLD__.perf()?.framePacing??{});
    if(proof){
      const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
      await writeFile(proof.replace(/\.png$/,'-'+layout+'.png'),Buffer.from(frame.split(',')[1],'base64'));
    }
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
    assert.deepEqual(errors,[]);
    reports.push({profile,layout,buffer,target:graphics.frameRateTarget,drawDistance:graphics.drawDistance,shadows:graphics.shadows,
      frames,p50Ms,p95Ms,webkitAliasTrustedTap:mobile,safeArea:mobile,regularSaveUntouched:true});
    await ctx.close();
  }
  console.log('DEVICE_TARGETS_PASSED',JSON.stringify(reports));
} finally { await browser.close(); }
