/** VITE_TGG_FAMILY_HOUSE_QA=1. Stage disposable approaches only; ACT, glass-free
 * race countdown, steering, throttle, route progression, and valet are live. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { recordStarterGarageDeparture } from '../src/world/entry.js';
import { CHESTER_ROAD_RACES, raceStarts } from '../src/world/game/chester-road-races.js';
import { VALET_SITES } from '../src/world/garage-valet.js';
import { valetStation } from '../src/world/game/valet-bay.js';

const [url,output='',only='desktop',length='first-gate']=process.argv.slice(2);
const full=length==='full';
const entry=new URL(url);
assert.ok(entry.protocol==='http:' && ['127.0.0.1','localhost'].includes(entry.hostname));
if(output)await mkdir(output,{recursive:true});
const QA_KEY='tgg-world:qa:family-house:saves:v1', SEDAN='family-sedan';
const profile={id:'chester-road-proof',name:'Jordan',careerId:'producer',cash:2600};
const storage=new Map();
const [home,,,yard]=VALET_SITES;
const footAt=(site,hasCar)=>({version:1,sceneId:site.sceneId,mode:'foot',seatId:null,
  player:{...valetStation(site),heading:Math.PI,y:site.id==='motors-yard'?.25:.065},
  vehicle:hasCar?{...site.bay,id:SEDAN}:null});
const carAt=start=>({version:1,sceneId:'scene-neighborhood',mode:'vehicle',seatId:'driver',
  player:{x:start.x,z:start.z,heading:start.heading,y:0},
  vehicle:{x:start.x,z:start.z,heading:start.heading,id:SEDAN}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.TGG_CHROME,
  args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  for(const mode of only==='both'?['desktop','portrait']:[only]){
    assert.ok(['desktop','portrait'].includes(mode));
    const portrait=mode==='portrait';
    const save=recordStarterGarageDeparture(createCareerSave({profile,now:100}).save,110).save;
    save.settings={...save.settings,displayProfile:'mobile-low',touchControls:portrait,sound:false};
    save.world.position=footAt(home,true);
    assert.equal(writeSave(save,{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)}).ok,true);
    const context=await browser.newContext({viewport:portrait?{width:390,height:844}:{width:1280,height:720},
      isMobile:portrait,hasTouch:portrait,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block',
      storageState:{cookies:[],origins:[{origin:entry.origin,localStorage:[
        {name:QA_KEY,value:storage.get(SAVE_KEY)},{name:SAVE_KEY,value:'ordinary-career-untouched'},
      ]}]}});
    try{
      await context.addInitScript(()=>{
        const control={enabled:false,x:0,rt:0,lt:0};
        Object.defineProperty(window,'__CHESTER_TEST_PAD',{value:control});
        Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
          if(!control.enabled)return[];
          return [{id:'Playwright simulated Xbox gamepad',index:0,mapping:'standard',connected:true,
            axes:[control.x,0,0,0],buttons:Array.from({length:17},(_,i)=>{
              const v=i===7?control.rt:i===6?control.lt:0;
              return {pressed:v>.5,touched:v>0,value:v};
            }),timestamp:performance.now()}];
        }});
      });
      const page=await context.newPage(),errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text());});
      page.setDefaultTimeout(60000);
      const saveKeys=()=>page.evaluate(key=>({ordinary:localStorage.getItem('tgg-world:saves:v1'),
        proof:JSON.parse(localStorage.getItem(key))}),QA_KEY);
      const currentCar=()=>page.evaluate(()=>window.__TGG_WORLD__.session.worldPosition().vehicle);
      const press=button=>portrait?button.tap():button.click();
      const act=async()=>{
        if(portrait)await page.getByRole('button',{name:'ACT',exact:true}).tap();
        else {await page.keyboard.down('e');await page.waitForTimeout(110);await page.keyboard.up('e');}
      };
      const prompt=text=>page.locator('.w-prompt-label').filter({hasText:text});
      const capture=label=>output?page.screenshot({path:`${output}/${mode}-${label}.png`,animations:'disabled'}):null;
      async function continueGame(){
        await press(page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first());
        await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.worldPosition?.());
        await page.locator('#world-loading').waitFor({state:'detached'});
      }
      async function stage(pos){
        const moved=await page.evaluate(position=>window.__TGG_WORLD__.session.restoreWorldPosition(position),pos);
        assert.equal(moved.restored,true,JSON.stringify(moved));
        await page.locator('#world-loading').waitFor({state:'detached'});
      }
      await page.goto(entry.href,{waitUntil:'domcontentloaded'});
      await continueGame();
      await prompt('Valet park').waitFor();
      await act();
      await page.waitForFunction(()=>!window.__TGG_WORLD__.session.worldPosition().vehicle);
      assert.equal((await saveKeys()).proof.slots[0].world.garage.valet.stored[SEDAN],home.id);
      await page.reload({waitUntil:'domcontentloaded'});
      await continueGame();
      assert.equal(await currentCar(),null);
      await prompt('Valet collect').waitFor();
      await stage(footAt(yard,false));
      await prompt('Valet collect').filter({hasText:'TGG Motors Yard'}).waitFor();
      await act();
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.worldPosition().vehicle?.id==='family-sedan');
      assert.equal((await saveKeys()).proof.slots[0].world.garage.valet.lastReceipt.siteId,yard.id);
      await capture('motors-yard-valet');
      console.log('CHESTER_VALET_E2E',mode,'Chester park, Reload → Continue, Motors Yard collect');

      for(const [i,start] of raceStarts().entries()){
        const route=CHESTER_ROAD_RACES[i];
        await stage(carAt(start));
        await prompt(`Start ${start.label}`).waitFor();
        await act();
        await page.waitForFunction(id=>window.__TGG_WORLD__?.session.debugState.chesterRace?.id===id,start.id);
        await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugState.chesterRace?.status==='live');
        const display=page.locator('.w-chester-race-status');
        await display.waitFor();
        // Drive the first marked checkpoint with analog input through the
        // standard Gamepad API. Reads never alter position, clock, or score.
        const first=route.checkpoints[0];
        const between=i===0?[route.path[1]]:[];
        const result=await page.evaluate(async ({targets,full,sprint})=>{
          const pad=window.__CHESTER_TEST_PAD;
          pad.enabled=true;
          let next=0,peak=0,maxGate=0;
          let observed=0;
          const started=performance.now();
          const game=window.__TGG_WORLD__.session;
          const from=game.debugState.van;
          const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
          const direction=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
          const diff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
          try{
            while(performance.now()-started<(full?165000:40000)){
              const {van,chesterRace,sceneId}=game.debugState;
              peak=Math.max(peak,Math.abs(van.speed));
              maxGate=Math.max(maxGate,chesterRace?.next??0);
              const finished=full ? ['won','lost'].includes(chesterRace?.status)&&!chesterRace.reason :
                chesterRace?.next>0;
              if(finished) return {ok:true,peak,from,van,chesterRace,observed,maxGate,sceneId};
              if(chesterRace?.status!=='live')return {ok:false,peak,from,van,chesterRace,observed,maxGate,sceneId};
              let target=targets[next],dst=gap(van,target);
              const prior=targets[next-1]||from;
              const turn=next+1<targets.length?Math.abs(diff(direction(prior,target),direction(target,targets[next+1]))):0;
              const near=full ? (sprint?5:turn>.6?4.5:4) : 5;
              if(dst<near&&next<targets.length-1&&full){next++;target=targets[next];dst=gap(van,target);}
              else if(dst<near&&next<targets.length-1)next++;
              const yaw=diff(direction(van,target),van.heading);
              pad.x=Math.max(-1,Math.min(1,-yaw*2.4));
              const limit=full ? (Math.abs(yaw)>.42?(sprint?9:6.8):turn>.5&&dst<17?9:sprint?27:15)
                : Math.abs(yaw)>.42?6.8:11.5;
              pad.rt=van.speed<limit?.84:0;
              pad.lt=van.speed>limit+1.7?.58:0;
              observed++;
              await new Promise(r=>setTimeout(r,35));
            }
            return {ok:false,from,peak,observed,maxGate,state:game.debugState.chesterRace,van:game.debugState.van};
          } finally {pad.enabled=false;pad.x=pad.rt=pad.lt=0;}
        },{targets:full?route.path.slice(1):[...between,first],full,sprint:i===1});
        assert.equal(result.ok,true,JSON.stringify(result));
        assert.equal(result.sceneId,'scene-neighborhood');
        assert.ok(result.peak>=3);
        if(full){
          assert.equal(result.maxGate,route.checkpoints.length-1);
          assert.ok(result.chesterRace.elapsed>5);
        }else assert.ok(Math.hypot(result.van.x-result.from.x,result.van.z-result.from.z)>2);
        await capture(route.id);
        console.log('CHESTER_RACE_E2E',mode,route.id,full?'actual route finish':'actual start and first checkpoint',
          JSON.stringify({maxMps:result.peak,gate:result.maxGate,status:result.chesterRace.status,
            seconds:result.chesterRace.elapsed}));
      }
      assert.equal((await saveKeys()).ordinary,'ordinary-career-untouched');
      assert.deepEqual(errors,[]);
    }finally{await context.close();}
  }
}finally{await browser.close();}
