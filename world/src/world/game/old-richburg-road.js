import * as THREE from 'three';
import {box,material,mergeGroupByMaterial,readableSignMaterial} from './meshes.js';
import {addSignedRoadRibbon} from './exit13-i85.js';
import {chesterFinish,projectChesterUV} from './chester-residential-materials.js';

// Original compressed East approach. SCDOT identifies S-56 as Old Richburg
// Road and its junction with SC-901 as an all-way stop, not a highway merge.
// https://www.scdot.org/inside/SCDOTPress/2026/-scdot-to-implement-new-traffic-pattern-at-richburg-intersection.html
const path=(...pairs)=>Object.freeze(pairs.map(([x,z])=>Object.freeze({x,z})));
export const OLD_RICHBURG_ROAD=Object.freeze({
  out:path([107,273],[140,273],[167,274],[193,274],[218,274]),
  local:path([218,274],[229,273],[238,270],[242,265],[242,260],[237,254],[228,250],[218,249]),
  back:path([218,249],[195,249],[169,247],[140,248],[107,248]),
  width:8.8,label:'S-56 · Old Richburg Road',
});

export function mountOldRichburgRoad(root,{roads,grounds,colliders,asphalt,mobile=false}){
  const route=OLD_RICHBURG_ROAD,feature=new THREE.Group(),batch=new THREE.Group();
  feature.name='old-richburg-road';
  const grass=material('#465b3c'),steel=material('#818781',{metalness:.32});
  const stone=material('#ada69a',{roughness:.94,map:chesterFinish('concrete')});
  const brick=material('#95634b',{roughness:.96,map:chesterFinish('brick')});
  const board=material('#c0b491',{roughness:.9,map:chesterFinish('clapboard')});
  const roof=material('#484b45'),glass=material('#517078',{roughness:.36});
  const stripe=new THREE.MeshBasicMaterial({color:'#eddfc2'}),center=new THREE.MeshBasicMaterial({color:'#d3a559'});
  function part(name,x,y,z,w,h,d,mat){
    const m=box(w,h,d,mat,[x,y,z]);m.name='old-richburg-'+name;
    if(mat.map) projectChesterUV(m.geometry,2.1);
    batch.add(m);
  }
  function floor(name,x,z,w,d,y,mat){
    part(name,x,y-.06,z,w,.12,d,mat);
    grounds.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,y,top:y,tag:'old-richburg-'+name});
  }
  function sign(name,lines,x,z,yaw,w=5){
    part(name+'-post',x,1.22,z,.12,2.44,.12,steel);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,1.18),
      readableSignMaterial(lines,{bg:'#194b37',fg:'#fff4da',width:768,height:192}));
    m.position.set(x,2.38,z);m.rotation.y=yaw;m.name='old-richburg-'+name;
    m.userData.tggSignText=lines;feature.add(m);
  }
  floor('verge',211,261,95,116,0,grass);
  part('distant-verge',274,-.07,263,84,.12,140,grass);
  const ribbon=new THREE.Group(),offset=grounds.length;
  for(const [p,n] of [[route.out,route.label],[route.local,'Richburg village turnaround'],[route.back,'Old Richburg Road · I-77 return']])
    addSignedRoadRibbon(ribbon,roads,grounds,asphalt,{path:p,width:route.width,label:n,skipStart:4,skipEnd:4});
  ribbon.position.y=.004;feature.add(ribbon);
  for(let i=offset;i<grounds.length;i++){grounds[i].y+=.004;grounds[i].top+=.004;}
  for(const p of [[180,274,25],[206,274,23]]){
    const [x,z,w]=p;
    // Road-edge marks are supplied by the ribbon. Add center lines only on
    // near-straight runs so no decorative mark crosses a driveway.
    for(const k of [-1,1])part('center-mark',x,.108,z+k*.13,w,.012,.075,center);
  }
  floor('visitor-layby',206,278.7,20,4.8,.095,asphalt);
  floor('public-walk',208,282.6,28,3,.141,stone);
  for(const x of [200,203.2,206.4,209.6,212.8])
    part('parking-line',x,.106,279.9,.079,.012,2.1,stripe);
  for(const [i,x,w,finish] of [[0,201,9.5,brick],[1,214,11,board]]){
    const z=288.9,d=7.2;
    part('frontage-'+i,x,2.45,z,w,4.6,d,finish);
    colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,maxY:5.15,tag:'old-richburg-frontage'});
    part('cornice',x,4.67,z,w+.36,.28,d+.38,stone);
    part('roof',x,4.88,z,w+.52,.17,d+.54,roof);
    part('awning',x,3.08,z-d/2-.35,w-.5,.13,.94,roof);
    for(const s of [-1,1])part('window',x+s*w*.25,1.94,z-d/2-.031,w*.27,1.64,.056,glass);
    part('door',x,1.2,z-d/2-.039,1.07,2.16,.066,roof);
    part('door-window',x,1.49,z-d/2-.082,.73,1.22,.029,glass);
  }
  sign('exit-guide','OLD RICHBURG RD / S-56',144,279.4,-Math.PI/2,6.4);
  sign('welcome','RICHBURG\nCHESTER COUNTY',212,281.4,Math.PI,5.7);
  sign('turnaround','SC-901 / MAIN ST\nVILLAGE TURNAROUND',245.5,271,-Math.PI/2,6.7);
  sign('return-guide','I-77 SOUTH\nEXIT 62 RETURN',148,242.2,Math.PI/2,5.5);

  const n=mobile?34:58, matrix=new THREE.Matrix4();
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.14,.24,1,6),material('#6a503a'),n);
  const pines=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,mobile?6:8),material('#385640'),n);
  for(let i=0;i<n;i++){
    const x=171+(i*37%108),z=i%2?300+(i*13%14):221+(i*17%18),h=5.8+(i%7)*.63;
    trunks.setMatrixAt(i,matrix.makeScale(1,h*.74,1).setPosition(x,h*.37,z));
    pines.setMatrixAt(i,matrix.makeScale(1.58,h*.83,1.57).setPosition(x,h*.70,z));
  }
  trunks.computeBoundingSphere();pines.computeBoundingSphere();
  mergeGroupByMaterial(batch);feature.add(batch,trunks,pines);root.add(feature);
  return {building:{x:207,z:289,w:25,d:8,label:'Richburg village frontage'},
    marker:{x:212,z:274,label:'Old Richburg Road · S-56',kind:'nav',color:'#7cf6c9'}};
}
