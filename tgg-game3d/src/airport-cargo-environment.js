import * as THREE from 'three';

export const AIRPORT_CARGO_LAYOUT = Object.freeze({
  center: Object.freeze({ x: 470, z: -120 }),
  bounds: Object.freeze({ minX: 350, maxX: 590, minZ: -230, maxZ: -10 }),
  zones: Object.freeze({
    cargoPickup: Object.freeze({ x: 410, z: -120, halfX: 16, halfZ: 14 }),
    freightHandoff: Object.freeze({ x: 535, z: -120, halfX: 20, halfZ: 18 }),
  }),
});

function addBox(group, geometry, material, position, scale) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position.x, position.y, position.z);
  mesh.scale.set(scale.x, scale.y, scale.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function makeZone(name, bounds) {
  return Object.freeze({
    name,
    center: Object.freeze({ x: bounds.x, z: bounds.z }),
    halfExtents: Object.freeze({ x: bounds.halfX, z: bounds.halfZ }),
    contains(point) {
      return Boolean(point)
        && Number.isFinite(point.x)
        && Number.isFinite(point.z)
        && Math.abs(point.x - bounds.x) <= bounds.halfX
        && Math.abs(point.z - bounds.z) <= bounds.halfZ;
    },
  });
}

/**
 * Build the Salt Flats air-cargo extension as an isolated scene chunk.
 * The caller owns scene insertion and gameplay-event authorization.
 */
export function createAirportCargoEnvironment() {
  const group = new THREE.Group();
  group.name = 'TGG_SALT_FLATS_AIR_CARGO';
  const materials = {
    asphalt: new THREE.MeshStandardMaterial({ color: 0x252b33, roughness: 0.92 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x777e85, roughness: 0.88 }),
    wall: new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.82 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x343d48, roughness: 0.78, metalness: 0.28 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x6b9db3, roughness: 0.24, metalness: 0.35 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xf0b82f, roughness: 0.65 }),
    cargo: new THREE.MeshStandardMaterial({ color: 0x80664b, roughness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ color: 0xd9e0e5, roughness: 0.72 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x18212b, roughness: 0.72, metalness: 0.2 }),
  };

  const box = new THREE.BoxGeometry(1, 1, 1);
  const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  const { x, z } = AIRPORT_CARGO_LAYOUT.center;

  // Dedicated apron and access spur extend the playable city edge to the airport.
  addBox(group, box, materials.asphalt, { x: x + 4, y: -0.16, z }, { x: 232, y: 0.3, z: 208 });
  addBox(group, box, materials.concrete, { x: x - 111, y: -0.02, z }, { x: 18, y: 0.12, z: 22 });
  addBox(group, box, materials.asphalt, { x: x - 164, y: -0.12, z }, { x: 92, y: 0.24, z: 12 });

  // Air-cargo hall: warehouse body, roof, glazed office frontage and dock doors.
  addBox(group, box, materials.wall, { x: x - 34, y: 10, z: z - 48 }, { x: 104, y: 20, z: 58 });
  addBox(group, box, materials.roof, { x: x - 34, y: 20.4, z: z - 48 }, { x: 108, y: 1.2, z: 62 });
  addBox(group, box, materials.glass, { x: x + 22, y: 8, z: z - 17 }, { x: 12, y: 13, z: 2 });
  for (let i = 0; i < 4; i += 1) {
    const dockX = x - 66 + i * 22;
    addBox(group, box, materials.dark, { x: dockX, y: 5.5, z: z - 17 }, { x: 12, y: 10, z: 0.8 });
    addBox(group, box, materials.yellow, { x: dockX, y: 0.6, z: z - 15.8 }, { x: 13, y: 0.35, z: 1.1 });
  }

  // Freight staging: sealed pallets, safety rails and a marked handoff pad.
  addBox(group, box, materials.yellow, { x: x - 60, y: 0.08, z: z + 18 }, { x: 54, y: 0.16, z: 34 });
  for (let i = 0; i < 5; i += 1) {
    const palletX = x - 76 + (i % 3) * 15;
    const palletZ = z + 10 + Math.floor(i / 3) * 15;
    addBox(group, box, materials.dark, { x: palletX, y: 0.45, z: palletZ }, { x: 8, y: 0.7, z: 7 });
    addBox(group, box, materials.cargo, { x: palletX, y: 2.1, z: palletZ }, { x: 7.4, y: 2.6, z: 6.4 });
    addBox(group, box, materials.yellow, { x: palletX, y: 2.1, z: palletZ + 3.25 }, { x: 0.22, y: 2.5, z: 0.12 });
  }

  // Static freighter silhouette on the apron; intentionally no fake flight physics.
  addBox(group, box, materials.white, { x: x + 72, y: 4.4, z: z + 40 }, { x: 92, y: 7.2, z: 12 });
  addBox(group, box, materials.white, { x: x + 76, y: 8.4, z: z + 40 }, { x: 28, y: 1.2, z: 64 });
  addBox(group, box, materials.white, { x: x + 22, y: 5.1, z: z + 40 }, { x: 18, y: 2.2, z: 18 });
  addBox(group, box, materials.dark, { x: x + 110, y: 2.8, z: z + 40 }, { x: 10, y: 3.4, z: 8 });
  for (const side of [-1, 1]) {
    const engine = new THREE.Mesh(cylinder, materials.dark);
    engine.rotation.z = Math.PI / 2;
    engine.position.set(x + 72, 3.4, z + 40 + side * 15);
    engine.scale.set(7, 5, 5);
    engine.castShadow = true;
    group.add(engine);
  }

  // Apron lamps and painted lane guidance, kept as low-cost meshes.
  for (let i = 0; i < 6; i += 1) {
    const laneX = x - 112 + i * 38;
    addBox(group, box, materials.white, { x: laneX, y: 0.03, z: z + 82 }, { x: 18, y: 0.06, z: 0.45 });
    const pole = new THREE.Mesh(cylinder, materials.dark);
    pole.position.set(laneX, 4, z - 90);
    pole.scale.set(0.22, 8, 0.22);
    group.add(pole);
    addBox(group, box, materials.yellow, { x: laneX, y: 8.1, z: z - 90 }, { x: 1.6, y: 0.35, z: 1.6 });
  }

  const zones = Object.freeze({
    cargoPickup: makeZone('cargo-pickup', AIRPORT_CARGO_LAYOUT.zones.cargoPickup),
    freightHandoff: makeZone('freight-handoff', AIRPORT_CARGO_LAYOUT.zones.freightHandoff),
  });

  return Object.freeze({
    group,
    zones,
    dispose() {
      group.traverse((object) => {
        if (!object.isMesh) return;
        object.geometry.dispose();
      });
      for (const material of Object.values(materials)) material.dispose();
    },
  });
}
