import * as THREE from 'three';
import { box, material, objectiveRing, signBoard } from './meshes.js';
import { TRU_FEST_CHECK_IN, TRU_FEST_MIC } from '../tru-fest-headliner.js';

/** Show-specific LED/crowd visuals on the authored stage front, not flash FX.
 * Instanced silhouettes stay outside the playable corridor and add two draws. */
export function buildTruFestFloor(root,settings={}){
  const low=!!settings?.mobile||settings?.id==='mobile-low';
  const group=new THREE.Group();group.name='tru-fest-live-stage';group.visible=false;
  const poster=signBoard('TRU GO GETTA FEST','MERIDIAN FIELD · INDEPENDENT HEADLINER',
    {width:5.8,height:1.1,color:'#ffd899',background:'#22162c'});
  poster.position.set(0,3.22,-5.89);group.add(poster);
  const marker=objectiveRing(.48);marker.name='tru-fest-live-mic-mark';
  marker.position.set(TRU_FEST_MIC.x,.019,TRU_FEST_MIC.z);group.add(marker);
  const dark=material('#24202c',{roughness:.77}),steel=material('#898897',{metalness:.62,roughness:.51});
  for(const [w,h,d,x,y,z,mat] of [
    [.28,.03,.28,0,.02,-2.72,dark],[.035,1.23,.035,0,.63,-2.72,steel],
    [.08,.083,.18,0,1.23,-2.66,dark],
  ])group.add(box(w,h,d,mat,[x,y,z]));
  const bulbMat=material('#68d2af',{emissive:'#68d2af',emissiveIntensity:.42,toneMapped:false});
  const meter=[];
  for(let i=0;i<3;i++){
    const bar=box(.52,.11,.04,bulbMat.clone(),[(i-1)*.66,2.50,-5.27]);
    meter.push(bar);group.add(bar);
  }
  const crowdCount=low?12:24;
  const bod=new THREE.InstancedMesh(new THREE.CapsuleGeometry(.19,.39,2,6),material('#363047'),crowdCount);
  const head=new THREE.InstancedMesh(new THREE.SphereGeometry(.125,6,5),material('#845943'),crowdCount);
  const carrier=new THREE.Object3D();
  for(let i=0;i<crowdCount;i++){
    const x=(i%2===0?-1:1)*(4.2+Math.floor(i/8)*.48+Math.sin(i*8.2)*.20);
    const z=.45+Math.floor((i%8)/2)*.87;
    carrier.position.set(x,1.02,z);carrier.updateMatrix();bod.setMatrixAt(i,carrier.matrix);
    carrier.position.set(x,1.51,z);carrier.updateMatrix();head.setMatrixAt(i,carrier.matrix);
  }
  group.add(bod,head); root.add(group);
  const desk=objectiveRing(.48);
  desk.name='tru-fest-check-in';desk.position.set(TRU_FEST_CHECK_IN.x,.016,TRU_FEST_CHECK_IN.z);
  root.add(desk);desk.visible=false;
  function update({available=false,set=null,cue=null,completed=false}={}){
    desk.visible=available&&!set;
    group.visible=!!set||completed;
    marker.visible=set?.phase==='checked-in'||set?.phase==='played';
    bod.visible=head.visible=set?.phase==='playing'||set?.phase==='played';
    for(const [i,bar] of meter.entries()){
      bar.material.color.set(completed||set?.songs[i]?.hit ? '#80d5ae' :
        i===cue ? '#ffce80' : '#493553');
      if(bar.material.emissive)bar.material.emissive.copy(bar.material.color);
    }
  }
  return {update};
}
