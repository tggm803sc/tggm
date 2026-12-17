/** Local sculpt/shading work for the ambient Stackhouse family only.
 * The CC0 authored GLBs retain their original rigs, indices, UV/skin weights
 * and grounding. No external art, texture requests or replacement body.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const cache=new WeakMap();
const p=new THREE.Vector3();
const n=new THREE.Vector3();
const a=new THREE.Vector3();
const b=new THREE.Vector3();
const c=new THREE.Vector3();
const accum=new THREE.Vector3();

function unit(value){return THREE.MathUtils.clamp(value,0,1);}

/** Weld only for averaging. Vertex and skin data are kept bitwise intact. */
export function householdSmoothGeometry(original, surface) {
  const cloud=original.getAttribute('position');
  const normals=original.getAttribute('normal');
  if(!cloud || !normals || original.index?.count<3) return original;
  let cached=cache.get(original);
  if(!cached) cache.set(original,cached=new Map());
  if(cached.has(surface)) return cached.get(surface);
  const hand=surface==='hands';
  const groups=new Map();
  const belongs=new Uint32Array(cloud.count);
  const sums=[];
  const links=[];
  const anchors=[];
  for(let i=0;i<cloud.count;i++){
    p.fromBufferAttribute(cloud,i);
    // 1/5000th of the normalized mesh range, larger than one quantization
    // step but far smaller than the seam openings we need to preserve.
    const key=[p.x,p.y,p.z].map(v=>Math.round(v*5000)).join(':');
    if(!groups.has(key)){
      groups.set(key,sums.length);
      sums.push(new THREE.Vector3());
      if(hand){links.push(new Set());anchors.push(p.clone());}
    }
    belongs[i]=groups.get(key);
  }
  const idx=original.index;
  const count=idx?.count ?? cloud.count;
  for(let i=0;i+2<count;i+=3){
    const i0=idx?.getX(i)??i, i1=idx?.getX(i+1)??i+1, i2=idx?.getX(i+2)??i+2;
    a.fromBufferAttribute(cloud,i0);
    b.fromBufferAttribute(cloud,i1).sub(a);
    c.fromBufferAttribute(cloud,i2).sub(a);
    b.cross(c);
    if(b.lengthSq()<1e-18)continue;
    // Bound the influence of wide triangles on small detail (nose/knuckles).
    b.setLength(Math.min(.015,Math.sqrt(b.length())));
    for(const j of [i0,i1,i2]) sums[belongs[j]].add(b);
    if(hand){
      const trio=[belongs[i0],belongs[i1],belongs[i2]];
      for(const g of trio){
        if(Math.abs(anchors[g].x)<=.74)continue;
        for(const neighbor of trio)if(g!==neighbor)links[g].add(neighbor);
      }
    }
  }
  sums.forEach(v=>v.normalize());
  const out=new Float32Array(cloud.count*3);
  const color=new Float32Array(cloud.count*3);
  const positions=hand?new Float32Array(cloud.count*3):null;
  const offsets=hand?anchors.map((center,i)=>{
    if(links[i].size<3)return null;
    const average=new THREE.Vector3();
    let count=0;
    for(const j of links[i]){
      if(center.distanceToSquared(anchors[j])>.05*.05)continue;
      average.add(anchors[j]);count++;
    }
    if(count<3)return null;
    const weight=unit((Math.abs(center.x)-.74)/.075)*.34;
    const offset=average.multiplyScalar(1/count).sub(center).multiplyScalar(weight);
    // A few millimetres at the model's scale; do not shrink fingertips or
    // close webbing. Keep cuffs, wrist and torso bitwise in their bindings.
    if(offset.lengthSq()>.012*.012)offset.setLength(.012);
    return offset;
  }):null;
  const neutral=new THREE.Color();
  const isSkin=surface==='head-skin';
  const hasColor=isSkin||surface==='tailoring';
  for(let i=0;i<cloud.count;i++){
    n.fromBufferAttribute(normals,i).normalize();
    const sum=sums[belongs[i]];
    // Protect deep folds and hard creases; simply average authored facets on
    // curved forms with coherent surface direction.
    const alignment=n.dot(sum);
    p.fromBufferAttribute(cloud,i);
    const zone=hand?unit((Math.abs(p.x)-.74)/.060):1;
    if(hand){
      const offset=offsets[belongs[i]];
      if(offset)p.add(offset);
      p.toArray(positions,i*3);
    }
    accum.copy(n).lerp(sum,unit((alignment-.24)/.62)*zone*(surface==='tailoring' ? .62 : .78)).normalize();
    accum.toArray(out,i*3);
    if(hasColor) {
      p.fromBufferAttribute(cloud,i);
      if(isSkin){
        const cheek=unit(1-Math.hypot((Math.abs(p.x)-.31)*4.3,(p.y+.10)*3.6,(p.z-.52)*2.8));
        const lower=unit((p.y+.52)*1.45);
        neutral.setRGB(.78+.20*lower+.02*cheek,.74+.23*lower-.04*cheek,.70+.27*lower-.035*cheek);
      }else{
        const contour=unit(.5+p.y*.27+p.z*.48);
        neutral.setRGB(.63+contour*.35,.65+contour*.33,.67+contour*.31);
      }
      neutral.toArray(color,i*3);
    }
  }
  // Clone the attribute dictionary, not large immutable backing buffers.
  // These finishes last no longer than the already shared source scene.
  const geo=new THREE.BufferGeometry();
  geo.setIndex(original.index);
  for(const [key,attribute] of Object.entries(original.attributes))geo.setAttribute(key,attribute);
  geo.setAttribute('normal',new THREE.BufferAttribute(out,3));
  if(hand)geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  if(hasColor)geo.setAttribute('color',new THREE.BufferAttribute(color,3));
  geo.boundingBox=original.boundingBox?.clone()??null;
  geo.boundingSphere=original.boundingSphere?.clone()??null;
  if(hand){geo.computeBoundingBox();geo.computeBoundingSphere();}
  for(const group of original.groups)geo.addGroup(group.start,group.count,group.materialIndex);
  geo.setDrawRange(original.drawRange.start,original.drawRange.count);
  cached.set(surface,geo);
  return geo;
}

// An original coiled updo for Nia. Coils follow the 3D skull and head bone,
// rather than a sprite or an interchangeable tall mohawk. Small volume and
// one indexed draw; the underlying head rig remains the art source of truth.
export function createNiaCoiledHair(){
  const parts=[];
  const base=new THREE.Color('#251917');
  const warm=new THREE.Color('#49302a');
  const tint=new THREE.Color();
  function colorize(g, seed) {
    const pos=g.getAttribute('position');
    const rgb=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++){
      const t=.10+.48*unit((pos.getY(i)-.114)/.161)+.12*Math.sin(seed*1.8+pos.getX(i)*68+pos.getZ(i)*47);
      tint.copy(base).lerp(warm,unit(t)).toArray(rgb,i*3);
    }
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    parts.push(g);
  }
  const cap=new THREE.SphereGeometry(1,20,12,0,Math.PI*2,0,Math.PI*.66);
  const xyz=cap.getAttribute('position');
  for(let i=0;i<xyz.count;i++){
    const x=xyz.getX(i),y=xyz.getY(i),z=xyz.getZ(i);
    const wav=1+.028*Math.sin(x*29+z*18)+.019*Math.cos(z*36-y*25);
    xyz.setXYZ(i,x*.109*wav,.136+y*.095+Math.min(0,z)*.048,z*.104*wav-.008);
  }
  cap.computeVertexNormals();
  colorize(cap,0);
  let k=0;
  function coil(x,y,z,sx,sy,sz){
    const g=new THREE.SphereGeometry(1,8,6);
    g.scale(sx,sy,sz);
    g.rotateY(Math.sin(k*2.399)*.65);
    g.translate(x,y,z);
    colorize(g,++k);
  }
  for(let i=0;i<14;i++){
    const t=i*Math.PI/7, sx=Math.cos(t), sz=Math.sin(t);
    coil(sx*.077,.189+Math.min(0,sz)*.012,sz*.077-.010,.030,.029,.032);
  }
  for(let i=0;i<8;i++){
    const t=i*Math.PI/4;
    coil(.014+Math.cos(t)*.046,.232,-.059+Math.sin(t)*.046,.027,.027,.029);
  }
  coil(.009,.258,-.065,.054,.033,.048);
  const hair=new THREE.Mesh(mergeGeometries(parts),
    new THREE.MeshStandardMaterial({vertexColors:true,roughness:.89,metalness:0}));
  parts.forEach(g=>g.dispose());
  hair.name='stackhouse-nia-coils';
  return hair;
}

const sculptCache = new WeakMap();

/**
 * One local subdivision pass on the rigged face. Welded interior edges bow
 * toward the original normal field; UV/material seams remain exactly linear.
 * Original rig bindings and pose indices are preserved. New edge vertices
 * merge the two skin bindings and retain the strongest four influences.
 */
export function sculptHouseholdHead(geometry) {
  if (sculptCache.has(geometry)) return sculptCache.get(geometry);
  const attrs = geometry.attributes;
  const pos = attrs.position, norm = attrs.normal;
  if (!geometry.index || !pos || !norm || !attrs.skinWeight || !attrs.skinIndex ||
      pos.count > 1550 || Object.keys(geometry.morphAttributes).length || geometry.groups.length > 1) {
    return geometry;
  }
  const counts = new Map(), indices = [], mids = new Map();
  const pairs = (a,b,c) => [[a,b],[b,c],[c,a]];
  const key = (a,b) => Math.min(a,b)*pos.count+Math.max(a,b);
  const get = (attr,i,j) => [attr.getX,attr.getY,attr.getZ,attr.getW][j].call(attr,i);
  const out = Object.fromEntries(Object.entries(attrs).map(([k,attr]) => [
    k, Array.from({length:attr.count*attr.itemSize},(_,i)=>get(attr,Math.floor(i/attr.itemSize),i%attr.itemSize)),
  ]));
  for (let i=0;i<geometry.index.count;i+=3) {
    const [a,b,c] = [i,i+1,i+2].map(j=>geometry.index.getX(j));
    for(const [u,v] of pairs(a,b,c)) counts.set(key(u,v),(counts.get(key(u,v))||0)+1);
  }
  const pa=new THREE.Vector3(), pb=new THREE.Vector3(), na=new THREE.Vector3(), nb=new THREE.Vector3();
  const center=new THREE.Vector3(), delta=new THREE.Vector3(), blend=new THREE.Vector3();
  function midpoint(i,j) {
    const k=key(i,j);
    if(mids.has(k))return mids.get(k);
    const result=out.position.length/3;
    mids.set(k,result);
    pa.fromBufferAttribute(pos,i); pb.fromBufferAttribute(pos,j);
    na.fromBufferAttribute(norm,i).normalize(); nb.fromBufferAttribute(norm,j).normalize();
    center.copy(pa).lerp(pb,.5);
    if(counts.get(k)===2 && na.dot(nb)>.58 && delta.subVectors(pb,pa).lengthSq()<.036){
      // Sample the curved normal field at the middle, keeping the adjustment
      // small enough to preserve eyelids, the lips, and the original silhouette.
      center.addScaledVector(na,-delta.dot(na)*.13)
        .addScaledVector(nb,delta.dot(nb)*.13);
    }
    out.position.push(center.x,center.y,center.z);
    blend.copy(na).add(nb);
    if(blend.lengthSq()<1e-8) blend.copy(na);
    blend.normalize();
    out.normal.push(blend.x,blend.y,blend.z);
    const weightMap=new Map();
    for (const v of [i,j]) for(let n=0;n<4;n++){
      const joint=get(attrs.skinIndex,v,n), w=get(attrs.skinWeight,v,n);
      if(w>0)weightMap.set(joint,(weightMap.get(joint)||0)+w*.5);
    }
    const top=[...weightMap].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,4);
    const total=top.reduce((sum,entry)=>sum+entry[1],0)||1;
    for(let n=0;n<4;n++){
      out.skinIndex.push(top[n]?.[0]||0); out.skinWeight.push((top[n]?.[1]||0)/total);
    }
    for(const [name,attr] of Object.entries(attrs)){
      if(['position','normal','skinIndex','skinWeight'].includes(name))continue;
      for(let n=0;n<attr.itemSize;n++)out[name].push((get(attr,i,n)+get(attr,j,n))*.5);
    }
    return result;
  }
  for(let i=0;i<geometry.index.count;i+=3){
    const [a,b,c]=[i,i+1,i+2].map(j=>geometry.index.getX(j));
    const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);
    indices.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
  }
  const result=new THREE.BufferGeometry();
  result.setIndex(indices);
  for(const [name,attr] of Object.entries(attrs)){
    const type=name==='skinIndex'?Uint16Array:Float32Array;
    result.setAttribute(name,new THREE.BufferAttribute(new type(out[name]),attr.itemSize));
  }
  if(geometry.groups.length)result.addGroup(0,indices.length,geometry.groups[0].materialIndex);
  result.computeBoundingBox(); result.computeBoundingSphere();
  sculptCache.set(geometry,result);
  return result;
}
