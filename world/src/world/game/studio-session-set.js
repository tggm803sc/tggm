/**
 * Original TGG Studio 808 recording-session set.
 * One authored equipment kit serves the mission and walk-in venue; all
 * dimensions are in world metres. No imported game props, music or textures.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mountStudioSeating } from './studio-808-seating.js';
import { finishStudioSurface, studioMaterial, studioContactTexture } from './studio-material-kit.js';

const MISSION = Object.freeze({
  width: 16, depth: 13, ceiling: 4.6, deskZ: 3.2, deskWidth: 6.8, deskDepth: 1.86,
  topY: 1.15, view: -1, boothX: -5.85, boothZ: 3.85, boothW: 3.05, boothD: 4.0,
  rackX: 5.3, loungeX: 5.55, loungeZ: -3.2, loungeW: 3.1,
});
const VENUE = Object.freeze({
  width: 26, depth: 18, ceiling: 5.4, deskZ: -6.1, deskWidth: 9, deskDepth: 2.2,
  topY: 1.31, view: 1, boothX: -9.7, boothZ: -6.2, boothW: 4.2, boothD: 4.5,
  rackX: 6.5, loungeX: 9.4, loungeZ: 0, loungeW: 4.3,
});
export const STUDIO_SESSION_LAYOUTS = Object.freeze({ mission: MISSION, venue: VENUE });

/** PBR albedo, roughness and fine normal detail for the actual floor mesh. */
export function finishStudioFloor(floor, layout = MISSION, mobile=false) {
  finishStudioSurface(floor.material,'floor',{mobile,repeat:[layout.width/3.2,layout.depth/3.2]});
  floor.receiveShadow=true;return floor.material.map;
}

function standard(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: .8, ...options });
}
function physical(root, geometry, mat, position, name) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  mesh.name = name || '';
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}
function rectangle(root, size, mat, position, name) {
  return physical(root, new THREE.BoxGeometry(...size), mat, position, name);
}
function cylinder(root, radius, height, mat, position, name) {
  return physical(root, new THREE.CylinderGeometry(radius, radius, height, 12), mat, position, name);
}
function batch(root, name, geometry, mat, placements) {
  const mesh = new THREE.InstancedMesh(geometry, mat, placements.length);
  mesh.name = name;
  const dummy = new THREE.Object3D();
  placements.forEach(([x,y,z], i) => {
    dummy.position.set(x,y,z); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  root.add(mesh);
  return mesh;
}

/** Visual set and matching collider descriptions; the caller owns the scene,
 * its mixer, actual audio permissions, missions, and player controller. */
export function mountStudioSessionSet(root, colliders, floor, { variant = 'mission', settings = {} } = {}) {
  const l = STUDIO_SESSION_LAYOUTS[variant];
  if (!l) throw new RangeError('Unknown Studio 808 layout');
  const g = new THREE.Group();
  g.name = 'signature-studio-808';
  g.userData.role = 'studio-808-live-session-set';
  if (variant === 'mission') root.userData.signature = { group:g };
  root.add(g);
  const mobile=!!(settings.mobile || settings.dynamicLights===0 || /mobile|low/i.test(settings.id||settings.profile||''));
  finishStudioFloor(floor,l,mobile);
  const { width, depth, ceiling, deskZ: dz, deskWidth: dw, deskDepth: dd, topY: ty, view: v } = l;
  const z = (offset) => dz + offset * v;
  const dark = studioMaterial('graphite',{mobile});
  const black = standard('#10161a', { roughness: .65 });
  const steel = studioMaterial('brushed',{mobile});
  const brass = standard('#ac8356', { metalness: .7, roughness: .41 });
  const leather = studioMaterial('leather',{mobile,repeat:[2,2]});
  const seatFabric=studioMaterial('acoustic',{mobile,repeat:[2,2]});
  const foam = studioMaterial('acoustic',{mobile,repeat:[3,3]});
  const timber = studioMaterial('walnut',{mobile});
  const cream = standard('#d6d3c9');
  const mint = new THREE.MeshBasicMaterial({ color: '#b1e5d8' });
  const amber = new THREE.MeshBasicMaterial({ color: '#ffcd8e' });
  const red = new THREE.MeshBasicMaterial({ color: '#d65c51' });
  const glass = standard('#a1d2d3', { transparent: true, opacity: .16, roughness: .13, depthWrite: false, side: THREE.DoubleSide });
  const b = (w,h,d,x,y,z,mat,name) => rectangle(g,[w,h,d],mat,[x,y,z],name);
  const round=(w,h,d,x,y,z,mat,name,r=.04)=>{
    const mesh=physical(g,new RoundedBoxGeometry(w,h,d,mobile?1:2,Math.min(r,w/2,h/2,d/2)),mat,[x,y,z],name);
    mesh.castShadow=!mobile; return mesh;
  };
  const contactMap=studioContactTexture();
  const contactMaterial=new THREE.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false});
  const contact=(x,z,w,d)=>{
    const mesh=physical(g,new THREE.PlaneGeometry(w,d),contactMaterial,[x,.012,z],'studio-808-baked-contact');
    mesh.rotation.x=-Math.PI/2;
  };
  const block = (w,h,d,x,y,z,mat,tag) => {
    const mesh = b(w,h,d,x,y,z,mat,tag);
    colliders.push({ minX:x-w/2, maxX:x+w/2, minZ:z-d/2, maxZ:z+d/2, tag });
    return mesh;
  };
  // Wide floating desk, walnut/brass side cheeks, thirty-two channel strips.
  colliders.push({minX:-(dw-.14)/2,maxX:(dw-.14)/2,minZ:dz-(dd-.12)/2,maxZ:dz+(dd-.12)/2,tag:'console'});
  // Recessed knee space with two independent cabinet pedestals, not a solid
  // decorative wall. The conservative collision keeps feet out of equipment.
  round(dw-.12,.34,dd-.12,0,ty-.24,dz,black,'studio-808-console-apron',.055);
  for(const x of [-dw*.36,dw*.36]){
    round(dw*.21,ty-.30,dd-.20,x,(ty-.30)/2,dz,dark,'studio-808-console-pedestal',.065);
    contact(x,dz,dw*.29,dd*1.3);
    b(dw*.21-.10,.09,.06,x,.50,z(dd/2-.095),steel);
  }
  b(dw*.62,.18,.18,0,.22,z(-dd/2+.18),dark,'studio-808-desk-crossbrace');
  round(dw,.12,dd,0,ty-.06,dz,dark,'studio-808-console-top',.035);
  round(dw,.105,.16,0,ty-.03,z(dd/2-.065),timber,'studio-808-desk-edge',.04);
  b(dw-.1,.015,.06,0,ty+.017,z(dd/2-.035),brass);
  for (const x of [-dw/2+.07,dw/2-.07]) b(.14,.18,dd,x,ty-.035,dz,timber);
  const n = mobile ? 24 : 32;
  const faders = [], rails = [], knobs = [], leds = [], meterFrames = [], buttons = [];
  for (let i=0; i<n; i++) {
    const x = -dw/2+.32+(dw-.64)*i/(n-1);
    // Let the three actual mixer caps have their own travel rather than
    // burying them in decorative controls.
    if ([0,-1.18,1.18].some(k => Math.abs(x-k)<.18)) continue;
    rails.push([x,ty+.012,z(.32)]);
    faders.push([x,ty+.042,z(.22+(i%4)*.075)]);
    for (let row=0; row<4; row++) knobs.push([x,ty+.045,z(-.05-row*.15)]);
    meterFrames.push([x,ty+.17,z(-dd/2+.12)]);
    buttons.push([x,ty+.027,z(.58)]);
    for (let row=0; row<5; row++) leds.push([x,ty+.13+row*.043,z(-dd/2+.055)]);
  }
  batch(g,'studio-808-channel-rails',new THREE.BoxGeometry(.045,.022,.45),black,rails);
  batch(g,'studio-808-channel-faders',new THREE.BoxGeometry(.13,.058,.11),steel,faders);
  batch(g,'studio-808-channel-knobs',new THREE.CylinderGeometry(.061,.061,.055,10),dark,knobs);
  batch(g,'studio-808-meter-bridge',new THREE.BoxGeometry(.15,.29,.11),black,meterFrames);
  batch(g,'studio-808-channel-select',new THREE.BoxGeometry(.10,.035,.09),amber,buttons);
  batch(g,'studio-808-meter-lamps',new THREE.BoxGeometry(.064,.025,.03),mint,leds);
  // Nearfield monitors with inset woofers and tweeters face the engineer.
  for (const x of [-dw*.41,dw*.41]) {
    round(.72,.95,.55,x,ty+.48,z(-dd/2+.30),black,'studio-808-nearfield',.05);
    for (const [r,h] of [[.225,ty+.35],[.095,ty+.73]]) {
      const cone = cylinder(g,r,.055,steel,[x,h,z(-dd/2+.60)]);
      cone.rotation.x=Math.PI/2;
      const inset = physical(g,new THREE.CylinderGeometry(r*.45,r*.75,.057,24),black,[x,h,z(-dd/2+.635)]);
      inset.rotation.x=Math.PI/2;
      const cap=physical(g,new THREE.SphereGeometry(r*.30,16,10),dark,[x,h,z(-dd/2+.68)]);cap.scale.z=.35;
    }
  }
  // Desktop accessories: keyboard, mouse, written notes, drinks, talkback mic.
  b(.75,.035,.26,-.66,ty+.03,z(.75),black,'studio-808-keyboard');
  b(.13,.06,.20,.64,ty+.035,z(.73),black);
  b(.38,.018,.30,2.0,ty+.015,z(.70),cream);
  cylinder(g,.09,.16,cream,[dw/2-.45,ty+.08,z(.55)],'studio-808-cup');
  const talk = cylinder(g,.023,.42,steel,[dw/2-.85,ty+.22,z(-.25)]);
  talk.rotation.z=.22;
  cylinder(g,.07,.12,black,[dw/2-.9,ty+.44,z(-.25)],'studio-808-talkback');

  // Ergonomic engineer chair, separate padded seat and curved back, caster base.
  const cx=-dw*.28,cz=z(dd/2+.78);
  colliders.push({minX:cx-.45,maxX:cx+.45,minZ:cz-.45,maxZ:cz+.45,tag:'studio-808-chair'});
  contact(cx,cz,1.35,1.35);
  round(.79,.13,.67,cx,.54,cz,seatFabric,'studio-808-engineer-chair-seat',.07);
  const back=round(.76,.86,.13,cx,1.06,cz+v*.32,seatFabric,'studio-808-engineer-chair-back',.065);
  back.rotation.x=-v*.12;
  const chairTrim=round(.80,.91,.07,cx,1.06,cz+v*.37,black,'studio-808-chair-frame',.065);chairTrim.rotation.x=-v*.12;
  const ribs=[];for(let i=0;i<12;i++)ribs.push([cx-.31+i*.056,1.08,cz+v*.425]);
  batch(g,'studio-808-chair-back-ribs',new THREE.BoxGeometry(.015,.68,.022),dark,ribs);
  cylinder(g,.045,.47,steel,[cx,.28,cz]);
  for(let i=0;i<5;i++){
    const angle=i/5*Math.PI*2,dx=Math.sin(angle)*.27,dz2=Math.cos(angle)*.27;
    const leg=round(.055,.07,.54,cx+dx,.10,cz+dz2,black,'',.025);leg.rotation.y=angle;
    const wheel=cylinder(g,.067,.07,black,[cx+dx*1.77,.067,cz+dz2*1.77]);wheel.rotation.z=Math.PI/2;
  }
  for(const dx of [-.40,.40]){
    round(.055,.24,.055,cx+dx,.74,cz,steel,'',.02);
    round(.105,.075,.46,cx+dx,.88,cz,leather,'',.035);
  }

  // A real visible booth (not transparent glass on top of a solid wall).
  const {boothX:bx,boothZ:bz,boothW:bw,boothD:bd}=l;
  const front=bz+v*bd/2, rear=bz-v*bd/2;
  const left=bx-bw/2, right=bx+bw/2, bh=3.12;
  b(bw,.026,bd,bx,.014,bz,foam,'studio-808-booth-carpet');
  block(bw,bh,.13,bx,bh/2,rear,dark,'booth-rear-wall');
  block(.13,bh,bd,left,bh/2,bz,dark,'booth-side-wall');
  block(.10,bh,bd,right,bh/2,bz,glass,'booth-glass');
  b(.14,.18,bd,right,bh-.09,bz,steel);
  b(.14,.55,bd,right,.275,bz,dark);
  for(const pz of [rear,front])b(.15,bh,.12,right,bh/2,pz,steel);
  // The doorway is on the engineer side of the front wall and stays wide
  // enough for a capsule. Side glass and opening are real collision geometry.
  const doorWidth=1.5, windowWidth=bw-doorWidth;
  const windowX=left+windowWidth/2;
  block(windowWidth,bh,.10,windowX,bh/2,front,glass,'booth-glass-south');
  b(windowWidth,.69,.12,windowX,.345,front,dark);
  b(windowWidth,.12,.13,windowX,bh-.06,front,brass);
  for (const x of [left,left+windowWidth,right]) b(.10,bh,.12,x,bh/2,front,steel);
  b(bw,.15,.14,bx,bh+.03,front,dark,'studio-808-booth-header');
  b(bw,.045,.05,bx,bh-.12,front+v*.072,amber,'studio-808-booth-warm-edge');
  // Warm slatted acoustic back wall behind the performer; no blank fake view.
  const slats=[];
  for(let i=0;i<Math.floor(bw/.14);i++) slats.push([left+.12+i*.14,1.65,rear+v*.10]);
  batch(g,'studio-808-walnut-diffusers',new THREE.BoxGeometry(.08,2.66,.11),timber,slats);
  for(let i=0;i<5;i++) b(.07,1.6,.48,left+.11,1.77,rear+v*(.4+i*.6),foam);
  const mx=bx-.35, mz=bz-v*.55;
  cylinder(g,.24,.045,black,[mx,.035,mz],'studio-808-mic-base');
  cylinder(g,.028,1.55,steel,[mx,.80,mz],'studio-808-mic-stand');
  const boom=cylinder(g,.022,.60,steel,[mx,1.65,mz+v*.23],'studio-808-mic-boom');
  boom.rotation.x=Math.PI/2.6;
  physical(g,new THREE.CapsuleGeometry(.075,.16,6,16),steel,[mx,1.58,mz+v*.43],'studio-808-vocal-mic');
  for(let i=0;i<7;i++){
    const ring=physical(g,new THREE.TorusGeometry(.075,.006,6,20),black,[mx,1.54+i*.023,mz+v*.43]);
    ring.rotation.x=Math.PI/2;
  }
  const shock=physical(g,new THREE.TorusGeometry(.12,.012,8,24),steel,[mx,1.48,mz+v*.43]);
  shock.rotation.x=Math.PI/2;
  const pop=physical(g,new THREE.TorusGeometry(.17,.018,8,24),black,[mx,1.58,mz+v*.64],'studio-808-pop-filter');
  pop.name='studio-808-pop-filter';
  b(1.2,.045,.08,bx,2.98,bz,amber,'studio-808-booth-light');

  // Warm toe-kick strip at the booth perimeter, with original gold trim.
  b(.05,.045,bd-.12,right+.057,.08,bz,amber,'studio-808-glass-base-light');
  b(.065,.043,bd-.10,right+.06,2.94,bz,brass,'studio-808-glass-brass-trim');
  // A rack with metal faceplates, switches and diffuse status lights.
  const rz=z(-dd/2-.28), rx=l.rackX;
  block(1.15,2.3,.82,rx,1.15,rz,black,'rack');
  contact(rx,rz,1.7,1.4);
  for(let i=0;i<9;i++) {
    const y=.23+i*.23;
    b(1.02,.196,.045,rx,y,rz+v*.432,i%2?dark:steel,'studio-808-outboard-unit');
    for(let j=0;j<4;j++) b(.075,.075,.045,rx-.36+j*.19,y,rz+v*.461,black);
    b(.075,.033,.035,rx+.39,y+.03,rz+v*.47,i%3?mint:red);
  }
  // Upholstered lounge away from the circulation and interaction ring.
  const {loungeX:lx,loungeZ:lz}=l;
  const upholstery=studioMaterial('leather',{mobile,repeat:[1,1]});upholstery.color.set('#adada8');
  const seam=standard('#8f6841',{roughness:.65});
  const foot=standard('#493125',{roughness:.62});
  g.userData.furnitureSeats=mountStudioSeating({variant,colliders,round,contact,leather:upholstery,cushion:leather,piping:seam,feet:foot});
  block(1.28,.43,.68,lx,.215,lz+1.45,dark,'studio-808-coffee-table');
  b(1.32,.055,.72,lx,.46,lz+1.45,timber);
  cylinder(g,.075,.25,mint,[lx-.32,.61,lz+1.48],'studio-808-bottle');
  cylinder(g,.085,.15,cream,[lx+.30,.56,lz+1.4],'studio-808-lounge-cup');

  // Lounge accessory details. Keep the floor clear: tabletop props and
  // a planted shelf behind the rack stay inside already occupied space.
  const book=round(.36,.036,.25,lx-.30,.493,lz+1.42,black,'studio-808-session-notebook',.01);book.rotation.y=.12;
  b(.31,.015,.20,lx-.30,.52,lz+1.42,cream,'studio-808-notebook-pages');
  cylinder(g,.06,.10,brass,[lx+.04,.53,lz+1.45],'studio-808-candle');
  const potX=rx,potZ=rz,potY=2.3;
  const pot=physical(g,new THREE.CylinderGeometry(.22,.17,.29,18),dark,[potX,potY+.145,potZ],'studio-808-plant-pot');
  const foliage=standard('#435b27',{roughness:.72});
  const leaf=new THREE.SphereGeometry(1,10,6);const leaves=new THREE.InstancedMesh(leaf,foliage,mobile?8:14);leaves.name='studio-808-plant-leaves';
  const obj=new THREE.Object3D();for(let i=0;i<leaves.count;i++){let a=i*2.39996,r=.10+(i%4)*.06;obj.position.set(potX+Math.sin(a)*r,potY+.43+(i%3)*.105,potZ+Math.cos(a)*r);obj.scale.set(.045,.22,.09);obj.rotation.set(.5,a,.56);obj.updateMatrix();leaves.setMatrixAt(i,obj.matrix);}leaves.instanceMatrix.needsUpdate=true;g.add(leaves);
  // Ceiling cove gives the room a readable silhouette without extra dynamic
  // lights, post-processing or a second render pass. Side panels and trim
  // are genuine geometry, not a screenshot of another game.
  // A one-sided ceiling is visible from inside but transparent from the
  // overhead gameplay camera. It has no collider and does not trap the player.
  if(variant==='venue'){
    const ceilingPlane=physical(g,new THREE.PlaneGeometry(width-.58,depth-.58),dark,[0,ceiling-.04,0],'studio-808-control-ceiling');
    ceilingPlane.rotation.x=Math.PI/2;
  }
  const ox=width/2-.46, oz=depth/2-.46, cy=ceiling-.30;
  for(const x of [-ox,ox]) {
    b(.32,.22,depth-.75,x,cy+.06,0,dark);
    b(.065,.045,depth-.9,x-Math.sign(x)*.15,cy-.06,0,mint,'studio-808-ceiling-cove');
    for(let i=0;i<4;i++) b(.09,1.72,1.28,x-Math.sign(x)*.15,2.4,-depth/2+1.7+i*(depth-3.4)/3,foam,'studio-808-acoustic-panel');
  }
  for(const zWall of [-oz,oz]) {
    b(width-.75,.22,.32,0,cy+.06,zWall,dark);
    b(width-.9,.045,.065,0,cy-.06,zWall-Math.sign(zWall)*.15,mint,'studio-808-ceiling-cove');
  }
  const rearWall=v===1?-depth/2+.34:depth/2-.22;
  const panelXs=variant==='venue'?[-dw*.65,dw*.58]:[-2.65,6.50];
  for(const x of panelXs) {
    b(1.32,2.30,.13,x,2.20,rearWall,foam,'studio-808-control-wall-absorber');
    b(1.38,.04,.16,x,3.37,rearWall+v*.015,brass);
  }
  // Continuous architectural slats beside the main display. The central
  // doorway in the mission stays entirely unobstructed.
  const accentSlats=[];
  const accentRanges=variant==='venue'?[[-5.4,-2.85],[2.85,5.2]]:[[-4.25,-1.35],[1.35,4.75]];
  for(const [a,c] of accentRanges)for(let x=a;x<c;x+=.125)accentSlats.push([x,2.17,rearWall+v*.13]);
  batch(g,'studio-808-architectural-walnut-slats',new THREE.BoxGeometry(.058,3.65,.085),timber,accentSlats);
  // Vertical walnut strips and an original gold master plaque separate the
  // work area from the soft fabric absorbers.
  const wallSlats=[];
  const span=variant==='venue'?2.8:1.65,center=variant==='venue'?5.35:5.95;
  for(let k=0;k<Math.floor(span/.15);k++)wallSlats.push([center-span/2+.075+k*.15,1.95,rearWall+v*.10]);
  batch(g,'studio-808-control-walnut-wall',new THREE.BoxGeometry(.07,3.4,.09),timber,wallSlats);
  const plaqueX=variant==='venue'?8.6:5.75,plaqueZ=rearWall+v*.20;
  round(.82,.98,.07,plaqueX,2.8,plaqueZ,black,'studio-808-master-plaque',.016);
  const record=cylinder(g,.29,.035,brass,[plaqueX,2.88,plaqueZ+v*.055],'studio-808-gold-master');record.rotation.x=Math.PI/2;
  const label=cylinder(g,.095,.041,black,[plaqueX,2.88,plaqueZ+v*.078]);label.rotation.x=Math.PI/2;
  b(.49,.08,.023,plaqueX,2.45,plaqueZ+v*.055,brass);
  const soffitZ=dz-v*.20;
  b(dw+.9,.17,2.65,0,ceiling-.17,soffitZ,dark,'studio-808-control-soffit');
  for(const x of [-dw*.34,0,dw*.34]) {
    cylinder(g,.13,.035,mint,[x,ceiling-.27,soffitZ],'studio-808-recessed-light');
  }
  g.userData.layout=variant;
  g.userData.channels=n;
  g.userData.materialQuality=mobile?'mobile-pbr':'hero-pbr';
  return g;
}

/** Uses the existing game cast renderer and controls, not fake silhouettes. */
export function studioSessionCrew(variant) {
  const venue=variant==='venue';
  const musician=(id,name,role,x,z,heading,bark)=>({
    id,name,label:name,role,position:{x,z},heading,
    barks:[bark],lines:{idle:bark,near:bark},
  });
  return [
    musician('keon-mercer','Keon','Artist · Vocal booth',venue?-10.05:-6.2,venue?-5.45:3.15,venue?Math.PI:0,'Run it back from the hook.'),
    musician('skye-adeyemi','Skye','DJ · Session guest',venue?3.4:3.3,venue?-.1:-.65,venue?Math.PI:0,'Keep the session moving.'),
  ];
}
