/**
 * Acceptance viewer for the player identity asset.
 *
 * Loads the exact file the player uses, then renders front, side and
 * three-quarter views from one scene so the three images are the same asset,
 * not three different figures. The metadata strip prints the licence, rig and
 * the honest gaps; if the file cannot be loaded the page says so instead of
 * substituting the procedural body.
 *
 * `?asset=male-suit` inspects a candidate from the authored catalogue without
 * changing the player. The default is the identity selected by
 * player-identity.js.
 */
import * as THREE from 'three';
import { loadAuthoredCharacter, createAuthoredFigure } from './game/characters.js';
import {
  PLAYER_IDENTITY,
  createPlayerIdentityFigure,
  loadPlayerIdentity,
} from './game/player-identity.js';

const params = new URLSearchParams(window.location.search);
const requested = params.get('asset');
// Existing viewer, dedicated QA build only; production never activates this hook.
const femaleBatchQA=import.meta.env.VITE_TGG_FAMILY_HOUSE_QA==='1'&&requested==='female-suit'&&params.get('qa')==='female-suit-batch';

const ANGLES = [
  { id: 'front', label: 'Front', yaw: 0 },
  { id: 'side', label: 'Side', yaw: Math.PI / 2 },
  { id: 'three-quarter', label: 'Three-quarter', yaw: Math.PI / 4 },
];

const status = document.getElementById('status');
const meta = document.getElementById('meta');
const views = document.getElementById('views');

function addMeta(label, value) {
  const span = document.createElement('span');
  const text = typeof value === 'object' && value
    ? `${value.joints ?? '?'} joints · ${value.clips ?? '?'} clips · ${value.root ?? ''}`
    : String(value);
  span.innerHTML = `<b>${label}</b> ${text}`;
  meta.appendChild(span);
}

const scene = new THREE.Scene();
scene.background = new THREE.Color('#10151d');

const hemi = new THREE.HemisphereLight('#dfe9ff', '#2a241c', 2.1);
scene.add(hemi);
const key = new THREE.DirectionalLight('#fff1dd', 2.6);
key.position.set(2.6, 4.2, 3.8);
scene.add(key);
const rim = new THREE.DirectionalLight('#7cf6c9', 1.4);
rim.position.set(-3, 2.6, -3.4);
scene.add(rim);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 8),
  new THREE.MeshStandardMaterial({ color: '#151b24', roughness: 0.94 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const renderers = [];

function makeView(angle) {
  const figure = document.createElement('figure');
  const canvas = document.createElement('canvas');
  const caption = document.createElement('figcaption');
  caption.innerHTML = `<b>${angle.label}</b> · ${Math.round((angle.yaw * 180) / Math.PI)}° around the same asset`;
  figure.append(canvas, caption);
  views.appendChild(figure);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(26, 3 / 4, 0.1, 40);
  renderers.push({ renderer, camera, angle, canvas });
}

ANGLES.forEach(makeView);
window.__identityRenderers = renderers;

function layout() {
  renderers.forEach(({ renderer, camera, canvas }) => {
    const width = canvas.clientWidth || 360;
    const height = canvas.clientHeight || 480;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  });
}

window.addEventListener('resize', layout);
layout();

const clock = new THREE.Clock();
let figure = null;
let focus = null;

function renderAll(capture=false) {
  if (!focus) return;
  const result=[];
  renderers.forEach(({ renderer, camera, angle }) => {
    const distance = focus.radius * 2.5;
    camera.fov = 30;
    camera.updateProjectionMatrix();
    camera.position.set(
      Math.sin(angle.yaw) * distance,
      focus.y + focus.size.y * 0.02,
      Math.cos(angle.yaw) * distance,
    );
    camera.lookAt(focus.center.x, focus.y, focus.center.z);
    renderer.render(scene, camera);
    if(capture){const gl=renderer.getContext(),width=gl.drawingBufferWidth,height=gl.drawingBufferHeight,rgba=new Uint8Array(width*height*4);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      result.push({angle:angle.id,width,height,rgba,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles});}
  });
  return result;
}

function animate() {
  const delta = Math.min(clock.getDelta(), 0.05);
  if(!femaleBatchQA)figure?.mixer?.update(delta);
  if (!document.hidden) renderAll();
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

async function main() {
  let entry;
  let resource;
  if (requested) {
    resource = await loadAuthoredCharacter(requested);
    entry = resource.entry;
    figure = createAuthoredFigure({ resource, role: 'idle' });
  } else {
    resource = await loadPlayerIdentity();
    entry = PLAYER_IDENTITY;
    figure = createPlayerIdentityFigure({ resource, role: 'idle' });
  }

  addMeta('Asset', entry.label);
  addMeta('Licence', entry.license);
  addMeta('Rig', entry.rig);
  addMeta('Clips', `${resource.clipNames().length} loaded`);
  if (!requested) {
    addMeta('Source', 'Grab3D (grab3d.com)');
    addMeta('Origin', 'AI-assisted base mesh');
  }

  scene.add(figure.lod);
  scene.updateMatrixWorld(true);
  window.__identityScene = scene;
  window.__identityFigure = figure;

  const box = new THREE.Box3().setFromObject(figure.lod);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  focus = { size, center, y: center.y, radius: Math.max(size.y, 0.6) };
  renderAll();
  if(femaleBatchQA){
    const {batchFemaleSuitForReview,poseFemaleSuitFigure,compareFemaleSuitPose}=await import('./game/female-suit-compat-batch.js');
    const reference=figure,candidate=createAuthoredFigure({resource,role:'idle'});
    const batch=batchFemaleSuitForReview(candidate,{diagnoseRawMerge:true});
    const poseReport=[];
    for(const role of ['idle','walk','talk'])for(const fraction of [.1,.45,.75]){
      poseReport.push(compareFemaleSuitPose(reference,candidate,batch,role,fraction));
    }
    function show(mode,role,fraction,capture=false){
      const selected=mode==='before'?reference:candidate;
      scene.remove(reference.lod);scene.remove(candidate.lod);scene.add(selected.lod);
      const pose=poseFemaleSuitFigure(selected,role,fraction);
      scene.updateMatrixWorld(true);
      return {pose,frames:renderAll(capture)};
    }
    function compareRender(role,fraction){
      const a=show('before',role,fraction,true),b=show('after',role,fraction,true);
      const pairs=a.frames.map((x,i)=>{
        const y=b.frames[i];if(x.width!==y.width||x.height!==y.height)throw Error('render resolution changed');
        let sum=0,changed=0,nonBackground=0;
        for(let j=0;j<x.rgba.length;j+=4){
          let peak=0;
          for(let k=0;k<3;k++){const d=Math.abs(x.rgba[j+k]-y.rgba[j+k]);sum+=d;peak=Math.max(peak,d);}
          if(peak>8)changed++;
          if(x.rgba[j]>35||x.rgba[j+1]>35||x.rgba[j+2]>40)nonBackground++;
        }
        return {angle:x.angle,width:x.width,height:x.height,meanAbs:sum/(x.width*x.height*3),changedFraction:changed/(x.width*x.height),
          nonBackground,beforeCalls:x.calls,afterCalls:y.calls,beforeTriangles:x.triangles,afterTriangles:y.triangles};
      });
      return {role,fraction,beforePose:a.pose,afterPose:b.pose,pairs};
    }
    window.__femaleSuitBatchQA={report:batch.report,poseReport,
      compareRender,showPose:(mode,role,fraction)=>{const x=show(mode,role,fraction);status.textContent='QA '+mode+' · '+role+' · '+fraction;return x.pose;},
      restore:()=>{scene.remove(candidate.lod);batch.restore();candidate.dispose();scene.add(reference.lod);renderAll();
        return {originalParts:batch.report.beforeParts,restored:true};}};
    show('before','idle',.1);
  }

  status.textContent = `Loaded ${entry.label} — ${size.y.toFixed(2)} m, ${renderers.length} angles.`;
  window.__identityEvidence = {
    asset: entry.id,
    label: entry.label,
    license: entry.license,
    angles: ANGLES.map((angle) => angle.id),
    heightMetres: Number(size.y.toFixed(3)),
    clips: resource.clipNames(),
    gaps: entry.gaps || [],
    loaded: true,
  };
}

main().catch((error) => {
  status.classList.add('error');
  status.textContent = `Could not load ${requested || PLAYER_IDENTITY.label}: ${error.message}`;
  window.__identityEvidence = { asset: requested || PLAYER_IDENTITY.id, loaded: false, error: error.message };
});
