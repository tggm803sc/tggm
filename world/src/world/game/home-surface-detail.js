/**
 * Small original, scene-owned finish maps for the existing Chester interior.
 * They add surface detail only: no lights, geometry, physics or gameplay
 * state. Four paired 128px maps (~512 KiB before mipmaps), reused across the
 * selected materials; physical UV density survives the static mesh batch.
 */
import * as THREE from 'three';
import { pbrMaterial } from '../reality/pbr-materials.js';

const SIZE = 128;
const TAU = Math.PI * 2;
const clampByte = n => Math.max(0, Math.min(255, Math.round(n)));
function hash(x, y) {
  let n = Math.imul(x + 6541, 1597334677) ^ Math.imul(y + 387, 3812015801);
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967295;
}
function noise(u, v, periodX, periodY) {
  const x = u * periodX, y = v * periodY;
  const ix = Math.floor(x), iy = Math.floor(y);
  const smooth = n => n * n * (3 - 2 * n);
  const s = smooth(x - ix), t = smooth(y - iy);
  const h = (a,b) => hash((a + periodX) % periodX, (b + periodY) % periodY);
  const top = THREE.MathUtils.lerp(h(ix, iy), h(ix + 1, iy), s);
  const bottom = THREE.MathUtils.lerp(h(ix, iy + 1), h(ix + 1, iy + 1), s);
  return THREE.MathUtils.lerp(top, bottom, t) - .5;
}

const RECIPES = {
  plaster: {
    meters: [.64, .64],
    sample(u,v,fine) {
      const roll = noise(u,v,12,12) * 10 + noise(u,v,44,44) * 9 + fine * 7;
      return [244 + roll, 219 + roll];
    },
  },
  walnut: {
    meters: [1.5,.42],
    sample(u,v,fine) {
      // Elongated, wandering bands rather than uniform ruler-straight lines.
      const drift = noise(u,v,3,6) * .050 + Math.sin(u * TAU) * .008;
      const grain = Math.sin((v + drift) * TAU * 23) * 10 +
        Math.sin((v + drift) * TAU * 51) * 4;
      const pores = noise(u,v,8,38) * 26;
      return [224 + grain + pores + fine * 7, 180 - grain * .65 + pores * .4];
    },
  },
  upholstery: {
    meters: [.32,.32],
    sample(u,v,fine) {
      const warp = Math.cos(u * TAU * 32), weft = Math.cos(v * TAU * 32);
      const weave = warp * 7 + weft * 7 + warp * weft * 8;
      return [239 + weave + noise(u,v,5,5)*13 + fine*8, 239 + weave * .5];
    },
  },
  quartz: {
    meters: [.90,.90],
    sample(u,v,fine) {
      // A honed mineral composite: stone cloud, small crystalline flecks,
      // no high-contrast fake marble graphic or repeated black cracks.
      const cloud = noise(u,v,4,5) * 19 + noise(u,v,15,13) * 12;
      const mineral = noise(u,v,39,37) * 21 + fine * 14;
      const fleck = fine > .43 ? -16 : 0;
      return [239 + cloud + mineral + fleck, 117 + cloud * .55 - mineral*.9];
    },
  },
};

function dataTexture(bytes, name, color) {
  const tex = new THREE.DataTexture(bytes, SIZE, SIZE);
  tex.name = name;
  if (color) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
function createMaps(kind) {
  const albedo = new Uint8Array(SIZE * SIZE * 4);
  const roughness = new Uint8Array(albedo.length);
  const recipe = RECIPES[kind];
  for (let y=0;y<SIZE;y++) for(let x=0;x<SIZE;x++){
    const [a,r]=recipe.sample(x/SIZE,y/SIZE,hash(x,y)-.5);
    const offset=(y*SIZE+x)*4;
    albedo.fill(clampByte(a),offset,offset+3);
    roughness.fill(clampByte(r),offset,offset+3);
    albedo[offset+3]=roughness[offset+3]=255;
  }
  return {
    map:dataTexture(albedo,'chester-surface-'+kind+'-albedo',true),
    roughnessMap:dataTexture(roughness,'chester-surface-'+kind+'-roughness',false),
  };
}

export function buildHomeDetailPalette() {
  const textures = new Map();
  return (kind,preset,overrides={}) => {
    if(!RECIPES[kind])throw Error('Unknown Chester surface: '+kind);
    if(!textures.has(kind))textures.set(kind,createMaps(kind));
    // The map supplies roughness, so 1 leaves its authored range unscaled
    // unless a painted or polished variation deliberately asks otherwise.
    const mat=pbrMaterial(preset,{
      ...textures.get(kind),roughness:1,metalness:0,...overrides,
      name:'chester-surface-'+kind,
    });
    mat.userData.homeSurfaceKind=kind;
    return mat;
  };
}

/**
 * Use planar meter-scale projected coordinates on the face's dominant axis.
 * Every shell face retains the same world phase across wall sections; timber
 * follows the longer axis on the tabletop and vertically on standing faces.
 * Existing geometry positions and normals are never touched.
 */
export function mapHomeDetailUVs(root) {
  root.updateMatrixWorld(true);
  const pt = new THREE.Vector3(), normal = new THREE.Vector3(), normalMatrix=new THREE.Matrix3();
  root.traverse(mesh=>{
    const kind=mesh.isMesh && mesh.material?.userData?.homeSurfaceKind;
    if(!kind)return;
    const geometry=mesh.geometry;
    const {position,normal:n,uv}=geometry.attributes;
    if(!position||!n||!uv)return;
    geometry.computeBoundingBox();
    const size=geometry.boundingBox.getSize(new THREE.Vector3());
    const [uScale,vScale]=RECIPES[kind].meters;
    normalMatrix.getNormalMatrix(mesh.matrixWorld);
    for(let i=0;i<position.count;i++){
      pt.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      normal.fromBufferAttribute(n,i).applyMatrix3(normalMatrix);
      const ax=Math.abs(normal.x),ay=Math.abs(normal.y),az=Math.abs(normal.z);
      let u,v;
      if(ay>=ax&&ay>=az) {
        const longZ=kind==='walnut'&&size.z>size.x;
        u=longZ?pt.z:pt.x; v=longZ?pt.x:pt.z;
      } else {
        // Wood face grain is vertical, other materials stay horizontal.
        const across=ax>az?pt.z:pt.x;
        u=kind==='walnut'?pt.y:across; v=kind==='walnut'?across:pt.y;
      }
      uv.setXY(i,u/uScale,v/vScale);
    }
    uv.needsUpdate=true;
  });
}
