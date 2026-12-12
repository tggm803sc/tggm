import * as THREE from 'three';

const CASES = [12.63, 14.85];
const LEVELS = [0.45, 0.85, 1.27];
const COLORS = ['#e1ae58', '#aa4e4f', '#506f6d', '#d6cbaa', '#587c45', '#6583a3'];
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CAN = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const BOTTLE = new THREE.CylinderGeometry(0.40, 0.48, 1, 7);
const packingMaterial = new THREE.MeshStandardMaterial({
  color: '#ffffff', roughness: 0.74, metalness: 0,
  emissive: '#574e43', emissiveIntensity: 0.08,
});

export function chesterMarketStockLayout() {
  const batches = [[], [], []];
  for (const [s, x] of CASES.entries()) {
    for (const [l, level] of LEVELS.entries()) {
      for (let k = 0; k < 8; k++) {
        const kind = (s + l + k) % 3;
        const [w, h, d] = [[0.25, 0.24, 0.25], [0.19, 0.18, 0.19], [0.16, 0.27, 0.16]][kind];
        const color = COLORS[(s * 3 + l + k) % COLORS.length];
        batches[kind].push({
          x: x + (k % 2 ? 0.16 : -0.16),
          y: level + 0.033 + h / 2, z: 20.51 + k * 0.44, w, h, d, color,
        });
      }
    }
  }
  return batches;
}

/** Distinct cartons, tins and bottles share three meshes across all shelves. */
export function chesterMarketStock() {
  const group = new THREE.Group();
  group.name = 'chester-market-packaged-goods';
  const position = new THREE.Vector3();
  const size = new THREE.Vector3();
  const identity = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  chesterMarketStockLayout().forEach((stock, kind) => {
    const mesh = new THREE.InstancedMesh([BOX, CAN, BOTTLE][kind], packingMaterial, stock.length);
    mesh.name = 'chester-market-stock-' + kind;
    stock.forEach((p, i) => {
      position.set(p.x, p.y, p.z);
      size.set(p.w, p.h, p.d);
      matrix.compose(position, identity, size);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.set(p.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  });
  return group;
}
