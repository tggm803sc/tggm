import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { Color } from 'three';
import { APPEARANCE } from '../src/world/avatar-config.js';

const [url, out] = process.argv.slice(2);
assert.match(url ?? '', /^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out, 'an isolated evidence folder is required');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const evidence = [];
try {
  for (const id of ['street','studio']) {
    const outfit = APPEARANCE.outfits.find(item => item.id === id);
    const expected = [outfit.top, outfit.bottom].map(hex => new Color(hex).toArray());
    const fixture = JSON.parse(await readFile(new URL('../test/fixtures/garage-before-load.json',import.meta.url),'utf8'));
    Object.assign(fixture.slots[0].profile.avatar, { outfit:id, accent:outfit.accent });
    const origin = new URL(url).origin;
    const page = await browser.newPage({
      viewport:{width:640,height:400}, serviceWorkers:'block',
      storageState:{cookies:[],origins:[{origin,localStorage:[{name:'tgg-world:saves:v1',value:JSON.stringify(fixture)}]}]},
    });
    page.setDefaultTimeout(70000);
    const errors=[];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.addInitScript(() => {
      // Sample only actual skinned wardrobe shader draws, never the save as a substitute for render proof.
      const proto=WebGL2RenderingContext.prototype;
      const original=proto.drawElements;
      const locations=new WeakMap();
      window.tggWardrobeSamples=null;
      window.tggWardrobeStage=null;
      proto.drawElements=function(...args) {
        if (window.tggWardrobeSamples?.length < 30) {
          const program=this.getParameter(this.CURRENT_PROGRAM);
          if (program && !locations.has(program)) locations.set(program,
            ['tggJacket','tggDenim'].map(name=>this.getUniformLocation(program,name)));
          const pair=program && locations.get(program);
          if (pair?.every(Boolean)) {
            const session=window.__TGG_WORLD__?.session;
            const movement=session?.debugDriveState();
            const pose=session?.debugPose();
            if ((window.tggWardrobeStage !== 'driving' || (movement?.mode === 'vehicle' && movement.speed>0.65)) &&
                (window.tggWardrobeStage !== 'walking' || (movement?.mode === 'foot' && pose?.player.speed>0.25))) {
                window.tggWardrobeSamples.push({ colors:pair.map(u=>Array.from(this.getUniform(program,u))),
              speed:movement?.speed, mode:movement?.mode, footSpeed:pose?.player.speed });
            }
          }
        }
        return original.apply(this,args);
      };
    });
    const state=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
    const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
    const prompt=page.locator('.w-prompt-label');
    const resume=async()=> {
      await page.getByRole('button',{name:/^continue\b/i}).first().click();
      await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugBody()?.visibleSkinnedMeshes > 0);
    };
    const arm=(stage)=>page.evaluate(stage=>{ window.tggWardrobeStage=stage; window.tggWardrobeSamples=[]; },stage);
    const observe=async(label)=>{
      const match=await page.waitForFunction(({expected,label})=>window.tggWardrobeSamples.find(sample=>
        (label !== 'driving' || (sample.mode === 'vehicle' && sample.speed > 0.65)) &&
        (label !== 'walking' || (sample.mode === 'foot' && sample.footSpeed > 0.25)) &&
        sample.colors.every((rgb,i)=>rgb.every((v,c)=>Math.abs(v-expected[i][c])<0.002))),{expected,label});
      const actual=await match.jsonValue();
      await page.evaluate(()=>{window.tggWardrobeSamples=null;});
      const body=await page.evaluate(()=>({outfit:window.__TGG_WORLD__.save.profile.avatar.outfit,
        identity:window.__TGG_WORLD__.save.profile.avatar.identityId,body:window.__TGG_WORLD__.session.debugBody()}));
      assert.equal(body.outfit,id);
      assert.equal(body.identity,'casual-man-cc0');
      assert.ok(body.body.visibleSkinnedMeshes);
      await page.screenshot({path:join(out,id+'-'+label+'.png'),timeout:30000});
      evidence.push({outfit:id,stage:label,...actual,skinnedMeshes:body.body.visibleSkinnedMeshes});
      await writeFile(join(out,'proof.json'),JSON.stringify(evidence,null,2));
      console.log('WARDROBE_DRAW',JSON.stringify(evidence.at(-1)));
    };
    try {
      await page.goto(url,{waitUntil:'domcontentloaded'});
      await resume();
      await prompt.filter({hasText:/load the boxes and music gear/i}).waitFor();
      await page.keyboard.press('e');
      await prompt.filter({hasText:/get in your car/i}).waitFor();
      await page.keyboard.press('e');
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
      // The garage forces a hood view, which hides the driver. Observe from inside
      // the side aisle without moving the car/player or changing game camera code.
      await page.evaluate(()=>{
        const session=window.__TGG_WORLD__.session;
        const car=session.debugDriveState();
        session.debugObserve({x:car.x-1.85,y:1.38,z:car.z+0.78,
          tx:car.x-0.34,ty:0.98,tz:car.z+0.18});
      });
      await arm('seated');
      await observe('seated');
      await arm('driving');
      await page.keyboard.down('w');
      try {
        await page.waitForFunction(()=>window.tggWardrobeSamples.some(s=>s.speed>0.65));
      } finally { await page.keyboard.up('w'); }
      await observe('driving');
      await page.keyboard.down('Space');
      try { await page.waitForFunction(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<0.15); }
      finally { await page.keyboard.up('Space'); }
      await page.keyboard.press('e');
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
      await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
      const before = await pose();
      assert.equal((await state()).mode,'foot');
      await arm('walking');
      await page.keyboard.down('w');
      try {
        await page.waitForFunction(({x,z})=>{
          const p=window.__TGG_WORLD__.session.debugPose().player;
          return Math.hypot(p.x-x,p.z-z)>0.22 && window.tggWardrobeSamples.some(s=>s.footSpeed>0.25);
        },before.player,{timeout:20000});
      } finally { await page.keyboard.up('w'); }
      await observe('walking');
      await page.reload({waitUntil:'domcontentloaded'});
      await resume();
      await arm('continue');
      await observe('continue');
      assert.deepEqual(errors,[]);
    } finally { await page.close(); }
  }
  assert.equal(evidence.length,8);
  console.log('PASS: two wardrobe colorways drawn seated, driving, walking, and after Continue');
} finally { await browser.close(); }
