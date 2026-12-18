/** Real WebGL2 SSR shader test in an isolated scene; this does not turn
 * production SSR on for software/weak renderers. */
import assert from 'node:assert/strict';
import { createServer as http } from 'node:http';
import { chromium } from 'playwright';
import { createServer as viteServer } from 'vite';
import { fileURLToPath } from 'node:url';

const name = '/ssr-nextgen-fixture';
const host = '127.0.0.1';
const vite = await viteServer({ root:fileURLToPath(new URL('../',import.meta.url)),
  appType:'custom', server:{ host, middlewareMode:true, hmr:false } });
const server = http(async (req,res)=>{
  if(req.url!==name) return vite.middlewares(req,res);
  res.end(await vite.transformIndexHtml(name,`<!doctype html><html><title>SSR fixture</title><script type="module">
    import * as T from 'three';
    import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
    import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
    import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
    import { NextgenReflectionsPass } from '/src/world/game/nextgen-reflections.js';
    window.checkSsr = () => {
      const w=448,h=320;
      const r=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
      r.setSize(w,h,false);
      document.body.append(r.domElement);
      r.outputColorSpace=T.SRGBColorSpace;
      r.toneMapping=T.ACESFilmicToneMapping;
      const s=new T.Scene();
      s.background=new T.Color('#101823');
      const c=new T.PerspectiveCamera(49,w/h,.1,45);
      c.position.set(0,2.1,5.1);c.lookAt(0,.45,0);
      const road=new T.Mesh(new T.PlaneGeometry(15,22),new T.MeshStandardMaterial({color:'#293140',roughness:.24,metalness:.29}));
      road.rotation.x=-Math.PI/2;
      s.add(road);
      s.add(new T.AmbientLight('#ffffff',2.3));
      const source=new T.Mesh(new T.BoxGeometry(2.4,1.58,.38),new T.MeshBasicMaterial({color:new T.Color().setRGB(.48,4.8,3.45)}));
      source.position.set(.1,1.09,.1);s.add(source);
      const stand=new T.Mesh(new T.BoxGeometry(.13,.42,.13),new T.MeshStandardMaterial({color:'#414c5c'}));
      stand.position.set(.1,.21,.1);s.add(stand);
      const comp=new EffectComposer(r);
      comp.addPass(new RenderPass(s,c));
      const ssr=new NextgenReflectionsPass(r,s,c);
      comp.addPass(ssr);
      comp.addPass(new OutputPass());
      const gl=r.getContext();
      function frame() {
        comp.render();
        const values=new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,values);
        return {values,error:gl.getError()};
      }
      const without=frame();
      ssr.configure([road],{enabled:true,opacity:.34});
      const withSsr=frame();
      const reflectedFrames=ssr.frames;
      const size=[...ssr.size];
      ssr.configure([],{enabled:false,opacity:0});
      const restored=frame();
      let changed=0, largest=0, restoredChanged=0;
      for(let i=0;i<w*h;i++) {
        const at=i*4;
        const diff=Math.abs(without.values[at]-withSsr.values[at])+Math.abs(without.values[at+1]-withSsr.values[at+1])+Math.abs(without.values[at+2]-withSsr.values[at+2]);
        if (diff>4) changed++;
        largest=Math.max(largest,diff);
        if(without.values[at]!==restored.values[at]||without.values[at+1]!==restored.values[at+1]||without.values[at+2]!==restored.values[at+2]) restoredChanged++;
      }
      for(const pass of comp.passes) pass.dispose?.();
      comp.dispose();
      s.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
      r.dispose();
      return { changed,largest,restoredChanged,reflectedFrames,size,errors:[without.error,withSsr.error,restored.error],webgl2:r.capabilities.isWebGL2,disposed:ssr.target===null };
    };
  </script></html>`));
});
await new Promise((done,reject)=>{ server.on('error',reject); server.listen(0,host,done); });
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:480,height:360}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(['warning','error'].includes(e.type())&&/THREE|GL_INVALID|shader|framebuffer/i.test(e.text())) errors.push(e.text());});
  await page.goto(`http://${host}:${server.address().port}${name}`);
  await page.waitForFunction(()=>typeof window.checkSsr==='function');
  const proof=await page.evaluate(()=>window.checkSsr());
  console.log('NEXTGEN_SSR_PROOF',JSON.stringify(proof));
  assert.equal(proof.webgl2,true);
  assert.equal(proof.reflectedFrames,1);
  assert.ok(proof.changed>50 && proof.largest>12,'real reflected pixels must differ from the unchanged frame');
  assert.equal(proof.restoredChanged,0);
  assert.deepEqual(proof.errors,[0,0,0]);
  assert.equal(proof.disposed,true);
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  await vite.close();
}
