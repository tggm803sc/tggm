import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// These coordinates follow the solid SOUTH wall (its inner face is z=7.0).
// The width plus both curtain offsets do not touch the front doorway.
export const SOUTH_LIVING_WINDOW = Object.freeze({ x: -2.72, y: 1.6, z: 6.85, width: 1.80, height: 1.20, curtainOffset: 1.12 });
export const SOUTH_FAMILY_FRAME = Object.freeze({ x: 2.21, y: 1.80, z: 6.976, width: 0.60, height: 0.45, depth: 0.048 });
// Keep the tall canopy in the cabinet corner, off the entry shelf and the
// notebook/keys hand path. Its physical pot moves with the rendered plant.
export const LIVING_PLANT = Object.freeze({ x:2.41, z:6.55, potRadius:0.23, potHeight:0.37 });

/** A curved leaf with a real central fold and a taper to the tip. */
function leaf(length, width, bend, lean) {
  const pos=[], color=[], index=[];
  for(let row=0;row<=6;row++){
    const t=row/6;
    const envelope=Math.sin(Math.PI*t);
    const halfWidth=Math.pow(envelope,0.85)*(1.12-0.36*t)*width/2;
    const midrib=lean*envelope;
    for(const side of [-1,0,1]){
      // Bow at the shoulder, taper and droop naturally toward the tip. The
      // off-centre rib and unequal shoulders avoid a stack of identical fins.
      pos.push(midrib+side*halfWidth*(side<0?0.88:1.07),
        Math.sin(Math.PI*t*0.9)*bend-0.058*t*t*t-(side===0?0:0.027*envelope),length*t);
      const tint=(side===0?1.19:side<0?0.72:0.91)*(0.83+0.19*t);
      color.push(tint*(0.94+0.08*t),tint,tint*(0.97-0.11*t));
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
  function add(geometry, css, shade = null) {
    const g=geometry.index ? geometry.toNonIndexed() : geometry;
    if(g!==geometry) geometry.dispose();
    const paint=new THREE.Color(css);
    const tones=g.getAttribute('color');
    const vertices=g.getAttribute('position');
    const n=vertices.count;
    const colors=new Float32Array(n*3);
    for(let i=0;i<n;i++){
      const value=shade?.(vertices.getX(i),vertices.getY(i),vertices.getZ(i))??1;
      colors[3*i]=paint.r*(tones?.getX(i)??1)*value;
      colors[3*i+1]=paint.g*(tones?.getY(i)??1)*value;
      colors[3*i+2]=paint.b*(tones?.getZ(i)??1)*value;
    }
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    g.deleteAttribute('uv');
    parts.push(g);
  }
  // Warm glazed stoneware: bake tonal variation into the existing vertices
  // rather than add a texture, another draw, or a light to the living room.
  add(new THREE.CylinderGeometry(potRadius,0.16,potHeight,18,1,true).translate(0,potHeight/2,0),'#b58259',
    (px,y,pz)=>0.69+0.26*y/potHeight+0.085*Math.cos(6*Math.atan2(pz,px)));
  add(new THREE.TorusGeometry(potRadius-0.006,0.014,5,18).rotateX(Math.PI/2).translate(0,potHeight-0.015,0),'#c7a574');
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
      const span=0.34-tier*0.048+(stem%3)*0.012;
      const lean=((stem+tier)%2===0?1:-1)*(0.018+tier*0.004);
      add(leaf(span,0.135-tier*0.014,0.145-tier*0.018,lean)
        .rotateX(-0.12+tier*0.05).rotateY(heading).translate(...p.toArray()),
      ['#416a38','#739747','#315739','#7b9952'][(stem+tier)%4]);
    }
  }
  const geometry=mergeGeometries(parts);
  for(const part of parts) part.dispose();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    vertexColors:true,side:THREE.DoubleSide,roughness:0.76,
  }));
  mesh.name='family-living-plant';
  mesh.position.set(x,0,z);
  mesh.receiveShadow=true;
  return mesh;
}
