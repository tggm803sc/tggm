import * as THREE from 'three';
import { readVehicleFinish } from '../garage.js';

const wipers = new WeakMap();
const finishes = new WeakMap();
const scratchSize = 64;
const roadDustColor = new THREE.Color('#9c8569');
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const smooth = a => a*a*(3-2*a);

function wiperRig(mesh) {
  if (wipers.has(mesh)) return wipers.get(mesh);
  const van = mesh.getObjectByName('van-wipers');
  const rig = van || mesh.getObjectByName('sedan-wipers');
  if (!rig) { wipers.set(mesh, null); return null; }
  const rake = van ? .12 : .49;
  const state = {
    phase:0, running:false, axis:new THREE.Vector3(0,Math.sin(rake),Math.cos(rake)),
    blades:rig.children.map(pivot=>({ pivot, parked:pivot.quaternion.clone(), angle:0 })),
  };
  wipers.set(mesh,state);
  return state;
}

/** Sweep the stock glass-plane pivots, not a full-screen filter. Existing
 * roof volumes suppress the rain demand while the blades finish and park. */
export function advanceVehicleWipers(mesh, { rain = 0, delta = 0 } = {}) {
  if (!mesh) return false;
  const rig = wiperRig(mesh);
  if (!rig) return false;
  const dt = clamp(Number(delta) || 0,0,.1);
  const wet = clamp(Number(rain) || 0,0,1);
  const wantsSweep = wet >= (rig.running ? .085 : .12);
  if (!wantsSweep && rig.phase === 0 && !rig.running) return false;
  const next = rig.phase + dt*(wantsSweep ? .34 + wet*.87 : 1.25);
  rig.phase = wantsSweep ? next%1 : Math.min(next,1);
  rig.running = wantsSweep || rig.phase < 1;
  if (!rig.running) rig.phase = 0;
  // Intermittent pause and a slower return stroke at lighter rain. Stagger a
  // pair by a few phase degrees; both blades finish against the cowl.
  rig.blades.forEach(({ pivot, parked }, i) => {
    const t = clamp((rig.phase-i*.021)/.80,0,1);
    const angle = .99*smooth(t<.45?t/.45:(1-t)/.55);
    rig.blades[i].angle=angle;
    pivot.quaternion.copy(parked).multiply(tempRotation.setFromAxisAngle(rig.axis,angle));
  });
  return rig.running;
}
const tempRotation = new THREE.Quaternion();

export function vehicleWiperSnapshot(mesh) {
  const rig = mesh && wipers.get(mesh);
  return rig ? { active:rig.running, phase:rig.phase, blades:rig.blades.map(blade=>blade.angle) } : null;
}

function scratchMap() {
  const pixels = new Uint8Array(scratchSize*scratchSize*4).fill(255);
  const texture = new THREE.DataTexture(pixels,scratchSize,scratchSize,THREE.RGBAFormat);
  texture.name = 'owned-bodywork-scratch-map';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  return texture;
}

/** Marks have deterministic lengths, direction and scuffed centers. The map
 * replaces neither chassis geometry nor the Nextgen flake normal/roughness map. */
function writeScratches(texture, level) {
  const data = texture.image.data;
  data.fill(255);
  if(level>0) {
    const count = 3+Math.round(level*9);
    for(let i=0;i<count;i++) {
      const x=(7+i*23)%46, y=(9+i*17)%58, len=5+(i*7)%12;
      for(let q=0;q<len;q++) {
        const at=(Math.min(63, y+Math.floor(q*.21))*scratchSize+x+q)*4;
        const shade=255-Math.round((52+65*level)*Math.sin(Math.PI*(q+1)/(len+1)));
        data[at]=shade;data[at+1]=shade;data[at+2]=shade;
      }
    }
  }
  texture.needsUpdate = true;
}

/** Read the same saved body finish every spawn. Dirty coat dulls the existing
 * PBR paint; a tiny texture adds visible scuffs only if the body needs them. */
export function applyOwnedVehicleFinish(mesh, vehicle, paint) {
  const mat = mesh?.userData?.paint;
  if(!mat?.color) return false;
  const {dust,scratches} = readVehicleFinish(vehicle);
  let own = finishes.get(mat);
  const coat = Number.isFinite(mat.clearcoat) ? mat.clearcoat : null;
  const coatRough = Number.isFinite(mat.clearcoatRoughness) ? mat.clearcoatRoughness : null;
  if(!own) {
    own={ roughness:mat.roughness,coat,coatRough,map:mat.map,texture:null, scratchBand:null };
    finishes.set(mat,own);
    mat.addEventListener('dispose',()=>{ own.texture?.dispose();own.texture=null; });
  }
  // Quality changes may restore the authored Nextgen baseline. Rebase only
  // quantities that the renderer changed, never accumulate our own coat loss.
  if(own.roughApplied !== undefined && Math.abs(mat.roughness-own.roughApplied)>1e-5) own.roughness=mat.roughness;
  if(coat!==null && own.coatApplied !== undefined && Math.abs(coat-own.coatApplied)>1e-5) own.coat=coat;
  if(coatRough!==null && own.coatRoughApplied !== undefined && Math.abs(coatRough-own.coatRoughApplied)>1e-5) own.coatRough=coatRough;
  if(paint != null) mat.color.set(paint).lerp(roadDustColor,dust*.52);
  own.roughApplied = mat.roughness = Math.min(.96,own.roughness+dust*.42+scratches*.13);
  if(coat!==null) own.coatApplied = mat.clearcoat = own.coat*(1-dust*.67-scratches*.20);
  if(coatRough!==null) own.coatRoughApplied = mat.clearcoatRoughness = Math.min(1,own.coatRough+dust*.48+scratches*.22);
  const band = Math.round(scratches*10)/10;
  if(!own.map && (band>0 || own.texture)) {
    own.texture ||= scratchMap();
    if(own.scratchBand!==band) { own.scratchBand=band; writeScratches(own.texture,band); }
    const map = band ? own.texture : null;
    if(mat.map!==map) { mat.map=map; mat.needsUpdate=true; }
  }
  mesh.userData.ownedFinish = { dust,scratches };
  return true;
}
