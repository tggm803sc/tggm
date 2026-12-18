import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const vite=await createServer({server:{host:'127.0.0.1',port:48925,strictPort:true},plugins:[{
  name:'draft-concert-fixture',
  configureServer(server) {
    server.middlewares.use('/concert-fixture', async(_req,res)=>{
      res.setHeader('content-type','text/html');
      res.end(await server.transformIndexHtml('/concert-fixture',`<!doctype html><body><script type="module">
      import * as T from 'three';
      import { buildInterior } from '/src/world/game/interiors.js';
      import { buildStudio } from '/src/world/game/studio.js';
      import { venueById } from '/src/world/venues.js';
      const settings={mobile:true,dynamicLights:0,id:'mobile-low'};
      const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true});
      renderer.setSize(420,300);
      document.body.append(renderer.domElement);
      const scene=new T.Scene();
      scene.background=new T.Color('#111019');
      scene.add(new T.HemisphereLight('#dddfff','#51404d',2));
      const camera=new T.PerspectiveCamera(58,420/300,.03,75);
      const render=(room,look)=>{
        scene.add(room.root);
        camera.position.set(...look);
        camera.lookAt(0,1.3,-4);
        renderer.render(scene,camera);
        const image=renderer.domElement.toDataURL();
        scene.remove(room.root);
        return image;
      };
      window.checkConcert=()=>{
        const studio=buildStudio({settings});
        const before=studio.roomMixer.snapshot();
        studio.roomMixer.adjust('gainDb',5);
        studio.roomMixer.update(studio.roomMixer.chain(),Uint8Array.from({length:64},(_,i)=>128+60*Math.sin(i)));
        const after=studio.roomMixer.snapshot();
        const club=buildInterior(venueById('uptown-arena'),{settings});
        const strip=club.root.getObjectByName('uptown-arena-call-and-response');
        const idle=strip.visible;
        club.uptown.setPerformance('playing',77,{ singalong:true,reducedMotion:true });
        const festival=buildInterior(venueById('meridian-festival'),{settings});
        const wash=festival.root.children.filter(n=>n.name==='meridian-festival-steady-wash').length;
        const arenaFrame=render(club,[0,2.4,5]);
        const chorus=strip.visible;
        club.update(1.50,{hour:21});
        return {before,after,idle,chorus,expired:!strip.visible,lift:club.root.getObjectByName('uptown-arena-crowd').position.y,wash,
          studio:render(studio,[4,2.5,-1]),club:arenaFrame,festival:render(festival,[0,2.6,6])};
      };
      </script></body>`));
    });
  },
}]});
await vite.listen();
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:48925/concert-fixture');
  await page.waitForFunction(()=> typeof window.checkConcert==='function');
  const result=await page.evaluate(()=>window.checkConcert());
  assert.equal(result.idle,false); assert.equal(result.expired,true); assert.equal(result.chorus,true); assert.equal(result.lift,0);
  assert.equal(result.wash,2); assert.equal(result.after.gainDb,5);
  assert.notEqual(result.after.travel[0],result.before.travel[0]); assert(result.after.livePeak>.4);
  for(const key of ['studio','club','festival']) assert(result[key].length>12000,key+' rendered');
  console.log(JSON.stringify({studioFrame:true,actualUptownArenaFrame:true,festivalFrame:true,steadyChorus:true,fixtureWaveformPeak:result.after.livePeak}));
} finally { await browser.close(); await vite.close(); }
