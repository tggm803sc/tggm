/**
 * Real Chromium acceptance for the opt-in opening. Run on an isolated compiled
 * preview only: node scripts/accept-chester-exterior-opening-review.mjs
 * http://127.0.0.1:PORT/world.html ./artifacts/chester-opening-review
 * No career seeds, position setters, scene setters, or reward bypasses. The
 * longer studio walk uses real W/E keyboard input and ordinary physics ticks;
 * existing debugFace sets heading only, not position. No rendered claims can
 * be made until this script actually passes with Chromium.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const [entry, evidence='./artifacts/chester-opening-review'] = process.argv.slice(2);
const base=new URL(entry);
assert.ok(['127.0.0.1','localhost'].includes(base.hostname) && base.pathname.endsWith('/world.html'),
  'Use an isolated loopback compiled World preview.');
const review=new URL(base);review.searchParams.set('opening','chester-exterior-review');
const ordinaryKey='tgg-world:saves:v1';
const reviewKey='tgg-world:qa:chester-exterior-review:saves:v1';
const sentinel='ordinary career untouched by isolated opening review';
await mkdir(evidence,{recursive:true});
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.TGG_CHROME||undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
});
const results=[];
let failure=null;
async function run({id,width,height,mobile,mode,choice}) {
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,
    hasTouch:mobile,isMobile:mobile,reducedMotion:mobile?'reduce':'no-preference',serviceWorkers:'block',
    ...(mode==='review'?{storageState:{cookies:[],origins:[{origin:base.origin,
      localStorage:[{name:ordinaryKey,value:sentinel}]}]}}:{})});
  const page=await context.newPage();
  const errors=[],external=[],failedRequests=[];
  page.setDefaultTimeout(90000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('requestfailed',r=>failedRequests.push({url:r.url(),failure:r.failure()?.errorText}));
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if (['https:','http:'].includes(url.protocol)&&url.origin!==base.origin) {
      external.push(url.href);return route.abort();
    }
    return route.continue();
  });
  const action=locator=>mobile?locator.tap():locator.click();
  const exact=name=>page.getByRole('button',{name,exact:true});
  const pose=()=>page.evaluate(()=>window.__TGG_WORLD__?.session?.debugPose?.());
  const save=()=>page.evaluate(()=>window.__TGG_WORLD__?.save);
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'null')?.slots?.[0],mode==='review'?reviewKey:ordinaryKey);
  const protectedFacts=s=>({cash:s.profile.cash,career:s.world.career,garage:s.world.garage,progress:s.progress,
    completed:s.world.entry.movingDay.done,story:s.world.story,releases:s.releases});
  const waitScene=scene=>page.waitForFunction(s=>window.__TGG_WORLD__?.session?.debugPose?.()?.scene===s,scene);
  try {
    await page.goto(mode==='review'?review.href:base.href,{waitUntil:'domcontentloaded'});
    await action(page.getByRole('button',{name:/^Start a New Life/i}).first());
    await page.getByLabel('Character name',{exact:true}).fill('Jordan Opening Review');
    await action(exact('Continue'));
    await action(page.getByRole('group',{name:'Background options'}).getByRole('button').first());
    await action(exact('Continue'));
    await action(page.getByRole('group',{name:'Origin options'}).getByRole('button').first());
    await action(exact('Continue'));
    await action(page.getByRole('group',{name:'Career options'}).getByRole('button',{name:/Music Producer/}).first());
    await action(exact('Continue'));await action(exact('Start career'));
    await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
    await action(page.getByRole('button',{name:/^Meridian Horizon,/}).first());
    await waitScene(mode==='review'?'scene-neighborhood':'scene-family-home');
    if (mode!=='review') {
      assert.equal((await save()).world.entry.stage,'family-home');
      assert.equal((await save()).world.chesterExteriorOpening,undefined);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),reviewKey),null);
      assert.equal((await stored()).world.entry.stage,'family-home');
      await page.screenshot({path:evidence+'/'+id+'-ordinary-opening.png'});
      assert.deepEqual(errors,[]);
      assert.deepEqual(external,[]);
      assert.deepEqual(failedRequests.filter(r=>!r.failure?.includes('ERR_ABORTED')),[]);
      return {id,mode,passed:true,scene:(await pose()).scene,errors,external,failedRequests};
    }

    const initial=await pose();
    assert.equal(initial.mode,'foot');
    assert.ok(Math.hypot(initial.player.x,initial.player.z+6.2)<0.3,'authored exterior spawn');
    assert.equal((await save()).world.entry.stage,'chester');
    assert.deepEqual((await save()).world.entry.movingDay.done,['ride']);
    assert.equal((await save()).world.chesterExteriorOpening.state,'pending');
    const before=protectedFacts(await save());
    if (!mobile) {
      await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.cinematicId==='chester-exterior-opening-review');
      await page.screenshot({path:evidence+'/'+id+'-actual-cinematic.png'});
      const skip=page.getByRole('button',{name:/^SKIP/i});
      if (await skip.isVisible()) await action(skip);
    }
    const selected=page.getByRole('button',{name:choice==='studio'?/First local studio visit/:/Explore Chester · free roam/});
    await selected.waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.cinematicActive),false);
    await page.screenshot({path:evidence+'/'+id+'-actual-choices.png'});
    await action(selected);
    await page.waitForFunction(s=>window.__TGG_WORLD__?.save?.world?.chesterExteriorOpening?.state===s,choice);
    assert.deepEqual(protectedFacts(await save()),before);
    assert.equal((await pose()).navigation.target,choice==='studio'?'local:chester-opening-studio':null);
    assert.ok(Math.hypot((await pose()).player.x-initial.player.x,(await pose()).player.z-initial.player.z)<0.3,'choice did not relocate Jordan');
    await action(page.getByRole('button',{name:'Pause',exact:true}));
    await action(page.getByRole('button',{name:/Save career/i}));
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)||'null')?.slots?.[0]?.world?.position?.sceneId==='scene-neighborhood',reviewKey);
    const checkpoint=(await stored()).world.position;
    await page.reload({waitUntil:'domcontentloaded'});
    await action(page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first());
    await waitScene('scene-neighborhood');
    await page.waitForFunction(s=>window.__TGG_WORLD__?.session?.debugPose?.()?.navigation?.target===s,choice==='studio'?'local:chester-opening-studio':null);
    assert.equal(await selected.isVisible(),false,'no repeated choice on Continue');
    assert.deepEqual((await stored()).world.position,checkpoint);
    assert.ok(Math.hypot((await pose()).player.x-checkpoint.player.x,(await pose()).player.z-checkpoint.player.z)<0.3);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),ordinaryKey),sentinel);
    assert.deepEqual(protectedFacts(await save()),before);

    let walked=null;
    if (choice==='studio'&&!mobile) {
      // The existing collision solver proved these continuous source waypoints.
      // Browser acceptance still must travel them using real held W input;
      // generated geometry, collision and entry are not assumed from that proof.
      const door=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterArchitecture().outdoors.studioDoor);
      const points=[{x:-10,z:-8.2},{x:-78,z:-96.2},{x:-124,z:-138.2},door];
      let walkedMetres=0;
      for (const target of points) {
        let reached=false;
        for(let batch=0;batch<140;batch++){
          const a=await pose();
          const remaining=Math.hypot(target.x-a.player.x,target.z-a.player.z);
          if(remaining<0.26){reached=true;break;}
          await page.evaluate(point=>{
            const s=window.__TGG_WORLD__.session,p=s.debugPose().player;
            s.debugSetCamera({yaw:0});s.debugFace(Math.atan2(point.x-p.x,point.z-p.z));
          },target);
          await page.keyboard.down('w');
          let moved;
          try {
            moved=await page.evaluate(point=>{
              const s=window.__TGG_WORLD__.session;
              let metres=0,previous=s.debugPose().player;
              for(let i=0;i<36;i++){
                const d=Math.hypot(point.x-previous.x,point.z-previous.z);
                if (d<0.20)break;
                s.debugFace(Math.atan2(point.x-previous.x,point.z-previous.z));
                s.debugTick(1/30);
                const next=s.debugPose().player;
                metres+=Math.hypot(next.x-previous.x,next.z-previous.z);
                previous=next;
              }
              return metres;
            },target);
          } finally {await page.keyboard.up('w');}
          walkedMetres+=moved;
        }
        assert.ok(reached,'ordinary walking reached every continuous route waypoint: '+JSON.stringify(target));
      }
      const atDoor=await pose();
      assert.ok(Math.hypot(atDoor.player.x-door.x,atDoor.player.z-door.z)<door.radius);
      assert.ok(walkedMetres>170,'real movement across the physical town');
      await page.keyboard.down('e');
      try {await page.evaluate(()=>{for(let i=0;i<7;i++)window.__TGG_WORLD__.session.debugTick(1/60);});}
      finally {await page.keyboard.up('e');}
      await waitScene('scene-chester-studio-808-annex');
      assert.equal((await save()).world.chesterExteriorOpening.state,'studio-arrived');
      assert.deepEqual(protectedFacts(await save()),before);
      walked={metres:walkedMetres,door,scene:(await pose()).scene,actualDoorEntry:true};
      await page.screenshot({path:evidence+'/'+id+'-actual-annex.png'});
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    assert.deepEqual(failedRequests.filter(r=>!r.failure?.includes('ERR_ABORTED')),[]);
    return {id,mode,choice,passed:true,checkpoint,walked,errors,external,failedRequests};
  } finally { await context.close(); }
}
try {
  results.push(await run({id:'desktop',width:1280,height:720,mobile:false,mode:'review',choice:'studio'}));
  results.push(await run({id:'phone',width:393,height:852,mobile:true,mode:'review',choice:'free-roam'}));
  results.push(await run({id:'ordinary',width:1280,height:720,mobile:false,mode:'ordinary'}));
} catch(error) {
  failure=error.stack||String(error);
  console.error(failure);process.exitCode=1;
} finally {
  await browser.close();
  await writeFile(evidence+'/browser-acceptance.json',JSON.stringify({passed:!failure,results,failure},null,2));
}
