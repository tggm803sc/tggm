import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';

const url=new URL(process.argv[2]||'http://127.0.0.1:4173/world.html');
assert(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname));
const out=resolve(process.argv[3]||'artifacts/chester-floor-depth');
const regular='untouched-regular-career-floor-depth';
const qaKey='tgg-world:qa:family-house:saves:v1';
const career=createCareerSave({profile:{id:'chester-floor-depth',name:'Jordan QA',cash:1200,careerId:'producer'}});
assert(career.ok);
const save={...career.save,world:{...career.save.world,hour:10.25,timeOfDay:'day'}};
const memory=new Map();
assert(writeSave(withWorldPosition(save,{
  version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:0,y:.03,z:5.85,heading:0},vehicle:null,seatId:null,
}),{getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)}).ok);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
});
const page=await browser.newPage({viewport:{width:800,height:500},reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:regular},
  ]}]},
});
const errors=[],samples=[];
page.on('pageerror',e=>errors.push(String(e)));
page.on('crash',()=>errors.push('Chromium page crashed'));
page.on('console',m=>{
  if(m.type()==='error'||/THREE.WebGLProgram|shader error|VALIDATE_STATUS|WebGL.*context lost/i.test(m.text()))errors.push(m.text());
});
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click({timeout:60000});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose?.().scene==='scene-family-home',null,{timeout:65000});
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible()) await skip.click();
  await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
  for(const [name,x,y,z,tx,tz] of [
    ['living-oak',.55,1.05,4.9,-1.3,5.5],
    ['living-rug',-3.1,.83,5.1,-5.0,5.22],
    ['kitchen-tile',3.8,1.04,6.05,5.2,6.42],
    ['kitchen-rug',5.6,.90,4.4,6.27,3.42],
  ]){
    const frames=await page.evaluate(async ([x,y,z,tx,tz])=>{
      const s=window.__TGG_WORLD__.session;
      const frames=[];
      for(const shift of [-.18,-.09,0,.09,.18]){
        // Vary the real WebGL camera angle, including grazing views. Aim at a
        // known floor patch so the central crop excludes walls and furniture.
        s.debugObserve({x,y:y+shift*.6,z:z+shift,tx,ty:.04,tz});
        await new Promise(done=>requestAnimationFrame(done));
        const png=s.captureFrame();
        if(!png?.startsWith('data:image/png;base64,')) throw new Error('Missing game renderer frame');
        const img=new Image();img.src=png;await img.decode();
        const size=28;
        const canvas=document.createElement('canvas'); canvas.width=canvas.height=size;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(img,img.width/2-size/2,img.height/2-size/2,size,size,0,0,size,size);
        const data=ctx.getImageData(0,0,size,size).data;
        let green=0,lit=0;
        for(let n=0;n<data.length;n+=4){
          const [r,g,b]=[data[n],data[n+1],data[n+2]];
          if(g>r+7&&g>b+10) green++;
          if(Math.max(r,g,b)>22) lit++;
        }
        frames.push({green,lit,png:shift===0?png:null});
      }
      return frames;
    },[x,y,z,tx,tz]);
    const shot=frames.find(frame=>frame.png).png;
    await writeFile(resolve(out,name+'.png'),Buffer.from(shot.split(',')[1],'base64'));
    const stats=frames.map(({green,lit})=>({green,lit}));
    samples.push({name,stats});
    assert(stats.every(({green,lit})=>green===0&&lit>=650),`Missing surface or unexpected green pixels at ${name}: ${JSON.stringify(stats)}`);
  }
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),regular);
  assert.deepEqual(errors,[]);
  console.log('PASS: 20 rendered Chester floor samples, no green ground pixels or WebGL errors');
}finally{
  await writeFile(resolve(out,'floor-depth.json'),JSON.stringify({samples,errors},null,2));
  await browser.close();
}
