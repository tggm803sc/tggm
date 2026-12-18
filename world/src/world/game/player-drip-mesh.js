import * as THREE from 'three';

/**
 * Figure-owned geometry on the licensed rig, authored in metre-scale bind
 * coordinates. Bone.attach converts from those coordinates to the rig's
 * centimeter units once. No extra textures, lights, or animated draw loop.
 */
export function mountPlayerDrip(model, drip) {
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
  if (head && drip.hat.color) {
    const hat = groupFor(head, 'hat', drip.hat.color);
    const isCap = drip.hat.id === 'chester-cap';
    ellipsoid(hat, -.008, isCap ? 1.750 : 1.767, -.021, .122, isCap ? .069 : .074, .133, -.08);
    if (isCap) ellipsoid(hat, 0, 1.733, .108, .109, .013, .076, .10);
    else ellipsoid(hat, -.008, 1.728, -.021, .121, .022, .134);
    const badge = groupFor(head, 'hat-badge', drip.hat.trim);
    box(badge, 0, 1.768, .107, .040, .018, .006);
  }
  // Tucking long pieces under headwear avoids hair poking through the cap.
  if (head && !drip.hat.color && drip.hair.id !== 'original') {
    const hair = groupFor(head, 'hair', drip.hairColor.color || '#21191a');
    if (['wave-fade','fresh-wave-fade'].includes(drip.hair.id)) {
      for (let i=0; i<5; i++) {
        const z = -.088+i*.032;
        const y = 1.791 + Math.sin(i*.64)*.012;
        tube(hair, [[-.077,y-.016,z],[-.04,y,z+.008],[.01,y+.007,z+.005],[.057,y-.007,z-.002]], .006);
      }
    } else if (['textured-crop','fresh-textured-crop'].includes(drip.hair.id)) {
      for (let i=0; i<15; i++) {
        const angle = i * 2.39996;
        const r = Math.sqrt((i+.4)/15);
        ellipsoid(hair, Math.cos(angle)*.084*r-.008, 1.795-.026*r*r,
          Math.sin(angle)*.099*r-.023, .020, .023, .019, .12*Math.cos(i));
      }
    } else {
      for (let i=0; i<9; i++) {
        const angle = (i/9)*Math.PI*2;
        const x = Math.cos(angle)*.083;
        const z = Math.sin(angle)*.086-.02;
        tube(hair, [[x*.42,1.812,z*.6],[x*.9,1.798,z],[x*1.2,1.75,z*1.19],
          [x*1.23,z > .035 ? 1.703 : 1.666,z*1.23]], .012);
      }
    }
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
  if (spine && drip.chain.color) {
    const metal = groupFor(spine, 'chain', drip.chain.color, { metalness: .75, roughness: .24 });
    tube(metal, [[-.083,1.472,.039],[-.074,1.432,.072],[-.046,1.390,.091],[0,1.372,.102],
      [.046,1.390,.091],[.074,1.432,.072],[.083,1.472,.039]], .0055);
    if (drip.chain.id === 'silver-link') ellipsoid(metal, 0, 1.351, .104, .016, .023, .005);
  }
  if (head && drip.grill?.color) {
    const grill = groupFor(head, 'grill', drip.grill.color, { metalness:.65, roughness:.24 });
    for (let i = -2; i <= 2; i++) box(grill, i*.008, 1.599, .104-Math.abs(i)*.002, .007, .004, .003);
  }
  const hand = model.getObjectByName('LeftHand') || model.getObjectByName('Hand.L');
  if (hand?.isBone && drip.watch?.color) {
    model.updateMatrixWorld(true);
    const at = model.worldToLocal(hand.getWorldPosition(new THREE.Vector3()));
    const wrist = groupFor(hand, 'watch', drip.watch.color, { metalness:.65, roughness:.28 });
    ellipsoid(wrist, at.x, at.y, at.z, .033, .021, .033);
    box(wrist, at.x, at.y + .022, at.z, .038, .008, .031);
  }
  const meshes = [];
  model.updateMatrixWorld(true);
  for (const bucket of buckets.values()) {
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
