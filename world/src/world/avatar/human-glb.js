/** Local, render-budgeted Avatar Maker exchange. Never passes an upload URL to Three. */
import { normaliseAppearance } from './appearance.js';
import { normalizeDrip } from './drip.js';
import { resolveBodySculpt } from './body-sculpt.js';

export const MAX_HUMAN_GLB_BYTES = 12 * 1024 * 1024;
const GENERATOR = 'TGG Human Studio';
const extensions = new Set(['KHR_materials_clearcoat','KHR_materials_sheen','KHR_materials_ior',
  'KHR_materials_specular','KHR_materials_emissive_strength','KHR_materials_unlit','KHR_texture_transform','KHR_mesh_quantization']);
const LIMITS = { scenes:1,nodes:260,meshes:140,materials:140,accessors:1024,bufferViews:1024,
  textures:16,images:16,buffers:1,skins:2,animations:10 };
const numeric = value => typeof value === 'number' && Number.isFinite(value);
const int = (value,low,high) => Number.isSafeInteger(value) && value>=low && value<=high;
const proper = (pass,message) => { if(!pass)throw new Error(message); };
const subject = o => o && typeof o==='object' && !Array.isArray(o);

export function portableHumanLook(input) {
  const clean=normaliseAppearance(input);
  // Import never changes the player's name, chosen licensed identity or save metadata.
  const { name,identityId,bodySource,...look }=clean;
  return {...look,...resolveBodySculpt(input),drip:normalizeDrip(input?.drip)};
}

function inspectPNG(bytes) {
  proper(bytes.length>=33 && [137,80,78,71,13,10,26,10].every((v,i)=>v===bytes[i]),'Invalid PNG texture.');
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  proper(v.getUint32(8)===13 && v.getUint32(12)===0x49484452,'Invalid PNG dimensions.');
  return [v.getUint32(16),v.getUint32(20)];
}

export function inspectHumanGLB(data) {
  proper(data instanceof ArrayBuffer && data.byteLength>=28 && data.byteLength<=MAX_HUMAN_GLB_BYTES,'Choose a local GLB up to 12 MB.');
  const view=new DataView(data), total=data.byteLength;
  proper(view.getUint32(0,true)===0x46546c67 && view.getUint32(4,true)===2 && view.getUint32(8,true)===total,'Not a valid version 2 GLB.');
  const jsonLength=view.getUint32(12,true);
  proper(int(jsonLength,4,Math.min(1024*1024,total-20)) && jsonLength%4===0 && view.getUint32(16,true)===0x4e4f534a,'Invalid GLB document.');
  const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(data,20,jsonLength)));
  proper(subject(doc) && doc.asset?.version==='2.0','Not a glTF 2.0 scene.');
  const binOffset=28+jsonLength, binSize=binOffset<=total ? view.getUint32(binOffset-8,true) : 0;
  proper(binSize>0 && binOffset+binSize===total && view.getUint32(binOffset-4,true)===0x004e4942,'GLB must contain one embedded binary buffer.');
  for(const [key,limit] of Object.entries(LIMITS)) proper(doc[key]===undefined || Array.isArray(doc[key]) && doc[key].length<=limit,'Avatar scene exceeds its resource budget.');
  proper(doc.scenes?.length===1 && (doc.scene===undefined || doc.scene===0)
    && doc.meshes?.length && doc.nodes?.length && doc.buffers?.length===1,'GLB must have one visible avatar scene.');
  const walkExtensions=entry=>{
    if(!entry || typeof entry!=='object')return;
    const pending=[entry];
    let seen=0;
    while(pending.length) {
      proper(++seen<120000,'GLB document is too complex.');
      const value=pending.pop();
      for(const [key,item] of Object.entries(value)){
        if(key==='extras')continue;
        if(key==='uri')throw new Error('External or data-URI resources are not allowed.');
        if(key==='extensions'){
          proper(subject(item),'Invalid GLB extension block.');
          for(const name of Object.keys(item))proper(extensions.has(name),'Unsupported GLB extension: '+name.slice(0,64));
        }
        if(item&&typeof item==='object')pending.push(item);
      }
    }
  };
  walkExtensions(doc);
  for(const list of [doc.extensionsUsed,doc.extensionsRequired]) proper(list===undefined || Array.isArray(list)&&list.every(ext=>extensions.has(ext)),'Unsupported GLB extension.');
  const { byteLength }=doc.buffers[0];
  proper(int(byteLength,1,binSize) && binSize-byteLength<=3,'Invalid embedded buffer.');
  const views=doc.bufferViews||[], accessors=doc.accessors||[];
  for(const b of views) proper(subject(b) && b.buffer===0 && int(b.byteOffset??0,0,byteLength)
    && int(b.byteLength,1,byteLength-(b.byteOffset??0)) && (b.byteStride===undefined||int(b.byteStride,4,252)),'Invalid GLB buffer view.');
  const componentBytes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
  const componentCounts={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
  let decoded=0;
  for(const a of accessors){
    const b=views[a?.bufferView];
    const size=componentBytes[a?.componentType], dim=componentCounts[a?.type], span=size*dim, stride=b?.byteStride??span;
    proper(subject(a) && b && !a.sparse && span && int(a.count,1,160000) && int(a.byteOffset??0,0,b.byteLength)
      && stride>=span && (a.byteOffset??0)+(a.count-1)*stride+span<=b.byteLength,
    'Invalid or oversized GLB accessor.');
    decoded+=a.count*dim*4;
  }
  proper(decoded<=24*1024*1024,'Decoded geometry exceeds the avatar budget.');
  let texels=0;
  for(const image of doc.images||[]){
    const b=views[image?.bufferView];
    // PNG is the only decoder admitted for local preview in this first pass.
    proper(b && image.mimeType==='image/png' && !b.byteStride,'Use embedded PNG textures for Avatar Maker.');
    const [w,h]=inspectPNG(new Uint8Array(data,binOffset+(b.byteOffset??0),b.byteLength));
    proper(int(w,1,1024) && int(h,1,1024),'Avatar textures must be at most 1024 px per side.');
    texels+=w*h;
  }
  proper(texels<=2*1024*1024,'Avatar textures exceed the decoded pixel budget.');
  for(const texture of doc.textures||[])proper(int(texture?.source,0,(doc.images?.length||0)-1),'Invalid avatar texture.');
  const triangles=doc.meshes.map(m=>{
    proper(Array.isArray(m?.primitives) && m.primitives.length>=1 && m.primitives.length<=12,'Invalid avatar mesh.');
    return m.primitives.reduce((sum,p)=>{
      const position=accessors[p?.attributes?.POSITION], indices=accessors[p?.indices];
      proper((p?.mode===undefined||p.mode===4)&&!p.targets?.length&&position?.type==='VEC3'
        && (p.indices===undefined||indices?.type==='SCALAR'&&[5121,5123,5125].includes(indices.componentType))
        && (p.material===undefined || int(p.material,0,(doc.materials?.length||0)-1)), 'Avatar requires triangle meshes with valid geometry.');
      proper(Object.keys(p.attributes).length<=9 && Object.values(p.attributes).every(i=>int(i,0,accessors.length-1)&&accessors[i].count===position.count),'Invalid avatar mesh attributes.');
      return sum+Math.ceil((indices||position).count/3);
    },0);
  });
  let count=0,draws=0;
  const visited=new Set();
  function visit(index,depth=0) {
    proper(int(index,0,doc.nodes.length-1)&&depth<36&&!visited.has(index),'Avatar hierarchy must be a shallow tree.');
    visited.add(index);
    const node=doc.nodes[index];
    proper(subject(node)&&node.camera===undefined,'Avatar scene cannot contain cameras.');
    for(const [key,len] of [['matrix',16],['translation',3],['rotation',4],['scale',3]]){
      if(node[key]!==undefined)proper(Array.isArray(node[key])&&node[key].length===len && node[key].every(value=>numeric(value)&&Math.abs(value)<=100),'Avatar transform is out of bounds.');
    }
    if(node.mesh!==undefined){
      proper(int(node.mesh,0,triangles.length-1),'Invalid avatar mesh reference.');
      count+=triangles[node.mesh]; draws+=doc.meshes[node.mesh].primitives.length;
    }
    if(node.children!==undefined)proper(Array.isArray(node.children)&&node.children.length<=LIMITS.nodes,'Invalid avatar hierarchy.');
    (node.children||[]).forEach(child=>visit(child,depth+1));
  }
  proper(Array.isArray(doc.scenes[0]?.nodes)&&doc.scenes[0].nodes.length>0,'Empty avatar scene.');
  doc.scenes[0].nodes.forEach(i=>visit(i));
  proper(visited.size===doc.nodes.length&&count>0&&count<=90000&&draws<=140,'Avatar scene exceeds its triangle or draw budget.');
  const root=doc.nodes[doc.scenes[0].nodes[0]], stamp=doc.asset.generator===GENERATOR && root?.extras?.tggHumanStudio;
  const look=stamp?.version===1&&subject(stamp.look) ? portableHumanLook(stamp.look) : null;
  return {look,triangles:count,draws,texels,doc};
}

export function releaseHumanPreview(root) {
  const geometries=new Set(),materials=new Set(),textures=new Set();
  root?.traverse(node=>{
    if(!node.isMesh)return;
    geometries.add(node.geometry);
    for(const material of Array.isArray(node.material)?node.material:[node.material]){
      if(!material)continue;
      materials.add(material);
      for(const texture of Object.values(material))if(texture?.isTexture)textures.add(texture);
    }
  });
  for(const geometry of geometries)geometry?.dispose();
  for(const material of materials)material.dispose();
  for(const texture of textures){texture.source?.data?.close?.();texture.dispose();}
}

export async function loadHumanGLB(file) {
  proper(file?.size<=MAX_HUMAN_GLB_BYTES && file.name?.toLowerCase().endsWith('.glb'),'Choose a local .glb file up to 12 MB.');
  const data=await file.arrayBuffer(), info=inspectHumanGLB(data);
  // Our own portable data is rebuilt from trusted code, never from its geometry.
  if(info.look)return {look:info.look};
  const [{GLTFLoader},{Box3,Vector3,LoadingManager}]=await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),import('three'),
  ]);
  const manager=new LoadingManager();
  manager.setURLModifier(url=>{
    proper(url.startsWith('blob:'),'Avatar references a resource outside the embedded GLB.');
    return url;
  });
  const result=await new GLTFLoader(manager).parseAsync(data,'');
  try {
    const box=new Box3().setFromObject(result.scene,true),size=box.getSize(new Vector3());
    const mid=box.getCenter(new Vector3());
    proper(!box.isEmpty() && size.toArray().every(n=>numeric(n)&&n<=100) && mid.toArray().every(n=>numeric(n)&&Math.abs(n)<=100)
      && size.y>=0.05 && size.x<=size.y*4 && size.z<=size.y*4,'GLB does not have usable human-scale bounds.');
    result.scene.scale.setScalar(1.75/size.y);
    result.scene.position.set(-mid.x*1.75/size.y,-box.min.y*1.75/size.y,-mid.z*1.75/size.y);
    return {model:result.scene};
  } catch(error) {
    releaseHumanPreview(result.scene);
    throw error;
  }
}

export async function exportHumanGLB(input) {
  const [{GLTFExporter},{buildStudioCharacter}]=await Promise.all([
    import('three/examples/jsm/exporters/GLTFExporter.js'),import('../game/character-2026.js'),
  ]);
  const look=portableHumanLook(input);
  const figure=buildStudioCharacter(look,{detail:'hero',physicalSkin:true});
  const [{Color,Float32BufferAttribute,Matrix4,Mesh,Vector3},{mergeGeometries}]=await Promise.all([
    import('three'),import('three/examples/jsm/utils/BufferGeometryUtils.js'),
  ]);
  const instanced=[];
  const normal=new Vector3();
  figure.traverse(node=>{
    node.userData={};
    if(node.isInstancedMesh)instanced.push(node);
    const normals=node.geometry?.getAttribute('normal');
    if(!normals)return;
    for(let i=0;i<normals.count;i++){
      normal.fromBufferAttribute(normals,i);
      if(normal.lengthSq()===0)normal.set(0,1,0);
      else normal.normalize();
      normals.setXYZ(i,normal.x,normal.y,normal.z);
    }
  });
  // Only trusted, small built-in hair clumps are baked. Local import still
  // rejects EXT_mesh_gpu_instancing before Three can allocate scene objects.
  for(const node of instanced){
    const matrix=new Matrix4(),tint=new Color(),parts=[];
    for(let i=0;i<node.count;i++){
      node.getMatrixAt(i,matrix);
      const part=node.geometry.clone().applyMatrix4(matrix);
      if(node.instanceColor){
        node.getColorAt(i,tint);
        const colors=new Float32Array(part.getAttribute('position').count*3);
        for(let j=0;j<colors.length;j+=3)tint.toArray(colors,j);
        part.setAttribute('color',new Float32BufferAttribute(colors,3));
      }
      parts.push(part);
    }
    const material=node.material.clone();
    material.vertexColors=!!node.instanceColor||material.vertexColors;
    const mesh=new Mesh(mergeGeometries(parts),material);
    mesh.name=node.name;
    mesh.position.copy(node.position);mesh.quaternion.copy(node.quaternion);mesh.scale.copy(node.scale);
    node.parent.add(mesh);
    node.removeFromParent();
    node.geometry.dispose();
    parts.forEach(part=>part.dispose());
  }
  figure.name='TGG Human Studio Avatar';
  figure.userData.tggHumanStudio={version:1,look};
  try {
    const exporter=new GLTFExporter();
    exporter.register(writer=>({afterParse(){writer.json.asset.generator=GENERATOR;}}));
    const data=await exporter.parseAsync(figure,{binary:true,maxTextureSize:512});
    inspectHumanGLB(data); // Ensure files made by the Studio remain re-importable.
    return data;
  } finally {
    // Built-in texture caches are shared with live avatars and must not be disposed.
    const materials=new Set();
    figure.traverse(node=>{
      if(!node.isMesh)return;
      node.geometry?.dispose();
      for(const m of Array.isArray(node.material)?node.material:[node.material])if(m)materials.add(m);
    });
    for(const m of materials)m.dispose();
  }
}
