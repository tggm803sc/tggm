import * as THREE from 'three';

// Five reversible staged shots for the existing #86 curb stop. This is
// provisional, unvoiced blocking: no face, name, relationship or lore is
// assigned to the passer. World coordinates keep the stage outside HQ itself.
const ORIGIN = new THREE.Vector3(9, 0, 33);
const DURATIONS = [3.1, 2.35, 2.2, 3.15, 2.8];
// Keep the door, step-off and handoff lenses on the actual curb side of the bus.
const SHOTS = [
  [[-5.9,3.0,-7.7],[-2.4,1.4,-.72],[-2.7,2.72,-7.1],[2.0,1.38,-.86]],
  [[6,2.08,-5.65],[2.3,1.26,-1.8],[5.45,1.94,-5.15],[2.5,1.20,-2.8]],
  [[3.8,1.91,-2.85],[-1.5,1.9,-6.1],[4.12,1.9,-3.18],[.65,2.7,-7.4]],
  [[6.35,1.73,-1.15],[.55,1.48,-4.0],[6.63,1.75,-1.66],[2.05,1.45,-3.95]],
  [[3.64,2.0,-1.67],[3.54,1.20,-4.0],[3.54,1.92,-1.56],[3.54,1.18,-4.02]],
];
const mix = (a,b,t) => a + (b-a)*t;
const smooth = value => { const u = Math.max(0,Math.min(1,value)); return u*u*(3-2*u); };
const vector = (left,right,t) => left.map((v,i)=>mix(v,right[i],t));

export function sampleReturnToCity(beat, seconds, {reducedMotion=false}={}) {
  if (!Number.isInteger(beat) || beat<0 || beat>=DURATIONS.length) throw new RangeError('Invalid return-to-city beat');
  const duration = DURATIONS[beat];
  // A reduced-motion replay shows the meaningful static pose of each beat.
  const t = reducedMotion ? 1 : Math.max(0,Math.min(1,(Number(seconds)||0)/duration));
  const eased = smooth(t);
  const [from,lookFrom,to,lookTo] = SHOTS[beat];
  const open = beat===0 ? smooth((t-.62)/.33) : 1;
  const riding = beat===1 ? smooth((t-.12)/.69) : beat>1 ? 1 : 0;
  const walking = beat===1 && !reducedMotion && t>.14 && t<.79;
  const watch = beat===3 ? smooth((t-.20)/.27) : 0;
  const passer = beat===3 ? smooth((t-.05)/.93) : 0;
  const approach = beat===4 ? smooth((t-.12)/.76) : 0;
  const busX = beat===0 ? mix(-15,0,smooth(t/.66)) : 0;
  const position=vector(from,to,eased), look=vector(lookFrom,lookTo,eased);
  // Follow a little of the pull-in so the bus nose remains visible on narrow
  // screens without changing any of the five authored camera cuts.
  if(beat===0){ position[0]+=busX*.48;look[0]+=busX*.54; }
  return {
    beat,t, open, ready:t>=1,
    busX,
    local: {
      visible:beat>=1,x:mix(3.38,2.35,smooth((riding-.71)/.29)),y:mix(.86,.5,riding),z:mix(-.88,-3.82,riding),
      heading:beat===4 ? 1.5 : Math.PI-watch*.93,
      stride:walking ? Math.sin(t*6*Math.PI)*.70 : 0,
    },
    oldFace: {
      visible:beat===3,x:mix(-5.8,5.9,reducedMotion ? .62 : passer),y:.5,z:-4.64,heading:Math.PI/2,
      stride:!reducedMotion && t>.07 && t<.94 ? Math.sin(t*9*Math.PI)*.70 : 0,
    },
    tariq: {
      visible:beat===4,x:mix(8.7,4.72,approach),y:.5,z:-4.08,heading:-1.48,
      stride:!reducedMotion&&beat===4&&t>.14&&t<.87 ? Math.sin(t*8*Math.PI)*.70 : 0,
    },
    camera:{position,look},
  };
}

/** Provisional geometry confined to a disposable opening stage, not a new map. */
export function createReturnToCityStage() {
  const group = new THREE.Group();
  group.name = 'return-to-city-stage';
  group.position.copy(ORIGIN);
  let disposed = false;
  const boxGeometry = new THREE.BoxGeometry(1,1,1);
  const wheelGeo = new THREE.CylinderGeometry(.55,.55,.29,14).rotateX(Math.PI/2);
  const headGeo = new THREE.CapsuleGeometry(.135,.10,4,9);
  const palette = {
    body:0xccab79, chassis:0x222b31, rubber:0x15171a, silver:0x80919b,
    windows:0x294452, route:0x5a6e6d, curb:0xad9d88, road:0x45474a,
    brick:0x664841, modern:0x768484, glazing:0x2b4c52, shutter:0x42454b,
    local:0x5b6780, passer:0x464747, tariq:0x716145, trousers:0x313a45,
    face:0x666260, shoes:0x212226,
  };
  const materials = Object.fromEntries(Object.entries(palette).map(([id,color])=>[
    id,new THREE.MeshStandardMaterial({color,roughness:id==='windows' ? .29 : .82,metalness:id==='silver'?.42:.02}),
  ]));
  materials.warm = new THREE.MeshBasicMaterial({color:0xeed29b});
  materials.red = new THREE.MeshBasicMaterial({color:0xb84739});
  const box = (root,key,x,y,z,w,h,d) => {
    const mesh = new THREE.Mesh(boxGeometry,materials[key]);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    root.add(mesh);
    return mesh;
  };
  const moved = (root,name,x,y,z) => {
    const piece = new THREE.Group();
    piece.name=name;
    piece.position.set(x,y,z);
    root.add(piece);
    return piece;
  };

  // Local curb and protected stop on the edge of the existing city block.
  box(group,'road',-.7,.017,.4,31,.03,6.0);
  box(group,'curb',-.7,.26,-2.885,30,.51,.23);
  for(let x=-11;x<14;x+=2.4)box(group,'curb',x,.037,.25,1.43,.005,.07);
  const shelter=moved(group,'curbside-transit-shelter',-5.4,0,0);
  box(shelter,'silver',-3.9,1.57,-4.39,.085,2.14,.085);
  box(shelter,'route',-3.9,2.62,-4.40,.47,.35,.09);
  box(shelter,'modern',-2.7,2.48,-5.64,2.45,.12,1.6);
  for(const x of [-3.78,-1.60])box(shelter,'silver',x,1.48,-6.04,.075,2,.075);
  box(shelter,'glazing',-2.7,1.58,-6.04,2.07,1.43,.08);
  box(shelter,'curb',-2.7,.93,-5.73,1.7,.10,.41);

  // Reused street backdrop, with original older masonry and newer storefront
  // materials in the same shot. No venue name or story history is created.
  for(const [x,key,w,h] of [[-8.8,'brick',7.4,5],[.5,'modern',9.5,6.7],[9.9,'brick',7.3,5.25]]) {
    box(group,key,x,.50+h/2,-10.05,w,h,3.1);
    box(group,'chassis',x,3.4,-8.34,w,.22,.46);
    for(const dx of [-w*.30,0,w*.30]) {
      box(group,'silver',x+dx,2.08,-8.47,1.73,2.55,.08);
      box(group,key==='modern'?'glazing':'shutter',x+dx,2.08,-8.41,1.53,2.32,.07);
      if(key==='modern') box(group,'warm',x+dx,2.9,-8.36,1.2,.075,.02);
      else for(let i=0;i<4;i++)box(group,'route',x+dx,1.45+i*.32,-8.35,1.40,.045,.03);
      box(group,'windows',x+dx,4.18,-8.45,1.31,.91,.08);
    }
  }

  const bus=moved(group,'city-bus',0,0,0);
  box(bus,'chassis',0,.79,0,10,.36,2.43);
  box(bus,'body',0,2.81,0,10,.28,2.42);
  box(bus,'body',0,1.76,1.12,10,1.92,.185);
  box(bus,'body',-1.1,1.75,-1.12,7.8,1.93,.19);
  box(bus,'body',4.48,1.75,-1.12,1.04,1.90,.19);
  for(const x of [-4.96,4.96]) {
    box(bus,'body',x,1.72,0,.15,1.9,2.37);
    box(bus,'windows',x+(x>0 ? .082 : -.082),2.2,0,.035,.67,1.93);
  }
  for(const z of [-1.22,1.22]) {
    for(const x of [-4.2,-2.81,-1.42,-.03,1.35])box(bus,'windows',x,2.16,z,1.21,.67,.035);
    box(bus,'route',-1.0,1.42,z,7.88,.17,.035);
  }
  for(const [x,key] of [[5.07,'warm'],[-5.07,'red']])for(const z of [-.9,.9])
    box(bus,key,x,1.04,z,.11,.23,.30);
  box(bus,'warm',2.2,2.55,-.6,2.5,.09,.72);
  box(bus,'silver',3.38,.70,-.91,1.54,.16,.78);
  const doorA=box(bus,'windows',3.08,1.67,-1.12,.61,1.78,.095);
  const doorB=box(bus,'windows',3.70,1.67,-1.12,.61,1.78,.095);
  doorA.name='bus-door-front-panel';
  doorB.name='bus-door-rear-panel';
  for(const x of [-3.25,3.21])for(const z of [-1.07,1.07]){
    const tire = new THREE.Mesh(wheelGeo,materials.rubber);
    tire.position.set(x,.55,z);
    bus.add(tire);
    box(bus,'silver',x,.55,z*1.16,.33,.33,.03);
  }

  function figure(name,outfit) {
    const root=moved(group,name,0,.5,0);
    box(root,outfit,0,1.22,0,.40,.58,.255);
    const head=new THREE.Mesh(headGeo,materials.face);
    head.position.set(0,1.73,.035);
    root.add(head);
    const legs=[],arms=[];
    for(const direction of [-1,1]){
      const leg=moved(root,'leg',direction*.103,.92,0);
      box(leg,'trousers',0,-.412,0,.151,.79,.163);
      box(leg,'shoes',0,-.845,.041,.158,.13,.257);
      legs.push(leg);
      const arm=moved(root,'arm',direction*.266,1.43,0);
      box(arm,outfit,0,-.237,0,.115,.52,.133);
      arms.push(arm);
    }
    return {root,legs,arms,head};
  }
  const local=figure('local-body', 'local');
  const oldFace=figure('passing-silhouette', 'passer');
  const tariq=figure('tariq-blocking', 'tariq');
  const fill=new THREE.PointLight(0xffd6a1,26,15,2);
  fill.position.set(.6,4.6,-3.9);
  group.add(fill);
  const handoff=new THREE.PointLight(0xa9d2e4,20,14,2);
  handoff.position.set(5,2.7,-2.3);
  group.add(handoff);

  function pose(figure,value) {
    figure.root.visible=value.visible;
    figure.root.position.set(value.x,value.y,value.z);
    figure.root.rotation.y=value.heading;
    figure.legs.forEach((leg,index)=>{leg.rotation.x=value.stride*(index?1:-1);});
    figure.arms.forEach((arm,index)=>{arm.rotation.x=value.stride*(index?-.53:.53);});
  }

  const look = new THREE.Vector3();
  function apply(camera, beat, seconds, preferences) {
    if(disposed) return null;
    const frame=sampleReturnToCity(beat,seconds,preferences);
    bus.position.x=frame.busX;
    doorA.position.x=3.08-frame.open*.62;
    doorB.position.x=3.70+frame.open*.62;
    pose(local,frame.local);
    pose(oldFace,frame.oldFace);
    pose(tariq,frame.tariq);
    camera.position.fromArray(frame.camera.position).add(ORIGIN);
    camera.lookAt(look.fromArray(frame.camera.look).add(ORIGIN));
    return frame;
  }
  function dispose() {
    if(disposed)return;
    disposed=true;
    group.removeFromParent();
    for(const g of [boxGeometry,wheelGeo,headGeo])g.dispose();
    Object.values(materials).forEach(material=>material.dispose());
  }
  return {group,apply,dispose};
}
