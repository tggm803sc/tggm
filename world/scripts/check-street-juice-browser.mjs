/** Exercise the actual street materials in WebGL without a save or game route. */
import assert from 'node:assert/strict';
import {createServer as createHttp} from 'node:http';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createServer as createVite} from 'vite';
const route='/street-juice-proof';
const vite=await createVite({root:fileURLToPath(new URL('../',import.meta.url)),
  appType:'custom',server:{middlewareMode:true,hmr:false}});
const server=createHttp(async(req,res)=>{
  if(req.url!==route)return vite.middlewares(req,res);
  res.setHeader('Content-Type','text/html');
  res.end(await vite.transformIndexHtml(route,`<!doctype html><script type="module">
  import * as T from 'three';
  import {createStreetJuiceEffects} from '/src/world/game/street-juice-effects.js';
  import {vehicleConfig,VEHICLE_TYPES} from '/src/world/game/vehicle-config.js';
  window.measure=()=>{
    const r=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
    const gl=r.getContext();
    r.setSize(448,320);document.body.append(r.domElement);
    const scene=new T.Scene();scene.background=new T.Color('#15191f');
    const camera=new T.PerspectiveCamera(42,1.4,.1,100);
    camera.position.set(-7,5,9);camera.lookAt(.5,0,5);
    const road=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshBasicMaterial({color:'#71747b'}));
    road.rotation.x=-Math.PI/2;scene.add(road);
    const fx=createStreetJuiceEffects(scene),config=vehicleConfig(VEHICLE_TYPES.FAMILY_SEDAN);
    const errors=[];
    function pixels(){
      r.render(scene,camera);
      const v=new Uint8Array(448*320*4);
      gl.readPixels(0,0,448,320,gl.RGBA,gl.UNSIGNED_BYTE,v);errors.push(gl.getError());return v;
    }
    const diff=(a,b,qualify=()=>true)=>{
      let count=0;
      for(let i=0;i<a.length;i+=4){
        if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>5&&qualify(a,i))count++;
      }
      return count;
    };
    const base=pixels();
    const input={enabled:true,active:true,delta:1/30,config,throttle:.9,sampleSurface:()=>0};
    const state={x:.8,z:2,heading:.1,speed:0};
    const update=(extra={})=>fx.update({...input,state,...extra});
    update({burnout:true});
    const burnout=pixels();
    state.speed=10;
    for(let i=0;i<18;i++){state.z+=.33;state.x+=.035;update({drift:.78});}
    for(let i=0;i<90;i++)update({active:false});
    const rubber=pixels();
    update({boost:true});
    const boost=pixels(), boostedBudget=fx.snapshot();
    update();
    const spent=pixels();
    const desktopBudget=fx.snapshot();
    update({mobileLow:true});
    state.x=.8;state.z=2;
    for(let i=0;i<18;i++){state.z+=.33;update({mobileLow:true,drift:true,boost:true});}
    const mobile=pixels(),mobileBudget=fx.snapshot();
    fx.reset();
    const cleared=pixels();
    r.dispose();
    return {webgl2:r.capabilities.isWebGL2,burnout:diff(burnout,base),marks:diff(rubber,base),
      nitrous:diff(boost,spent,(a,i)=>a[i+2]>a[i]+20),boostDiff:diff(boost,spent), boostedBudget, mobile:diff(mobile,base),
      reset:diff(cleared,base),desktopBudget,mobileBudget,errors};
  }
  </script>`));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,
    args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:512,height:384}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port+route);
  await page.waitForFunction(()=>typeof window.measure==='function');
  const result=await page.evaluate(()=>window.measure());
  console.log('STREET_JUICE_WEBGL_PROOF',JSON.stringify(result));
  assert.deepEqual(errors,[]);
  assert.ok(result.webgl2);
  assert.ok(result.burnout>5,'stationary burnout smoke must affect the framebuffer');
  assert.ok(result.marks>150,'rubber persists after 3 seconds without drifting');
  assert.ok(result.nitrous>4,'exhaust must be visibly blue/purple while boosting');
  assert.ok(result.mobile>50,'Mobile Low retains the cheaper effects');
  assert.ok(result.mobileBudget.marks<=32&&result.mobileBudget.smoke<=6&&result.mobileBudget.flames<=2);
  assert.equal(result.reset,0);
  assert.deepEqual(result.errors,[0,0,0,0,0,0,0]);
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
  await vite.close();
}
