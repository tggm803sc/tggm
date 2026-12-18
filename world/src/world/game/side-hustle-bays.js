import * as THREE from 'three';
import { board } from './street-kit.js';
import { SIDE_HUSTLES } from '../side-hustles.js';

/** Static painted berth and a curbside sign, with no timers or nearby physics. */
export function addSideHustleBays(root, sceneId) {
  const bays = SIDE_HUSTLES.flatMap(job=>[
    { point:job.pickup, title:job.title, pickup:true },
    { point:job.destination, title:job.title, pickup:false },
  ]).filter(bay=>bay.point.sceneId===sceneId);
  if (!bays.length) return null;
  const group = new THREE.Group();
  group.name = 'side-hustle-bays';
  const paint = new THREE.MeshBasicMaterial({color:'#ecc77e'});
  const strip = new THREE.PlaneGeometry(2.45,.10);
  strip.rotateX(-Math.PI/2);
  const painted = new THREE.InstancedMesh(strip,paint,bays.length*2);
  const matrix = new THREE.Matrix4();
  let index=0;
  for (const { point, title, pickup } of bays) {
    for (const offset of [-.95,.95]) {
      matrix.makeTranslation(point.x,.105,point.z+offset);
      painted.setMatrixAt(index++,matrix);
    }
    // The board has no collider and sits beyond the marked berth, not at
    // bumper height. Keep it by the sidewalk edge rather than in traffic.
    const sign = board(pickup ? 'CONTRACT PICKUP' : 'CONTRACT DROP',title.toUpperCase(),{
      width:1.95,height:.88,accent:'#ffcf82',background:'#142022',canvasWidth:320,canvasHeight:144,
    });
    sign.rotation.y = Math.PI;
    sign.position.set(point.x,1.7,point.z-(sceneId==='scene-neighborhood'?1.45:2.6));
    group.add(sign);
  }
  group.add(painted);
  root.add(group);
  return group;
}
