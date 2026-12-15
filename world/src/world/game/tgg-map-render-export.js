// Independent exports: a camera render and an editable model without UI or career data.
export function captureMapPng(renderer, scene, camera) {
 return new Promise((resolve,reject)=>{
  // Read immediately after render, before the browser can discard the WebGL drawing buffer.
  renderer.render(scene,camera);
  renderer.domElement.toBlob(blob=>{
   if(!blob||!blob.size){reject(new Error('The browser did not return a map image.'));return;}
   resolve({filename:'tgg-chester-render.png',blob});
  },'image/png');
 });
}
export async function exportMapGlb(data, createScene, exporter) {
 const root=createScene(data);
 try{
  root.name='TGG Chester Block';
  const payload=await exporter.parseAsync(root,{binary:true,onlyVisible:true});
  const bytes=payload instanceof ArrayBuffer&&payload.byteLength>=20?new DataView(payload):null;
  if(!bytes || bytes.getUint32(0,true)!==0x46546c67 || bytes.getUint32(4,true)!==2 || bytes.getUint32(8,true)!==bytes.byteLength)
   throw new Error('The model exporter did not produce a valid GLB container.');
  return {filename:'tgg-chester-model.glb',blob:new Blob([payload],{type:'model/gltf-binary'})};
 }finally{root.userData?.dispose?.();}
}
