/** The real game, real keyboard and touch entry points, disposable QA saves. */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave, SAVE_KEY, writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {MOTORS_YARD} from '../src/world/game/motors-yard-scene.js';
const [entry,out,only]=process.argv.slice(2);
const url=new URL(entry);
assert.ok(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname));
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  executablePath:process.env.TGG_CHROME || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try{
  for(const mobile of only==='desktop'?[false]:only==='portrait'?[true]:[false,true]){
    const model=mobile?'vm-lowrider-velvet':'family-sedan';
    const viewport=mobile?{width:390,height:844}:{width:960,height:680};
    const context=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,serviceWorkers:'block',reducedMotion:'no-preference'});
    try{
      const save=createCareerSave({profile:{id:'motors-qa',name:'Motors QA',careerId:'music-producer',cash:4000,reputation:12},
        stage:'chester',vehicleId:model}).save;
      save.settings={...save.settings,profile:'mobile-low',displayProfile:'performance',touchControls:mobile};
      save.world.entry.starterGaragePending=false;
      save.world.garage.vehicles[0].condition=61;
      const location={x:MOTORS_YARD.pad.x,z:MOTORS_YARD.pad.z,heading:Math.PI};
      const state=withWorldPosition(save,{version:1,sceneId:'scene-district',mode:'foot',
        player:{...location,x:location.x-3,y:.1},vehicle:{...location,id:model},seatId:null});
      assert.ok(state.world.position);
      const storage=new Map();
      assert.equal(writeSave(state,{getItem:key=>storage.get(key)??null,setItem:(key,v)=>storage.set(key,v)}).ok,true);
      await context.addInitScript(({data})=>{
        window.__TGG_GEO__=false;
        if(!localStorage.getItem('tgg-world:qa:family-house:saves:v1'))localStorage.setItem('tgg-world:qa:family-house:saves:v1',data);
        localStorage.setItem('tgg-world:saves:v1','ordinary save left alone');
      },{data:storage.get(SAVE_KEY)});
      const page=await context.newPage();
      page.setDefaultTimeout(85000);
      const errors=[];
      page.on('pageerror',e=>{errors.push(e.message);console.error('TGG_MOTORS_RUNTIME',e.message);});
      const press=btn=>mobile?btn.tap():btn.click();
      const live=()=>window.__TGG_WORLD__?.session?.streetBundleState();
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      await press(page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first());
      console.log('TGG_MOTORS_CONTINUE',mobile?'portrait':'desktop');
      await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session?.streetBundleState));
      await page.locator('#world-loading').waitFor({state:'detached'});
      const staged=await page.evaluate(({x,z,heading})=>{
        const s=window.__TGG_WORLD__.session;
        if(s.sceneName!=='district')s.enterScene('scene-district');
        s.debugSetVan(x,z,heading);
        return s.debugEnterVehicle('driver');
      },location);
      console.log('TGG_MOTORS_STAGED',mobile?'portrait':'desktop',JSON.stringify(staged));
      await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState()?.canDrive);
      assert.equal(await page.evaluate(live).then(s=>s.model),model);
      assert.equal(await page.evaluate(live).then(s=>s.optIn),false);
      const carMenu=page.getByRole('button',{name:'Vehicle controls',exact:true});
      if(mobile)await press(carMenu);
      const act=async(name,key)=>mobile?press(page.getByRole('button',{name,exact:true})):page.keyboard.press(key);
      await act('Hood','u');
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.streetBundleState().panels.hood.open>.9);
      await act('Trunk','i');
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.streetBundleState().panels.trunk.open>.9);
      console.log('TGG_MOTORS_PANELS',mobile?'portrait':'desktop',model);
      if(out)await page.screenshot({path:`${out}/${mobile?'portrait':'desktop'}-panels.png`,animations:'disabled'});
      await act('Hood','u');
      await act('Trunk','i');
      await page.waitForFunction(()=>Object.entries(window.__TGG_WORLD__.session.streetBundleState().panels)
        .filter(([id])=>['hood','trunk'].includes(id)).every(([,p])=>p.open<.03));
      await act('Left signal','[');
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.streetBundleState().indicator.side===-1);
      await act('Hazard lights','\\');
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.streetBundleState().indicator.hazard===true);
      await act('Hazard lights','\\');
      await act('Car radio','r');
      assert.equal(await page.evaluate(live).then(s=>s.radio),true);
      if(mobile)await press(carMenu);
      // Authored, legal setup seam; banking uses the production input/panel.
      const openYard=mobile?page.getByRole('button',{name:/^Press E.*TGG Motors Yard/i}):null;
      if(mobile)await press(openYard);
      else await page.keyboard.press('e');
      const yard=page.getByRole('dialog',{name:/TGG Motors Yard/i});
      await yard.waitFor();
      const repair=yard.getByRole('button',{name:/repair/i}).first();
      const condition=()=>page.evaluate(id=>window.__TGG_WORLD__.save.world.garage.vehicles.find(v=>v.id===id)?.condition,model);
      assert.equal(await condition(),61);
      await press(repair);
      await page.waitForFunction(id=>window.__TGG_WORLD__.save.world.garage.vehicles.some(v=>v.id===id&&v.condition===100),model);
      console.log('TGG_MOTORS_YARD_REPAIR',mobile?'portrait':'desktop',model);
      await page.keyboard.press('Escape');
      if(await yard.isVisible())await press(yard.getByRole('button',{name:/close/i}).first());
      await yard.waitFor({state:'hidden'});
      // Stage the existing highway for a clean straight-line pass with no NPC
      // spawn in the test lane. Use the ordinary Shift/touch BOOST afterward.
      await page.evaluate(()=>{
        const s=window.__TGG_WORLD__.session;
        s.enterScene('scene-corridor');
        s.debugEnterVehicle('driver');
        s.debugDrive({x:9.8,z:198,heading:0,speed:3.6});
      });
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState()?.canDrive);
      const boost=page.getByRole('button',{name:'Hold nitrous boost',exact:true});
      if(mobile){
        const b=await boost.boundingBox();assert.ok(b);
        const cdp=await context.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2,id:1}]});
        try{await page.waitForFunction(()=>window.__TGG_WORLD__.session.streetBundleState().control.charge<2.3);}
        finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
      }else{
        await page.keyboard.down('w');await page.keyboard.down('Shift');
        try{await page.waitForFunction(()=>window.__TGG_WORLD__.session.streetBundleState().control.charge<2.3);}
        finally{await page.keyboard.up('Shift');await page.keyboard.up('w');}
      }
      assert.deepEqual(errors,[]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'ordinary save left alone');
      console.log('TGG_MOTORS_BUNDLE_PASS',mobile?'portrait':'desktop',model);
    }finally{await context.close();}
  }
}finally{await browser.close();}
