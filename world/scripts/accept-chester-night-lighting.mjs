/** Run against a VITE_TGG_FAMILY_HOUSE_QA=1 build on loopback. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {planChesterDowntownFinish} from '../src/world/game/chester-downtown-finish.js';

const [address,out]=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
url.searchParams.set('qa','family-house');
await mkdir(out,{recursive:true});
const regular='ordinary-career-isolation-sentinel';
const {save}=createCareerSave({profile:{id:'chester-night-qa',name:'Jordan QA',cash:500,careerId:'producer'}});
const base={...save,settings:{...save.settings,displayProfile:'mobile',reducedMotion:true,sound:false},world:{
  ...save.world,hour:6.5,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false},
}};
const fixture=new Map();
assert.ok(writeSave(withWorldPosition(base,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{x:37.8,z:18.43,heading:0,y:.06},vehicle:null,seatId:null},
),{getItem:key=>fixture.get(key),setItem:(key,value)=>fixture.set(key,value)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try {
  const context=await browser.newContext({viewport:{width:840,height:520},deviceScaleFactor:.75,reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:fixture.get(SAVE_KEY)},{name:SAVE_KEY,value:regular},
    ]}]}});
  await context.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{if(msg.type()==='error'&&/shader|WebGL|VALIDATE_STATUS/i.test(msg.text()))errors.push(msg.text());});
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const resume=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
  await resume.click({timeout:90000});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='neighborhood',null,{timeout:90000,polling:130});
  await page.locator('.w-loadscreen').waitFor({state:'hidden',timeout:60000}).catch(()=>{});
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.skipCinematic?.();s.applyProfile('mobile-low');});
  const saluda=planChesterDowntownFinish().find(site=>site.key==='main-saluda').sign;
  const locations=[
    ['saluda', saluda.x,saluda.z,-3.2,5.7,6.2],
    ['second-spin', 33.5,18.2,-4.9,4.2,-7.4],
    ['courthouse', -200.0,-172.3,7.5,5.3,8.2],
    ['chester-park', 54,21.0,-5.5,4.6,7.6],
  ];
  const report=[];
  for(const [site,x,z,dx,y,dz] of locations)for(const [phase,hour] of [['dawn',6.5],['night',22],['noon',12]]){
    const data=await page.evaluate(({site,x,z,dx,y,dz,hour})=>{
      const s=window.__TGG_WORLD__.session;
      s.debugSetHour(hour);
      s.debugTeleport(x+dx*.45,z+dz*.45);
      s.debugObserve({x:x+dx,y,z:z+dz,tx:x,ty:.25,tz:z});
      const root='chester-warm-street-lighting', layer='chester-light-pool-'+site;
      const read=(encode)=>s.captureFrame(source=>{
        const tile=document.createElement('canvas');
        tile.width=140;tile.height=86;
        const ctx=tile.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(source,0,0,tile.width,tile.height);
        return {rgba:ctx.getImageData(0,0,tile.width,tile.height).data,
          frame:encode?source.toDataURL('image/png'):null};
      });
      const on=read(true);
      const found=s.debugHide({name:root});
      const off=read(false);
      s.debugHide({name:root,visible:true});
      if(!on||!off)return null;
      let warm=0,max=0,pixels=0;
      for(let i=0;i<on.rgba.length;i+=4){
        const r=on.rgba[i]-off.rgba[i], b=on.rgba[i+2]-off.rgba[i+2];
        if(r>=6&&r-b>=4)warm++;
        max=Math.max(max,r);
        if(Math.abs(r)+Math.abs(b)>2)pixels++;
      }
      return {found,layer,profile:s.graphics().profile,warm,max,pixels,frame:on.frame};
    },{site,x,z,dx,y,dz,hour});
    assert.ok(data?.frame?.startsWith('data:image/png;base64,'));
    assert.equal(data.profile,'mobile-low');
    assert.equal(data.found,1);
    const png=Buffer.from(data.frame.split(',')[1],'base64');
    delete data.frame;
    console.log(site,phase,JSON.stringify(data));
    await writeFile(out+'/'+site+'-'+phase+'.png',png);
    if(phase==='noon')assert.ok(data.warm<=2,site+' pools must turn off at noon');
    else assert.ok(data.warm>=5,site+' must show actual warm output from lighting at '+phase);
    report.push({site,phase,...data});
  }
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),regular);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/receipt.json',JSON.stringify({profile:'mobile-low',ordinarySaveUntouched:true,errors,report},null,2));
  console.log('Verified real Chester dawn and night pools, noon fade-out, and isolated save.');
} finally {await browser.close();}
