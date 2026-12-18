import assert from 'node:assert/strict';
import { createServer as createHttp } from 'node:http';
import { chromium } from 'playwright';
import { createServer as createVite } from 'vite';
import { fileURLToPath } from 'node:url';
const name='/street-drive-closed-fixture';
const vite=await createVite({root:fileURLToPath(new URL('../',import.meta.url)),appType:'custom',server:{middlewareMode:true,hmr:false}});
const app=createHttp(async (req,res)=>{
 if(req.url!==name) return vite.middlewares(req,res);
 res.end(await vite.transformIndexHtml(name,`<!doctype html><script type="module">
 import * as T from 'three';
 import { createStreetDriveEffects } from '/src/world/game/street-drive-effects.js';
 import { vehicleConfig, VEHICLE_TYPES } from '/src/world/game/vehicle-config.js';
 window.measure=()=>{
  const r=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
  const gl=r.getContext();
  r.setSize(448,320); document.body.append(r.domElement);
  const scene=new T.Scene();scene.background=new T.Color('#15191f');
  const camera=new T.PerspectiveCamera(42,448/320,.1,100);
  camera.position.set(-7,5,9);camera.lookAt(.5,0,5);
  const road=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshBasicMaterial({color:'#71747b'}));road.rotation.x=-Math.PI/2;scene.add(road);
  const fx=createStreetDriveEffects(scene),config=vehicleConfig(VEHICLE_TYPES.FAMILY_SEDAN);
  function pixels(){
   r.render(scene,camera);
   const v=new Uint8Array(448*320*4);gl.readPixels(0,0,448,320,gl.RGBA,gl.UNSIGNED_BYTE,v);
   const error=gl.getError();
   return {v,error};
  }
  function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>5)n++;return n;}
  const base=pixels();
  const input={config,enabled:true,active:true,delta:1/30,drift:.78,throttle:.9,sampleSurface:()=>0};
  const state={x:.8,z:2,heading:.1,speed:config.tuning.maxSpeed*.195};
  const advance=(opt={})=>fx.update({...input,...opt,state});
  advance();
  for(let i=0;i<18;i++) {state.z+=.35; state.x+=.035; advance();}
  const coat=pixels();
  const marks=scene.getObjectByName('street-drive-tire-marks'),smoke=scene.getObjectByName('street-drive-tire-smoke');
  smoke.visible=false;
  const markOnly=pixels();
  smoke.visible=true;
  state.speed=config.tuning.maxSpeed*.24;
  const shift=advance();
  const flare=scene.getObjectByName('street-drive-exhaust-pop');
  const pop=pixels();
  flare.visible=false;
  const noPop=pixels();
  fx.dispose();
  advance({mobileLow:true});
  for(let i=0;i<24;i++){state.z+=.35;advance({mobileLow:true});}
  const mobile=pixels();
  fx.dispose();r.dispose();
  return {webgl2:r.capabilities.isWebGL2,marks:diff(base.v,markOnly.v),smoke:diff(coat.v,markOnly.v),exhaust:diff(pop.v,noPop.v), shifted:shift.shifted,
   mobileDiff:diff(base.v,mobile.v),errors:[base.error,coat.error,markOnly.error,pop.error,noPop.error,mobile.error]};
 };
 </script>`));
});
await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:512,height:384}});
 const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto('http://127.0.0.1:'+app.address().port+name);
 const result=await page.evaluate(()=>window.measure());
 console.log('STREET_DRIVE_WEBGL_PROOF',JSON.stringify({result,errors}));
 assert.deepEqual(errors,[]);
 assert.ok(result.webgl2);
 assert.ok(result.shifted);
 assert.ok(result.marks>120,`marks ${result.marks}`);
 assert.ok(result.smoke>25,`smoke ${result.smoke}`);
 assert.ok(result.exhaust>3,`exhaust ${result.exhaust}`);
 assert.equal(result.mobileDiff,0);
 assert.deepEqual(result.errors,[0,0,0,0,0,0]);
} finally {await browser?.close();await new Promise(resolve=>app.close(resolve));await vite.close();}
