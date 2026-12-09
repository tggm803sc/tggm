/**
 * Meridian International — the playable airport district.
 *
 * Layout (metres, +z south):
 *   terminal and curbside around z = -30, runway behind it to the north,
 *   cargo shed west at x ≈ -55, Studio Row east across the river bridge.
 */
import * as THREE from 'three';
import { box, makeCrate, makePlane, material, objectiveRing, roadMarking, signBoard, readableSignMaterial } from './meshes.js';
import { pbr as surfacePbr } from './street-kit.js';
import { roofVolume } from './weather-exclusion.js';

function addCollider(colliders, x, z, width, depth, tag) {
  colliders.push({
    minX: x - width / 2,
    maxX: x + width / 2,
    minZ: z - depth / 2,
    maxZ: z + depth / 2,
    tag,
  });
}

/**
 * Apron and service-road surfaces. The airport is the first thing a new career
 * sees, so it gets the same CC0 asphalt set as the city instead of a single
 * flat colour: base colour, normal, roughness and AO on the largest surface in
 * frame. One material per tiling variant, shared by every plane that matches.
 */
const AIRPORT_SURFACES = new Map();
function groundSurface(width, depth, color, set = 'asphalt') {
  const repeat = [Math.max(1, Math.round(width / 9)), Math.max(1, Math.round(depth / 9))];
  const key = `${set}:${color}:${repeat[0]}x${repeat[1]}`;
  if (AIRPORT_SURFACES.has(key)) return AIRPORT_SURFACES.get(key);
  const surface = surfacePbr(set, repeat, {
    color,
    roughness: 0.78,
    metalness: 0.08,
    anisotropy: 8,
    normalScale: 0.6,
    aoIntensity: 0.5,
  });
  surface.envMapIntensity = 0.6;
  AIRPORT_SURFACES.set(key, surface);
  return surface;
}

/**
 * Ground layering.
 *
 * The apron, the taxiway and the runway are separate planes that genuinely
 * overlap — the runway is laid over the apron, the markings over the runway —
 * and they all used to sit at y = 0. Coplanar opaque planes fight for depth,
 * which is the shimmer that was visible across the whole airport floor as soon
 * as the camera moved. Raising each plane would leave ledges a car can catch on,
 * so instead each layer is pushed back in the depth buffer with polygonOffset,
 * in the order it was built. Same geometry, no shimmer, no steps.
 */
let groundLayer = 0;
function asphalt(width, depth, x, z, color = '#8d959d', set = 'asphalt') {
  const layer = groundLayer++;
  const material = groundSurface(width, depth, color, set).clone();
  if (layer > 0) {
    material.polygonOffset = true;
    material.polygonOffsetFactor = -layer;
    material.polygonOffsetUnits = -layer;
  }
  material.needsUpdate = true;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(x, 0, z);
  plane.renderOrder = layer;
  plane.receiveShadow = true;
  return plane;
}

function lampPost(x, z, { height = 8, warm = '#f0a35e', withLight = true } = {}) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, height, 8), material('#2b3038', { metalness: 0.5, roughness: 0.5 }));
  pole.position.y = height / 2;
  group.add(pole);
  const arm = box(1.5, 0.12, 0.12, material('#2b3038'), [0.7, height - 0.1, 0]);
  group.add(arm);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), new THREE.MeshBasicMaterial({ color: warm }));
  lamp.position.set(1.35, height - 0.2, 0);
  group.add(lamp);
  if (withLight) {
    const glow = new THREE.PointLight(warm, 190, 26, 2);
    glow.position.set(1.35, height - 0.4, 0);
    group.add(glow);
  }
  group.position.set(x, 0, z);
  return group;
}

function container(x, z, rotation = 0, color = '#2f4a52') {
  const group = new THREE.Group();
  const hull = box(6.1, 2.6, 2.44, material(color, { metalness: 0.45, roughness: 0.62 }), [0, 1.3, 0]);
  group.add(hull);
  for (let i = 0; i < 7; i += 1) {
    group.add(box(0.08, 2.6, 2.5, material('#1d2a2e', { metalness: 0.4 }), [-2.9 + i * 0.97, 1.3, 0]));
  }
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  return group;
}

/** Backlit departures board: the flat facade needs one dense, legible element. */
function departureBoard() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#070d10';
  ctx.fillRect(0, 0, 640, 240);
  ctx.fillStyle = '#7cf6c9';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('DEPARTURES', 20, 32);
  ctx.font = '16px monospace';
  ctx.fillStyle = '#f0a35e';
  ['MERIDIAN AIR   808   ON TIME', 'CROWN HEIGHTS  412   BOARDING', 'HARBORLINE     221   DELAYED', 'STUDIO ROW     091   GATE 9', 'MIDTOWN        917   ON TIME'].forEach((row, index) => {
    ctx.fillStyle = index === 3 ? '#7cf6c9' : '#d8d2bf';
    ctx.fillText(row, 24, 70 + index * 32);
  });
  ctx.strokeStyle = 'rgba(124,246,201,0.35)';
  ctx.strokeRect(10, 10, 620, 220);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(12, 4.5), new THREE.MeshBasicMaterial({ map: texture }));
  board.position.set(-4, 5.2, -36.3);
  return board;
}

function terminalBuilding({ withPracticals = true, colliders, doors, seats } = {}) {
  const group = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: '#a9c2d4', emissive: '#e8c79a', emissiveIntensity: 0.16, metalness: 0.6, roughness: 0.16, transparent: true, opacity: 0.6 });
  const frameMat = material('#20262f', { metalness: 0.5, roughness: 0.45 });
  // A real shell, not one solid box. The apron and hall share the same
  // coordinates, collision solver and scene; no teleport or loading screen.
  const wall = surfacePbr('concreteWall', [18,4], {color:'#8a919b',roughness:0.76,normalScale:0.7});
  const floor = material('#a2a7ab',{roughness:0.68,metalness:0.08});
  const solid = (name,w,h,d,mat,x,y,z) => {
    const mesh=box(w,h,d,mat,[x,y,z]);mesh.name=name;group.add(mesh);
    addCollider(colliders,x,z,w,d,name);
    return mesh;
  };
  group.name='airport-walkable-terminal';
  solid('terminal-back-wall',82,16,0.6,wall,0,8,-66.7);
  solid('terminal-west-wall',0.6,16,30,wall,-40.7,8,-52);
  solid('terminal-east-wall',0.6,16,30,wall,40.7,8,-52);
  const roof=box(82,0.5,30,wall,[0,15.75,-52]);roof.name='terminal-roof';group.add(roof);
  const slab=box(81,0.04,29.4,floor,[0,0.02,-52]);slab.name='terminal-floor';group.add(slab);
  const portals=[-26,-9,9,26];
  const half=1.35;
  let cursor=-40.7;
  for (const [i,x] of portals.entries()) {
    const left=x-half,right=x+half;
    const span=left-cursor;
    solid('terminal-glazing-'+i,span,7.8,0.4,glass,(cursor+left)/2,3.9,-37);
    // A hinged glazed leaf uses the existing shared auto-door collision.
    const hinge=new THREE.Group();
    hinge.name='terminal-entry-door-'+i;
    hinge.position.set(left,0,-37);
    hinge.add(box(2*half,3.2,0.12,glass,[half,1.6,0]));
    hinge.add(box(0.12,3.2,0.18,frameMat,[2*half-0.06,1.6,0]));
    group.add(hinge);
    doors.push({id:hinge.name,hingeX:left,hingeZ:-37,width:2*half,thickness:0.12,heading:0,swing:Math.PI/2,hingeSide:1,open:0,group:hinge});
    group.add(box(2*half+0.2,0.28,0.5,frameMat,[x,3.38,-37]));
    cursor=right;
  }
  solid('terminal-glazing-end',40.7-cursor,7.8,0.4,glass,(cursor+40.7)/2,3.9,-37);
  group.add(box(82,8.2,0.6,wall,[0,11.9,-37]));
  group.add(box(82,0.22,0.5,frameMat,[0,7.8,-36.75]));
  // Grounded furnishings leave clear north/south aisles at all four doors.
  const benchMat=material('#243d4e',{roughness:0.72});
  for(const [i,x] of [-32,-16,16,32].entries()) {
    const tag='terminal-bench-'+i;
    const z=-53;
    solid(tag,3.2,0.44,0.72,benchMat,x,0.22,z);
    group.add(box(3.2,0.65,0.16,benchMat,[x,0.65,z-0.29]));
    for(const dx of [-0.8,0.8]) seats.push({
      id:tag+'-'+(dx<0?'left':'right'),label:'terminal bench',x:x+dx,z,y:0.44,heading:0,
      approachX:x+dx,approachZ:z+0.95,colliderTag:tag
    });
  }
  const counter=material('#435664',{roughness:0.64});
  solid('terminal-information-desk',8,1.1,1.8,counter,0,0.55,-62);
  const sign=(id,label,w,h,x,y,z,rotation=0)=>{
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),readableSignMaterial(label,{width:1024,height:256}));
    mesh.name=id;mesh.userData.tggSignText=label;mesh.position.set(x,y,z);mesh.rotation.y=rotation;group.add(mesh);
  };
  sign('airport-interior-information','INFORMATION / CHECK-IN',9,1.8,0,3.4,-65.8);
  sign('airport-interior-arrivals','ARRIVALS / GATE 9',9,1.8,-23,3.4,-65.8);
  sign('airport-interior-exit','EXIT / GROUND TRANSPORT',10,1.8,0,4.6,-37.4,Math.PI);
  for(const x of [-30,-15,0,15,30]) {
    group.add(box(0.18,0.16,24,new THREE.MeshBasicMaterial({color:'#e7edf4'}),[x,15.42,-52]));
  }
  if(withPracticals) {
    const hallLight=new THREE.PointLight('#fff0d8',300,45,2);
    hallLight.position.set(0,7,-53);group.add(hallLight);
  }
  group.add(departureBoard());
  // Roof plant, antenna and parapet.
  [-30, -6, 24].forEach((x, index) => {
    group.add(box(6, 1.6, 4, material('#39414c', { metalness: 0.4 }), [x, 16.9, -54 - index * 2]));
  });
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 9, 6), material('#5a646e', { metalness: 0.7 }));
  antenna.position.set(34, 20.5, -58);
  group.add(antenna);
  group.add(box(82, 0.5, 0.6, material('#4c555f', { metalness: 0.5 }), [0, 16.2, -36.6]));
  // Canopy over the curb.
  group.add(box(78, 0.35, 12, material('#2c333d', { metalness: 0.45 }), [0, 7.4, -30]));
  group.add(box(74, 0.06, 9, new THREE.MeshBasicMaterial({ color: '#ffe1b8' }), [0, 7.2, -30]));
  [-30, -18, -6, 6, 18, 30].forEach((x) => {
    group.add(box(0.5, 7.4, 0.5, frameMat, [x, 3.7, -25.2]));
    group.add(box(1.4, 0.12, 0.7, new THREE.MeshBasicMaterial({ color: '#ffe1b0' }), [x, 7.15, -27]));
  });
  // Gate 9 and arrivals signage.
  const gate = signBoard('GATE 9', 'ARRIVALS · MERIDIAN INTERNATIONAL', { width: 10, height: 2.6, color: '#7cf6c9' });
  gate.position.set(20, 5.4, -36.4);
  group.add(gate);
  const cargo = signBoard('AIR CARGO', 'SERVICE ROAD · WEST', { width: 7, height: 2, color: '#f0a35e' });
  cargo.position.set(-26, 5.2, -36.4);
  group.add(cargo);
  // Interior glow so the terminal reads as occupied.
  if (withPracticals) {
    const glow = new THREE.SpotLight('#f7e6c8', 700, 60, Math.PI / 3, 0.6, 2);
    glow.position.set(0, 14, -34);
    glow.target.position.set(0, 0, -26);
    group.add(glow, glow.target);
    // Curbside practicals so the player and van read on the open apron.
    const curb = new THREE.PointLight('#ffd9a8', 190, 34, 2);
    curb.position.set(2, 5.6, -26);
    group.add(curb);
    const kerb = new THREE.PointLight('#ffd9a8', 150, 30, 2);
    kerb.position.set(12, 5.2, -10);
    group.add(kerb);
  }
  return group;
}

function controlTower() {
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.1, 26, 10), material('#39414d', { metalness: 0.35 }));
  shaft.position.y = 13;
  group.add(shaft);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.0, 3.2, 10), new THREE.MeshStandardMaterial({ color: '#8fbfd4', metalness: 0.6, roughness: 0.15, transparent: true, opacity: 0.65 }));
  cab.position.y = 27;
  group.add(cab);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.4, 10), material('#20262f'));
  cap.position.y = 29.2;
  group.add(cap);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff5f4a' }));
  beacon.position.y = 30;
  group.add(beacon);
  group.position.set(46, 0, -58);
  return group;
}

function cargoShed({ density, withPracticals = true }) {
  const group = new THREE.Group();
  const wall = material('#3a4148', { roughness: 0.8, metalness: 0.2 });
  const trim = material('#22282e', { metalness: 0.45 });
  const shed = box(30, 9, 24, wall, [-73, 4.5, 58]);
  group.add(shed);
  group.add(box(31, 0.6, 25, trim, [-73, 9.2, 58]));
  // Dock canopy and roll-up doors on the east face.
  group.add(box(0.6, 6.5, 22, trim, [-57.8, 3.4, 58]));
  [-4, 4].forEach((offset) => {
    const door = box(0.3, 4.6, 4.6, material('#5d6871', { metalness: 0.5 }), [-57.5, 2.5, 58 + offset]);
    group.add(door);
    group.add(box(0.4, 0.35, 5, material('#f0a35e', { emissive: '#f0a35e', emissiveIntensity: 0.5 }), [-57.4, 5.1, 58 + offset]));
  });
  const sign = signBoard('MERIDIAN AIR CARGO', 'SHED 2 · BAY 2 · NIGHT SHIFT', { width: 11, height: 2.6, color: '#f0a35e' });
  sign.position.set(-57.2, 7.2, 58);
  sign.rotation.y = Math.PI / 2;
  group.add(sign);
  // Floodlights on the dock.
  const floodZ = withPracticals ? (density > 0.7 ? [47, 58, 69] : [58]) : [];
  floodZ.forEach((z) => {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 12, 8), trim);
    mast.position.set(-52, 6, z);
    group.add(mast);
    const head = box(1.4, 0.4, 0.7, new THREE.MeshBasicMaterial({ color: '#fff1d0' }), [-52, 12, z]);
    group.add(head);
    const flood = new THREE.SpotLight('#fff1d0', 900, 40, Math.PI / 4, 0.55, 2);
    flood.position.set(-52, 12, z);
    flood.target.position.set(-58, 0, z);
    group.add(flood, flood.target);
  });
  // Containers and yard clutter.
  const yard = [
    [-58, 74, 0.1, '#3f5a4a'],
    [-66, 76, -0.15, '#6a4a3c'],
    [-49, 80, 0.3, '#3a4d66'],
  ];
  yard.slice(0, Math.max(1, Math.round(yard.length * density))).forEach(([x, z, r, color]) => {
    group.add(container(x, z, r, color));
  });
  // Forklift silhouette.
  const forklift = new THREE.Group();
  forklift.add(box(1.6, 1.5, 2.4, material('#c8a13c', { metalness: 0.3 }), [0, 0.9, 0]));
  forklift.add(box(0.12, 2.6, 0.12, material('#2a2d33'), [0.7, 2.2, -1]));
  forklift.add(box(0.9, 0.1, 1.6, material('#40454d'), [0.7, 1.2, -1.4]));
  forklift.position.set(-62, 0, 44);
  forklift.rotation.y = 0.6;
  group.add(forklift);
  // The crate itself, lit and marked.
  const crate = makeCrate({ label: '808' });
  crate.position.set(-53.5, 0, 53);
  crate.name = 'crate-808';
  group.add(crate);
  const crateLight = withPracticals
    ? new THREE.PointLight('#f0a35e', 60, 14, 2)
    : new THREE.Object3D();
  crateLight.position.set(-53.5, 2.4, 53);
  group.add(crateLight);
  return { group, crate };
}

function airCargoHall({ density = 1, withPracticals = true } = {}) {
  const group = new THREE.Group();
  group.name = 'air-cargo-hall';
  const wall = material('#39424b', { roughness: 0.85, metalness: 0.15 });
  const trim = material('#20262d', { metalness: 0.4 });
  const steel = material('#5c6873', { metalness: 0.5 });
  const concrete = material('#2a3038', { roughness: 0.95 });

  // Shell and parapet.
  group.add(box(26, 11, 22, wall, [0, 5.5, 0]));
  group.add(box(27, 0.7, 23, trim, [0, 11.2, 0]));

  // Dock four: canopy, two roll-up doors, levellers and buffers on the apron face.
  const dock = new THREE.Group();
  dock.name = 'freight-dock';
  dock.add(box(3, 7.4, 22, trim, [-13.4, 4.2, 0]));
  [-5.4, 5.4].forEach((z) => {
    dock.add(box(0.35, 5.6, 6.4, steel, [-15.2, 2.9, z]));
    dock.add(box(0.5, 0.4, 6.8, new THREE.MeshBasicMaterial({ color: '#f0a35e' }), [-15.3, 6.2, z]));
    dock.add(box(3.2, 0.28, 4.6, concrete, [-17.2, 0.16, z]));
    dock.add(box(2.6, 0.5, 0.5, steel, [-17.6, 0.65, z - 2.6]));
  });
  group.add(dock);

  const sign = signBoard('MERIDIAN AIR CARGO', 'FREIGHT HALL · DOCK 4 · 24 HOURS', { width: 13, height: 3, color: '#f0a35e' });
  sign.position.set(-15.4, 8.8, 0);
  sign.rotation.y = -Math.PI / 2;
  group.add(sign);

  // Freight staging on the apron.
  const staging = [
    [-20, -9, 0.2, '#3f5a4a'],
    [-22.4, -2, -0.1, '#6a4a3c'],
    [-19.4, 4.2, 0.28, '#3a4d66'],
    [-22.8, 9.4, 0.06, '#4a3f5a'],
  ];
  staging.slice(0, Math.max(2, Math.round(staging.length * density))).forEach(([x, z, r, color]) => {
    group.add(container(x, z, r, color));
  });
  if (withPracticals) {
    [-9, 9].forEach((z) => {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 13, 8), trim);
      mast.position.set(-16.5, 6.5, z);
      group.add(mast);
      group.add(box(1.5, 0.4, 0.8, new THREE.MeshBasicMaterial({ color: '#fff1d0' }), [-16.5, 13, z]));
      const flood = new THREE.SpotLight('#fff1d0', 800, 42, Math.PI / 4, 0.55, 2);
      flood.position.set(-16.5, 13, z);
      flood.target.position.set(-26, 0, z);
      group.add(flood, flood.target);
    });
  }
  return { group };
}

function freighter({ withPracticals = true } = {}) {
  const group = new THREE.Group();
  group.name = 'freighter';
  const skin = material('#c9ced6', { roughness: 0.45, metalness: 0.35 });
  const dark = material('#3a4149', { metalness: 0.6 });
  const belly = material('#8b939d', { roughness: 0.6, metalness: 0.3 });

  // Hull along x: nose west, tail east.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 30, 20), skin);
  fuselage.rotation.z = Math.PI / 2;
  fuselage.position.set(0, 4.6, 0);
  group.add(fuselage);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.8, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin);
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(-15, 4.6, 0);
  group.add(nose);
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(2.8, 6, 18), skin);
  tailCone.rotation.z = -Math.PI / 2;
  tailCone.position.set(18, 5.4, 0);
  group.add(tailCone);

  // Nose cargo door open, ramp down onto the apron.
  const ramp = box(9.5, 0.3, 5.4, belly, [-19.4, 2.1, 0]);
  ramp.rotation.z = 0.22;
  group.add(ramp);
  group.add(box(0.4, 4.6, 5.6, dark, [-15.6, 3.4, 0]));

  // Wing with winglets, and four engines.
  group.add(box(8.6, 0.55, 27, skin, [0.6, 4.4, 0]));
  [-13.5, 13.5].forEach((z) => group.add(box(4.4, 0.45, 1.4, skin, [1.2, 4.9, z])));
  [-8.4, -4.2, 4.2, 8.4].forEach((z) => {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 3.4, 14), dark);
    engine.rotation.z = Math.PI / 2;
    engine.position.set(-1.4, 3.5, z);
    group.add(engine);
  });

  // Fin, stabiliser and gear.
  const fin = box(4.6, 6.4, 0.5, skin, [15.4, 8.2, 0]);
  fin.rotation.z = -0.24;
  group.add(fin);
  group.add(box(3.2, 0.4, 12, skin, [16.6, 6.6, 0]));
  [[-9, 0], [7, 7.4], [7, -7.4]].forEach(([x, z]) => {
    group.add(box(0.28, 2.6, 0.28, dark, [x, 1.4, z]));
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.42, 12), material('#101216'));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, 0.6, z);
    group.add(wheel);
  });
  if (withPracticals) {
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: '#7cf6c9' }));
    beacon.position.set(15.4, 11.6, 0);
    group.add(beacon);
  }
  return { group };
}

function studioExterior({ withPracticals = true } = {}) {
  const group = new THREE.Group();
  const brick = material('#4a2f2a', { roughness: 0.9 });
  const building = box(28, 13, 22, brick, [120, 6.5, 96]);
  group.add(building);
  // Windows.
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      const glow = col === 2 && row === 1 ? '#ffd9a0' : '#2c3a44';
      const win = box(2.6, 2, 0.2, new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 0.35 }), [109 + col * 4.4, 3.2 + row * 3.4, 84.9]);
      group.add(win);
    }
  }
  const sign = signBoard('STUDIO 808', 'RECORDING · MIXING · MASTERING', { width: 12, height: 3.2, color: '#f0a35e', background: '#150f14' });
  sign.position.set(112, 9.6, 84.8);
  group.add(sign);
  // Roll-up loading bay.
  const bay = box(0.4, 4.8, 6.4, material('#5b5f66', { metalness: 0.55 }), [105.8, 2.4, 90]);
  group.add(bay);
  group.add(box(0.6, 0.4, 7, new THREE.MeshBasicMaterial({ color: '#f0a35e' }), [105.7, 5.2, 90]));
  const baySign = signBoard('LOADING BAY', 'STUDIO 808 · DELIVERIES', { width: 6, height: 1.8, color: '#7cf6c9', background: '#101418' });
  baySign.position.set(105.6, 6.4, 90);
  baySign.rotation.y = Math.PI / 2;
  group.add(baySign);
  const alleyLight = withPracticals
    ? new THREE.PointLight('#ffcf9a', 260, 26, 2)
    : new THREE.Object3D();
  alleyLight.position.set(103, 6, 90);
  group.add(alleyLight);
  // Dumpster and pallets in the alley.
  group.add(box(2.2, 1.5, 1.3, material('#2f4a3c', { metalness: 0.4 }), [101, 0.75, 97]));
  group.add(box(1.6, 0.16, 1.2, material('#7a5a3c'), [102.4, 0.1, 82]));
  return group;
}

export function buildAirport({ settings = { propDensity: 1 } } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-airport';
  const colliders = [];
  const terminalDoors = [], terminalSeats = [];
  const density = settings.propDensity ?? 1;

  // Ground and roads. The apron is concrete, the service roads are asphalt.
  root.add(asphalt(420, 420, 0, 20, '#7f868e', 'concrete'));
  root.add(asphalt(16, 150, 0, 45, '#98a0a8'));
  root.add(asphalt(100, 18, -40, 48, '#98a0a8'));
  root.add(asphalt(180, 18, 75, 80, '#98a0a8'));
  root.add(asphalt(200, 30, 0, -104, '#7d848c'));
  root.add(asphalt(30, 26, -55, 48, '#8a929a', 'concrete'));

  // Road markings.
  for (let z = -26; z < 118; z += 12) root.add(roadMarking(0.32, 5, [0, 0, z]));
  for (let x = -74; x < -6; x += 12) root.add(roadMarking(5, 0.32, [x, 0, 48]));
  for (let x = 10; x < 165; x += 12) root.add(roadMarking(5, 0.32, [x, 0, 80]));
  for (let x = -90; x < 90; x += 16) root.add(roadMarking(8, 0.4, [x, 0, -104]));

  // Terminal.
  root.add(terminalBuilding({ withPracticals: (settings.dynamicLights ?? 4) > 0, colliders, doors:terminalDoors, seats:terminalSeats }));
  root.add(controlTower());
  addCollider(colliders, 46, -58, 7, 7, 'tower');

  // Curbside detail: a taxi, baggage carts and barriers keep the first frame
  // from reading as an empty apron.
  const taxi = new THREE.Group();
  const taxiBody = box(1.9, 1.1, 4.2, material('#c9a227', { roughness: 0.4, metalness: 0.35 }), [0, 0.75, 0]);
  const taxiCabin = box(1.75, 0.75, 2.1, material('#1a2029', { roughness: 0.2, metalness: 0.6 }), [0, 1.6, -0.15]);
  taxi.add(taxiBody, taxiCabin);
  const taxiWheel = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 14);
  [[-0.95, 1.25], [0.95, 1.25], [-0.95, -1.25], [0.95, -1.25]].forEach(([x, z]) => {
    const wheel = new THREE.Mesh(taxiWheel, material('#101216'));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.34, z);
    taxi.add(wheel);
  });
  const taxiSign = box(0.6, 0.22, 0.3, new THREE.MeshBasicMaterial({ color: '#ffe6b0' }), [0, 2.05, -0.1]);
  taxi.add(taxiSign);
  taxi.position.set(-5, 0, -18);
  taxi.rotation.y = 1.4;
  root.add(taxi);
  addCollider(colliders, -5, -18, 3.4, 4.6, 'taxi');

  for (let i = 0; i < 4; i += 1) {
    const cart = new THREE.Group();
    cart.add(box(1.3, 0.5, 0.8, material('#7d8794', { metalness: 0.4 }), [0, 0.55, 0]));
    cart.add(box(1.12, 0.7, 0.7, material('#3c4754'), [0, 1.1, 0]));
    cart.position.set(-2 + i * 3.2, 0, -34.5);
    cart.rotation.y = 0.12 * i;
    root.add(cart);
  }
  for (let i = 0; i < 7; i += 1) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.9, 8), material('#e0a13e', { metalness: 0.3 }));
    bollard.position.set(-12 + i * 4, 0.45, -33);
    root.add(bollard);
  }
  // Distant south skyline so the road has a destination.
  for (let i = 0; i < 12; i += 1) {
    const height = 16 + ((i * 11) % 34);
    const building = box(14, height, 12, material('#151b25', { roughness: 0.95 }), [-120 + i * 22, height / 2, 128]);
    root.add(building);
  }

  // Runway edge lights and parked aircraft.
  for (let x = -90; x <= 90; x += 10) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), new THREE.MeshBasicMaterial({ color: x % 30 === 0 ? '#7cf6c9' : '#f0a35e' }));
    light.position.set(x, 0.3, -114);
    root.add(light);
  }
  const planeA = makePlane();
  planeA.position.set(-30, 0, -100);
  planeA.rotation.y = 0.04;
  root.add(planeA);
  const planeB = makePlane();
  planeB.position.set(35, 0, -92);
  planeB.rotation.y = Math.PI;
  root.add(planeB);

  // Cargo shed.
  const cargo = cargoShed({ density, withPracticals: (settings.dynamicLights ?? 4) > 0 });
  root.add(cargo.group);
  addCollider(colliders, -73, 58, 30, 24, 'cargo-shed');
  addCollider(colliders, -58, 74, 6.1, 2.6, 'container');
  addCollider(colliders, -66, 76, 6.1, 2.6, 'container');

  // Meridian air-cargo hall, dock four, and the freighter it loads.
  const hall = airCargoHall({ density, withPracticals: (settings.dynamicLights ?? 4) > 0 });
  hall.group.position.set(50, 0, 8);
  root.add(hall.group);
  addCollider(colliders, 50, 8, 27, 23, 'air-cargo-hall');
  const cargoPlane = freighter({ withPracticals: (settings.dynamicLights ?? 4) > 0 });
  cargoPlane.group.position.set(58, 0, 46);
  cargoPlane.group.rotation.y = 0.15;
  root.add(cargoPlane.group);
  addCollider(colliders, 58, 46, 9, 32, 'freighter');

  // River and bridge to Studio Row.
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 120),
    new THREE.MeshStandardMaterial({ color: '#0b1a24', metalness: 0.9, roughness: 0.15 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(82, -1.4, 60);
  root.add(water);
  const bridge = box(30, 0.8, 18, material('#22262e', { roughness: 0.8 }), [82, 0.1, 80]);
  root.add(bridge);
  [-9, 9].forEach((z) => {
    root.add(box(30, 1.1, 0.3, material('#3a4048', { metalness: 0.5 }), [82, 1.0, 80 + z]));
    addCollider(colliders, 82, 80 + z, 30, 0.6, 'bridge-rail');
  });
  // River banks.
  root.add(box(28, 2.4, 3, material('#151a20'), [82, -0.2, 20]));
  root.add(box(28, 2.4, 3, material('#151a20'), [82, -0.2, 116]));

  // Studio Row exterior.
  root.add(studioExterior({ withPracticals: (settings.dynamicLights ?? 4) > 0 }));
  addCollider(colliders, 120, 96, 28, 22, 'studio-808');
  addCollider(colliders, 101, 97, 2.2, 1.3, 'dumpster');

  // Hangar and distant city mass.
  root.add(box(30, 11, 20, material('#1d222a', { metalness: 0.3 }), [-24, 5.5, 96]));
  addCollider(colliders, -24, 96, 30, 20, 'hangar');
  for (let i = 0; i < 14; i += 1) {
    const height = 12 + ((i * 7) % 26);
    const tower = box(9, height, 9, material('#11151c', { roughness: 0.9 }), [150 + (i % 4) * 14, height / 2, 30 + Math.floor(i / 4) * 18]);
    // Keep the playable airport exit clear of the distant skyline.
    if (Math.abs(tower.position.z - 80) >= 15) root.add(tower);
    else { tower.geometry.dispose(); tower.material.dispose(); }
  }

  // Street lights (fewer on mobile).
  const lampPositions = [
    [-9, -18],
    [9, 6],
    [-9, 34],
    [9, 58],
    [-9, 74],
    [20, 72],
    [58, 72],
    [104, 72],
    [-20, 40],
    [-44, 40],
    [-52, 40],
    [-46, 56],
  ];
  // Only the nearest lamps carry a real light; the rest stay emissive so the
  // mobile forward renderer is not asked for twenty dynamic point lights.
  const lightBudget = settings.dynamicLights ?? 4;
  lampPositions.slice(0, Math.round(lampPositions.length * Math.max(density, 0.5))).forEach(([x, z], index) => {
    root.add(lampPost(x, z, { withLight: index < lightBudget }));
  });

  // Objective rings.
  const pickupRing = objectiveRing(5.5);
  pickupRing.position.set(-54, 0, 48);
  root.add(pickupRing);
  const deliveryRing = objectiveRing(5.5);
  deliveryRing.position.set(104, 0, 90);
  root.add(deliveryRing);
  const crateRing = objectiveRing(2.2);
  crateRing.position.set(-53.5, 0, 53);
  root.add(crateRing);
  const hallRing = objectiveRing(5.5);
  hallRing.position.set(32, 0, 8);
  root.add(hallRing);
  const curbRing = objectiveRing(4);
  curbRing.position.set(4, 0, -26.5);
  root.add(curbRing);

  const npcs = [
    {
      id: 'tariq-vaughn',
      position: { x: 1.5, z: -24 },
      heading: Math.PI,
      label: 'Tariq Vaughn',
      name: 'Tariq',
      role: 'Cargo supervisor',
      lines: {
        idle: 'Van’s at curb three. Don’t make me come find you.',
        near: 'Crate 808 is at shed two, bay two. Load it, drive it to Maya, don’t open it.',
      },
    },
  ];

  return {
    root,
    colliders,
    doors:terminalDoors,
    furnitureSeats:terminalSeats,
    npcs,
    crate: cargo.crate,
    rings: { pickup: pickupRing, delivery: deliveryRing, crate: crateRing, hall: hallRing, curb: curbRing },
    spawn: { x: 14, z: -4, heading: Math.PI },
    // The apron, kerb and approach roads are all at grade. Without this the
    // foot solver had no surface anywhere in the airport.
    grounds: [{ minX: -150, maxX: 165, minZ: -130, maxZ: 130, top: 0, y: 0, tag: 'airport-apron' },{minX:-40.5,maxX:40.5,minZ:-66.7,maxZ:-37.3,top:0.04,y:0.04,tag:'airport-terminal-floor'}],
    // Match the authored roof footprints; the apron and access road stay wet.
    // The terminal is now walkable; the cargo buildings remain shells.
    weatherExclusions: [
      roofVolume('airport-terminal',0,-52,82,30,16),
      roofVolume('airport-terminal-canopy',0,-30,78,12,7.575),
      roofVolume('airport-cargo-shed',-73,58,31,25,9.5),
      roofVolume('airport-freight-hall',50,8,27,23,11.55),
      roofVolume('airport-studio-exterior',120,96,28,22,13),
      roofVolume('airport-hangar',-24,96,30,20,11),
    ],
    vanSpawn: { x: 4, z: -26.5, heading: Math.PI },
    triggers: {
      pickup: { x: -54, z: 48, radius: 7.5 },
      delivery: { x: 104, z: 90, radius: 8 },
      hall: { x: 32, z: 8, radius: 8 },
      curb: { x: 4, z: -26.5, radius: 6 },
    },
    bounds: { minX: -150, maxX: 165, minZ: -130, maxZ: 130 },
    map: {
      roads: [
        { x: 0, z: 45, w: 16, d: 150 },
        { x: -40, z: 48, w: 100, d: 18 },
        { x: 75, z: 80, w: 180, d: 18 },
        { x: 0, z: -104, w: 200, d: 30 },
      ],
      buildings: [
        { x: 0, z: -52, w: 82, d: 30, label: 'Terminal' },
        { x: -73, z: 58, w: 30, d: 24, label: 'Cargo' },
        { x: 120, z: 96, w: 28, d: 22, label: 'Studio 808' },
        { x: -24, z: 96, w: 30, d: 20, label: 'Hangar' },
        { x: 50, z: 8, w: 26, d: 22, label: 'Air cargo' },
        { x: 46, z: -58, w: 7, d: 7, label: 'Tower' },
      ],
      water: { x: 82, z: 60, w: 26, d: 120 },
      zones: [
        { x: -54, z: 48, r: 6, label: 'Cargo' },
        { x: 104, z: 90, r: 6, label: 'Studio' },
        { x: 32, z: 8, r: 6, label: 'Freight dock' },
      ],
    },
  };
}
