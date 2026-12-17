import * as THREE from 'three';
import { readableSignMaterial } from './meshes.js';
import { vehiclePaint, applyVehicleWrap } from './vehicle-finish.js';

export const EXOTIC_SHOWROOM = Object.freeze({
  sceneId: 'scene-district', x: 71, z: -116, radius: 3, name: 'Uptown Exotics & Wrap Studio',
});

const DISPLAYS = [
  { x: -5.2, color: '#be663e', name: 'ASTER R', finish: 'metallic' },
  { x: 5.2, color: '#294965', name: 'VEYRA X', finish: 'matte' },
];

/** Open-air Uptown pavement showroom. Full cars are built only on preview/retrieval. */
export function buildExoticShowroom(parent, { colliders, map } = {}) {
  const group = new THREE.Group();
  group.name = 'uptown-exotics-showroom';
  group.position.set(EXOTIC_SHOWROOM.x, 0, EXOTIC_SHOWROOM.z);
  const floor = new THREE.MeshStandardMaterial({ color: '#303842', roughness: 0.88 });
  const trim = new THREE.MeshStandardMaterial({ color: '#1b262f', roughness: 0.54, metalness: 0.24 });
  const amber = new THREE.MeshBasicMaterial({ color: '#e2b175' });
  const mint = new THREE.MeshBasicMaterial({ color: '#8cf9d8' });
  function mesh(name, geometry, material, x, y, z) {
    const result = new THREE.Mesh(geometry, material);
    result.name = name;
    result.position.set(x, y, z);
    group.add(result);
    return result;
  }
  const box = (name, [w,h,d], mat, x,y,z) => mesh(name, new THREE.BoxGeometry(w,h,d), mat,x,y,z);
  const sign = (name, label, w,h,x,y,z) => mesh(name, new THREE.PlaneGeometry(w,h),
    readableSignMaterial(label, { width:1024,height:256,fg:'#ffdead',bg:'#1a222d',border:'#cf9d61',fontSize:93 }),x,y,z);
  const solid = (tag, x,z,w,d,top) => colliders?.push({
    minX: EXOTIC_SHOWROOM.x+x-w/2, maxX: EXOTIC_SHOWROOM.x+x+w/2,
    minZ: EXOTIC_SHOWROOM.z+z-d/2, maxZ: EXOTIC_SHOWROOM.z+z+d/2, minY:0, maxY:top, tag,
  });

  // A flush mat and a three-surface pavilion. The front 4m remain open from
  // the sidewalk; solid display islands do not cover the interaction point.
  box('exotics-pad', [20, 0.035, 13], floor, 0, 0.23,-6.5);
  box('exotics-backwall', [19, 2.4, 0.24], trim, 0,1.35,-12.6);
  solid('exotics-backwall',0,-12.6,19,0.24,2.55);
  box('exotics-fascia', [19,0.84,0.46], trim,0,3.14,-4.6);
  sign('exotics-wordmark','UPTOWN EXOTICS   /   WRAP STUDIO',18.2,0.71,0,3.15,-4.35);
  box('exotics-canopy', [19,0.15,8.4], trim,0,3.55,-8.5);
  box('exotics-roof-neon', [18.7,0.055,0.038], amber,0,2.7,-4.33);
  for (const x of [-9.4,9.4]) {
    box('exotics-column',[0.2,3.36,0.22],trim,x,1.9,-4.6);
    solid('exotics-column',x,-4.6,0.2,0.22,3.58);
  }

  for (const row of DISPLAYS) {
    const paint = vehiclePaint(row.color);
    applyVehicleWrap(paint,row.finish);
    const {x} = row;
    box('exotics-display-plinth',[4.1,0.25,6.5],trim,x,0.345,-8.5);
    box('exotics-display-neon',[4.12,0.043,0.045],mint,x,0.47,-5.23);
    solid('exotics-display',x,-8.5,4.1,6.5,1.35);
    // Presentation only: a three-piece low-poly shell and four rubber wheels.
    box(`exotics-display-${row.name.toLowerCase().replace(' ','-')}`,[1.95,0.48,4.45],paint,x,0.94,-8.5);
    box('exotics-display-glass',[1.48,0.37,1.79],trim,x,1.27,-8.74);
    box('exotics-display-splitter',[1.8,0.08,0.14],trim,x,0.72,-6.23);
    for (const dx of [-0.91,0.91]) for (const dz of [-1.44,1.44]) {
      const wheel = mesh('exotics-display-wheel',new THREE.CylinderGeometry(0.34,0.34,0.24,12),trim,x+dx,0.83,-8.5+dz);
      wheel.rotation.z=Math.PI/2;
    }
    sign('exotics-display-plate',row.name,2.15,0.34,x,0.53,-5.2);
  }

  const ring = mesh('exotics-entry-ring',new THREE.RingGeometry(0.74,0.81,32),mint,0,0.27,0);
  ring.rotation.x=-Math.PI/2;
  if (Array.isArray(map?.markers) && !map.markers.some(item => item.id === 'uptown-exotics')) {
    map.markers.push({ id:'uptown-exotics', label: EXOTIC_SHOWROOM.name, x: EXOTIC_SHOWROOM.x, z: EXOTIC_SHOWROOM.z, color:'#e2b175' });
  }
  parent.add(group);
  return group;
}
