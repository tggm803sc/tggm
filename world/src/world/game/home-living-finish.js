import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// These coordinates follow the solid SOUTH wall (its inner face is z=7.0).
// The width plus both curtain offsets do not touch the front doorway.
export const SOUTH_LIVING_WINDOW = Object.freeze({ x: -2.72, y: 1.6, z: 6.85, width: 1.80, height: 1.20, curtainOffset: 1.12 });
export const SOUTH_FAMILY_FRAME = Object.freeze({ x: 2.21, y: 1.80, z: 6.976, width: 0.60, height: 0.45, depth: 0.048 });
export const LIVING_PLANT = Object.freeze({ x:1.7, z:6.58, potRadius:0.23, potHeight:0.37 });

/** A curved leaf with a real central fold and a taper to the tip. */
function leaf(length, width, bend) {
  const pos=[], color=[], index=[];
  for(let row=0;row<=6;row++){
    const t=row/6;
    const halfWidth = Math.sin(Math.PI*t)*width/2;
    for(const side of [-1,0,1]){
      pos.push(side*halfWidth, Math.sin(Math.PI*t*0.89)*bend + (side===0 ? 0 : -0.021*Math.sin(Math.PI*t)), length*t);
      const tint=side===0?1.08:side<0?0.84:0.96;
      color.push(tint,tint,tint);
    }
    if(row>0) for(let column=0;column<2;column++){
      const a=(row-1)*3+column,b=a+3;
      index.push(a,b,a+1,a+1,b,b+1);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function buildLivingPlant() {
  const {x,z,potHeight,potRadius}=LIVING_PLANT;
  const parts=[];
  function add(geometry, css) {
    const g=geometry.index ? geometry.toNonIndexed() : geometry;
    if(g!==geometry) geometry.dispose();
    const paint=new THREE.Color(css);
    const tones=g.getAttribute('color');
    const n=g.getAttribute('position').count;
    const colors=new Float32Array(n*3);
    for(let i=0;i<n;i++){
      colors[3*i]=paint.r*(tones?.getX(i)??1);
      colors[3*i+1]=paint.g*(tones?.getY(i)??1);
      colors[3*i+2]=paint.b*(tones?.getZ(i)??1);
    }
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    g.deleteAttribute('uv');
    parts.push(g);
  }
  add(new THREE.CylinderGeometry(potRadius,0.16,potHeight,18,1,true).translate(0,potHeight/2,0),'#945d44');
  add(new THREE.TorusGeometry(potRadius-0.006,0.014,5,18).rotateX(Math.PI/2).translate(0,potHeight-0.015,0),'#a66a4e');
  add(new THREE.CylinderGeometry(0.212,0.212,0.02,18).translate(0,potHeight-0.030,0),'#433024');
  const up=new THREE.Vector3(0,1,0);
  for(let stem=0;stem<5;stem++){
    const azimuth=stem*2.39996;
    const tip=new THREE.Vector3(Math.cos(azimuth)*(0.085+stem*0.012),0.94+stem*0.068,Math.sin(azimuth)*0.10);
    const base=new THREE.Vector3(tip.x*0.17,potHeight-0.019,tip.z*0.17);
    const line=tip.clone().sub(base);
    const turn=new THREE.Quaternion().setFromUnitVectors(up,line.clone().normalize());
    const mid=base.clone().addScaledVector(line,0.5);
    add(new THREE.CylinderGeometry(0.009,0.013,line.length(),6).applyQuaternion(turn).translate(...mid.toArray()),'#405b33');
    for(let tier=0;tier<4;tier++){
      const p=base.clone().lerp(tip,0.43+tier*0.17);
      const heading=azimuth+tier*2.03;
      const span=0.32-tier*0.052;
      add(leaf(span,0.115-tier*0.013,0.17-tier*0.019)
        .rotateX(-0.13+tier*0.04).rotateY(heading).translate(...p.toArray()),
      ['#4c6d41','#607e44','#385a3a','#63854b'][(stem+tier)%4]);
    }
  }
  const geometry=mergeGeometries(parts);
  for(const part of parts) part.dispose();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    vertexColors:true,side:THREE.DoubleSide,roughness:0.91,
  }));
  mesh.name='family-living-plant';
  mesh.position.set(x,0,z);
  mesh.receiveShadow=true;
  return mesh;
}
