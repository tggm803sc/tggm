const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.TGG_PLAYWRIGHT||'playwright');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../evidence'),origin='http://127.0.0.1:8766';
const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;background:#183741;overflow:hidden} #label{position:absolute;left:12px;top:12px;color:#fff;background:#141e24e8;padding:9px 12px;border-radius:8px;font:14px system-ui;z-index:2}canvas{display:block}</style><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script></head><body><div id="label">TGG CHARLESTON HARBOR — REVIEW ONLY<br>Original modular blockout · planned / locked</div><script type="module">
import * as THREE from 'three';
import {buildCharlestonHarborReview} from '/src/world/harbor/charleston-blockout.js';
const {root}=buildCharlestonHarborReview(),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(46,innerWidth/innerHeight,.1,700);
scene.background=new THREE.Color(0xa8c3cf);scene.add(root);scene.add(new THREE.HemisphereLight(0xfff3df,0x68838a,2.1));
const sun=new THREE.DirectionalLight(0xffe1be,2.7);sun.position.set(-65,85,-38);scene.add(sun);
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);renderer.toneMapping=THREE.ACESFilmicToneMapping;document.body.append(renderer.domElement);
camera.position.set(innerWidth<600?130:112,innerWidth<600?151:103,innerWidth<600?155:114);camera.lookAt(0,0,8);renderer.render(scene,camera);
window.harborProof={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,reviewOnly:root.userData.reviewOnly,unlocked:root.userData.unlock,rendered:true};
</script></body></html>`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--mute-audio']});const results=[];
try{
for(const viewport of [{width:1100,height:760},{width:390,height:844}]){
 const c=await browser.newContext({viewport,serviceWorkers:'block'}),bad=[],errors=[];
 await c.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==origin){bad.push(u.href);return r.abort()}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
 const allowed=['/src/world/harbor/charleston-layout.js','/src/world/harbor/charleston-blockout.js','/vendor/three.module.js','/vendor/three.core.js'];
 if(!allowed.includes(u.pathname)){bad.push(u.pathname);return r.abort()}
 const p=u.pathname.startsWith('/vendor/')?path.join(root,'node_modules','three','build',path.basename(u.pathname)):path.join(root,u.pathname.slice(1));
 return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(p)});
 });
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message)); await p.goto(origin+'/');
 await p.waitForFunction(()=>window.harborProof?.rendered,{},{timeout:30000});
 const proof=await p.evaluate(()=>window.harborProof);assert.equal(proof.unlocked,false);assert.ok(proof.calls<=45);assert.ok(proof.triangles>1000&&proof.triangles<16000);assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
 await p.screenshot({path:path.join(out,viewport.width>600?'harbor-desktop.png':'harbor-phone.png')});
 results.push({...viewport,...proof,errors,bad});console.log('PASS',JSON.stringify(results.at(-1)));await c.close();
}
}finally{await browser.close();fs.writeFileSync(path.join(out,'browser-receipt.json'),JSON.stringify({scope:'Rendered original 3D module in isolated browser review; no actual game integration, gameplay, physics, geographic accuracy, physical device or RTX FPS claims.',results},null,2));}
})().catch(e=>{console.error(e);process.exitCode=1});
