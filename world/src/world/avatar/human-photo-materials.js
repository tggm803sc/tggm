import * as THREE from 'three';
import { clearPhotoCanvas, GARMENTS } from './human-photo-projection.js';

const ATLAS = 512;

function mapCanvas(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=2;
  return texture;
}

function artworkTexture(mesh, artwork, { u, v, w, h, seam }) {
  if (!mesh?.geometry?.getAttribute('uv') || Array.isArray(mesh.material) || !mesh.material?.color) return null;
  const canvas=document.createElement('canvas');
  canvas.width=ATLAS; canvas.height=ATLAS;
  const ctx=canvas.getContext('2d');
  // Place the graphic on the matching original solid base, including across a
  // UV seam. The original roughness/normal detail remains on the material.
  ctx.fillStyle='#'+mesh.material.color.getHexString();
  ctx.fillRect(0,0,ATLAS,ATLAS);
  const factor=Math.min(w*ATLAS/artwork.width,h*ATLAS/artwork.height);
  const width=artwork.width*factor, height=artwork.height*factor;
  for(const shift of seam ? [-1,0,1] : [0]) {
    ctx.drawImage(artwork,(u+shift)*ATLAS-width/2,v*ATLAS-height/2,width,height);
  }
  return mapCanvas(canvas);
}

function garmentMeshes(character, garment) {
  if(garment==='jacket') {
    const mesh=character.getObjectByName('garment-jacket');
    return mesh?[{mesh,u:.95,v:.31,w:.15,h:.25,seam:true}]:[];
  }
  if(garment==='sneakers') {
    return ['left','right'].map((side,i)=>{
      const toe=character.getObjectByName('garment-shoe-toe-'+side);
      const mesh=toe?.parent?.children.find(item=>item.geometry?.type==='SphereGeometry'&&item.material===toe.material);
      return {mesh,u:i?.41:.085,v:.41,w:.15,h:.2,seam:false};
    }).filter(entry=>entry.mesh);
  }
  const rig=character.userData.rig;
  if(!rig?.torso || rig.torso.material===character.getObjectByName('studio-neck')?.material) return [];
  return [{mesh:rig.torso,u:0,v:.35,w:.23,h:.28,seam:true}];
}

/** Mount temporary material overrides on the editable Studio 2026 figure only.
 * The caller owns derived canvases and disposes this handle before changing figures.
 */
export function applyHumanPhotoPreview(character, {face,artwork}={}) {
  const replacements=[], temporaryTextures=[];
  let faceApplied=false, artworkApplied=false;
  const replace = (mesh, setup) => {
    const before=mesh.material, after=before.clone();
    after.onBeforeCompile=before.onBeforeCompile;
    after.customProgramCacheKey=before.customProgramCacheKey;
    setup(after);
    mesh.material=after;
    replacements.push({mesh,before,after});
  };
  const skull=character?.getObjectByName?.('studio-skull');
  const neck=character?.getObjectByName?.('studio-neck');
  if(skull?.geometry.getAttribute('uv') && neck?.material?.color && face?.canvas?.width && /^#[0-9a-f]{6}$/i.test(face.tone)){
    const texture=mapCanvas(face.canvas);
    temporaryTextures.push({texture});
    replace(skull,mat=>{mat.color.set(0xffffff);mat.map=texture;mat.vertexColors=false;});
    const skin=neck.material;
    character.traverse(mesh=>{
      if(mesh.isMesh && mesh.material===skin) replace(mesh,mat=>{mat.color.set(face.tone);mat.map=null;});
    });
    faceApplied=true;
  }
  if(skull && artwork?.canvas?.width && Object.hasOwn(GARMENTS,artwork.garment)){
    for(const {mesh,...layout} of garmentMeshes(character,artwork.garment)){
      const texture=artworkTexture(mesh,artwork.canvas,layout);
      if(!texture) continue;
      temporaryTextures.push({texture,owned:true});
      replace(mesh,mat=>{mat.color.set(0xffffff);mat.map=texture;});
      artworkApplied=true;
    }
  }
  return {
    faceApplied,artworkApplied,
    dispose() {
      for(const {mesh,before,after} of replacements.splice(0)){
        if(mesh.material===after) mesh.material=before;
        after.dispose();
      }
      for(const {texture,owned} of temporaryTextures.splice(0)){
        texture.dispose();
        if(owned) clearPhotoCanvas(texture.image);
      }
    },
  };
}
