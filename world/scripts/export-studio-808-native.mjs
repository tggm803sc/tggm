/** Export the original 3D environment kit (not gameplay or characters) to
 * glTF for offline Blender/Unreal import. No production changes or UE claim. */
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const world=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const modules=resolve(process.env.TGG_QA_NODE_MODULES||resolve(world,'node_modules'));
const out=resolve(process.argv[2]||'studio-808-native-review');
const {chromium}=await import(process.env.TGG_QA_PLAYWRIGHT||'playwright');
const html=`<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/":"/vendor/three/","three/addons/":"/vendor/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {buildStudio} from '/src/world/game/studio.js';
import {buildInterior} from '/src/world/game/interiors.js';
import {venueById} from '/src/world/venues.js';
window.makeKit=async(variant,mobile)=>{
 const built=variant==='mission'?buildStudio({settings:{mobile,dynamicLights:mobile?0:4}}):buildInterior(venueById('studio-808'),{settings:{mobile,dynamicLights:mobile?0:4}});
 built.root.updateMatrixWorld(true);
 const kit=new THREE.Group();kit.name='TGG_Studio808_'+variant;
 const set=built.root.getObjectByName('signature-studio-808');
 let n=0;
 const materials=new Map(),textures=new Map();
 function exportMaterial(original){
   if(materials.has(original))return materials.get(original);
   const m=original.clone();
   for(const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap']){
     const t=m[key];if(!t?.isDataTexture)continue;
     if(!textures.has(t)){
       const c=document.createElement('canvas');c.width=t.image.width;c.height=t.image.height;
       const ctx=c.getContext('2d'),im=ctx.createImageData(c.width,c.height);im.data.set(t.image.data);ctx.putImageData(im,0,0);
       const ct=new THREE.CanvasTexture(c);ct.colorSpace=t.colorSpace;ct.wrapS=t.wrapS;ct.wrapT=t.wrapT;ct.repeat.copy(t.repeat);ct.offset.copy(t.offset);ct.flipY=t.flipY;textures.set(t,ct);
     }
     m[key]=textures.get(t);
   }
   materials.set(original,m);return m;
 }
 function collect(object){
   if(!object.isMesh)return;
   // Baked contact decals are runtime-only; native uses its own occlusion.
   if(object.name.includes('contact-shadow')||object.name.includes('baked-contact'))return;
   const count=object.isInstancedMesh?object.count:1;
   for(let i=0;i<count;i++){
    const mesh=new THREE.Mesh(object.geometry,Array.isArray(object.material)?object.material.map(exportMaterial):exportMaterial(object.material));
    const matrix=object.matrixWorld.clone();
    if(object.isInstancedMesh){const instance=new THREE.Matrix4();object.getMatrixAt(i,instance);matrix.multiply(instance);}
    matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);
    mesh.name=(object.name||'StudioProp')+'_'+(++n);kit.add(mesh);
   }
 }
 set.traverse(collect);
 for(const m of built.root.children){
   if(m.isMesh&&(m.userData.nativeStatic||m.userData.buildSurface==='wall'||m.name.includes('polished-floor')||m.name.includes('waveform')||m.name.includes('meter-display')||m.name.includes('daw-wall-display')))collect(m);
 }
 const binary=await new GLTFExporter().parseAsync(kit,{binary:true,onlyVisible:true,maxTextureSize:mobile?128:512,trs:true});
 const chunks=[];const raw=new Uint8Array(binary);for(let i=0;i<raw.length;i+=32768)chunks.push(String.fromCharCode(...raw.subarray(i,i+32768)));
 const lights=[];built.root.traverse(o=>{if(o.isLight)lights.push({type:o.type,color:'#'+o.color.getHexString(),intensity:o.intensity,position:o.getWorldPosition(new THREE.Vector3()).toArray(),distance:o.distance??null});});
 return {bytes:btoa(chunks.join('')),meshes:n,lights,colliders:built.colliders,spawn:built.spawn,bounds:built.bounds,variant,mobile};
};
</script>`;
const server=createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');if(url.pathname==='/')return res.writeHead(200,{'content-type':'text/html'}).end(html);const vendor=url.pathname.startsWith('/vendor/'),root=vendor?modules:world,p=resolve(root,url.pathname.slice(vendor?8:1));if(!p.startsWith(root+sep))return res.writeHead(403).end();res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'})[extname(p)]||'application/octet-stream'}).end(await readFile(p));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{await mkdir(out,{recursive:true});browser=await chromium.launch({headless:true,...(process.env.TGG_QA_CHROMIUM?{executablePath:process.env.TGG_QA_CHROMIUM}:{}),args:['--no-sandbox']});const page=await browser.newPage();page.on('pageerror',e=>console.error(e.message));await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.makeKit);const records=[];
for(const variant of ['mission','venue']){const {bytes,...info}=await page.evaluate(v=>window.makeKit(v,false),variant);const data=Buffer.from(bytes,'base64');if(data.subarray(0,4).toString()!=='glTF')throw Error('invalid GLB magic');const name='TGG-Studio808-'+variant+'.glb';await writeFile(resolve(out,name),data);records.push({...info,filename:name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});}
await writeFile(resolve(out,'manifest.json'),JSON.stringify({schema:'tgg.studio808.native-review.v1',unit:'meter',sourceAxis:'Three.js Y up; Unreal importer must convert to Z up and centimeters; validate dimensions',scope:'Static kit plus room shell, floor, DAW planes and collider/light coordinates; no Unreal runtime or gameplay',records},null,2));console.log(JSON.stringify(records.map(({variant,meshes,bytes,sha256})=>({variant,meshes,bytes,sha256}))));
}finally{await browser?.close();server.close();}
