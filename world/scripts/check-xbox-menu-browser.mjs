/** Real-browser D-pad/modal/shoulder behavior without a physical pad or saves. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer as createVite } from 'vite';

const vite = await createVite({
  root:fileURLToPath(new URL('../',import.meta.url)), appType:'custom',
  server:{host:'127.0.0.1',hmr:false,middlewareMode:true},
});
const server = createServer(async (req,res)=>{
  if (req.url !== '/xbox-menu-proof') return vite.middlewares(req,res);
  res.end(await vite.transformIndexHtml('/xbox-menu-proof',`<!doctype html>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    .w-menu,.w-phone,#drawer{position:fixed;inset:20px;z-index:12;background:#182337;color:white}
    .w-phone{z-index:22}.tgg-drawer{z-index:18 !important}
    .square{display:grid;grid-template-columns:repeat(2,100px);gap:10px}
    .w-pad-focus{outline:3px solid gold}
    button{min-height:42px}
  </style>
  <main class="w-menu">
    <div class="square"><button id="a" class="is-primary">Play</button><button id="b">Load</button>
      <button id="c">Settings</button><button id="d">Studio</button></div>
    <aside class="tgg-drawer" id="drawer" hidden><button class="tgg-drawer-close">Close load</button><button>Load save</button></aside>
  </main>
  <section class="w-phone" hidden>
    <div class="w-phone-shell is-home">
      <button class="w-phone-homekey">Phone home</button><button class="w-phone-close">Close phone</button>
      <div role="tablist" hidden><button role="tab" aria-selected="true">Map</button><button role="tab" aria-selected="false">Garage</button></div>
      <button class="w-hub-app">Open map</button>
    </div>
  </section>
  <dialog class="w-world-radio" aria-label="World Radio">
    <header class="w-world-radio-head"><button>Close World Radio</button></header>
    <div class="w-world-radio-dial"><button aria-pressed="true">Studio 808</button><button aria-pressed="false">Chester FM</button><button aria-pressed="false">Cordell Talk</button></div>
  </dialog>
  <dialog class="w-build-buy-dock" aria-label="Build and Buy">
    <button class="w-build-mode-return">Live Mode (B)</button>
    <button class="w-build-catalog-choose">Select chair</button>
    <select aria-label="Finish"><option>Original</option><option disabled>Locked</option><option>Oak</option></select>
  </dialog>
  <script type="module">
    import { createXboxMenu, xboxMenuSurface, registerXboxBuildDock } from '/src/world/game/xbox-menu.js';
    import { openFurnitureBuild } from '/src/world/ui/furniture-build.js';
    import { createCareerSave } from '/src/world/save.js';
    import { FAMILY_BUILD_UNIT, changeRoom, readRoom } from '/src/world/life/furniture-room.js';
    const query = s => document.querySelector(s);
    const phone = query('.w-phone'), shell = query('.w-phone-shell'), tablist = query('[role=tablist]');
    query('.tgg-drawer-close').onclick = () => query('.tgg-drawer').hidden = true;
    query('.w-phone-homekey').onclick = () => { shell.classList.add('is-home'); tablist.hidden = true; };
    query('.w-phone-close').onclick = () => phone.hidden = true;
    query('.w-hub-app').onclick = () => { shell.classList.remove('is-home'); tablist.hidden = false; };
    const tabs = [...tablist.children];
    tabs.forEach(tab=>tab.onclick=()=>tabs.forEach(t=>t.setAttribute('aria-selected',String(tab===t))));
    const radio = query('.w-world-radio');
    const stations = [...query('.w-world-radio-dial').children];
    stations.forEach(station=>station.onclick=()=>stations.forEach(s=>s.setAttribute('aria-pressed',String(s===station))));
    query('.w-world-radio-head button').onclick=()=>radio.close();
    const build = query('.w-build-buy-dock');
    let placing=false;
    const log=[];
    registerXboxBuildDock(build,{
      placing:()=>placing,begin:()=>{ placing=true;return true; },move:(...n)=>{log.push(n);return true;},
      rotate:step=>{log.push(step);return true;},place:()=>{placing=false;log.push('placed');return true;},
      cancel:()=>{placing=false;log.push('cancel');return true;},
    });
    query('.w-build-mode-return').onclick=()=>{log.push('safe-close');build.close();};
    window.qa={ menu:createXboxMenu(), surface:()=>xboxMenuSurface()?.kind,query,phone,shell,tablist,radio,build,log };
    window.qa.realBuild = () => {
      let save=createCareerSave({profile:{id:'xbox-menu-fixture',name:'Sandbox',careerId:'music-producer',cash:5000}}).save;
      let preview, placed, receipt, closed=false;
      openFurnitureBuild({
        save,colliders:[],unit:FAMILY_BUILD_UNIT,
        onApply:room=>{receipt=changeRoom(save,room,{unit:FAMILY_BUILD_UNIT,colliders:[]});if(receipt.ok)save=receipt.save;return receipt;},
        onPreview:value=>{preview=value?.item||null;},
        onPlace:value=>{placed=value;},
        onClose:()=>{closed=true;},
      });
      return {snapshot:()=>({preview,placed,closed,cash:save.profile.cash,items:readRoom(save,FAMILY_BUILD_UNIT).items,applied:receipt?.ok})};
    };
  </script>`));
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
let browser;
try {
  browser=await chromium.launch({args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:720,height:460}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/xbox-menu-proof`);
  await page.waitForFunction(()=>window.qa);
  const result=await page.evaluate(()=>{
    const {menu,surface,query,phone,tablist,radio,build,log}=window.qa;
    const observed=[];
    query('#a').focus();
    menu.move('right');menu.move('down');
    observed.push(document.activeElement.id,query('#d').classList.contains('w-pad-focus'));
    query('.tgg-drawer').hidden=false;
    observed.push(surface());menu.back();observed.push(query('.tgg-drawer').hidden);
    phone.hidden=false;observed.push(surface());menu.move('down');menu.activate();
    observed.push(!tablist.hidden);
    menu.cycleTab(1);observed.push(tablist.children[1].getAttribute('aria-selected'));
    menu.back();observed.push(tablist.hidden,!phone.hidden);
    menu.back();observed.push(phone.hidden);menu.clear();
    phone.hidden=false;
    radio.showModal();observed.push(surface());
    menu.cycleTab(1);observed.push(radio.querySelector('[aria-pressed=true]').textContent);
    menu.back();observed.push(!radio.open,!phone.hidden);
    build.showModal();observed.push(surface());
    const select=build.querySelector('select');
    select.focus();menu.activate();menu.move('right');observed.push(select.value,build.open);
    menu.back();observed.push(build.open);
    menu.auxiliary();menu.move('right');menu.cycleTab(1);menu.activate();
    menu.auxiliary();menu.back();observed.push(build.open);
    menu.back();observed.push(!build.open);
    menu.clear();observed.push(document.querySelectorAll('.w-pad-focus').length,log);
    return observed;
  });
  assert.deepEqual(result,['d',true,'drawer',true,'phone',true,'true',true,true,true,
    'radio','Chester FM',true,true,'build','Oak',true,true,true,true,0,[[1,0],1,'placed','cancel','safe-close']]);
  const real = await page.evaluate(()=>{
    const {menu,query,realBuild}=window.qa;
    const state=realBuild();
    const dialog=query('dialog.w-build-buy-dock[open]');
    dialog.querySelector('.w-build-catalog-choose').focus();
    menu.activate();
    menu.auxiliary();
    const old=state.snapshot().preview;
    menu.move('left');
    const moved=state.snapshot().preview;
    menu.cycleTab(1);
    const rotated=state.snapshot().preview;
    menu.back();
    const cancelled=state.snapshot().preview;
    menu.auxiliary();menu.activate();
    const staged=state.snapshot();
    menu.back();
    const warning=!dialog.querySelector('[role=alert]').hidden;
    dialog.querySelector('[aria-label="Apply layout"]').focus();
    menu.activate();
    return {old,moved,rotated,cancelled,staged,warning,final:state.snapshot(),open:dialog.open};
  });
  assert.equal(real.moved.x,real.old.x-.25);
  assert.equal(real.rotated.rotation,(real.old.rotation+90)%360);
  assert.deepEqual(real.cancelled,real.old);
  assert.ok(real.staged.placed);
  assert.equal(real.staged.cash,5000);
  assert.deepEqual(real.staged.items,[]);
  assert.equal(real.warning,true);
  assert.equal(real.open,false);
  assert.equal(real.final.applied,true);
  assert.equal(real.final.items.length,1);
  assert.ok(real.final.cash<5000);
  const backBehavior = await page.evaluate(()=>{
    const {menu,surface,build}=window.qa;
    const values=[];
    build.showModal();
    const keyboard=document.createElement('section');
    keyboard.className='w-xbox-keyboard';
    keyboard.innerHTML='<button data-xbox-key="cancel">Cancel</button><button id="on-screen-key">Key</button>';
    build.append(keyboard);
    keyboard.querySelector('button').addEventListener('click',()=>keyboard.remove());
    keyboard.querySelector('#on-screen-key').addEventListener('click',()=>values.push('keyboard A'));
    values.push(surface());
    keyboard.querySelector('#on-screen-key').focus();
    menu.activate();
    menu.back();
    values.push(!keyboard.isConnected,build.open);
    build.close();
    const creator=document.createElement('section');
    creator.className='w-creation';
    creator.style.position='fixed';
    creator.style.zIndex='30';
    creator.innerHTML='<button class="w-create-back">Back to menu</button><div class="w-create-actions"><button>Back</button></div>';
    document.body.append(creator);
    creator.querySelector('.w-create-back').onclick=()=>{values.push('outer');creator.remove();};
    creator.querySelector('.w-create-actions button').onclick=e=>{values.push('step');e.currentTarget.remove();};
    menu.back();
    menu.back();
    return values;
  });
  assert.deepEqual(backBehavior,['text','keyboard A',true,true,'step','outer']);
  assert.deepEqual(errors,[]);
  console.log('XBOX_MENU_BROWSER_PASS',JSON.stringify({ fixture:result,realDock:real,backBehavior }));
} finally {
  await browser?.close();await vite.close();
  await new Promise(done=>server.close(done));
}
