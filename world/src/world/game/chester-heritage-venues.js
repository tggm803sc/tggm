/** Original, hand-lettered game murals and a playable downtown heritage stop.
 * Placements are authored for the compressed game map, not surveyed addresses.
 * No photographs, archived advertisements, or third-party textures are used. */
import * as THREE from 'three';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';

export const CHESTER_DREAMLAND = Object.freeze({
  id:'dreamland-little-theater',label:'Dreamland Little Theater',x:-268,z:-197,y:.08,radius:1.65,heading:Math.PI,
  entry:Object.freeze({x:-268,z:-200}),stage:Object.freeze({x:-268,z:-214}),
});
export const CHESTER_WALLY_PARK = Object.freeze({
  id:'wally-park-potting-shed',label:'Wally Park · The Potting Shed',x:-196,z:-181,radius:3.5,
});
const MURALS = Object.freeze([
  {id:'chester-mural-cola',title:'Coca-Cola · 1920s-inspired Chester wall art',theme:'cola',x:-188,z:-139,w:10.5,h:4.3},
  {id:'chester-mural-cotton',title:'Chester cotton harvest mural',theme:'cotton',x:-160,z:-139,w:10.5,h:4.3},
]);
const COLORS = {
  brick:material('#ae7661',{map:chesterFinish('brick'),roughness:.97}),
  darkBrick:material('#754a43',{map:chesterFinish('brick'),roughness:.95}),
  limestone:material('#c7b7a1',{map:chesterFinish('limestone'),roughness:.88}),
  paver:material('#9e8e7b',{map:chesterFinish('concrete'),roughness:.97}),
  timber:material('#735344',{map:chesterFinish('clapboard'),roughness:.86}),
  iron:material('#302f2e',{roughness:.65,metalness:.29}),
  creek:material('#568c96',{roughness:.25,metalness:.28}),
  pearl:new THREE.MeshBasicMaterial({color:'#b8d8d5'}),
  lamp:new THREE.MeshStandardMaterial({color:'#f6cf90',emissive:'#e6a14d',emissiveIntensity:.5,roughness:.6}),
};
function bounds(x,z,w,d,tag,y=0,maxY) {
  return {minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,y,top:y,tag,
    ...(maxY===undefined?{}:{minY:0,maxY})};
}

function drawMural(theme) {
  const fallback=()=>material(theme==='cola'?'#9d493b':'#776851',{roughness:.95,side:THREE.DoubleSide});
  if(typeof document==='undefined')return fallback();
  const canvas=document.createElement('canvas');
  canvas.width=768;canvas.height=320;
  const c=canvas.getContext('2d');
  if(!c)return fallback();
  const w=768,h=320;
  const tone=theme==='cola'?['#904436','#613a31','#e5c49e']:['#77664c','#524735','#e5d0a8'];
  let seed=theme==='cola'?9131:4619;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Art is painted against irregular handmade brick, not placed on a flat sign.
  c.fillStyle=tone[0];c.fillRect(0,0,w,h);
  for(let row=0;row<20;row++)for(let x=-34;x<w;x+=55){
    const xx=x+(row%2)*27.5, y=row*16.8;
    c.fillStyle=rnd()<.5?'rgba(15,12,8,.10)':'rgba(255,206,157,.09)';
    c.fillRect(xx+1,y+1,53,15.2);
  }
  c.strokeStyle=tone[2];c.lineWidth=4;c.strokeRect(15,14,w-30,h-28);
  c.lineWidth=1;c.strokeRect(24,23,w-48,h-46);
  c.textAlign='center';
  function text(copy,x,y,size,kind='bold',fill=tone[2]) {
    c.font=kind+' '+size+'px Georgia, serif';
    c.fillStyle=fill;c.fillText(copy,x,y,w-110);
  }
  if(theme==='cola'){
    text('CHESTER, SOUTH CAROLINA',384,61,20);
    c.save();c.translate(386,136);c.rotate(-.065);c.scale(1.03,1.07);
    text('Coca-Cola',0,34,106,'italic bold');
    c.strokeStyle=tone[2];c.lineWidth=4;c.beginPath();c.moveTo(-222,49);
    c.bezierCurveTo(-85,69,124,56,224,31);c.stroke();c.restore();
    const medallionX=384,medallionY=239;
    c.strokeStyle=tone[2];c.lineWidth=2;c.beginPath();c.arc(medallionX,medallionY,31,0,Math.PI*2);c.stroke();
    c.fillStyle=tone[2];
    c.beginPath();c.moveTo(379,217);c.lineTo(389,217);c.lineTo(389,227);
    c.bezierCurveTo(397,233,398,242,394,255);c.lineTo(374,255);
    c.bezierCurveTo(370,242,372,233,379,227);c.closePath();c.fill();
    text('A COLD DRINK',209,244,19);text('ON MAIN STREET',552,244,19);
    text('BOTTLING HOUSE  •  1920s',384,291,18);
  } else {
    text('CHESTER COTTON HARVEST',384,72,38);
    c.save();c.beginPath();c.rect(47,87,674,181);c.clip();
    c.fillStyle='#a38d61';c.fillRect(48,88,672,179);
    c.fillStyle='#cab083';c.beginPath();c.arc(545,139,37,0,Math.PI*2);c.fill();
    function ridge(color,y,wave) {
      c.fillStyle=color;c.beginPath();c.moveTo(45,y);
      for(let x=45;x<730;x+=7)c.lineTo(x,y+Math.sin(x/87+wave)*14+Math.sin(x/31)*3);
      c.lineTo(730,267);c.lineTo(45,267);c.closePath();c.fill();
    }
    ridge('#776956',171,1.2);ridge('#938052',196,2.1);ridge('#65543d',214,.7);
    c.fillStyle='#614736';c.fillRect(475,168,83,54);c.fillStyle='#473b2d';c.beginPath();
    c.moveTo(461,169);c.lineTo(514,137);c.lineTo(573,169);c.closePath();c.fill();
    c.fillStyle='#bbaa7b';c.fillRect(505,181,22,41);
    for(let i=0;i<74;i++){
      const x=56+rnd()*659,y=223+rnd()*54,s=2+rnd()*6;
      c.strokeStyle='#786846';c.lineWidth=1.4;c.beginPath();c.moveTo(x,y+s);c.lineTo(x+2,y-s);c.stroke();
      c.fillStyle=rnd()<.7?'#e5d6b3':'#c3ae89';
      for(const dx of [-2.3,0,2.3]){c.beginPath();c.arc(x+dx,y-s-rnd()*2,s*.47,0,Math.PI*2);c.fill();}
    }
    c.restore();
    text('THE PIEDMONT  •  AUTUMN MARKET',384,290,19);
  }
  for(let y=17;y<h;y+=16.8){
    c.fillStyle='rgba(34,20,13,.22)';c.fillRect(0,Math.floor(y),w,1.5);
    for(let x=0;x<w;x+=55){c.fillStyle='rgba(34,20,13,.16)';c.fillRect(x+(Math.round(y/16.8)%2)*27.5,y,.8,16);}
  }
  for(let i=0;i<1530;i++){
    const x=rnd()*w,y=rnd()*h;
    c.fillStyle=rnd()<.52?'rgba(77,46,30,.19)':'rgba(224,185,133,.16)';
    c.fillRect(x,y,1+rnd()*3.2,1+rnd()*2.7);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({map,roughness:.96,side:THREE.DoubleSide});
}

function board(parent,copy,x,y,z,w,h,opts={}) {
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
    readableSignMaterial(copy,{width:512,height:128,bg:'#402f26',fg:'#f5dfb2',...opts}));
  m.position.set(x,y,z);m.userData.signText=copy;parent.add(m);return m;
}

export function buildChesterHeritageVenues({settings={}}={}) {
  const root=new THREE.Group();root.name='chester-heritage-venues';
  const staticProps=new THREE.Group();root.add(staticProps);
  const colliders=[], grounds=[], buildings=[], zones=[];
  const low=!!settings.mobile||settings.detail==='low'||settings.quality==='low';
  function mass(mat,x,y,z,w,h,d,name='chester-heritage-masonry',rotation=0) {
    const piece=box(w,h,d,mat,[x,y,z]);
    if(mat.map)projectChesterUV(piece.geometry,mat===COLORS.brick||mat===COLORS.darkBrick?1.1:2.1);
    piece.rotation.y=rotation;piece.name=name;piece.receiveShadow=true;staticProps.add(piece);return piece;
  }
  function solid(mat,x,y,z,w,h,d,name) {
    mass(mat,x,y,z,w,h,d,name);
    colliders.push(bounds(x,z,w,d,name,0,y+h/2));return colliders.at(-1);
  }
  function ground(mat,x,z,w,d,top,tag) {
    mass(mat,x,top-.035,z,w,.07,d,tag);
    grounds.push(bounds(x,z,w,d,tag,top));
  }
  for(const m of MURALS){
    solid(COLORS.brick,m.x,m.h/2,m.z,m.w,m.h,.43,m.id+'-wall');
    for(const x of [-m.w/2+.23,m.w/2-.23]){
      solid(COLORS.darkBrick,m.x+x,m.h/2,m.z,.42,m.h,.65,m.id+'-pier');
    }
    mass(COLORS.limestone,m.x,m.h+.09,m.z,m.w+.12,.19,.65,m.id+'-coping');
    ground(COLORS.paver,m.x,m.z+1.46,m.w+1.2,2.53,.053,m.id+'-walk');
    const painting=new THREE.Mesh(new THREE.PlaneGeometry(m.w-.86,m.h-1.01),drawMural(m.theme));
    painting.position.set(m.x,m.h*.5+.06,m.z+.217);
    painting.name=m.id;painting.userData.signText=m.title;root.add(painting);
  }

  const {x:fx,z:fz}=CHESTER_WALLY_PARK;
  ground(COLORS.paver,fx,fz,8,7.5,.048,'chester-wally-park-pavers');
  const fountain=new THREE.Group();fountain.name='chester-wally-granite-fountain';
  fountain.position.set(fx,.05,fz);root.add(fountain);
  function cylinder(radius1,radius2,h,y,mat,rotation=0) {
    const m=new THREE.Mesh(new THREE.CylinderGeometry(radius1,radius2,h,8),mat);
    m.position.y=y;m.rotation.y=rotation;fountain.add(m);
  }
  cylinder(1.56,1.67,.26,.137,COLORS.limestone,Math.PI/8);
  cylinder(1.53,1.53,.32,.41,COLORS.limestone,Math.PI/8);
  cylinder(1.38,1.38,.024,.58,COLORS.creek,Math.PI/8);
  cylinder(.33,.54,.49,.79,COLORS.limestone);
  cylinder(.64,.26,.14,1.075,COLORS.limestone);
  cylinder(.51,.51,.018,1.149,COLORS.creek);
  cylinder(.17,.27,.28,1.264,COLORS.limestone);
  colliders.push(bounds(fx,fz,3.26,3.26,'chester-wally-fountain-basin',0,.68));
  const jet=new THREE.Mesh(new THREE.CylinderGeometry(.018,.053,.58,5),COLORS.pearl);
  jet.position.y=1.66;jet.name='chester-wally-fountain-jet';fountain.add(jet);
  const splashCount=low?6:12;
  const ripples=new THREE.InstancedMesh(new THREE.TorusGeometry(.078,.009,4,14),COLORS.pearl,splashCount);
  const obj=new THREE.Object3D();
  for(let i=0;i<splashCount;i++){
    const a=i*2.399963,r=.79+(i%6)*.092;
    obj.position.set(Math.cos(a)*r,.599,Math.sin(a)*r);
    obj.rotation.set(-Math.PI/2,0,a);obj.scale.setScalar(.52+(i%3)*.29);obj.updateMatrix();
    ripples.setMatrixAt(i,obj.matrix);
  }
  ripples.instanceMatrix.needsUpdate=true;ripples.computeBoundingSphere();fountain.add(ripples);
  solid(COLORS.iron,fx+3.1,.86,fz-2.38,.12,1.72,.12,'chester-wally-marker-post');
  board(root,'WALLY PARK\nTHE POTTING SHED',fx+3.10,1.58,fz-2.31,1.85,.61,{bg:'#314c3a'});
  for(const s of [-1,1]){
    const x=fx+s*2.97,z=fz+.7;
    solid(COLORS.iron,x,.23,z,.79,.46,.91,'chester-wally-planter-footing');
    mass(COLORS.brick,x,.55,z,.90,.23,.91,'chester-wally-planter');
    for(const k of [-1,0,1])mass(COLORS.timber,x+k*.14,.79,z,.083,.39,.085,'chester-wally-planter-stake');
  }
  zones.push({...CHESTER_WALLY_PARK,r:CHESTER_WALLY_PARK.radius});

  const x=CHESTER_DREAMLAND.entry.x, z=-209;
  ground(COLORS.paver,x,z,16,18,.071,'chester-dreamland-open-floor');
  ground(COLORS.paver,x,-198.4,4.45,3.18,.074,'chester-dreamland-public-entry');
  // No roof or invisible solid across the front: the central 3.7-metre gate is open.
  for(const side of [-1,1]){
    solid(COLORS.darkBrick,x+side*7.54,1.48,z,.44,2.96,17.9,'chester-dreamland-side-wall');
    solid(COLORS.brick,x+side*4.67,1.78,z+8.76,5.65,3.56,.46,'chester-dreamland-front-wall');
    solid(COLORS.limestone,x+side*1.87,1.84,z+8.76,.30,3.68,.61,'chester-dreamland-entry-pier');
    mass(COLORS.limestone,x+side*7.54,3.03,z,.58,.16,18,'chester-dreamland-side-coping');
    for(const k of [-1,1])mass(COLORS.iron,x+side*k*2.20,1.58,z-8.75,.24,2.8,.22,'chester-dreamland-back-stanchion');
    mass(COLORS.lamp,x+side*1.92,2.42,z+9.07,.15,.29,.18,'chester-dreamland-entry-lamp');
  }
  solid(COLORS.darkBrick,x,1.83,z-8.75,15.5,3.66,.39,'chester-dreamland-back-wall');
  mass(COLORS.limestone,x,3.74,z-8.75,15.7,.16,.54,'chester-dreamland-back-coping');
  // The marquee floats above the open portal with enough clearance for a player.
  mass(COLORS.iron,x,3.29,z+8.91,4.13,.76,.36,'chester-dreamland-marquee');
  board(root,'DREAMLAND\nLITTLE THEATER',x,3.3,z+9.104,3.94,.67,{bg:'#563827'});
  ground(COLORS.timber,x,z-5.76,9.47,3.94,.24,'chester-dreamland-stage');
  ground(COLORS.timber,x,z-3.65,3.25,.65,.13,'chester-dreamland-stage-step');
  for(const side of [-1,1]){
    for(let row=0;row<3;row++){
      const bx=x+side*4.18,bz=z-1.6+row*2.24;
      solid(COLORS.timber,bx,.43,bz,4.28,.14,.65,'chester-dreamland-bench-seat');
      mass(COLORS.timber,bx,.79,bz+.28,4.28,.43,.09,'chester-dreamland-bench-back');
      for(const end of [-1,1])mass(COLORS.iron,bx+end*1.57,.225,bz,.14,.45,.51,'chester-dreamland-bench-foot');
    }
    // Dim practicals, not extra CPU/GPU-bound dynamic lights on Mobile Low.
    for(const dz of low?[-4.4,4.5]:[-6,-1,4.5]){
      mass(COLORS.iron,x+side*7.25,2.02,z+dz,.17,.41,.22,'chester-dreamland-sconce-bracket');
      mass(COLORS.lamp,x+side*7.14,2.08,z+dz,.12,.16,.15,'chester-dreamland-sconce-globe');
    }
  }
  zones.push({...CHESTER_DREAMLAND,r:CHESTER_DREAMLAND.radius});
  buildings.push({x,z,w:16,d:18,label:CHESTER_DREAMLAND.label});
  mergeGroupByMaterial(staticProps);
  const places=[{...CHESTER_DREAMLAND,x:CHESTER_DREAMLAND.stage.x,z:CHESTER_DREAMLAND.stage.z,
    action:'Read Dreamland’s marquee note',
    text:'Dreamland began as a downtown movie house. Later the Chester Little Theater performed here. This open-air stage is a TGG interpretation.'}];
  return {root,colliders,grounds,buildings,zones,places,anchors:[CHESTER_DREAMLAND,CHESTER_WALLY_PARK],murals:MURALS};
}
