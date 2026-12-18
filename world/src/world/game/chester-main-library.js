import { Group, Mesh, PlaneGeometry } from 'three';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';

const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});

export const CHESTER_MAIN_LIBRARY=Object.freeze({
  id:'chester-main-library',label:'Chester Main Library',x:-241,z:-174,
  approach:Object.freeze({x:-241,z:-162.2}),
  visitor:Object.freeze({x:-241,z:-175.2}),
});

export function buildChesterMainLibrary() {
  const s=CHESTER_MAIN_LIBRARY,{x,z}=s;
  const root=new Group(),batch=new Group(),colliders=[],grounds=[];
  root.name=s.id;
  const brick=material('#a2725f',{map:chesterFinish('brick'),roughness:.91});
  const stone=material('#d7c49f',{roughness:.91});
  const path=material('#aea994',{roughness:.94});
  const accent=material('#34554e',{roughness:.81});
  const oak=material('#765036',{roughness:.82});
  const glass=material('#6a8a91',{roughness:.28,metalness:.19});
  const rug=material('#596856',{roughness:1});
  const glow=material('#fff0c7',{emissive:'#fcd59b',emissiveIntensity:.65});
  const books=['#a54d3c','#487576','#caa76b','#37415c'].map(c=>material(c,{roughness:.92}));
  const tag=n=>s.id+'-'+n;
  function part(n,X,Y,Z,W,H,D,m) {
    const o=box(W,H,D,m,[X,Y,Z]);o.name=tag(n);
    if(m.map)projectChesterUV(o.geometry,2.05);
    batch.add(o);
  }
  function wall(n,X,Y,Z,W,H,D,m) {
    part(n,X,Y,Z,W,H,D,m);
    colliders.push({...rect(X,Z,W,D),minY:Y-H/2,maxY:Y+H/2,tag:tag(n)});
  }
  function floor(n,X,Z,W,D,y,m) {
    part(n,X,y-.023,Z,W,.046,D,m);
    grounds.push({...rect(X,Z,W,D),y,top:y,tag:tag(n)});
  }
  function sign(n,text,X,Y,Z,W,H) {
    const o=new Mesh(new PlaneGeometry(W,H),readableSignMaterial(text,{bg:'#24413c',fg:'#fff4d4',width:768,height:192}));
    o.name=tag(n);o.position.set(X,Y,Z);root.add(o);
  }
  floor('center-street-walk',x,-165.05,2.38,6.0,.08,path);
  floor('entry-landing',x,-168.38,5.0,1.42,.107,stone);
  floor('reading-floor',x,z,14,10.1,.14,stone);
  part('reading-carpet',x,.145,z-1.24,3.05,.008,5.55,rug);
  wall('back-wall',x,2.14,z-5,14,4,.24,brick);
  for(const dir of [-1,1]){
    wall('side-wall',x+dir*7,2.14,z,.24,4,10,brick);
    const face=z+5;
    wall('window-base',x+dir*4.15,.45,face,5.7,.62,.25,brick);
    wall('window-glass',x+dir*4.15,1.71,face,5.7,1.89,.19,glass);
    wall('window-header',x+dir*4.15,3.43,face,5.7,1.53,.25,brick);
    for(const d of [1.38,3.14,5.04,6.88])part('window-mullion',x+dir*d,1.72,face+.12,.15,2.10,.18,stone);
    part('window-sill',x+dir*4.15,.79,face+.16,5.68,.13,.39,stone);
    part('entry-jamb',x+dir*1.31,1.57,face+.15,.21,2.85,.4,accent);
    const X=x+dir*5.8;
    wall('bookcase',X,1.06,z-2.7,.75,1.85,3.48,oak);
    for(let row=0;row<3;row++) {
      part('bookcase-shelf',X,.44+row*.47,z-2.7,.8,.08,3.51,oak);
      for(let i=0;i<11;i++)part('book',X-dir*.18,.63+row*.47,z-4.08+i*.27,.31,.27+(i%3)*.04,.16,books[(i+row)%books.length]);
    }
    wall('reading-table',x+dir*3.2,.52,z-.55,1.36,.76,1.63,oak);
    for(const Z of [z-1.7,z+.6])wall('reading-chair',x+dir*3.2,.40,Z,.68,.52,.64,accent);
    part('ceiling-light',x+dir*3.55,3.91,z,2.68,.09,.24,glow);
  }
  part('entry-transom',x,3.53,z+5,2.8,1.2,.28,accent);
  part('roof',x,4.25,z,14.63,.32,10.64,accent);
  part('roof-cornice',x,4.16,z+5.22,14.48,.27,.39,stone);
  part('entry-canopy',x,2.98,z+5.70,4.75,.17,1.83,accent);
  part('entry-light',x,2.86,z+5.40,2.45,.076,.19,glow);
  sign('front-sign','CHESTER MAIN LIBRARY',x,3.56,z+5.18,6.55,.64);
  wall('visitor-board-body',x,1.07,z-3.9,1.75,1.86,.23,oak);
  sign('visitor-board','READ · LEARN · EXPLORE',x,1.42,z-3.77,1.56,.48);
  mergeGroupByMaterial(batch);root.add(batch);
  return {
    root,colliders,grounds,roads:[],buildings:[{x,z,w:14,d:10,label:s.label}],
    clearings:[rect(x,-169.95,14.8,18.65)],
    rooms:[{...rect(x,z,13.76,9.77),ceiling:4.04}],
    places:[{id:s.id,...s.visitor,radius:1.6,action:'Read the Main Library welcome board',
      text:'Chester Main Library · 100 Center Street. Browse the reading room and explore local stories.'}],
  };
}
