/** Two batched surfaces: lens nacelles and per-vertex LED light guides. They
 * ride the existing sprung body, don't spawn lights, and aren't colliders. */
import * as THREE from 'three';

const dark = new THREE.Color('#222933');
const edge = new THREE.Color('#586572');
const projector = new THREE.Color('#b2c6d8');
const signalRest = new THREE.Color('#482913');
const signalOn = new THREE.Color('#ff9d27').multiplyScalar(1.45);
const headOff = new THREE.Color('#a4b4c0');
const headOn = new THREE.Color('#e6f5ff').multiplyScalar(1.25);
const tailRest = new THREE.Color('#9f252d');
const tailBrake = new THREE.Color('#ff473f').multiplyScalar(1.25);

const cosmetics = {
  'cargo-van': { slope: .05, brow: .68, loops: false },
  'performance-sedan': { slope: .16, brow: .82, loops: true },
  'compact-sedan': { slope: .20, brow: .71, loops: true },
  'family-sedan': { slope: .24, brow: .79, loops: false },
  'luxury-sedan': { slope: -.08, brow: .86, loops: true },
  'electric-sedan': { slope: .04, brow: .92, loops: false },
  'sports-coupe': { slope: .30, brow: .77, loops: false },
  'muscle-car': { slope: .01, brow: .65, loops: true },
  suv: { slope: .08, brow: .83, loops: true },
  pickup: { slope: -.05, brow: .73, loops: true },
  motorcycle: { slope: .02, brow: .88, loops: false },
};

// Geometry is small enough to describe by shape, with no generated textures,
// shader customization or one draw per LED. Owner already stores all lenses.
const scratch = new THREE.Vector3();
const inverse = new THREE.Matrix4();
function localBounds(mesh, relativeTo) {
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox;
  inverse.copy(relativeTo.matrixWorld).invert();
  const result = new THREE.Box3();
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z,box.max.z]) {
    result.expandByPoint(scratch.set(x,y,z).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse));
  }
  return result;
}

function batch() {
  const positions = [], colours = [], bands = [];
  function poly(points, z, colour, band = null) {
    const start = positions.length / 3;
    for (let i=1;i<points.length-1;i++) for (const p of [points[0], points[i], points[i+1]]) {
      positions.push(p[0],p[1],typeof z === 'function' ? z(p[0]) : z);
      colours.push(colour.r,colour.g,colour.b);
    }
    if (band) bands.push({...band,start,count:positions.length/3-start});
  }
  function strip(x1,y1,x2,y2,t,z,colour,band) {
    const scale = t / (2*Math.hypot(x2-x1,y2-y1));
    const dx = (y2-y1)*scale, dy = (x2-x1)*scale;
    poly([[x1-dx,y1+dy],[x1+dx,y1-dy],[x2+dx,y2-dy],[x2-dx,y2+dy]],z,colour,band);
  }
  function disc(x,y,rx,ry,z,colour,band) {
    poly(Array.from({length:12},(_,i)=>[x+rx*Math.cos(i*Math.PI/6),y+ry*Math.sin(i*Math.PI/6)]),z,colour,band);
  }
  function mesh(name, material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
    geometry.computeVertexNormals();
    const node = new THREE.Mesh(geometry,material);
    node.name = name;
    // Near-flat, and in particular not a shadow/depth silhouette on its own.
    node.userData.vehicleNonShadow = true;
    return node;
  }
  return {poly,strip,disc,mesh,bands};
}

function frameFor(mesh, body, end) {
  const box = localBounds(mesh,body);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  return { x:c.x,y:c.y,z:end*(end>0?box.max.z:box.min.z),w:size.x,h:size.y };
}

export function installVehicleSignature(vehicle, id) {
  const lights = vehicle.userData.lights;
  const body = vehicle.userData.motionRig?.body ?? vehicle;
  if (!lights?.headlightLamps?.length || !lights.brakeLights?.length) return null;
  const styling = cosmetics[id] ?? cosmetics['family-sedan'];
  const shells = batch(), emit = batch();
  vehicle.updateMatrixWorld(true);
  const front = lights.headlightLamps.map(lamp=>frameFor(lamp,body,1));
  if(front.length===2 && ['sports-coupe','muscle-car','suv','pickup','electric-sedan','luxury-sedan'].includes(id)){
    const lip = new THREE.Color('#0f161d');
    const metal = new THREE.Color('#687480');
    const smoked = new THREE.Color('#222b34');
    const half = Math.max(.18,Math.min(...front.map(p=>Math.abs(p.x)-p.w*.55)));
    const taller = id==='pickup'||id==='suv', electric=id==='electric-sedan';
    const y=front[0].y-(taller?.055:.104), h=taller?.162:.109;
    const z=front[0].z+.010;
    const mouth=[[-half,y+h*.36],[half,y+h*.36],[half*.94,y-h*.14],
      [half*.72,y-h*.64],[-half*.72,y-h*.64],[-half*.94,y-h*.14]];
    shells.poly(mouth,z,electric?smoked:lip);
    const blades = electric?1:id==='muscle-car'?2:4;
    for(let i=0;i<blades;i++){
      const sy=y+h*(.23-i*.16), w=half*(.88-i*.057);
      shells.strip(-w,sy,w,sy,.009,z+.003,metal);
    }
    const crest=half*.096;
    shells.poly([[-crest,y+.009],[0,y+h*.38],[crest,y+.009],[0,y-h*.16]],z+.006,metal);
    if(!electric){
      for(const side of [-1,1])shells.poly([[side*half*.78,y-h*.74],
        [side*half*1.18,y-h*.58],[side*half*1.24,y-h*.94],[side*half*.64,y-h*.97]],z-.008,lip);
    }
  }

  for (const [end, lamps] of [[1,lights.headlightLamps],[-1,lights.brakeLights]]) {
    for (const lamp of lamps) {
      const lens = frameFor(lamp,body,end);
      // The van's lower rear guide cleared the old lamp but was clipped by
      // the luggage bumper. Follow the lamp tower rather than floating aft.
      if(end<0&&id==='cargo-van')lens.y+=.060;
      // Pickup's separately authored tailgate lives aft of the rear loft.
      if(end<0&&id==='pickup')lens.z+=.037;
      // Central running strips and bike projectors each get two equal
      // signature halves. This leaves the signal separated and inboard of
      // the actual wheel line, even on the narrow Velocity Cycle.
      const split = Math.abs(lens.x) < .06;
      const frames = split ? [-1,1].map(side=>({...lens,x:side*lens.w*.25,w:lens.w*.495})) : [lens];
      for (const {x,y,z,w,h} of frames) {
        const side = Math.sign(x);
        const hSafe = Math.max(.057,h), wSafe = Math.max(.065,w);
        const at = u=>x+side*u*wSafe;
        const lift = u=>y+u*hSafe;
        const level = end*(z+.006);
        const roll = split ? 0 : .026;
        const zz = t => px=>level+end*(t-(px-x)*side*roll);
        const tilt = end>0 ? styling.slope : styling.slope*.36;
        const inner = split ? -.485 : -.55, outer = split ? .48 : .53;
        shells.poly([[at(inner),lift(-.37)],[at(-.34),lift(-.56)],[at(outer),lift(-.38+tilt)],[at(outer),lift(.42+tilt)],[at(.28),lift(.52+tilt)],[at(inner),lift(.43)]],zz(0),dark);
        const bend = at(.34), a=at(inner+.02), b=at(outer-.025);
        const row = end>0 ? .27 : .20;
        const hue=end>0 ? headOn : tailRest, kind=end>0 ? 'head' : 'tail';
        emit.strip(a,lift(row-.059),bend,lift(row+tilt),hSafe*.18*styling.brow,zz(.004),hue,{kind});
        emit.strip(bend,lift(row+tilt),b,lift(row-.10+tilt),hSafe*.18,zz(.004),hue,{kind});
        if (styling.loops && end > 0) {
          const p = at(-.10);
          shells.disc(p,lift(-.07),Math.min(.027,wSafe*.10),hSafe*.25,zz(.005),edge);
          emit.disc(p,lift(-.07),Math.min(.017,wSafe*.06),hSafe*.16,zz(.006),projector,{kind});
        } else if (end < 0) {
          emit.strip(a,lift(-.02),bend,lift(-.02+tilt),hSafe*.10,zz(.004),hue,{kind});
        }
        // One sweep across three real segments, inside → outside. The stock
        // blink cadence/cancel still owns the off phase; LED sweep is visual.
        const signalWidth = split ? .47 : .81;
        const signalStart = split ? -.05 : -.39;
        const count = 3;
        for (let index=0;index<count;index++) {
          const u1=signalStart+signalWidth*index/count, u2=u1+signalWidth*.89/count;
          emit.strip(at(u1),lift(-.29+u1*tilt),at(u2),lift(-.29+u2*tilt),hSafe*.17,zz(.009),signalRest,{kind:'signal',side,index});
        }
      }
      lamp.visible = false;
    }
  }
  for (const lamp of lights.indicators ?? []) lamp.visible = false;
  const shell = shells.mesh('vehicle-signature-recess', new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.46,metalness:.46,side:THREE.DoubleSide}));
  const nodes = emit.mesh('vehicle-signature-led', new THREE.MeshBasicMaterial({color:0xffffff,vertexColors:true,toneMapped:false,side:THREE.DoubleSide}));
  body.add(shell,nodes);
  const halos=[];
  body.traverse(node=>{if(node.userData.halo)halos.push(node);});
  const signature={shell,mesh:nodes,bands:emit.bands,halos,cache:'',litSegments:{left:0,right:0}};
  vehicle.userData.exteriorSignature=signature;
  updateVehicleSignature(signature,{engineOn:true,brake:0});
  return signature;
}

export function updateVehicleSignature(signature,{indicator={},brake=0,engineOn=true,low=false,duty=.5}={}) {
  if (!signature) return;
  // At low settings it looks like a normal full-width single blink. This is
  // the same single draw and adds no transparent glow or animate-per-mesh work.
  const sweep = indicator.on ? low ? 3 : Math.min(3,1+Math.floor((indicator.phase ?? 0)*5/duty)) : 0;
  const left = indicator.hazard || indicator.side<0 ? sweep : 0;
  const right = indicator.hazard || indicator.side>0 ? sweep : 0;
  const stopping = Math.max(0,Math.min(16,Math.round(brake*16)));
  const key=[left,right,stopping,engineOn,low].join(':');
  if (key === signature.cache) return;
  signature.cache=key;
  signature.litSegments.left=left;
  signature.litSegments.right=right;
  const tail = new THREE.Color().lerpColors(tailRest,tailBrake,stopping/16);
  const attr=signature.mesh.geometry.getAttribute('color');
  for (const {kind,start,count,side,index} of signature.bands) {
    const colour = kind==='head' ? (engineOn ? headOn : headOff) :
      kind==='tail' ? tail : index<(side<0?left:right)?signalOn:signalRest;
    for (let i=start;i<start+count;i++) attr.setXYZ(i,colour.r,colour.g,colour.b);
  }
  attr.needsUpdate=true;
  for(const halo of signature.halos){
    const {baseOpacity,facing}=halo.userData.halo;
    halo.material.opacity=low?0:baseOpacity*(facing<0 ? .42+stopping*.036 : engineOn?.62:.02);
    halo.visible=halo.material.opacity>.005;
  }
}
