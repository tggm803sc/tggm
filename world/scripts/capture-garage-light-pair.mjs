import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [base,candidate,out]=process.argv.slice(2);
for(const url of [base,candidate]) assert.match(url??'',/^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.notEqual(new URL(base).origin,new URL(candidate).origin);
assert.ok(out);
await mkdir(out,{recursive:true});
const shots=[
  {name:'workbench',x:10.25,y:1.45,z:0.22,tx:11.37,ty:1.19,tz:-2.14},
  {name:'vehicle-bay',x:14.00,y:1.55,z:4.82,tx:11.60,ty:0.90,tz:-0.40},
];
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const receipts=[];
try {
  for(const quality of ['pc-high','mobile-low']) {
    for(const [revision,url] of [['before',base],['after',candidate]]) {
      const fixture=JSON.parse(await readFile(new URL('../test/fixtures/garage-before-load.json',import.meta.url),'utf8'));
      fixture.slots[0].settings={...fixture.slots[0].settings,profile:quality};
      fixture.slots[0].world.hour=22;
      fixture.slots[0].world.timeOfDay='night';
      const origin=new URL(url).origin;
      const page=await browser.newPage({viewport:{width:960,height:640},deviceScaleFactor:1,serviceWorkers:'block',
        storageState:{cookies:[],origins:[{origin,localStorage:[{name:'tgg-world:saves:v1',value:JSON.stringify(fixture)}]}]}});
      const errors=[];
      try {
        // Hosted software rendering is intentionally not a performance benchmark.
        // Give real rendered frames a common sequence of application frame times
        // so wall-clock CPU variation cannot trigger different adaptive quality.
        await page.addInitScript(() => {
          const nativeFrame=window.requestAnimationFrame.bind(window);
          let lastStamp=null, frameTime=0;
          window.requestAnimationFrame=callback=>nativeFrame(stamp=>{
            if(stamp!==lastStamp) { lastStamp=stamp; frameTime+=1000/30; }
            callback(frameTime);
          });
        });
        await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
        page.on('pageerror',e=>errors.push(e.message));
        page.setDefaultTimeout(70000);
        await page.goto(url,{waitUntil:'domcontentloaded'});
        await page.getByRole('button',{name:/^continue\b/i}).first().click();
        await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState.sceneId==='scene-family-home' &&
          window.__TGG_WORLD__?.session?.debugState.perf.drawCalls>10);
        for(const {name,...pose} of shots) {
          const observed=await page.evaluate(({pose,quality})=>{
            const session=window.__TGG_WORLD__.session;
            const profile=session.applyDisplayProfile(quality,{silent:true});
            session.debugSetHour(22);
            session.setWeatherFx(false);
            return {profile,view:session.debugObserve(pose)};
          },{pose,quality});
          assert.equal(observed.profile,quality);
          await page.evaluate(()=>new Promise(resolve=>{
            let n=0;
            const next=()=>++n>=6?resolve():requestAnimationFrame(next);
            requestAnimationFrame(next);
          }));
          const actual=await page.evaluate(()=>{
            const s=window.__TGG_WORLD__.session,d=s.debugState,g=s.graphics();
            return {scene:d.sceneId,hour:d.hour,weather:d.weather.id,weatherFx:d.weather.effects,
              camera:s.debugPose().camera,vehicle:d.van,mesh:s.debugScene().meshes,colliders:s.debugScene().colliders,
              draws:d.perf.drawCalls,settings:{profile:g.profile,pixelRatio:g.pixelRatio,shadows:g.shadows,
                shadowMapSize:g.shadowMapSize,dynamicLights:g.dynamicLights,post:g.post,ao:g.ambientOcclusion,drawScale:g.stats.drawScale}};
          });
          assert.equal(actual.scene,'scene-family-home');
          assert.ok(Math.abs(actual.hour-22)<0.15);
          assert.deepEqual(actual.camera,{x:pose.x,y:pose.y,z:pose.z});
          assert.ok(actual.draws>10);
          const expectedRatio=quality==='mobile-low'?0.9:1;
          assert.ok(Math.abs(actual.settings.pixelRatio-expectedRatio)<0.001,
            'capture must stay at the unchanged profile resolution');
          if(quality==='mobile-low') assert.equal(actual.settings.dynamicLights,0);
          else assert.ok(actual.settings.dynamicLights>0);
          await page.screenshot({path:join(out,[quality,revision,name].join('-')+'.png')});
          const afterCaptureRatio=await page.evaluate(()=>window.__TGG_WORLD__.session.graphics().pixelRatio);
          assert.equal(afterCaptureRatio,actual.settings.pixelRatio,'adaptive resolution changed during the capture');
          receipts.push({quality,revision,shot:name,observed,actual});
          await writeFile(join(out,'camera-receipt.json'),JSON.stringify(receipts,null,2));
          console.log('GARAGE_LIGHT_FRAME',JSON.stringify(receipts.at(-1)));
        }
        assert.deepEqual(errors,[]);
      } finally { await page.close(); }
    }
  }
  for(const quality of ['pc-high','mobile-low']) for(const {name} of shots) {
    const [a,b]=receipts.filter(row=>row.quality===quality && row.shot===name);
    assert.deepEqual(a.observed,b.observed,'camera and profile must match');
    for(const field of ['scene','weather','weatherFx','camera','mesh','colliders','settings'])
      assert.deepEqual(a.actual[field],b.actual[field],'unmatched '+field+' for '+quality+'/'+name);
  }
  console.log('PASS_GARAGE_LIGHT_FRAMING',JSON.stringify({frames:receipts.length,qualitativeReviewRequired:true}));
} finally { await browser.close(); }
