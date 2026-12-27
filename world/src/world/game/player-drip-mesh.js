import * as THREE from 'three';
import { buildAvatarHair, buildAvatarHeadwear, buildAvatarBeard, buildAvatarInk } from './avatar-grooming-mesh.js';
import { addStreetwearMeshes } from './player-streetwear-mesh.js';

/**
 * Bind-space front hairline clearance for the existing licensed Casual Man
 * head. The posted Wave fade and Short locs shells/tips were covering its
 * brow/eye band. Smoothly compress only low central-front vertices; do not
 * move the crown, side/rear profile, head socket, or the baked body mesh.
 * Keep the original smooth normals by applying the local inverse-transpose
 * deformation, and keep a nonzero derivative (no flattened/degenerate cap).
 */
export function fitCasualPostedHair(mesh,style) {
  if(!['wave-fade','short-locs'].includes(style))return 0;
  const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal;
  if(!p||!n)return 0;
  const smooth=(x,a,b)=>THREE.MathUtils.smoothstep(x,a,b);
  const slope=(x,a,b)=>{
    const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);
    return 6*t*(1-t)/(b-a);
  };
  const normal=new THREE.Vector3();
  let changed=0;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+mesh.position.x,y=p.getY(i)+mesh.position.y,z=p.getZ(i)+mesh.position.z;
    const dz=smooth(z,.020,.055),sx=1-smooth(Math.abs(x),.065,.095);
    const weight=.8*dz*sx,dy=1.715-y;
    if(weight<=0||dy<=0)continue;
    // y' = y + weight(x,z)*(target-y)
    const a=-.8*dz*slope(Math.abs(x),.065,.095)*Math.sign(x)*dy;
    const b=1-weight;
    const c=.8*sx*slope(z,.020,.055)*dy;
    const ny=n.getY(i)/b;
    normal.set(n.getX(i)-a*ny,ny,n.getZ(i)-c*ny).normalize();
    p.setY(i,p.getY(i)+weight*dy);
    n.setXYZ(i,normal.x,normal.y,normal.z);
    changed++;
  }
  if(changed){
    p.needsUpdate=true;n.needsUpdate=true;
    mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
  }
  return changed;
}

/**
 * Figure-owned geometry on the licensed rig, authored in metre-scale bind
 * coordinates. Bone.attach converts from those coordinates to the rig's
 * centimeter units once. No extra textures, lights, or animated draw loop.
 */
export function mountPlayerDrip(model, drip, {low=false, avatar={}, fit='casual-man-cc0'}={}) {
  const head = model.getObjectByName('Head');
  const spine = model.getObjectByName('Spine');
  const buckets = new Map();
  const groupFor = (bone, name, color, { metalness = 0, roughness = 0.88 } = {}) => {
    const key = bone.name + ':' + name;
    if (buckets.has(key)) return buckets.get(key);
    const bucket = { bone, name, geometry: [], material: new THREE.MeshStandardMaterial({ color, metalness, roughness }) };
    buckets.set(key, bucket);
    return bucket;
  };
  const ellipsoid = (bucket, x, y, z, rx, ry, rz, angle = 0) => {
    const g = new THREE.SphereGeometry(1, 10, 7);
    g.scale(rx, ry, rz).rotateX(angle).translate(x, y, z);
    bucket.geometry.push(g);
  };
  const tube = (bucket, points, width) => {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    bucket.geometry.push(new THREE.TubeGeometry(curve, points.length * 3, width, 5, false));
  };
  const box = (bucket, x, y, z, w, h, d) => {
    bucket.geometry.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  };
  const grooming=[];
  // Only Casual Man has the matching baked head in both approved desktop and mobile rigs.
  // Other identities retain authored geometry instead of accepting visibly clipping guesses.
  if(head&&fit==='casual-man-cc0'){
    const dims={w:.097,h:.112,d:.112};
    const tone=drip.hairColor?.color||'#21191a';
    const hat=buildAvatarHeadwear({...drip.hat,low,dimensions:dims});
    const hair=hat?null:buildAvatarHair({style:drip.hair?.id,color:tone,trim:drip.hairTrim?.color,low,skin:'#513629',dimensions:dims});
    if(hat||hair){
      const mesh=hat||hair;
      mesh.userData.groomingStyle=mesh.name;
      mesh.name=hat?'player-drip-hat':'player-drip-hair';
      mesh.position.set(-.008,1.701,-.021);
      if(hair&&!hat)fitCasualPostedHair(hair,drip.hair?.id);
      grooming.push([head,mesh]);
    }
    const beard=buildAvatarBeard({id:drip.beard?.id==='original'?avatar.facialHair:drip.beard?.id,color:tone,low,dimensions:dims});
    if(beard){
      beard.position.set(-.006,1.648,-.000);
      grooming.push([head,beard]);
    }
    // The baked jacket covers both arms and chest. Keep the saved profile ink
    // IDs, but display only the exposed neck skin on this fixed clothing asset.
    const ink=buildAvatarInk({id:drip.inkNeck?.id,placement:'neck',project:(x,y)=>{
      const a=x*.40,r=.052;
      return [-.006+Math.sin(a)*r,1.519+y*.009, -.025+Math.cos(a)*r];
    }});
    if(ink&&spine)grooming.push([spine,ink]);
    else if(ink){ink.geometry.dispose();ink.material.dispose();}
  }
  if (spine && drip.top.color) {
    const fabric = groupFor(spine, 'top-layer', drip.top.color);
    const trim = groupFor(spine, 'top-trim', drip.top.trim);
    if (drip.top.id.endsWith('hoodie')) {
      ellipsoid(fabric, 0, 1.450, -.121, .139, .088, .083, -.34);
      tube(fabric, [[-.102,1.443,-.031],[-.079,1.499,-.075],[0,1.513,-.135],
        [.079,1.499,-.075],[.102,1.443,-.031]], .016);
      for (const side of [-1,1]) tube(trim, [[side*.055,1.454,.047],[side*.044,1.404,.070],[side*.045,1.366,.090]], .004);
    } else {
      tube(trim, [[-.094,1.453,.030],[-.040,1.409,.057],[0,1.386,.076],[.04,1.409,.057],[.094,1.453,.030]], .008);
      box(trim, -.086, 1.337, .083, .051, .025, .008);
    }
  }
  if (spine && drip.chain.color && !drip.chain.id.endsWith('-cuban')) {
    const metal = groupFor(spine, 'chain', drip.chain.color, { metalness: .75, roughness: .24 });
    tube(metal, [[-.083,1.472,.039],[-.074,1.432,.072],[-.046,1.390,.091],[0,1.372,.102],
      [.046,1.390,.091],[.074,1.432,.072],[.083,1.472,.039]], .0055);
    if (drip.chain.id === 'silver-link') ellipsoid(metal, 0, 1.351, .104, .016, .023, .005);
  }
  model.updateMatrixWorld(true);
  function ring(bucket,x,y,z,radius,width,roll=0,tilt=0) {
    const shape = new THREE.TorusGeometry(radius,width,5,10)
      .scale(1.2,.78,1).rotateY(tilt).rotateZ(roll).translate(x,y,z);
    bucket.geometry.push(shape);
  }
  addStreetwearMeshes({model,drip,groupFor,ellipsoid,tube,box,ring});
  const meshes=[];
  for(const [socket,mesh] of grooming){
    model.add(mesh);model.updateMatrixWorld(true);socket.attach(mesh);meshes.push(mesh);
  }
  for (const bucket of buckets.values()) {
    if (!bucket.geometry.length) { bucket.material.dispose(); continue; }
    const mesh = new THREE.Mesh(mergeWearable(bucket.geometry), bucket.material);
    mesh.name = 'player-drip-' + bucket.name;
    model.add(mesh);
    model.updateMatrixWorld(true);
    bucket.bone.attach(mesh);
    meshes.push(mesh);
  }
  return {
    meshes,
    dispose() {
      for (const mesh of meshes.splice(0)) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

/** Pack same-material pieces into one affordable draw on Mobile Low. */
function mergeWearable(geometries) {
  const xyz = [], normals = [];
  for (const geometry of geometries) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    xyz.push(...flat.attributes.position.array);
    normals.push(...flat.attributes.normal.array);
    if (flat !== geometry) flat.dispose();
    geometry.dispose();
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
    .setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
}
