/** Chester civic landmarks, modeled from historical records, compressed to the game street grid.
 * City Hall/Opera House: SCDAH NRHP 73001704, https://www.nationalregister.sc.gov/chester/S10817712007/index.htm
 * Courthouse: SCDAH inventory, https://www.nationalregister.sc.gov/chester/S10817712006/pages/S1081771200601.htm
 * Monument Square reference: https://www.chestersc.org/219/Downtown
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';

export const CHESTER_BURR_ROCK = Object.freeze({x:-191,z:-144,approachX:-191,approachZ:-141.8,approach:Object.freeze({x:-191,z:-141.8}),radius:1.35});
export const CHESTER_OPERA_HOUSE = Object.freeze({x:-228,z:-120,heading:2.292,width:13.3,depth:9.6});
const palette={
  brick:new THREE.MeshStandardMaterial({color:'#d3a089',map:chesterFinish('brick'),roughness:.88}),
  trim:new THREE.MeshStandardMaterial({color:'#ded3ba',map:chesterFinish('limestone'),roughness:.91}),
  slate:new THREE.MeshStandardMaterial({color:'#54534d',map:chesterFinish('shingles'),roughness:.89}),
  dark:new THREE.MeshStandardMaterial({color:'#38392f',roughness:.73}),
  metal:new THREE.MeshStandardMaterial({color:'#b39458',roughness:.57,metalness:.49}),
  glass:new THREE.MeshStandardMaterial({color:'#485f60',roughness:.31,metalness:.21}),
  ivory:new THREE.MeshStandardMaterial({color:'#e1c78d',roughness:.77}),
};
function label(group,name,lines,x,y,z,w,h) {
  let map=null;
  if(typeof document!=='undefined'){
    const c=document.createElement('canvas');c.width=512;c.height=lines.length===1?110:224;
    const ctx=c.getContext('2d');
    if(ctx){
      ctx.fillStyle='#322c24';ctx.fillRect(0,0,c.width,c.height);
      ctx.strokeStyle='#af8d51';ctx.lineWidth=5;ctx.strokeRect(8,8,c.width-16,c.height-16);
      const dy=(c.height-24)/lines.length;
      for(let i=0;i<lines.length;i++){
        ctx.font=(i===0?'bold ':'')+(lines.length===1?55:i===0?41:26)+'px Georgia, serif';
        ctx.fillStyle=i===0?'#ffe6a1':'#f3dfbc';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(lines[i],c.width/2,14+(i+.5)*dy,c.width-32);
      }
      map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
    }
  }
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,color:map?0xffffff:0x65523b}));
  mesh.name=name;mesh.userData.inscription=lines.join('\n');mesh.position.set(x,y,z);group.add(mesh);return mesh;
}
function baker(site) {
  const bins=new Map();
  function add(kind,g,x=0,y=0,z=0,rotation=0,rotationZ=0) {
    if(palette[kind].map)projectChesterUV(g,kind==='brick'?1.12:1.4);
    if(g.index){const flat=g.toNonIndexed();g.dispose();g=flat;}
    g.clearGroups();g.rotateZ(rotationZ).rotateY(rotation).translate(x,y,z);
    if(!bins.has(kind))bins.set(kind,[]);bins.get(kind).push(g);
  }
  const box=(k,w,h,d,x,y,z,angle=0)=>add(k,new THREE.BoxGeometry(w,h,d),x,y,z,angle);
  function poly(k,points,z,depth=.06) {
    const shape=new THREE.Shape();
    for(const [i,[x,y]] of points.entries())i?shape.lineTo(x,y):shape.moveTo(x,y);
    shape.closePath();add(k,new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),0,0,z);
  }
  function arch(k,x,y,w,h,z,d=.06) {
    const pts=[[x-w/2,y],[x+w/2,y]];
    for(let step=0;step<=12;step++){
      const a=step*Math.PI/12;pts.push([x+w/2*Math.cos(a),y+h-w*.41+w*.41*Math.sin(a)]);
    }
    poly(k,pts,z,d);
  }
  function commit() {
    for(const[k,geos]of bins){
      const merged=mergeGeometries(geos);geos.forEach(g=>g.dispose());
      const mesh=new THREE.Mesh(merged,palette[k]);mesh.name='chester-opera-'+k;
      mesh.receiveShadow=true;mesh.castShadow=k==='brick';site.add(mesh);
    }
  }
  return {add,box,poly,arch,commit};
}

function opera(parent) {
  const site=new THREE.Group();site.name='chester-city-hall-opera-house';parent.add(site);
  const loc=CHESTER_OPERA_HOUSE;site.position.set(loc.x,.025,loc.z);site.rotation.y=loc.heading;
  const {add,box,poly,arch,commit}=baker(site);
  const z=4.36;
  // Three unequal masses: the clock tower, the gabled auditorium and the smaller wing.
  box('trim',13.30,.26,9.38,-.27,.13,0);
  box('brick',6.04,8.10,8.90,-.35,4.15,0);
  box('brick',3.19,7.04,8.40,4.16,3.63,-.14);
  box('brick',3.63,12.20,4.10,-4.58,6.21,2.70);
  box('brick',3.63,7.96,4.75,-4.58,4.08,-1.68);
  for(const [x,w,h,d]of [[-.35,6.16,8.12,8.95],[4.16,3.32,7.12,8.5],[-4.58,3.78,12.2,4.18]]){
    const dz=x<-4?2.7:x>0?-.14:0;
    for(const y of [.44,3.02,5.40,h-.16])box('trim',w,.088,d,x,y,dz);
    box('dark',w+.05,.15,d+.08,x,h+.07,dz);
  }
  poly('brick',[[-3.41,8.12],[2.69,8.12],[-.35,10.72]],-4.36,8.80);
  for(const a of [-1,1]){
    const dx=3.14,dY=2.65;
    add('slate',new THREE.BoxGeometry(Math.hypot(dx,dY),.19,9.14),-.35+a*dx/2,9.48,-.03,0,-a*Math.atan2(dY,dx));
    add('trim',new THREE.BoxGeometry(Math.hypot(dx,dY),.14,.24),-.35+a*dx/2,9.48,4.52,0,-a*Math.atan2(dY,dx));
  }
  box('slate',3.50,.23,8.70,4.16,7.34,-.14);
  // A square pyramidal roof and copper-colored finial finish the civic tower.
  add('slate',new THREE.ConeGeometry(2.78,3.20,4).rotateY(Math.PI/4),-4.58,13.91,2.70);
  add('metal',new THREE.SphereGeometry(.18,8,6),-4.58,15.63,2.70);
  for(const y of [8.96,10.44,11.93])box('trim',3.84,.115,4.28,-4.58,y,2.70);
  // Window surrounds step out beyond the masonry, with inset dark glazing and muntins.
  function opening(x,y,w,h,front=z) {
    arch('trim',x,y,w,h,front,.25);
    arch('dark',x,y+.08,w-.20,h-.19,front+.255,.03);
    arch('glass',x,y+.14,w-.33,h-.29,front+.291,.022);
    box('ivory',.040,h-.4,.027,x,y+h*.49,front+.323);
    box('ivory',w-.30,.042,.027,x,y+h*.47,front+.323);
    box('trim',w+.13,.13,.35,x,y-.035,front+.18);
  }
  for(const x of [-2.16,-.36,1.42])opening(x,5.56,1.25,2.05,4.45);
  for(const x of [-2.15,1.42])opening(x,1.13,1.46,1.53,4.45);
  for(const x of [3.45,4.86]){
    opening(x,1.00,1.03,1.81,4.06);opening(x,4.15,1.09,2.06,4.06);
  }
  opening(-4.58,6.32,1.22,2.03,4.76);
  opening(-4.58,9.08,1.01,1.18,4.76);
  opening(-.35,8.11,.84,.88,4.45);
  arch('trim',-.35,.31,2.19,2.46,4.46,.31);
  arch('dark',-.35,.33,1.89,2.28,4.785,.055);
  for(const x of [-.58,-.12])box('metal',.09,.48,.12,x,1.27,4.86);
  for(const x of [-3.25,2.56])box('trim',.14,2.40,.24,x,1.58,4.50);
  for(const [turn,dx,dz]of [[0,0,2.10],[Math.PI,0,-2.10],[Math.PI/2,1.87,0],[-Math.PI/2,-1.87,0]]){
    const gx=-4.58+dx,gz=2.70+dz;
    const oval=(kind,r,push)=>add(kind,new THREE.CircleGeometry(r,24),gx+Math.sin(turn)*push,11.24,gz+Math.cos(turn)*push,turn);
    oval('dark',.52,.017);oval('ivory',.458,.024);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,u=Math.sin(a)*.38,y=11.24+Math.cos(a)*.38;
      add('dark',new THREE.BoxGeometry(.034,.073,.019),gx+Math.cos(turn)*u,y,gz-Math.sin(turn)*u,turn,-a);
    }
    for(const [u,y,angle,h]of [[0,11.38,.58,.31],[.10,11.22,-1.17,.24]]){
      add('dark',new THREE.BoxGeometry(.037,h,.020),gx+Math.cos(turn)*u+Math.sin(turn)*.036,y,gz-Math.sin(turn)*u+Math.cos(turn)*.036,turn,angle);
    }
  }
  commit();
  label(site,'chester-city-hall-opera-house-sign',['CITY HALL  ·  OPERA HOUSE'],-.35,3.35,4.81,4.70,.57);
  label(site,'chester-opera-house-date',['1891'],-.35,9.02,4.57,.72,.33);
}

function monument(parent){
  const site=new THREE.Group();site.name='chester-aaron-burr-rock';parent.add(site);
  site.position.set(CHESTER_BURR_ROCK.x,.105,CHESTER_BURR_ROCK.z);
  const base=new THREE.Mesh(new THREE.BoxGeometry(1.95,.105,1.66),palette.trim);
  base.position.y=.044;site.add(base);
  const stone=new THREE.DodecahedronGeometry(1,1),pos=stone.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const scale=.93+.10*Math.sin(x*6.6+y*4.7+z*8.7)+.06*Math.cos(z*7.5-x*3.5);
    pos.setXYZ(i,x*.96*scale,Math.max(-.42,y*.74*scale),z*.68*scale);
  }
  stone.computeVertexNormals();projectChesterUV(stone,.85);
  const rock=new THREE.Mesh(stone,new THREE.MeshStandardMaterial({color:'#888375',map:chesterFinish('aggregate'),roughness:.93}));
  rock.position.y=.51;rock.rotation.y=-.26;rock.name='chester-burr-granite-boulder';rock.receiveShadow=true;site.add(rock);
  const title=label(site,'chester-aaron-burr-rock-plaque',['AARON BURR ROCK','MONUMENT SQUARE'],0,.65,.67,1.20,.44);
  title.rotation.x=-.16;
}

/** Grounded, collision-safe placement; existing courthouse portico stays on its original footprint. */
export function buildChesterCivicLandmarks(){
  const root=new THREE.Group();root.name='chester-civic-landmarks';
  opera(root);monument(root);
  const {x,z,width:w,depth:d}=CHESTER_OPERA_HOUSE;
  const envelope=new THREE.Box3().setFromObject(root.getObjectByName('chester-city-hall-opera-house'));
  const rock=CHESTER_BURR_ROCK;
  const colliders=[
    {minX:envelope.min.x,maxX:envelope.max.x,minZ:envelope.min.z,maxZ:envelope.max.z,minY:0,maxY:envelope.max.y,tag:'chester-opera-house'},
    {minX:rock.x-.87,maxX:rock.x+.87,minZ:rock.z-.66,maxZ:rock.z+.66,minY:.09,maxY:1.39,tag:'chester-burr-rock'},
  ];
  const grounds=[{minX:rock.x-.975,maxX:rock.x+.975,minZ:rock.z-.83,maxZ:rock.z+.83,y:.21,top:.21,tag:'chester-burr-plinth'}];
  return {root,colliders,grounds,buildings:[{x,z,w:w-.1,d:d-.1,label:'City Hall / Opera House (1891)'}],
    zones:[{x:rock.approachX,z:rock.approachZ,r:rock.radius,label:'Aaron Burr Rock'}]};
}

/** Append the datestone to the existing historically modeled courthouse, not a duplicate building. */
export function markChesterCourthouse(group) {
  const courthouse=group.getObjectByName('chester-county-courthouse');
  if(courthouse&&!courthouse.getObjectByName('chester-courthouse-1852-plaque')){
    label(courthouse,'chester-courthouse-1852-plaque',['1852  ·  CHESTER COUNTY'],0,10.42,4.01,2.70,.38);
  }
}

export function addChesterCivicLandmarks(group){
  group.add(buildChesterCivicLandmarks().root);
  markChesterCourthouse(group);
}
