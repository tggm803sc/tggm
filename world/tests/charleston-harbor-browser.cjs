const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.TGG_PLAYWRIGHT||'playwright');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../evidence/calm-water-pass'),origin='http://127.0.0.1:8766';
const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;background:#183741;overflow:hidden} #label{position:absolute;left:12px;top:12px;color:#fff;background:#141e24e8;padding:9px 12px;border-radius:8px;font:14px system-ui;z-index:2}canvas{display:block}</style><script type="importmap">{"imports":{"three":"/vendor/three.module.js","three/examples/jsm/":"/vendor/examples/jsm/"}}</script></head><body><div id="label">TGG CHARLESTON HARBOR — REVIEW ONLY<br>Harbor material refinement · planned / locked</div><script type="module">
import * as THREE from 'three';
import {buildCharlestonHarborReview} from '/src/world/harbor/charleston-blockout.js';
const opts=new URLSearchParams(location.search),detail=opts.get('detail')!=='0',close=opts.get('close')==='1',waterfront=opts.get('waterfront')==='1',waterDetail=opts.get('water')!=='0'&&detail,landscapeDetail=opts.get('landscape')!=='0',treeClose=opts.get('tree')==='1',photo=opts.get('photo')==='1';
document.getElementById('label').append(photo?' · CC0 leaf cards':detail?' · CC0 road/building surfaces':' · plain baseline');
let photoAssets=null;
if(photo){
 const loader=new THREE.TextureLoader(new THREE.LoadingManager());
 const get=async(name,srgb)=>{const tex=await loader.loadAsync('/review-assets/'+name);tex.name=name;if(srgb)tex.colorSpace=THREE.SRGBColorSpace;return tex};
 const [leafColor,leafAlpha,grassColor]=await Promise.all([get('harbor-leaf-color.jpg',true),get('harbor-leaf-alpha.png',false),get('harbor-grass-color.jpg',true)]);
 grassColor.wrapS=grassColor.wrapT=THREE.RepeatWrapping;
 photoAssets={leafColor,leafAlpha,grassColor};
}
const loaded=new Promise((resolve,reject)=>{
 if(!detail){resolve();return}
 THREE.DefaultLoadingManager.onLoad=resolve;
 THREE.DefaultLoadingManager.onError=u=>reject(new Error('Texture failed: '+u));
});
const {root}=buildCharlestonHarborReview({surfaceDetail:detail,waterDetail,landscapeDetail,photoAssets}),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(46,innerWidth/innerHeight,.1,700);
scene.background=new THREE.Color(0xa8c3cf);scene.add(root);scene.add(new THREE.HemisphereLight(0xfff3df,0x68838a,2.1));
const sun=new THREE.DirectionalLight(0xffe1be,2.7);sun.position.set(-65,85,-38);scene.add(sun);
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);renderer.toneMapping=THREE.ACESFilmicToneMapping;document.body.append(renderer.domElement);
await loaded;
const maps=new Set();
root.traverse(m=>{if(m.isMesh)for(const k of ['map','normalMap','roughnessMap','alphaMap'])if(m.material[k])maps.add(m.material[k])});
const textures=[...maps].map(t=>({file:t.name,width:t.image?.naturalWidth||t.image?.width||0,height:t.image?.naturalHeight||t.image?.height||0}));
if(treeClose){camera.position.set(-62,2.6,6.5);camera.lookAt(-55,2.6,1.4);}
else if(waterfront){camera.position.set(18,2.7,8);camera.lookAt(30,1.1,38);}
else if(close){camera.position.set(-22,3.6,12);camera.lookAt(-43,2.2,-1);}
else{camera.position.set(innerWidth<600?130:112,innerWidth<600?151:103,innerWidth<600?155:114);camera.lookAt(0,0,8);}
renderer.render(scene,camera);
window.harborProof={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,reviewOnly:root.userData.reviewOnly,unlocked:root.userData.unlock,detail,close,waterfront,waterDetail,landscapeDetail,treeClose,photo:root.userData.photoLandscape,textures,rendered:true};
</script></body></html>`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--mute-audio']});const results=[];
try{
fs.mkdirSync(out,{recursive:true});
const textureDir=process.env.TGG_TEXTURE_ROOT||path.join(root,'public/assets/2026/web');
const photoRoot=process.env.TGG_PHOTO_ROOT;
const photoHashes={'harbor-leaf-color.jpg':'c2f8db81bd4b85a80adc1f8be7e9b5df2f9a002cd61c2ff7e225b12479cc1251','harbor-leaf-alpha.png':'59a0d9594aaa93ce6f5496399104ca50796fe4016eb1b3d04a0cc2477897f32a','harbor-grass-color.jpg':'a48110463d07db59994380082e6562172d2a46a4bd568dd7493addd91806208e'};
if(photoRoot)for(const [f,sha] of Object.entries(photoHashes))assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(photoRoot,f))).digest('hex'),sha);
const approvedTextures=new Set(['asphalt_02','concrete_floor_02','red_brick_03','wood_planks'].flatMap(k=>['diff','nor','rough'].map(s=>k+'_'+s+'_1k.jpg')));
for(const spec of [{width:1100,height:760,detail:true,close:false,name:'harbor-desktop'},{width:390,height:844,detail:true,close:false,name:'harbor-phone'},{width:1100,height:760,detail:false,close:true,name:'harbor-close-plain'},{width:1100,height:760,detail:true,close:true,name:'harbor-close-detail'},{width:1100,height:760,detail:true,close:false,waterfront:true,name:'harbor-promenade'},{width:1100,height:760,detail:true,close:false,waterfront:true,waterDetail:false,name:'harbor-promenade-plain-water'},{width:1100,height:760,detail:true,close:false,treeClose:true,landscapeDetail:false,name:'harbor-tree-plain'},{width:1100,height:760,detail:true,close:false,treeClose:true,landscapeDetail:true,name:'harbor-tree-detail'},...(photoRoot?[{width:1100,height:760,detail:true,close:false,photo:true,name:'harbor-photo-desktop'},{width:390,height:844,detail:true,close:false,photo:true,name:'harbor-photo-phone'},{width:1100,height:760,detail:true,close:false,treeClose:true,photo:true,name:'harbor-photo-tree-close'}]:[])]){
 const {width,height,detail,close,waterfront=false,waterDetail=detail,landscapeDetail=true,treeClose=false,photo=false,name}=spec,viewport={width,height};
 const c=await browser.newContext({viewport,serviceWorkers:'block'}),bad=[],errors=[];
 await c.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==origin){bad.push(u.href);return r.abort()}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
 if(u.pathname.startsWith('/review-assets/')){
  const file=path.basename(u.pathname);if(!photo||!photoRoot||!Object.hasOwn(photoHashes,file)){bad.push(u.pathname);return r.abort()}
  return r.fulfill({contentType:file.endsWith('.png')?'image/png':'image/jpeg',body:fs.readFileSync(path.join(photoRoot,file))});
 }
 if(u.pathname.startsWith('/assets/2026/web/')){
  const file=path.basename(u.pathname);if(!approvedTextures.has(file)){bad.push(u.pathname);return r.abort()}
  return r.fulfill({contentType:'image/jpeg',body:fs.readFileSync(path.join(textureDir,file))});
 }
 const allowed=['/src/world/harbor/charleston-layout.js','/src/world/harbor/charleston-blockout.js','/src/world/game/street-kit.js','/vendor/three.module.js','/vendor/three.core.js','/vendor/examples/jsm/geometries/RoundedBoxGeometry.js','/vendor/examples/jsm/utils/BufferGeometryUtils.js'];
 if(!allowed.includes(u.pathname)){bad.push(u.pathname);return r.abort()}
 const p=u.pathname.startsWith('/vendor/examples/')?path.join(root,'node_modules','three',u.pathname.slice('/vendor/'.length)):u.pathname.startsWith('/vendor/')?path.join(root,'node_modules','three','build',path.basename(u.pathname)):path.join(root,u.pathname.slice(1));
 return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(p)});
 });
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message)); await p.goto(origin+'/?detail='+(detail?'1':'0')+'&close='+(close?'1':'0')+'&waterfront='+(waterfront?'1':'0')+'&water='+(waterDetail?'1':'0')+'&landscape='+(landscapeDetail?'1':'0')+'&tree='+(treeClose?'1':'0')+'&photo='+(photo?'1':'0'));
 await p.waitForFunction(()=>window.harborProof?.rendered,{},{timeout:30000});
 const proof=await p.evaluate(()=>window.harborProof);assert.equal(proof.unlocked,false);assert.ok(proof.calls<=45);assert.ok(proof.triangles>1000&&proof.triangles<16000);assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
 assert.equal(proof.textures.length,(detail?12:0)+(waterDetail?2:0)+(detail&&landscapeDetail?(photo?3:1):0)); assert.ok(proof.textures.every(t=>t.width>0&&t.height>0)); assert.equal(proof.textures.filter(t=>t.file.startsWith('harbor-water-procedural-')).length,waterDetail?2:0);assert.equal(proof.textures.filter(t=>t.file==='harbor-foliage-procedural-color').length,detail&&landscapeDetail&&!photo?1:0);assert.equal(proof.photo,photo);if(photo)assert.equal(proof.textures.filter(t=>Object.hasOwn(photoHashes,t.file)).length,3);
 await p.screenshot({path:path.join(out,name+'.png')});
 results.push({name,...viewport,...proof,errors,bad});console.log('PASS',JSON.stringify(results.at(-1)));await c.close();
}
const a=results.find(r=>r.name==='harbor-close-plain'),b=results.find(r=>r.name==='harbor-close-detail');assert.equal(a.calls,b.calls);assert.equal(a.triangles,b.triangles);const w=results.find(r=>r.name==='harbor-promenade'),wp=results.find(r=>r.name==='harbor-promenade-plain-water');assert.equal(w.calls,wp.calls);assert.equal(w.triangles,wp.triangles);
}finally{await browser.close();fs.writeFileSync(path.join(out,'browser-receipt.json'),JSON.stringify({scope:'Rendered original 3D module in isolated browser review; no actual game integration, gameplay, physics, geographic accuracy, physical device or RTX FPS claims.',results},null,2));}
})().catch(e=>{console.error(e);process.exitCode=1});
