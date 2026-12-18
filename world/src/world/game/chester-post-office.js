import { Group, Mesh, PlaneGeometry } from 'three';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';

const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
export const CHESTER_POST_OFFICE=Object.freeze({
  id:'chester-post-office',label:'Chester Post Office',x:-124,z:-244,
  approach:Object.freeze({x:-124,z:-234.85}),
  visitor:Object.freeze({x:-124,z:-245.25}),
});

export function buildChesterPostOffice(){
  const s=CHESTER_POST_OFFICE,{x,z}=s;
  const root=new Group(),batch=new Group(),colliders=[],grounds=[];
  root.name=s.id;
  const brick=material('#95674f',{map:chesterFinish('brick'),roughness:.93});
  const limestone=material('#e1ceab',{roughness:.88});
  const walk=material('#a8a4a0',{roughness:.93});
  const blue=material('#233e5a',{roughness:.62,metalness:.21});
  const bronze=material('#86674c',{roughness:.67,metalness:.25});
  const glass=material('#617c88',{roughness:.24,metalness:.24});
  const tile=material('#b4a68d',{map:chesterFinish('limestone'),roughness:.88});
  const warm=material('#ffead0',{emissive:'#ffda9e',emissiveIntensity:.58});
  const paper=material('#e7ded1',{roughness:1});
  const tag=n=>s.id+'-'+n;
  function part(n,X,Y,Z,W,H,D,m){
    const o=box(W,H,D,m,[X,Y,Z]);o.name=tag(n);
    if(m.map)projectChesterUV(o.geometry,1.92);
    batch.add(o);
  }
  function solid(n,X,Y,Z,W,H,D,m){
    part(n,X,Y,Z,W,H,D,m);
    colliders.push({...rect(X,Z,W,D),minY:Y-H/2,maxY:Y+H/2,tag:tag(n)});
  }
  function floor(n,X,Z,W,D,y,m){
    part(n,X,y-.023,Z,W,.046,D,m);
    grounds.push({...rect(X,Z,W,D),y,top:y,tag:tag(n)});
  }
  function sign(n,line,X,Y,Z,W,H){
    const o=new Mesh(new PlaneGeometry(W,H),readableSignMaterial(line,{bg:'#233e5a',fg:'#fff6df'}));
    o.name=tag(n);o.position.set(X,Y,Z);root.add(o);
  }
  floor('saluda-sidewalk-link',x,-237.28,2.50,5.05,.079,walk);
  floor('entry-apron',x,-239.44,9.3,2.05,.10,limestone);
  floor('lobby-floor',x,z,12,8.8,.14,tile);
  part('lobby-runner',x,.146,z+.37,2.43,.008,6.87,blue);
  solid('back-wall',x,2.09,z-4.4,12,3.9,.28,brick);
  for(const d of [-1,1]){
    solid('side-wall',x+d*6,2.09,z,.28,3.9,8.8,brick);
    solid('entry-column',x+d*1.55,1.73,z+4.44,.37,3.22,.48,limestone);
    solid('front-sill',x+d*3.89,.46,z+4.4,4.22,.63,.27,brick);
    solid('front-window',x+d*3.89,1.67,z+4.4,4.22,1.8,.18,glass);
    solid('front-header',x+d*3.89,3.25,z+4.4,4.22,1.44,.27,brick);
    for(const o of [2.05,3.90,5.79])part('front-window-frame',x+d*o,1.68,z+4.51,.115,1.86,.15,limestone);
    solid('lobby-writing-shelf',x+d*4.8,.59,z+1.4,.8,.9,2.85,bronze);
    part('envelope-stack',x+d*4.79,1.05,z+1.4,.36,.028,.22,paper);
  }
  part('roof',x,4.14,z,12.68,.31,9.5,blue);
  part('front-cornice',x,3.98,z+4.63,12.69,.24,.5,limestone);
  part('entry-canopy',x,3.05,z+5.06,5.02,.17,1.85,blue);
  part('canopy-light',x,2.92,z+5.01,1.6,.075,.19,warm);
  for(const X of [x-3.4,x+3.4])part('lobby-light',X,3.92,z,2.43,.08,.21,warm);
  solid('walkup-postbox',x-3.25,.69,z+4.94,.67,1.17,.52,blue);
  part('postbox-letter-slot',x-3.25,.95,z+5.22,.43,.075,.036,bronze);
  solid('visitor-counter',x,.64,z-3.22,6.55,1.0,.97,bronze);
  part('counter-edge',x,1.17,z-3.22,6.85,.12,1.13,limestone);
  for(const side of [-1,1])for(let row=0;row<3;row++)for(let c=0;c<6;c++){
    const X=x+side*(2.79+c*.39),Y=1.02+row*.37;
    part('postal-box',X,Y,z-4.2,.365,.342,.12,blue);
    part('postal-box-tag',X,Y+.056,z-4.130,.105,.045,.022,limestone);
  }
  sign('front-sign','CHESTER POST OFFICE',x,3.58,z+4.57,6.13,.69);
  sign('counter-sign','POSTAL COUNTER',x,2.44,z-4.24,3.43,.58);
  mergeGroupByMaterial(batch);root.add(batch);
  return {root,colliders,grounds,roads:[],buildings:[{x,z,w:12,d:8.8,label:s.label}],
    clearings:[rect(x,-241.7,13.1,15)],
    rooms:[{...rect(x,z,11.73,8.57),ceiling:3.97}],
    places:[{id:s.id,...s.visitor,radius:1.55,action:'Read the Chester Post Office counter sign',
      text:'Chester Post Office · Saluda Street. Public postal boxes and writing counters are along the lobby walls.'}],
  };
}
