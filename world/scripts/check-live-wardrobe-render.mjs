import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = new URL(process.argv[2] || 'http://127.0.0.1:42098').origin;
assert.equal(new URL(origin).hostname,'127.0.0.1','Use a disposable local game server');
const browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
  const size = process.argv[3];
  for (const mobile of size === 'portrait' ? [true] : size === 'desktop' ? [false] : [false,true]) {
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1000,height:700},hasTouch:mobile,isMobile:mobile});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{if(/THREE.WebGLProgram|shader error|identity preview unavailable/i.test(m.text()))errors.push(m.text())});
    await page.route(origin+'/wardrobe-render-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><body></body></html>'}));
    await page.goto(origin+'/wardrobe-render-fixture');
    await page.evaluate(async()=>{
      await import('/src/world/world.css');
      await import('/src/world/ui/game-shell-2027.css');
      const {openAvatarStudio}=await import('/src/world/ui/avatar-studio.js');
      const {defaultAvatarConfig}=await import('/src/world/avatar-config.js');
      window.lookSlots=null;
      const open=()=>openAvatarStudio({
        avatar:window.wornLook || defaultAvatarConfig({name:'Wardrobe Fixture'}),
        wardrobeOnly:true,playableOnly:true,wardrobe:window.lookSlots,
        onWardrobe:slots=>{window.lookSlots=slots;return {ok:true}},
        onSave:avatar=>{window.wornLook=avatar;return {ok:true}},
      });
      window.reopenWardrobe=open;
      open();
    });
    const panel=page.getByRole('dialog',{name:'Wardrobe / Outfits'});
    const press= el=>mobile?el.tap():el.click();
    const ready=()=>page.waitForFunction(()=>document.querySelector('.is-live-wardrobe .w-studio-status')?.textContent.includes('Casual Man · CC0'),null,{timeout:45000});
    await ready();
    for(const label of ['Chester hoodie','Gold rope','Uptown highs','Textured coils','Copper']) {
      await press(panel.getByRole('button',{name:label,exact:true}));
    }
    await ready();
    if (process.env.TGG_WARDROBE_ARTIFACT) await page.screenshot({path:process.env.TGG_WARDROBE_ARTIFACT+(mobile?'-preview-portrait.png':'-preview-desktop.png')});
    await press(panel.getByRole('button',{name:/^Save current look into Look 1$/i}));
    await press(panel.getByRole('button',{name:'Chester cap',exact:true}));
    await ready();
    await press(panel.getByRole('button',{name:'Wear & save',exact:true}));
    await panel.waitFor({state:'hidden'});
    const saved= await page.evaluate(()=>({worn:window.wornLook.drip,stored:window.lookSlots.slots[0].appearance.drip}));
    assert.equal(saved.worn.top,'chester-hoodie');
    assert.equal(saved.worn.hat,'chester-cap');
    assert.equal(saved.stored.hat,'none');
    assert.equal(saved.stored.hairColor,'copper');
    await page.evaluate(()=>{window.reopenWardrobe()});
    assert.equal(await panel.getByRole('button',{name:'Chester cap',exact:true}).getAttribute('aria-pressed'),'true');
    await press(panel.getByRole('button',{name:'Load Look 1',exact:true}));
    assert.equal(await panel.getByRole('button',{name:'No hat',exact:true}).getAttribute('aria-pressed'),'true');
    assert.deepEqual(errors,[]);
    await context.close();
    console.log((mobile?'390×844 portrait touch':'1000×700 desktop')+': licensed WebGL preview, outfit/swatch selection, save and loadable look slots passed');
  }
} finally {
  await browser.close();
}
