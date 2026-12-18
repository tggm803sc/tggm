import * as THREE from 'three';
import { nightFactor } from '../lighting.js';

const clamp01 = value => Number.isFinite(value) ? Math.max(0,Math.min(1,value)) : 0;
const near = (camera,point,range) => !Number.isFinite(camera?.x) || !Number.isFinite(camera?.z) ||
  (camera.x-point.x)**2+(camera.z-point.z)**2<=range**2;
const fixture = (x,y,z,w,h,d,color) => ({x,y,z,w,h,d,color});
const ribbon = (x,z,w,d,color,angle=0) => ({x,z,w,d,color,angle});

/** Use authored facade positions and existing asphalt heights. The amber and
 * cool accents preserve the established identity instead of re-skinning blocks. */
export function studioRowDressing({ studio, clubs, roadY }) {
  const studioSource={x:studio.x,z:studio.z+2.49,color:'#ffb36a',cool:'#79cae1'};
  const sources=[studioSource,...clubs.map(c=>({x:c.x,z:c.z+c.d/2+.83,color:c.color,cool:c.accent}))];
  return {
    kind:'studio-row', roadY, range:50,
    zones:sources.map(p=>({x:p.x,z:-105.5})),
    fixtures:sources.flatMap(({x,z,color,cool})=>[
      fixture(x,3.62,z,7.0,.09,.11,color),fixture(x-3.42,2.32,z,.09,2.45,.11,color),
      fixture(x+3.42,2.32,z,.09,2.45,.11,cool),fixture(x,3.81,z,4.4,.044,.09,cool),
    ]),
    ribbons:sources.flatMap(({x,color,cool})=>[
      ribbon(x-2.5,-101.2,3.6,7.9,color,.10),
      ribbon(x+2.8,-101.9,2.5,6.0,cool,-.09),
      ribbon(x,-98.4,4.4,5.8,color,-.04),
    ]),
    practicals:sources.map(({x,z,color})=>({x,y:2.65,z:z+1.15,color,reach:8,power:13})),
  };
}

export function exit78Dressing({ signX, signZ, ramp }) {
  const dx=ramp.join.x-ramp.diverge.x,dz=ramp.join.z-ramp.diverge.z;
  const angle=Math.atan2(dx,dz), rampStripe=t=>({x:ramp.diverge.x+dx*t,z:ramp.diverge.z+dz*t});
  return {
    kind:'exit-78', roadY:.094, range:58, zones:[{x:ramp.diverge.x,z:ramp.diverge.z},{x:signX,z:signZ+33}],
    fixtures:[fixture(signX-1.95,2.4,signZ+.05,.095,.68,.09,'#ffcf81'),
      fixture(signX+1.95,2.4,signZ+.05,.095,.68,.09,'#ffcf81'),
      fixture(signX,3.03,signZ+.025,3.15,.055,.06,'#b6e3c5')],
    ribbons:[
      ...[.08,.19,.32].map((t,i)=>{const p=rampStripe(t);return ribbon(p.x+.7,p.z,1.75,7+i*2,i===1?'#ffd493':'#adccbc',angle);}),
      ribbon(ramp.diverge.x+3.7,signZ+8,2.6,12,'#d5e6bc'),ribbon(ramp.diverge.x+2.9,signZ+31,2.2,10,'#e7b77f'),
    ],
    practicals:[{x:signX-1.2,y:3.3,z:signZ+1.1,color:'#ffddab',reach:10,power:10}],
  };
}

export function musicRoomDressing({ kind, ceiling, north, span, trim, accent }) {
  return {
    kind, indoor:true, roadY:.009, zones:[], range:Infinity,
    fixtures:[
      fixture(-span*.42,ceiling-.58,north,span*.49,.063,.10,accent),
      fixture(span*.42,ceiling-.58,north,span*.49,.063,.10,trim),
      fixture(-span*.7,2.4,north,.085,2.35,.12,accent),
      fixture(span*.7,2.4,north,.085,2.35,.12,trim),
      fixture(-span*.44,.26,north+.15,span*.46,.035,.10,accent),
      fixture(span*.44,.26,north+.15,span*.46,.035,.10,trim),
    ],
    ribbons:[
      ribbon(-span*.46,north+2.6,1.55,4.6,accent,.05),
      ribbon(span*.46,north+2.6,1.55,4.6,trim,-.05),
    ],
    practicals:[
      {x:-span*.58,y:2.8,z:north+1.05,color:accent,reach:8.5,power:18},
      {x:span*.58,y:2.8,z:north+1.05,color:trim,reach:8.5,power:21},
    ],
  };
}

function stripBatch(rows) {
  const geometry=new THREE.BoxGeometry(1,1,1);
  const material=new THREE.MeshBasicMaterial({ color:'#ffffff' });
  // High luminance is per-fixture via color, with one instanced draw call.
  const mesh=new THREE.InstancedMesh(geometry,material,rows.length);
  const dummy=new THREE.Object3D();
  for(const [i,p] of rows.entries()) {
    dummy.position.set(p.x,p.y,p.z);dummy.scale.set(p.w,p.h,p.d);dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new THREE.Color(p.color).multiplyScalar(1.46));
  }
  mesh.name='nextgen-emissive-rim-strips';
  mesh.computeBoundingSphere();
  return mesh;
}

function sheenTexture() {
  const size=32,data=new Uint8Array(size*size*4);
  for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
    const x=Math.abs((i+.5)/size*2-1),v=(j+.5)/size;
    const edge=Math.max(0,1-x)**2.6;
    const tail=Math.sin(Math.PI*v)**1.1*(1-.50*v);
    const broken=.59+.41*((i*31+j*17+i*j*7)%37)/36;
    const at=(j*size+i)*4;
    data[at]=data[at+1]=data[at+2]=255;
    data[at+3]=Math.round(edge*tail*broken*246);
  }
  const texture=new THREE.DataTexture(data,size,size);
  texture.needsUpdate=true;
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  return texture;
}

function sheenBatch(rows,y) {
  const pos=[],uv=[],rgb=[];
  for(const {x,z,w,d,color,angle} of rows) {
    const c=Math.cos(angle),s=Math.sin(angle),tint=new THREE.Color(color);
    for(const [u,v] of [[0,0],[0,1],[1,0],[1,0],[0,1],[1,1]]) {
      const a=(u-.5)*w,b=(v-.5)*d;
      pos.push(x+a*c+b*s,y,z-a*s+b*c);
      uv.push(u,v); rgb.push(tint.r,tint.g,tint.b);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  const m=new THREE.MeshBasicMaterial({
    map:sheenTexture(),vertexColors:true,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,opacity:0,toneMapped:false,
  });
  const mesh=new THREE.Mesh(g,m);
  mesh.name='nextgen-pavement-light-streaks';
  return mesh;
}

/** Geometry and GPU resources exist only while the opt-in profile requests
 * them: switching back to Mobile Low detaches and disposes every owned buffer.
 * The existing scene disposes currently mounted resources on normal exit. */
export function mountNextgenSceneDressing(root, config, reflectors=[]) {
  let rig=null,wetness=0,lastCamera=null;
  const materials=reflectors.filter(Boolean).map(mesh=>mesh.material);
  const originals=[];
  const isNear=camera=>config.indoor || config.zones.some(point=>near(camera,point,config.range));
  const enabledState = () => Boolean(rig);
  function build() {
    const group=new THREE.Group();group.name='nextgen-'+config.kind;
    const strips=stripBatch(config.fixtures);
    const sheen=sheenBatch(config.ribbons,config.roadY);
    const lights=Array.from({length:config.indoor?2:1},(_,i)=>{
      const lamp=new THREE.PointLight('#ffffff',0,8,2);
      lamp.name='nextgen-neon-rim-'+i;
      group.add(lamp);
      return lamp;
    });
    group.add(strips,sheen);
    root.add(group);
    if(config.indoor) for(const m of new Set(materials)) {
      originals.push({m,roughness:m.roughness,metalness:m.metalness});
      m.roughness=Math.min(m.roughness,.36);
      m.metalness=Math.max(m.metalness,.11);
    }
    return {group,strips,sheen,lights};
  }
  function dispose() {
    if(!rig) return;
    root.remove(rig.group);
    rig.strips.geometry.dispose();rig.strips.material.dispose();rig.strips.dispose?.();
    rig.sheen.geometry.dispose();rig.sheen.material.map.dispose();rig.sheen.material.dispose();
    for(const {m,roughness,metalness} of originals) { m.roughness=roughness;m.metalness=metalness; }
    originals.length=0;
    rig=null;
  }
  function setState({enabled=false,wetness:wet=0,hour=22,camera=null}={}) {
    if(!enabled) { dispose(); lastCamera=null; return; }
    lastCamera=camera?.position ?? camera;
    wetness=clamp01(wet);
    rig ||= build();
    const darkness=config.indoor?1:nightFactor(Number.isFinite(hour)?hour:22);
    const local=isNear(lastCamera);
    rig.group.visible=local;
    rig.strips.material.color.setScalar(.36+1.25*darkness);
    rig.sheen.material.opacity=config.indoor ? .14 : clamp01((wetness-.10)/.90)*(.12+.62*darkness);
    rig.sheen.visible=rig.sheen.material.opacity>.015;
    const sorted=config.practicals.length>1 && !config.indoor && Number.isFinite(lastCamera?.x) && Number.isFinite(lastCamera?.z)
      ? config.practicals.reduce((best,next)=>
        ((next.x-lastCamera.x)**2+(next.z-lastCamera.z)**2 < (best.x-lastCamera.x)**2+(best.z-lastCamera.z)**2)?next:best)
      : null;
    for(const [index,lamp] of rig.lights.entries()) {
      const source=sorted || config.practicals[index];
      lamp.position.set(source.x,source.y,source.z);lamp.color.set(source.color);
      lamp.distance=source.reach;
      lamp.intensity=source.power*(.08+.92*darkness);
    }
  }
  function getReflectors(camera = lastCamera) {
    return enabledState() && isNear(camera?.position ?? camera) && (config.indoor || wetness>=.16)
      ? reflectors : [];
  }
  return {setState,getReflectors,dispose,isMounted:enabledState};
}
