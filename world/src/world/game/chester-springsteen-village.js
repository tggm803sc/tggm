import * as THREE from 'three';
import { chesterFinish } from './chester-residential-materials.js';
import { readableSignMaterial } from './meshes.js';

// Original compressed interpretation, not the footprint of the actual houses:
// SCDAH Gadsden–Lancaster survey (HC12001), pp. 28, 47, 49 and fig. 18.
export const CHESTER_SPRINGSTEEN=Object.freeze({
  id:'springsteen-mill-village',label:'Springsteen Mill Village',
  marker:Object.freeze({x:-276,z:73.65,y:.07,radius:1.9}),
  house:Object.freeze({x:-287,z:61,entry:Object.freeze({x:-287,z:68.05}),exhibit:Object.freeze({x:-287,z:61,y:.16,radius:1.6})}),
  sidewalk:Object.freeze({x:-175.1,z:74.4,y:.10}),
  bounds:Object.freeze({minX:-325,maxX:-174.9,minZ:51.3,maxZ:76}),
});
const C=CHESTER_SPRINGSTEEN;
const centers=[-320,-309,-298,-287,-276,-265,-254];
const palettes=[0xbaa98b,0xa6ada2,0xc4bcab,0xcab89b];
const geom=new THREE.BoxGeometry(1,1,1);
const knob=new THREE.SphereGeometry(1,8,6);
const crown=new THREE.IcosahedronGeometry(1,1);
const textures=new Map();
function finish(kind,u=1,v=1){
  if(!textures.has(kind)){const m=chesterFinish(kind).clone();m.repeat.set(u,v);m.needsUpdate=true;textures.set(kind,m);}
  return textures.get(kind);
}
const material=(color,map=null)=>new THREE.MeshStandardMaterial({color,...(map?{map}:{}),roughness:.87});
const bounds=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
const gables=new THREE.ShapeGeometry(new THREE.Shape().moveTo(-3.8,0).lineTo(3.8,0).lineTo(0,2.4).closePath());
export function buildChesterSpringsteenVillage() {
  const root=new THREE.Group(); root.name='chester-springsteen-mill-village';
  const colliders=[],grounds=[],buildings=[],batches=new Map();
  const records=palettes.map(c=>material(c,finish('clapboard',4,4)));
  const timber=material(0x654530,finish('clapboard',4,4));
  const trim=material(0xdfd4b9),brick=material(0xad7660,finish('brick',3,4));
  const shingle=material(0x666366,finish('shingles',4,4));
  const pathway=material(0xb7a997,finish('concrete',3,3)),plaster=material(0xdbcbaf);
  const glass=material(0x527788), metal=material(0x484747),leaf=material(0x485b32),green=material(0x687b41);
  function emit(m,x,y,z,w,h,d,a=0,g=geom){
    let rows=batches.get(m);if(!rows){rows=new Map();batches.set(m,rows);}
    if(!rows.has(g))rows.set(g,[]);
    rows.get(g).push([x,y,z,w,h,d,a]);
  }
  function solid(tag,x,y,z,w,h,d){colliders.push({...bounds(x,z,w,d),minY:y-h/2,maxY:y+h/2,tag:'chester-springsteen-'+tag});}
  function flat(tag,m,x,z,w,d,top){
    emit(m,x,top-.045,z,w,.09,d);
    grounds.push({...bounds(x,z,w,d),top,y:top,tag:'chester-springsteen-'+tag});
  }
  function plaque(lines,x,y,z,w,h){
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(w,h),readableSignMaterial(lines.join('\n'),{
      width:1024,height:384,bg:'#2f3028',fg:'#f5ddab',
    })); sign.position.set(x,y,z);root.add(sign);
  }
  flat('saluda-link',pathway,-250.3,74.4,150.4,2.42,.07);
  flat('marker-pad',pathway,-276,72.65,4.35,2.05,.075);
  emit(timber,-277.45,.65,72.05,.13,1.30,.13);
  emit(timber,-274.55,.65,72.05,.13,1.30,.13);
  emit(timber,-276,1.16,72.05,3.20,.67,.13);
  plaque(['SPRINGSTEEN MILL VILLAGE','WHITE STREET • HERITAGE WALK'],-276,1.16,72.122,3.06,.57);
  solid('site-marker',-276,1,72.05,3.2,2,.25);
  for(let index=0;index<centers.length;index++){
    const x=centers[index],z=61;
    const open=x===C.house.x;
    const color=records[index%records.length],w=7.4,d=8.1;
    buildings.push({id:open?'springsteen-model-home':'springsteen-cottage-'+index,...bounds(x,z,8,12),height:5.8});
    flat('porch',timber,x,66.00,7.42,1.86,.15);
    // Toe of each compact staircase is clear of the pedestrian path.
    for(let i=0;i<3;i++)flat('step',trim,x,67.01+i*.24,1.85,.27,.125-i*.037);
    const walkX=index===4?x+2.67:x;
    if(index===4){
      flat('yard-path',pathway,walkX,70.75,1.15,6.1,.044);
      flat('yard-path',pathway,x+1.35,68.1,3.75,1.15,.048);
    } else flat('yard-path',pathway,walkX,70.55,1.45,5.9,.044);
    for(const side of [-1,1]){
      for(const px of [1.25,3.45]){
        emit(trim,x+px*side,1.48,66.76,.135,2.76,.135);
        solid('porch-post',x+px*side,1.48,66.76,.135,2.76,.135);
      }
      for(const y of [.57,1.08])emit(trim,x+side*2.35,y,66.76,2.24,.085,.075);
      for(let k=0;k<7;k++)emit(trim,x+side*(1.34+k*.32),.82,66.76,.055,.54,.068);
      solid('porch-rail',x+side*2.35,.84,66.76,2.24,1.04,.10);
      const wx=x+side*2.37;
      emit(trim,wx,1.86,65.09,1.38,1.53,.12);
      emit(glass,wx,1.88,65.17,1.10,1.23,.052);
      emit(trim,wx,1.88,65.21,1.16,.061,.033);
      emit(trim,wx,1.88,65.21,.053,1.25,.033);
      emit(brick,x+side*3.06,.15,65.20,.50,.30,.42);
    }
    emit(shingle,x,2.94,66.03,7.96,.15,2.28);
    emit(trim,x,2.84,67.16,8,.17,.13);
    const tilt=Math.atan(2.4/3.82);
    for(const side of [-1,1])emit(shingle,x+side*1.97,4.29,z,Math.hypot(4,2.52),.18,8.72,-side*tilt);
    for(const [dz,rot] of [[4.06,0],[-4.06,Math.PI]]){
      const gable=new THREE.Mesh(gables,color);gable.position.set(x,3.10,z+dz);gable.rotation.y=rot;root.add(gable);
    }
    // Small rear ell gives the row its documented vernacular plan rhythm.
    const ax=x+(index%2?2.33:-2.33);
    emit(color,ax,1.28,55.6,3.04,2.56,2.8);
    for(const s of [-1,1])emit(shingle,ax+s*.72,2.83,55.58,1.72,.12,3.13,-s*.39);
    emit(brick,x-2.43,4.78,59.73,.71,2.32,.76);
    emit(trim,x-2.43,5.95,59.73,.86,.15,.92);
    solid('rear-ell',ax,1.32,55.6,3.04,2.64,2.8);
    if(open){
      flat('model-home-floor',timber,x,z,7.30,8.1,.16);
      for(const side of [-1,1]){
        emit(color,x+side*3.60,1.58,z,.23,3.1,d);
        solid('model-side-wall',x+side*3.60,1.58,z,.23,3.13,d);
        emit(plaster,x+side*3.47,1.57,z,.033,2.85,d-.18);
        emit(color,x+side*2.38,1.58,65.04,2.63,3.12,.22);
        solid('model-door-wall',x+side*2.38,1.58,65.04,2.63,3.12,.22);
      }
      emit(color,x,2.82,65.04,2.23,.67,.23);
      emit(color,x,1.58,57.03,w,3.1,.22);
      solid('model-back-wall',x,1.58,57.03,w,3.1,.22);
      emit(plaster,x,1.57,57.17,w-.22,2.88,.033);
      emit(timber,x-2.4,1.25,61.3,1.4,2.18,.55);solid('model-display',x-2.4,1.25,61.3,1.4,2.18,.55);
      emit(timber,x+2.35,.91,60.75,1.40,.20,1.16);
      for(const s of [-1,1])for(const j of [-1,1])emit(timber,x+2.35+s*.62,.56,60.75+j*.47,.075,.61,.075);
      solid('model-table',x+2.35,.59,60.75,1.40,1.04,1.16);
      emit(metal,x+2.48,.99,58.18,.65,1.70,.50);
      solid('model-stove',x+2.48,.99,58.18,.65,1.70,.50);
      plaque(['LIFE IN A MILL COTTAGE','AN INTERPRETIVE MODEL HOME'],x,2.02,57.225,4.9,1.55);
    }else{
      emit(color,x,1.55,z,w,3.1,d);solid('cottage',x,1.55,z,w,3.1,d);
      emit(timber,x,1.31,65.07,1.49,2.60,.09);
      emit(trim,x+.48,1.14,65.16,.057,.057,.057,0,knob);
    }
    // Tight garden beds and yard trees; none cuts across the walk/porches.
    const tx=x+4.59;
    emit(timber,tx,1.12,69.16,.19,2.24,.22);
    emit(leaf,tx,2.76,69.16,1.32,1.18,1.30,0,crown);
    emit(green,tx+.56,2.90,69.24,.71,.82,.76,0,crown);
    solid('yard-tree',tx,1.12,69.16,.19,2.24,.22);
    for(let i=0;i<3;i++)emit(green,x-2.5+i*.75,.31,68.54,.42,.34,.35,0,crown);
  }
  for(const [m,shapes] of batches)for(const [g,items] of shapes){
    const mesh=new THREE.InstancedMesh(g,m,items.length),o=new THREE.Object3D();
    items.forEach(([x,y,z,w,h,d,a],i)=>{
      o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.z=a;o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
    });mesh.computeBoundingSphere();root.add(mesh);
  }
  return {root,grounds,colliders,buildings,clearings:[C.bounds],
    room:{...bounds(C.house.x,C.house.z,7.0,7.8),ceiling:3.09},
    places:[{id:C.id,...C.marker,action:'Read the Springsteen Mill Village marker',
      text:'Springsteen Mill Village · Closely spaced frame homes along Elliott, White, and Springs Streets housed workers from Springsteen Mill. The village grew most rapidly between 1910 and 1917.'},
    {id:'springsteen-model-home',...C.house.exhibit,action:'Read the Springsteen cottage exhibit',
      text:'Springsteen Mill cottage · An interpretive interior inspired by small early-twentieth-century mill homes, not a reconstruction of an individual residence. Closely spaced lots held modest frame dwellings with gabled roofs and front porches.'}]};
}
