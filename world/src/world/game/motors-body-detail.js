/** Low-draw-call signature details in the existing body rig's local space. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const signatures=Object.freeze({
  sport: [
    ['carbon',[1.3,.045,.16],[0,.4,2.36]],
    ['accent',[.19,.038,.31],[-.65,.449,2.24],-.18],
    ['accent',[.19,.038,.31],[.65,.449,2.24],.18],
    ['metal',[.72,.047,.033],[0,.648,2.454]],
  ],
  muscle: [
    ['carbon',[1.3,.073,.105],[0,.552,2.442]],
    ['metal',[1.25,.026,.033],[0,.597,2.50]],
    ['accent',[.14,.115,.045],[-.63,.593,2.46]],
    ['accent',[.14,.115,.045],[.63,.593,2.46]],
  ],
  lowrider: [
    ['metal',[1.34,.064,.115],[0,.482,2.45]],
    ['metal',[1.34,.059,.10],[0,.492,-2.441]],
    ['gold',[1.17,.019,.022],[0,.595,2.462]],
    ['gold',[1.11,.016,.022],[0,.625,2.460]],
    ['gold',[1.06,.016,.022],[0,.656,2.455]],
    ['metal',[.058,.043,1.41],[-.96,.449,.02]],
    ['metal',[.058,.043,1.41],[.96,.449,.02]],
  ],
  crew: [
    ['carbon',[.045,.057,1.5],[-.64,2.242,.03]],['carbon',[.045,.057,1.5],[.64,2.242,.03]],
    ['metal',[1.4,.054,.087],[0,2.268,.60]],['metal',[1.4,.054,.087],[0,2.268,-.55]],
    ['metal',[1.36,.066,.18],[0,.57,2.408]],['accent',[.69,.085,.075],[0,.655,2.433]],
  ],
  bike: [
    ['carbon',[.37,.055,.29],[0,1.17,.79]],
    ['accent',[.09,.22,.49],[-.202,.68,.25],.09],
    ['accent',[.09,.22,.49],[.202,.68,.25],-.09],
    ['metal',[.27,.015,.19],[0,.97,.35]],
    ['carbon',[.27,.056,.11],[0,1.056,-.97]],
  ],
  drift: [
    ['carbon',[.15,.105,1.5],[-.85,.429,.04]],['carbon',[.15,.105,1.5],[.85,.429,.04]],
    ['accent',[.07,.032,1.38],[-.923,.472,.04]],['accent',[.07,.032,1.38],[.923,.472,.04]],
    ['accent',[1.39,.055,.18],[0,.429,2.35]],
    ['carbon',[1.36,.091,.095],[0,.399,-2.33]],
  ],
  hyper: [
    ['carbon',[1.49,.054,.14],[0,.398,2.38]],
    ['carbon',[.11,.193,.20],[-.63,.498,2.379],-.17],
    ['carbon',[.11,.193,.20],[.63,.498,2.379],.17],
    ['accent',[.042,.043,.64],[-.91,.50,-.27]],['accent',[.042,.043,.64],[.91,.50,-.27]],
    ['carbon',[.07,.115,.25],[-.48,.397,-2.40]],['carbon',[.07,.115,.25],[0,.396,-2.41]],
    ['carbon',[.07,.115,.25],[.48,.397,-2.40]],
  ],
});
const PALETTE={
  carbon:{color:'#141922',roughness:.48,metalness:.15},
  metal:{color:'#c5d1d5',roughness:.23,metalness:.82},
  accent:{color:'#d9e5ee',roughness:.48,metalness:.28},
  gold:{color:'#c4a35d',roughness:.28,metalness:.76},
};
function signaturePieces(parent,name,pieces) {
  const byMaterial=new Map();
  for(const [key,[w,h,d],[x,y,z],yaw] of pieces){
    const g=new THREE.BoxGeometry(w,h,d);
    if(yaw)g.rotateY(yaw);
    g.translate(x,y,z);
    if(!byMaterial.has(key))byMaterial.set(key,[]);
    byMaterial.get(key).push(g);
  }
  for(const [key,parts] of byMaterial){
    const mesh=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial(PALETTE[key]));
    mesh.name=`motors-${name}-${key}`;
    parent.add(mesh);
    parts.forEach(g=>g.dispose());
  }
}
export function addMotorsBodyDetail(mesh,config){
  const name=config.motors?.skin;
  const pieces=signatures[name];
  if(!pieces)return;
  const group=new THREE.Group();group.name=`motors-${name}-signature`;
  (mesh.userData.motionRig?.body||mesh).add(group);
  signaturePieces(group,name,pieces);
  if(name==='bike'){
    const turnMaterial=new THREE.MeshBasicMaterial({color:'#5a4416',toneMapped:false});
    const lenses=[];
    for(const x of [-.29,.29]){
      for(const z of [.82,-1.20]){
        const bulb=new THREE.Mesh(new THREE.BoxGeometry(.10,.052,.049),turnMaterial);
        bulb.name=`sting-${x<0?'left':'right'}-${z>0?'front':'rear'}-indicator`;
        bulb.position.set(x,z>0?.94:.96,z);
        // x remains bike-local so the shared signal controller can route it.
        group.add(bulb);lenses.push(bulb);
      }
    }
    mesh.userData.lights.indicatorMaterial=turnMaterial;
    mesh.userData.lights.indicators=lenses;
  }

  // The deck gear follows the moving lid installed by Bundle 2, instead of
  // hanging in the air when the trunk swings. The baseline also supports a
  // painted liftback without a hinge, so this helper doesn't own panel code.
  if(['drift','hyper'].includes(name)){
    const lid=mesh.userData.doors?.trunk?.group;
    const start=lid?.position||{x:0,y:0,z:0};
    const z=-2.05-start.z,y=(name==='drift'?1.15:1.06)-start.y;
    signaturePieces(lid||group,`${name}-deck`,[
      ['carbon',[1.40,.046,.20],[0-start.x,y,z]],
      ['metal',[.053,.20,.065],[-.48-start.x,y-.10,z]],
      ['metal',[.053,.20,.065],[.48-start.x,y-.10,z]],
    ]);
  }
}
