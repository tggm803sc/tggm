import * as THREE from 'three';

// Cosmetic choices, not classifications inferred from a photo.
export function sculptSkinColor(source, undertone=1) {
  if (undertone===1) return source;
  const t=THREE.MathUtils.clamp((undertone-1)*5,-1,1);
  return new THREE.Color(source).multiply(new THREE.Color().setRGB(
    1 + Math.min(0,t)*.12,
    1 - Math.abs(t)*.035,
    1 - Math.max(0,t)*.16,
  )).getHex();
}

/** One optional color mesh, projected onto the actual sculpted cheek. */
export function buildFaceMarks(skull, { headW:w,headH:h,headD:d,rig,skinColor }) {
  const freckles=Number(rig?.freckles)||0, scar=Number(rig?.cheekScar)||0;
  if(freckles<=0&&scar<=0)return null;
  const ray=new THREE.Raycaster(),start=new THREE.Vector3(),forward=new THREE.Vector3(0,0,-1);
  const xyz=[],rgb=[],base=new THREE.Color(skinColor);
  const freckleTone=base.clone().multiplyScalar(.57);
  const scarTone=base.clone().lerp(new THREE.Color('#aa634f'),.28);
  function point(x,y){
    start.set(x,y,d);
    ray.set(start,forward);
    const hit=ray.intersectObject(skull,false)[0];
    return hit&&[x,y,hit.point.z+.0011];
  }
  function spot(x,y,rx,ry,color){
    const pivot=point(x,y);
    if(!pivot)return;
    const rim=Array.from({length:6},(_,i)=>point(x+rx*Math.cos(i*Math.PI/3),y+ry*Math.sin(i*Math.PI/3)));
    for(let i=0;i<rim.length;i++){
      if(!rim[i]||!rim[(i+1)%6])continue;
      xyz.push(...pivot,...rim[i],...rim[(i+1)%6]);
      for(let j=0;j<3;j++)rgb.push(color.r,color.g,color.b);
    }
  }
  for(let i=0;i<Math.ceil(Math.min(1,freckles)*24);i++){
    const side=i%2?1:-1;
    const u=((i*19+7)%31)/30,v=((i*13+9)%29)/28;
    spot(side*w*(.12+.22*u),h*(-.075-.10*v),.0007+u*.00072,.0006+v*.00066,freckleTone);
  }
  if(scar>0){
    const count=Math.ceil(Math.min(1,scar)*8);
    for(let i=0;i<count;i++)spot(w*(.22+i*.009),h*(-.09-i*.013),.0015,.0018,scarTone);
  }
  if(!xyz.length)return null;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geometry.computeVertexNormals();
  const result=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86}));
  result.name='studio-face-marks';
  return result;
}
