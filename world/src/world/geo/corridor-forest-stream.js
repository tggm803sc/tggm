import * as THREE from 'three';
import { hillBump, layeredForestSpots, pineWhorlVertices } from '../game/corridor-forest.js';

const CELL = 128;
const BANDS = [[-146, -99], [119, 167]];
const COLORS = ['#25452e', '#345235', '#415b33', '#4b5c35', '#2d4634', '#506740'];
const HEIGHTS = [6, 9, 12, 14, 10];
const distanceToCell = (z, index) => Math.max(index * CELL - z, 0, z - (index + 1) * CELL);

function rng(seed) {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function forestSpots(index, density = 18) {
  const next = rng(18407 + index * 113);
  return BANDS.flatMap(([min, max]) => Array.from({ length: density }, (_, n) => {
    const row = n % 3;
    const band = Math.floor(n / 3);
    const z = index * CELL + (band + 0.15 + next() * 0.7) * CELL / Math.ceil(density / 3);
    const x = min + (row + 0.13 + next() * 0.72) * (max - min) / 3;
    return {
      x, z,
      height: HEIGHTS[Math.floor(next() * HEIGHTS.length)] * (0.85 + next() * 0.3),
      angle: next() * Math.PI * 2,
      hardwood: next() > 0.5,
      color: COLORS[Math.floor(next() * COLORS.length)],
      silhouette: band % 2 === 0 || row === 1,
    };
  }));
}

/**
 * Optional scenery residency, distinct from traffic/collision and district swaps.
 * Shared prototypes live until scene teardown; only the resident cells allocate
 * instance buffers. The lower-density silhouettes use the same tree locations.
 */
export function createCorridorForestStream(root, {
  mobile = false,
  end = 960,
  start = 0,
  axis = 'z',
  center = () => 0,
  clearances = [],
  sampleTerrain = () => null,
  exclude = () => false,
} = {}) {
  let disposed = false;
  let prototypes = null;
  let lastTerrain = undefined;
  let lastBucket = null;
  const residents = new Map();
  const maxCells = mobile ? 4 : 6;
  const startLoad = mobile ? 210 : 295;
  const releaseBeyond = startLoad + 55;
  const firstCell = Math.floor(start / CELL);
  const cellCount = Math.ceil(end / CELL) - firstCell;
  const matrix = new THREE.Matrix4();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  function parts() {
    if (prototypes) return prototypes;
    const trunk = new THREE.MeshStandardMaterial({ color: '#5a493a', roughness: 0.95 });
    const foliage = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
    const topography = new THREE.PlaneGeometry(2,2,8,8).rotateX(-Math.PI/2);
    const points = topography.attributes.position;
    for(let i=0;i<points.count;i++) points.setY(i,hillBump(points.getX(i),points.getZ(i)));
    topography.computeVertexNormals();
    const shape=pineWhorlVertices(mobile?6:8);
    const whorl=new THREE.BufferGeometry();
    whorl.setAttribute('position',new THREE.Float32BufferAttribute(shape.vertices,3));
    whorl.setIndex(shape.indices);
    whorl.computeVertexNormals();
    prototypes = {
      hill: [topography, new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1})],
      wood: [new THREE.CylinderGeometry(0.7, 1, 1, 5), trunk],
      pine: [whorl, foliage],
      oak: [new THREE.IcosahedronGeometry(1, mobile ? 0 : 1), foliage],
      far: [new THREE.ConeGeometry(1, 1, 5), foliage],
    };
    return prototypes;
  }

  function stand(terrain, spot) {
    const y = terrain?.heightAt(spot.x, spot.z);
    return Number.isFinite(y) ? Math.max(-0.06, y) : -0.06;
  }

  function meshOf(type, rows, terrain, hillAt) {
    if (!rows.length) return null;
    const [geometry, material] = parts()[type];
    const mesh = new THREE.InstancedMesh(geometry, material, rows.length);
    mesh.name = 'i77-forest-' + type;
    rows.forEach(({ spot, width, height, midpoint, dx = 0, dz = 0 }, i) => {
      dummy.position.set(spot.x + spot.height * dx, stand(terrain, spot) + hillAt(spot) + spot.height * midpoint, spot.z + spot.height * dz);
      dummy.rotation.y = spot.angle;
      dummy.scale.set(spot.height * width, spot.height * height, spot.height * width);
      matrix.compose(dummy.position, dummy.quaternion, dummy.scale);
      mesh.setMatrixAt(i, matrix);
      if (type !== 'wood') mesh.setColorAt(i, color.set(spot.color));
    });
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    return mesh;
  }

  function mount(index, near, terrain) {
    const group = new THREE.Group();
    group.name = `i77-forest-cell-${index}-${near ? 'near' : 'far'}`;
    const { trees:spots, hills } = layeredForestSpots(index, {
      density: mobile ? 27 : 42, axis, start, end, center, clearances, exclude,
    });
    const hillAt = spot => hills.reduce((max,h) => Math.max(max,
      h.rise*hillBump((spot.x-h.x)/h.xScale,(spot.z-h.z)/h.zScale)),0);
    const wood = [], pine = [], oak = [], far = [];
    for (const spot of spots) {
      if (!near) {
        if (spot.silhouette) far.push({
          spot, width: spot.hardwood ? 0.24 : 0.18, height: 0.94, midpoint: 0.52,
        });
        continue;
      }
      wood.push({ spot, width: 0.026, height: 0.65, midpoint: 0.32 });
      if (spot.hardwood) {
        const dx = Math.cos(spot.angle) * 0.12;
        const dz = Math.sin(spot.angle) * 0.12;
        oak.push(
          { spot, width: 0.24, height: 0.28, midpoint: 0.77 },
          { spot, width: 0.16, height: 0.18, midpoint: 0.67, dx, dz },
          { spot, width: 0.16, height: 0.18, midpoint: 0.69, dx: -dx, dz: -dz },
        );
      } else {
        pine.push(
          { spot, width: 0.22, height: 0.58, midpoint: 0.56 },
          { spot, width: 0.153, height: 0.53, midpoint: 0.77 },
        );
      }
    }
    for (const [type, rows] of Object.entries({ wood, pine, oak, far })) {
      const mesh = meshOf(type, rows, terrain, hillAt);
      if (mesh) group.add(mesh);
    }
    if (hills.length) {
      const [geometry,material]=parts().hill;
      const hillMesh = new THREE.InstancedMesh(geometry,material,hills.length);
      hillMesh.name='i77-forest-piedmont-hills';
      hills.forEach((hill,i)=>{
        dummy.position.set(hill.x,stand(terrain,hill)-.09,hill.z);
        dummy.rotation.set(0,0,0);
        dummy.scale.set(hill.xScale,hill.rise,hill.zScale);
        dummy.updateMatrix();
        hillMesh.setMatrixAt(i,dummy.matrix);
        hillMesh.setColorAt(i,color.set(hill.color));
      });
      hillMesh.computeBoundingSphere();
      group.add(hillMesh);
    }
    root.add(group);
    residents.set(index, { group, near });
  }

  function drop(index) {
    const { group } = residents.get(index);
    root.remove(group);
    // This releases instance attributes, not the shared prototype resources.
    group.children.forEach(mesh => mesh.dispose());
    group.clear();
    residents.delete(index);
  }

  return {
    update(position) {
      const along = position?.[axis];
      if (disposed || !Number.isFinite(along)) return;
      const terrain = sampleTerrain();
      const terrainChanged = lastTerrain !== terrain;
      // The preload margin is tens of metres; a 4 m quantization avoids
      // allocations and distance sorting on every animation frame.
      const bucket = Math.floor(along / 4);
      if (!terrainChanged && lastBucket === bucket) return;
      lastTerrain = terrain;
      lastBucket = bucket;
      const candidates = Array.from({ length: cellCount }, (_, i) => ({
        i:i+firstCell, distance: distanceToCell(along,i+firstCell),
      })).filter(({ i, distance }) => distance <= (residents.has(i) ? releaseBeyond : startLoad))
        .sort((a, b) => a.distance - b.distance || a.i - b.i).slice(0, maxCells);
      const wanted = new Set(candidates.map(({ i }) => i));
      for (const i of residents.keys()) if (!wanted.has(i)) drop(i);
      for (const { i, distance } of candidates) {
        const current = residents.get(i);
        // Low-end screens keep close trees detailed and distant ones as silhouettes.
        const near = distance <= (current?.near ? 111 : 84);
        if (!terrainChanged && current?.near === near) continue;
        if (current) drop(i);
        mount(i, near, terrain);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const index of residents.keys()) drop(index);
      if (prototypes) {
        Object.values(prototypes).forEach(([geometry]) => geometry.dispose());
        new Set(Object.values(prototypes).map(([, mat]) => mat)).forEach(mat => mat.dispose());
        prototypes = null;
      }
      lastTerrain = null;
    },
  };
}
