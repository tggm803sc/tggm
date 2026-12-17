/**
 * Original Piedmont plants, built as metre-normalized opaque meshes. The oak
 * has a broad uneven crown and visible forks; loblolly pines have an upright
 * leader and wind-shaped needle fans instead of stacked cones. One draw per
 * species via scene instancing: no transparent foliage, off-site assets or LOD
 * tree sprites. Public coordinates and foliage tests remain scene-owned.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const GOLDEN = 2.399963;
const UP = new THREE.Vector3(0, 1, 0);
const vec = (x,y,z) => new THREE.Vector3(x,y,z);
const bark = ['#635243','#574638','#77614a'];
const oak = ['#465c31','#627746','#7e8e50','#517045','#72804c'];
const pine = ['#344e35','#536749','#62764d','#3e6446'];
const grass = ['#586b38','#85964e','#687f45','#a4a869'];

function partBag() {
  const parts = [];
  const add = (geometry, color, grain = 0.11) => {
    if (geometry.index) {
      const source = geometry;
      geometry = geometry.toNonIndexed();
      source.dispose();
    }
    const pos = geometry.attributes.position;
    const rgb = new Float32Array(pos.count * 3);
    const tint = new THREE.Color(color);
    const shade = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const wave = Math.sin(pos.getX(i) * 83 + pos.getY(i) * 23 + pos.getZ(i) * 38);
      shade.copy(tint).multiplyScalar(1 + grain * wave);
      shade.toArray(rgb, i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    parts.push(geometry);
  };
  return { add, finish: () => {
    const mesh = mergeGeometries(parts);
    parts.forEach(part => part.dispose());
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    return mesh;
  } };
}

function branch(bag, a, b, base, tip, n = 0, sides = 6) {
  const delta = b.clone().sub(a);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, delta.clone().normalize());
  bag.add(new THREE.CylinderGeometry(tip, base, delta.length(), sides)
    .applyQuaternion(q).translate(...a.clone().addScaledVector(delta, 0.5).toArray()), bark[n % bark.length]);
}

function clump(bag, centre, w, h, d, seed, color, detail = 1) {
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const warp = 1 + Math.sin(x * 5.7 + y * 8.3 + seed) * Math.cos(z * 11.3 - seed) * 0.21;
    p.setXYZ(i, x * w * warp, y * h * warp, z * d * warp);
  }
  geometry.computeVertexNormals();
  geometry.translate(...centre.toArray());
  bag.add(geometry, color, 0.17);
}

function surface(points) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(p=>p.toArray()), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Folded opaque leaflet, with a slightly lighter center rib. */
function foliageBlade(bag, base, direction, length, width, lift, tint) {
  const dir = direction.clone().normalize();
  const cross = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
  const middle = base.clone().addScaledVector(dir, length * 0.46);
  middle.y += lift;
  const tip = base.clone().addScaledVector(dir, length);
  tip.y += lift * 0.33;
  const left = middle.clone().addScaledVector(cross, width);
  const right = middle.clone().addScaledVector(cross, -width);
  const ridge = middle.clone().addScaledVector(UP, width * 0.30);
  bag.add(surface([base,left,ridge,left,tip,ridge,base,ridge,right,right,ridge,tip]), tint, 0.09);
}

function liveOak(bag, distant) {
  const bottom = vec(0,0,0), elbow = vec(-0.016,0.28,0.012), heart = vec(0.029,0.57,0.03);
  branch(bag,bottom,elbow,0.043,0.025,0,8);
  branch(bag,elbow,heart,0.026,0.015,1,7);
  branch(bag,heart,vec(0.013,0.91,-0.035),0.015,0.002,2);
  if (!distant) for (let j = 0; j < 5; j++) {
    const a = j * TAU/5;
    branch(bag,vec(Math.cos(a)*.075,0,Math.sin(a)*.080),vec(0,0.093,0),0.008,0.024,j,5);
  }
  const bows = distant ? 5 : 8;
  for (let i = 0; i < bows; i++) {
    const angle = i * GOLDEN;
    const ring = i % 3;
    const pivot = vec(Math.cos(angle)*0.091,0.55+ring*.045,Math.sin(angle)*0.105);
    const crown = vec(Math.cos(angle)*(.224+ring*.034),0.73+ring*.046,Math.sin(angle)*(.236+ring*.025));
    if (distant) branch(bag,heart,crown,0.014,0.003,i,4);
    else {
      branch(bag,elbow.clone().lerp(heart,0.42+0.11*(i%4)),pivot,0.016,0.010,i);
      branch(bag,pivot,crown,0.010,0.003,i+1);
    }
    clump(bag,crown,0.153,0.119,0.139,i,oak[i%oak.length],distant?0:1);
    if (!distant) {
      const side = vec(-Math.sin(angle),0,Math.cos(angle));
      const tip = crown.clone().addScaledVector(side, .079).addScaledVector(UP,.064);
      branch(bag,pivot.clone().lerp(crown,.70),tip,.006,.002,i+2,5);
      clump(bag,tip,.087,.090,.084,i+9,oak[(i+3)%oak.length],0);
      for (let j = 0; j < 6; j++) {
        const ar=angle+j*GOLDEN;
        const d=vec(Math.cos(ar),0.1+0.05*(j%2),Math.sin(ar));
        const origin = crown.clone().addScaledVector(d,.093+0.012*(j%3));
        foliageBlade(bag,origin,d,0.072,0.024,0.029,oak[(i+j)%oak.length]);
      }
    }
  }
  clump(bag,vec(.012,.88,-.026),.148,.133,.16,18,oak[2],distant?0:1);
}

function loblolly(bag, distant) {
  branch(bag,vec(0,0,0),vec(.015,.58,0),.029,.016,1,7);
  branch(bag,vec(.015,.58,0),vec(-.012,1.030,.01),.016,.001,2,7);
  const tiers = distant ? 5 : 6;
  for (let i = 0; i < tiers; i++) {
    const y = .37 + i/(tiers-1)*.57;
    const radius = (.25 - (y - .37) * .322) * (1 - .036 * (i % 2));
    for (let j = 0; j < 3; j++) {
      const a = i*GOLDEN+j*1.64, dx = Math.cos(a), dz = Math.sin(a);
      const base = vec(.013,y,0), mid = vec(dx*radius*.63,y-.021,dz*radius*.63);
      const tip = vec(dx*radius,y+.028,dz*radius);
      if (distant) {
        foliageBlade(bag,base,vec(dx,-.075,dz),radius*1.29,radius*.28,.018,pine[(i+j)%pine.length]);
        foliageBlade(bag,mid,vec(Math.cos(a+.60),.13,Math.sin(a+.60)),
          radius*.58,radius*.19,.032,pine[(i+j+2)%pine.length]);
        continue;
      }
      branch(bag,base,mid,.008,.004,i+j,5);
      branch(bag,mid,tip,.004,.001,i+j+1,5);
      for (let twig = 0; twig < 4; twig++) {
        const theta = a + (twig%2 ? -1 : 1) * (0.49+0.28*(twig%3));
        const start = mid.clone().lerp(tip,(twig*.21));
        const d = vec(Math.cos(theta),.08,Math.sin(theta));
        const len = radius * (.38 - .029 * twig);
        foliageBlade(bag,start,d,len,len*.47,.023,pine[(i+j+twig)%pine.length]);
        for (const side of [-1,1]) {
          const wing=vec(Math.cos(theta+side*0.56),.08,Math.sin(theta+side*0.56));
          foliageBlade(bag,start.clone().addScaledVector(d,len*.33),wing,len*.75,len*.17,.034,pine[(i+j+twig+1)%pine.length]);
        }
      }
    }
  }
  clump(bag,vec(-.011,.992,.011),.068,.072,.071,16,pine[2],0);
}

export function chesterPlantGeometry(species, { distant = false } = {}) {
  const bag = partBag();
  if (species==='oak') liveOak(bag,distant);
  else if (species==='pine') loblolly(bag,distant);
  else if (species==='shrub') {
    for (let i = 0; i < 7; i++) {
      const a=i*GOLDEN;
      const c=vec(Math.cos(a)*.24,.36+.11*(i%4),Math.sin(a)*.22);
      branch(bag,vec(0,0,0),c,.016,.003,i,5);
      clump(bag,c,.241,.242,.217,i,oak[(i+1)%oak.length],0);
      for (let k=0;k<4;k++) {
        const d=vec(Math.cos(a+k*1.4),.24,Math.sin(a+k*1.4));
        foliageBlade(bag,c.clone().addScaledVector(d,.18),d,.12,.046,.064,oak[(i+k)%oak.length]);
      }
    }
  } else if (species==='grass') {
    for(let i=0;i<12;i++) {
      const a=i*GOLDEN;
      const d=vec(Math.cos(a),.85+.20*(i%4),Math.sin(a));
      foliageBlade(bag,vec(d.x*.026,0,d.z*.03),d,.18+.07*(i%5),.013,.093,grass[i%grass.length]);
    }
  } else throw new Error('Unknown Chester species: '+species);
  const result = bag.finish();
  result.name = 'chester-' + species + (distant ? '-silhouette' : '-botanical');
  return result;
}
