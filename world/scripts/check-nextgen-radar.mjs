/** Chromium proof through the real game UI, with one disposable QA save. */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave, writeSave, SAVE_KEY} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';

const [entry,output,only]=process.argv.slice(2);
const url=new URL(entry);
assert.ok(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname));
if(output) await mkdir(output,{recursive:true});
const browser=await chromium.launch({
  executablePath:process.env.TGG_CHROME || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try{
  for(const mobile of only==='portrait'?[true]:only==='desktop'?[false]:[false,true]){
    const viewport=mobile?{width:390,height:844}:{width:960,height:650};
    const context=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,serviceWorkers:'block',reducedMotion:'reduce'});
    try{
      const save=createCareerSave({profile:{name:'Radar QA',id:'radar-qa',careerId:'music-producer',cash:4300}}).save;
      save.settings={...save.settings,profile:'mobile-low',displayProfile:mobile?'mobile':'desktop',touchControls:mobile,sound:false};
      const rows=new Map();
      const state=withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',
        player:{x:-1,z:4.55,y:0,heading:Math.PI},vehicle:null,seatId:null});
      assert.equal(writeSave(state,{getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,value)}).ok,true);
      await context.addInitScript(({data})=>{
        localStorage.setItem('tgg-world:saves:v1','untouched regular slot');
        if(!localStorage.getItem('tgg-world:qa:family-house:saves:v1'))localStorage.setItem('tgg-world:qa:family-house:saves:v1',data);
      },{data:rows.get(SAVE_KEY)});
      const page=await context.newPage();
      page.setDefaultTimeout(60000);
      const errors=[];
      page.on('pageerror',e=>{errors.push(e.message);console.error('RADAR PAGE ERROR',e.message);});
      const press=btn=>mobile?btn.tap():btn.click();
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      await press(page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first());
      console.log('NEXTGEN_RADAR_CONTINUE',mobile?'portrait':'desktop');
      const radar=page.locator('canvas.w-minimap[aria-label="District map"]');
      try{await radar.waitFor();}
      catch(error){console.error('RADAR DOM',await page.locator('#world-root').innerText().catch(()=>''),errors);throw error;}
      console.log('NEXTGEN_RADAR_MOUNTED',mobile?'portrait':'desktop');
      await page.locator('#world-loading').waitFor({state:'detached'});
      const foot=await radar.boundingBox();
      assert.ok(foot.width<=Math.min(230,viewport.width*.43),JSON.stringify(foot));
      assert.ok(await page.getByRole('button',{name:'Decorate House: Build / Buy',exact:true}).isVisible());
      assert.ok(await page.locator('.w-stats').innerText().then(s=>s.includes('$4,300')));
      const instruments=page.getByRole('group',{name:'Driving instruments',exact:true});
      assert.equal(await instruments.isVisible(),false);
      if(output)await page.screenshot({path:`${output}/${mobile?'portrait':'desktop'}-foot.png`,animations:'disabled'});
      // Stage the authored test at a legal I-77 point, then use normal inputs.
      await page.evaluate(()=>{
        const s=window.__TGG_WORLD__.session;
        s.enterScene('scene-corridor');
        s.debugEnterVehicle('driver');
        s.debugDrive({x:9.8,z:192,heading:0,speed:0});
      });
      await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState().canDrive);
      await instruments.waitFor();
      if(mobile){
        const gas=await page.getByRole('button',{name:'Hold to accelerate'}).boundingBox();
        assert.ok(gas);
        const rect=await instruments.boundingBox();
        assert.ok(rect.y+rect.height<=gas.y || rect.x+rect.width<=gas.x || rect.x>=gas.x+gas.width,JSON.stringify({rect,gas}));
        const client=await context.newCDPSession(page);
        await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:gas.x+gas.width/2,y:gas.y+gas.height/2,id:1}]});
        try{await page.waitForFunction(()=>Number(document.querySelector('.w-drive-speed')?.textContent)>3);}
        finally{await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
      }else{
        await page.keyboard.down('w');
        try{await page.waitForFunction(()=>Number(document.querySelector('.w-drive-speed')?.textContent)>3);}
        finally{await page.keyboard.up('w');}
      }
      assert.equal(await instruments.locator('.w-drive-nitrous').isVisible(),false,'no made-up nitrous in the stock build');
      assert.deepEqual(errors,[]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'untouched regular slot');
      console.log('NEXTGEN_RADAR_PASS',mobile?'portrait':'desktop',await instruments.innerText());
      if(output)await page.screenshot({path:`${output}/${mobile?'portrait':'desktop'}-drive.png`,animations:'disabled'});
    }finally{await context.close();}
  }
}finally{await browser.close();}
