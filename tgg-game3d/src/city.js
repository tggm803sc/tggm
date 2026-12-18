import * as THREE from 'three';
import { createSeededRandom } from './random.js';
import { makePaverMaterial } from './graphics/materials.js';

export const PITCH = 78;
export const BLOCK = 60;
export const GRID = 9;
export const WORLD = PITCH * GRID;
export const HALF = WORLD / 2;
export const ROAD_LINES = [-273, -195, -117, -39, 39, 117, 195, 273];

export const BLOCKS = [];
for (let i = 0; i < GRID; i += 1) {
  for (let j = 0; j < GRID; j += 1) {
    BLOCKS.push({
      x: (i - (GRID - 1) / 2) * PITCH,
      z: (j - (GRID - 1) / 2) * PITCH,
      half: BLOCK / 2,
    });
  }
}

export const LANDMARKS = {
  studio: { x: 156, z: -156, name: 'Studio 808', color: 0xc7ff00 },
  vault: { x: -156, z: 156, name: 'The Vault', color: 0xffd700 },
  hq: { x: 0, z: 0, name: 'TGG HQ', color: 0xff3048 },
};

function px(v) {
  return ((v + HALF) / WORLD) * 2048;
}

function units(v) {
  return (v / WORLD) * 2048;
}

function makeGroundTexture(random) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0b0e13';
  ctx.fillRect(0, 0, 2048, 2048);

  for (let i = 0; i < 14000; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${0.008 + random() * 0.022})`;
    ctx.fillRect(random() * 2048, random() * 2048, 1.7, 1.7);
  }

  // Lane dashes, skipped across intersections.
  ctx.fillStyle = 'rgba(206,216,230,0.78)';
  const dash = units(3.4);
  const gap = units(4.6);
  const width = Math.max(3, units(0.58));
  for (const line of ROAD_LINES) {
    for (let p = -HALF + 5; p < HALF; p += dash + gap) {
      let inJunction = false;
      for (let k = 0; k < GRID; k += 1) {
        const center = (k - (GRID - 1) / 2) * PITCH;
        if (Math.abs(p + dash / 2 - center) < 33) {
          inJunction = true;
          break;
        }
      }
      if (inJunction) continue;
      ctx.fillRect(px(line) - width / 2, px(p), width, dash);
      ctx.fillRect(px(p), px(line) - width / 2, dash, width);
    }
  }

  // Sidewalk blocks and curbs.
  for (const block of BLOCKS) {
    const x0 = px(block.x - BLOCK / 2);
    const y0 = px(block.z - BLOCK / 2);
    const size = units(BLOCK);
    ctx.fillStyle = '#171c24';
    ctx.fillRect(x0, y0, size, size);
    ctx.strokeStyle = 'rgba(122,136,154,0.5)';
    ctx.lineWidth = Math.max(1.6, units(0.55));
    ctx.strokeRect(x0 + 1, y0 + 1, size - 2, size - 2);
    ctx.strokeStyle = 'rgba(58,68,82,0.85)';
    ctx.lineWidth = Math.max(1, units(0.22));
    ctx.strokeRect(x0 + units(2.4), y0 + units(2.4), size - units(4.8), size - units(4.8));
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeAsphaltDetailTexture(random) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i += 1) {
    const shade = 92 + Math.floor(random() * 72);
    const size = 0.4 + random() * 1.5;
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(random() * 512, random() * 512, size, size);
  }
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = '#555555';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 90; i += 1) {
    const x = random() * 512;
    const y = random() * 512;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (random() - 0.5) * 18, y + 2 + random() * 16);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function makeWindowTexture(random) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  // A shared high-resolution facade atlas: dark insulated mullions, layered
  // reflective glass, varied occupied rooms and restrained interior highlights.
  const base = ctx.createLinearGradient(0, 0, 512, 1024);
  base.addColorStop(0, '#101923');
  base.addColorStop(0.48, '#070d14');
  base.addColorStop(1, '#17232f');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 1024);

  const cols = 4;
  const rows = 16;
  const cellW = 104;
  const cellH = 48;
  const gapX = (512 - cols * cellW) / (cols + 1);
  const gapY = (1024 - rows * cellH) / (rows + 1);

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = gapX + col * (cellW + gapX);
      const y = gapY + row * (cellH + gapY);
      const roll = random();
      let tint = '#102337';
      if (roll < 0.28) tint = '#e6b879';
      else if (roll < 0.38) tint = '#c7ff9a';
      else if (roll < 0.48) tint = '#7fc8ed';

      const glass = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
      glass.addColorStop(0, '#08121d');
      glass.addColorStop(0.32, tint);
      glass.addColorStop(0.7, '#172d40');
      glass.addColorStop(1, '#050b12');
      ctx.fillStyle = glass;
      ctx.fillRect(x, y, cellW, cellH);

      // Subtle lit interior panels and a diagonal reflection.
      if (roll < 0.48) {
        ctx.globalAlpha = 0.22 + random() * 0.38;
        ctx.fillStyle = tint;
        ctx.fillRect(x + 8, y + 7, cellW - 16, cellH - 14);
        ctx.globalAlpha = 1;
      }
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#d9edff';
      ctx.beginPath();
      ctx.moveTo(x + 5, y + cellH - 3);
      ctx.lineTo(x + cellW * 0.36, y + 3);
      ctx.lineTo(x + cellW * 0.48, y + 3);
      ctx.lineTo(x + cellW * 0.12, y + cellH - 3);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // Metal window frame and central mullion.
      ctx.strokeStyle = 'rgba(108,139,164,0.62)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, cellW - 3, cellH - 3);
      ctx.fillStyle = '#253747';
      ctx.fillRect(x + cellW * 0.49, y + 2, 3, cellH - 4);
      ctx.fillRect(x + 2, y + cellH - 3, cellW - 4, 2);
    }
  }

  // Floor bands add scale and break up uninterrupted sheets of windows.
  ctx.globalAlpha = 0.58;
  for (let row = 0; row <= rows; row += 1) {
    const y = row * (cellH + gapY);
    ctx.fillStyle = '#263747';
    ctx.fillRect(0, y, 512, Math.max(3, gapY * 0.22));
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeSignTexture(label, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 62px ui-sans-serif, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  const text = label.toUpperCase();
  const letters = Array.from(text);
  const widths = letters.map((letter) => ctx.measureText(letter).width + 5);
  const total = widths.reduce((sum, w) => sum + w, 0);
  let x = (512 - total) / 2;
  letters.forEach((letter, index) => {
    ctx.fillText(letter, x, 66);
    x += widths[index];
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createCity() {
  const random = createSeededRandom(861306);
  const group = new THREE.Group();
  const matrix = new THREE.Matrix4();

  const groundMaterial = new THREE.MeshStandardMaterial({
    map: makeGroundTexture(random),
    bumpMap: makeAsphaltDetailTexture(random),
    bumpScale: 0.035,
    roughness: 1,
    metalness: 0,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD, WORLD), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);

  // Road realism pass: shallow puddles and recessed manhole rings are instanced
  // across the road grid, so the detail costs two draw calls rather than one per prop.
  const puddleGeometry = new THREE.CircleGeometry(1, 14);
  puddleGeometry.rotateX(-Math.PI / 2);
  const puddleMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x34495c,
    emissive: 0x9ecbff,
    emissiveIntensity: 0,
    roughness: 0.12,
    metalness: 0.32,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const puddleCount = ROAD_LINES.length * 2 * 14;
  const puddles = new THREE.InstancedMesh(puddleGeometry, puddleMaterial, puddleCount);
  let puddleIndex = 0;
  const puddleRotation = new THREE.Vector3(0, 1, 0);
  for (const line of ROAD_LINES) {
    for (let index = 0; index < 14; index += 1) {
      const along = -HALF + 18 + random() * (WORLD - 36);
      const angle = random() * Math.PI;
      const sx = 1.2 + random() * 2.8;
      const sz = 0.45 + random() * 1.15;
      matrix.compose(
        new THREE.Vector3(line + (random() - 0.5) * 5.5, 0.026, along),
        new THREE.Quaternion().setFromAxisAngle(puddleRotation, angle),
        new THREE.Vector3(sx, 1, sz),
      );
      puddles.setMatrixAt(puddleIndex++, matrix);
      matrix.compose(
        new THREE.Vector3(along, 0.026, line + (random() - 0.5) * 5.5),
        new THREE.Quaternion().setFromAxisAngle(puddleRotation, angle),
        new THREE.Vector3(sx, 1, sz),
      );
      puddles.setMatrixAt(puddleIndex++, matrix);
    }
  }
  puddles.instanceMatrix.needsUpdate = true;
  puddles.renderOrder = 1;
  group.add(puddles);

  const manholeGeometry = new THREE.RingGeometry(0.72, 0.92, 18);
  manholeGeometry.rotateX(-Math.PI / 2);
  const manholeMaterial = new THREE.MeshStandardMaterial({
    color: 0x59616a,
    roughness: 0.68,
    metalness: 0.72,
    side: THREE.DoubleSide,
  });
  const manholeCount = ROAD_LINES.length * 2 * 6;
  const manholes = new THREE.InstancedMesh(manholeGeometry, manholeMaterial, manholeCount);
  let manholeIndex = 0;
  for (const line of ROAD_LINES) {
    for (let index = 0; index < 6; index += 1) {
      const along = -HALF + 62 + index * 120;
      matrix.makeTranslation(line, 0.034, along);
      manholes.setMatrixAt(manholeIndex++, matrix);
      matrix.makeTranslation(along, 0.034, line);
      manholes.setMatrixAt(manholeIndex++, matrix);
    }
  }
  manholes.instanceMatrix.needsUpdate = true;
  group.add(manholes);

  // Zebra crossings at every intersection. A single instanced mesh keeps the
  // added street markings to one draw call across the full 8x8 road grid.
  const crosswalkGeometry = new THREE.BoxGeometry(8.4, 0.028, 0.52);
  const crosswalkMaterial = new THREE.MeshStandardMaterial({
    color: 0xdce2e7,
    roughness: 0.82,
    metalness: 0,
  });
  const crosswalkCount = ROAD_LINES.length * ROAD_LINES.length * 4 * 5;
  const crosswalks = new THREE.InstancedMesh(crosswalkGeometry, crosswalkMaterial, crosswalkCount);
  let crosswalkIndex = 0;
  const crosswalkRotation = new THREE.Quaternion();
  for (const x of ROAD_LINES) {
    for (const z of ROAD_LINES) {
      for (const side of [-1, 1]) {
        for (let stripe = 0; stripe < 5; stripe += 1) {
          const offset = side * (5.4 + stripe * 1.08);
          matrix.compose(
            new THREE.Vector3(x, 0.058, z + offset),
            crosswalkRotation,
            new THREE.Vector3(1, 1, 1),
          );
          crosswalks.setMatrixAt(crosswalkIndex++, matrix);
          matrix.compose(
            new THREE.Vector3(x + offset, 0.058, z),
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2),
            new THREE.Vector3(1, 1, 1),
          );
          crosswalks.setMatrixAt(crosswalkIndex++, matrix);
        }
      }
    }
  }
  crosswalks.instanceMatrix.needsUpdate = true;
  group.add(crosswalks);

  // Raised sidewalks, so the blocks read as solid curbs.
  const sidewalkGeometry = new THREE.BoxGeometry(BLOCK, 0.5, BLOCK);
  // AO uses the glTF-style second UV channel; copy the box UVs for this tiled material.
  sidewalkGeometry.setAttribute('uv1', sidewalkGeometry.attributes.uv);
  const sidewalkMaterial = makePaverMaterial({ repeat: 2, tiles: 8 });
  const slabs = new THREE.InstancedMesh(sidewalkGeometry, sidewalkMaterial, BLOCKS.length);
  BLOCKS.forEach((block, index) => {
    matrix.makeTranslation(block.x, 0.25, block.z);
    slabs.setMatrixAt(index, matrix);
  });
  slabs.instanceMatrix.needsUpdate = true;
  group.add(slabs);

  // Buildings.
  const landmarkKeys = new Set(
    Object.values(LANDMARKS).map((landmark) => `${landmark.x}:${landmark.z}`),
  );
  const buildings = [];
  for (const block of BLOCKS) {
    if (landmarkKeys.has(`${block.x}:${block.z}`)) continue;
    const density = 1 - Math.min(1, Math.hypot(block.x, block.z) / 360);
    const roll = random();
    const lots = [];
    if (roll < 0.4) {
      lots.push({ x: block.x, z: block.z - 13, w: 46, d: 22 });
      lots.push({ x: block.x, z: block.z + 13, w: 46, d: 22 });
    } else if (roll < 0.76) {
      for (const dx of [-13, 13]) {
        for (const dz of [-13, 13]) {
          lots.push({ x: block.x + dx, z: block.z + dz, w: 22, d: 22 });
        }
      }
    } else {
      lots.push({ x: block.x, z: block.z, w: 48, d: 48 });
    }
    for (const lot of lots) {
      const height = (14 + random() * 44) * (0.55 + density * 0.95);
      buildings.push({ ...lot, h: height });
    }
  }

  const windowTexture = makeWindowTexture(random);
  const buildingMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({
      map: windowTexture,
      emissiveMap: windowTexture,
      emissive: 0xffffff,
      emissiveIntensity: 0.85,
      roughness: 0.82,
      metalness: 0.08,
    }),
    buildings.length,
  );
  const facadeTint = new THREE.Color();
  buildings.forEach((building, index) => {
    matrix.compose(
      new THREE.Vector3(building.x, 0.5 + building.h / 2, building.z),
      new THREE.Quaternion(),
      new THREE.Vector3(building.w, building.h, building.d),
    );
    buildingMesh.setMatrixAt(index, matrix);
    // Restrained cool/warm facade variation without adding draw calls.
    facadeTint.setHSL(0.57 + random() * 0.09, 0.12 + random() * 0.12, 0.78 + random() * 0.14);
    buildingMesh.setColorAt(index, facadeTint);
  });
  buildingMesh.instanceMatrix.needsUpdate = true;
  if (buildingMesh.instanceColor) buildingMesh.instanceColor.needsUpdate = true;
  group.add(buildingMesh);

  // Architectural depth pass: instanced facade pilasters and rooftop plant.
  // Two additional draw calls give each block readable vertical structure and
  // believable roof silhouettes without creating one mesh per building.
  const facadeDetailMaterial = new THREE.MeshStandardMaterial({
    color: 0x26313e,
    roughness: 0.58,
    metalness: 0.32,
  });
  const pilasters = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.22, 1, 0.22),
    facadeDetailMaterial,
    buildings.length * 4,
  );
  let pilasterIndex = 0;
  buildings.forEach((building) => {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        matrix.compose(
          new THREE.Vector3(
            building.x + sx * (building.w / 2 + 0.06),
            0.5 + building.h / 2,
            building.z + sz * (building.d / 2 + 0.06),
          ),
          new THREE.Quaternion(),
          new THREE.Vector3(1, building.h, 1),
        );
        pilasters.setMatrixAt(pilasterIndex++, matrix);
      }
    }
  });
  pilasters.instanceMatrix.needsUpdate = true;
  group.add(pilasters);

  const rooftopBuildings = buildings.filter((building) => building.h >= 28);
  const rooftopPlant = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.8, 1.1, 2.1),
    new THREE.MeshStandardMaterial({ color: 0x151c25, roughness: 0.72, metalness: 0.48 }),
    rooftopBuildings.length * 2,
  );
  let plantIndex = 0;
  rooftopBuildings.forEach((building) => {
    for (const side of [-1, 1]) {
      matrix.compose(
        new THREE.Vector3(
          building.x + side * building.w * 0.2,
          0.5 + building.h + 0.58,
          building.z,
        ),
        new THREE.Quaternion(),
        new THREE.Vector3(1, 1, 1),
      );
      rooftopPlant.setMatrixAt(plantIndex++, matrix);
    }
  });
  rooftopPlant.instanceMatrix.needsUpdate = true;
  group.add(rooftopPlant);

  // Recessed balcony decks and slim metal rails on selected mid/high-rise
  // facades. Each surface is instanced across the district (two draw calls).
  const balconySpots = [];
  buildings.forEach((building) => {
    if (building.h < 26 || random() > 0.42) return;
    const floors = Math.min(5, Math.floor((building.h - 8) / 5.2));
    const positions = building.w >= 40 ? [-0.22, 0.22] : [0];
    for (let floor = 0; floor < floors; floor += 1) {
      for (const side of positions) {
        balconySpots.push({
          x: building.x + building.w * side,
          y: 5.2 + floor * 5.2,
          z: building.z + building.d / 2 + 0.56,
        });
      }
    }
  });
  const balconyDecks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(4.2, 0.2, 1.1),
    new THREE.MeshStandardMaterial({ color: 0x263441, roughness: 0.48, metalness: 0.62 }),
    balconySpots.length,
  );
  const balconyRails = new THREE.InstancedMesh(
    new THREE.BoxGeometry(4.2, 0.14, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x8b9aa7, roughness: 0.32, metalness: 0.82 }),
    balconySpots.length,
  );
  balconySpots.forEach((spot, index) => {
    matrix.makeTranslation(spot.x, spot.y, spot.z);
    balconyDecks.setMatrixAt(index, matrix);
    matrix.makeTranslation(spot.x, spot.y + 0.52, spot.z + 0.48);
    balconyRails.setMatrixAt(index, matrix);
  });
  balconyDecks.instanceMatrix.needsUpdate = true;
  balconyRails.instanceMatrix.needsUpdate = true;
  group.add(balconyDecks, balconyRails);

  // Sidewalk street trees: one shared trunk batch and one shared canopy batch.
  // Four corners per non-landmark block add scale and greenery without a mesh
  // per tree or any extra shadow-map work.
  const treeSpots = [];
  for (const block of BLOCKS) {
    if (landmarkKeys.has(`${block.x}:${block.z}`)) continue;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        treeSpots.push({
          x: block.x + sx * 26,
          z: block.z + sz * 26,
          scale: 0.82 + random() * 0.34,
        });
      }
    }
  }
  const treeTrunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.18, 0.28, 4.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x554333, roughness: 0.94, metalness: 0 }),
    treeSpots.length,
  );
  const treeCanopies = new THREE.InstancedMesh(
    new THREE.SphereGeometry(2.8, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x416b50, roughness: 0.9, metalness: 0 }),
    treeSpots.length,
  );
  const foliageTint = new THREE.Color();
  treeSpots.forEach((spot, index) => {
    matrix.compose(
      new THREE.Vector3(spot.x, 2.7, spot.z),
      new THREE.Quaternion(),
      new THREE.Vector3(spot.scale, spot.scale, spot.scale),
    );
    treeTrunks.setMatrixAt(index, matrix);
    matrix.compose(
      new THREE.Vector3(spot.x, 6.1, spot.z),
      new THREE.Quaternion(),
      new THREE.Vector3(spot.scale, spot.scale * 1.12, spot.scale),
    );
    treeCanopies.setMatrixAt(index, matrix);
    foliageTint.setHSL(0.31 + random() * 0.045, 0.28 + random() * 0.16, 0.28 + random() * 0.1);
    treeCanopies.setColorAt(index, foliageTint);
  });
  treeTrunks.instanceMatrix.needsUpdate = true;
  treeCanopies.instanceMatrix.needsUpdate = true;
  if (treeCanopies.instanceColor) treeCanopies.instanceColor.needsUpdate = true;
  group.add(treeTrunks, treeCanopies);

  // Street furniture gives sidewalks human scale without creating one object
  // per prop. Benches, litter bins and hydrants each use shared instanced batches.
  const benchSpots = [];
  const binSpots = [];
  const hydrantSpots = [];
  BLOCKS.forEach((block, index) => {
    if (landmarkKeys.has(`${block.x}:${block.z}`)) return;
    const side = random() < 0.5 ? -1 : 1;
    const alongX = random() < 0.5;
    benchSpots.push({
      x: block.x + (alongX ? side * 21 : 0),
      z: block.z + (alongX ? 0 : side * 21),
      rotation: alongX ? Math.PI / 2 : 0,
    });
    if (index % 2 === 0) {
      binSpots.push({
        x: block.x + (alongX ? -side * 23 : side * 23),
        z: block.z + (alongX ? side * 23 : -side * 23),
      });
    }
    if (index % 3 === 0) {
      hydrantSpots.push({
        x: block.x + (alongX ? -side * 25 : side * 25),
        z: block.z + (alongX ? -side * 25 : side * 25),
      });
    }
  });

  const benchSeat = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.2, 0.16, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x554638, roughness: 0.76, metalness: 0.08 }),
    benchSpots.length,
  );
  const benchBack = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.2, 0.86, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x66513d, roughness: 0.72, metalness: 0.08 }),
    benchSpots.length,
  );
  const benchLegs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.16, 0.62, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x343b45, roughness: 0.42, metalness: 0.72 }),
    benchSpots.length * 2,
  );
  const benchRotation = new THREE.Quaternion();
  const benchScale = new THREE.Vector3(1, 1, 1);
  const benchOffset = new THREE.Vector3();
  benchSpots.forEach((spot, index) => {
    benchRotation.setFromAxisAngle(new THREE.Vector3(0, 1, 0), spot.rotation);
    matrix.compose(new THREE.Vector3(spot.x, 0.68, spot.z), benchRotation, benchScale);
    benchSeat.setMatrixAt(index, matrix);
    benchOffset.set(0, 0, -0.38).applyQuaternion(benchRotation);
    matrix.compose(
      new THREE.Vector3(spot.x + benchOffset.x, 1.15, spot.z + benchOffset.z),
      benchRotation,
      benchScale,
    );
    benchBack.setMatrixAt(index, matrix);
    for (const side of [-1, 1]) {
      benchOffset.set(side * 1.28, 0, 0).applyQuaternion(benchRotation);
      matrix.compose(
        new THREE.Vector3(spot.x + benchOffset.x, 0.32, spot.z + benchOffset.z),
        benchRotation,
        benchScale,
      );
      benchLegs.setMatrixAt(index * 2 + (side > 0 ? 1 : 0), matrix);
    }
  });
  benchSeat.instanceMatrix.needsUpdate = true;
  benchBack.instanceMatrix.needsUpdate = true;
  benchLegs.instanceMatrix.needsUpdate = true;
  group.add(benchSeat, benchBack, benchLegs);

  const litterBins = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.38, 0.44, 1.08, 10),
    new THREE.MeshStandardMaterial({ color: 0x27333b, roughness: 0.58, metalness: 0.62 }),
    binSpots.length,
  );
  binSpots.forEach((spot, index) => {
    matrix.makeTranslation(spot.x, 0.58, spot.z);
    litterBins.setMatrixAt(index, matrix);
  });
  litterBins.instanceMatrix.needsUpdate = true;
  group.add(litterBins);

  const hydrantProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.28, 0),
    new THREE.Vector2(0.32, 0.12),
    new THREE.Vector2(0.25, 0.22),
    new THREE.Vector2(0.22, 0.72),
    new THREE.Vector2(0.3, 0.82),
    new THREE.Vector2(0.3, 0.94),
    new THREE.Vector2(0, 0.94),
  ];
  const hydrants = new THREE.InstancedMesh(
    new THREE.LatheGeometry(hydrantProfile, 10),
    new THREE.MeshStandardMaterial({ color: 0xb83a37, roughness: 0.46, metalness: 0.52 }),
    hydrantSpots.length,
  );
  hydrantSpots.forEach((spot, index) => {
    matrix.makeTranslation(spot.x, 0.06, spot.z);
    hydrants.setMatrixAt(index, matrix);
  });
  hydrants.instanceMatrix.needsUpdate = true;
  group.add(hydrants);

  // Rooftop neon rims on a third of the towers.
  const accentColors = [0xc7ff00, 0xff3048, 0xffd700];
  const rims = buildings.filter(() => random() < 0.32);
  const rimMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    rims.length,
  );
  const color = new THREE.Color();
  rims.forEach((building, index) => {
    matrix.compose(
      new THREE.Vector3(building.x, 0.5 + building.h + 0.2, building.z),
      new THREE.Quaternion(),
      new THREE.Vector3(building.w * 1.02, 0.26, building.d * 1.02),
    );
    rimMesh.setMatrixAt(index, matrix);
    color.setHex(accentColors[Math.floor(random() * accentColors.length)]);
    rimMesh.setColorAt(index, color);
  });
  rimMesh.instanceMatrix.needsUpdate = true;
  if (rimMesh.instanceColor) rimMesh.instanceColor.needsUpdate = true;
  group.add(rimMesh);

  // Landmark towers with neon edges and a readable sign.
  for (const landmark of Object.values(LANDMARKS)) {
    const height = landmark.name === 'TGG HQ' ? 56 : 92;
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(20, height, 20),
      new THREE.MeshStandardMaterial({
        color: 0x0a0d12,
        roughness: 0.72,
        metalness: 0.2,
        map: windowTexture,
        emissiveMap: windowTexture,
        emissive: new THREE.Color(landmark.color),
        emissiveIntensity: 0.6,
      }),
    );
    tower.position.set(landmark.x, 0.5 + height / 2, landmark.z);
    group.add(tower);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(tower.geometry),
      new THREE.LineBasicMaterial({
        color: landmark.color,
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      }),
    );
    edges.position.copy(tower.position);
    group.add(edges);

    const signColor = `#${new THREE.Color(landmark.color).getHexString()}`;
    const signTexture = makeSignTexture(landmark.name, signColor);
    for (const side of [1, -1]) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(32, 8),
        new THREE.MeshBasicMaterial({
          map: signTexture,
          transparent: true,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      );
      sign.position.set(landmark.x, 0.5 + height - 10, landmark.z + side * 10.2);
      if (side === -1) sign.rotation.y = Math.PI;
      group.add(sign);
    }
  }

  // Streetlights at intersections: poles, lamp heads, pooled glow.
  const lampSpots = [];
  for (const x of ROAD_LINES) {
    for (const z of ROAD_LINES) {
      lampSpots.push({ x: x + 5.4, z: z + 5.4 });
    }
  }

  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.13, 0.2, 7.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.6, metalness: 0.5 }),
    lampSpots.length,
  );
  const heads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.4, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffc27a, toneMapped: false }),
    lampSpots.length,
  );
  lampSpots.forEach((spot, index) => {
    matrix.makeTranslation(spot.x, 3.6, spot.z);
    poles.setMatrixAt(index, matrix);
    matrix.makeTranslation(spot.x, 7.25, spot.z);
    heads.setMatrixAt(index, matrix);
  });
  poles.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  group.add(poles, heads);

  const poolGeometry = new THREE.PlaneGeometry(24, 24);
  poolGeometry.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(
    poolGeometry,
    new THREE.MeshBasicMaterial({
      map: makeGlowTexture(),
      color: 0xff9d5c,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    lampSpots.length,
  );
  lampSpots.forEach((spot, index) => {
    matrix.makeTranslation(spot.x, 0.08, spot.z);
    pools.setMatrixAt(index, matrix);
  });
  pools.instanceMatrix.needsUpdate = true;
  group.add(pools);

  // A small, evenly distributed set of real lights makes the emissive lamp
  // pools illuminate nearby road/building surfaces. Keep the count capped:
  // the 64 visible lamp heads remain instanced, while only eight cast light.
  const practicalLights = 8;
  const lightStep = Math.max(1, Math.floor(lampSpots.length / practicalLights));
  for (let index = 0; index < lampSpots.length; index += lightStep) {
    const spot = lampSpots[index];
    const light = new THREE.PointLight(0xffc58a, 2.1, 48, 2);
    light.position.set(spot.x, 6.9, spot.z);
    light.castShadow = false;
    group.add(light);
  }

  function setWetness(amount = 0) {
    const level = THREE.MathUtils.clamp(Number(amount) || 0, 0, 1);
    groundMaterial.roughness = THREE.MathUtils.lerp(1, 0.24, level);
    groundMaterial.metalness = THREE.MathUtils.lerp(0, 0.18, level);
    groundMaterial.bumpScale = THREE.MathUtils.lerp(0.035, 0.012, level);
    puddleMaterial.opacity = level * 0.28;
    puddles.visible = level > 0.02;
    groundMaterial.needsUpdate = true;
  }

  let currentLightning = 0;
  function setLightning(amount = 0) {
    const level = THREE.MathUtils.clamp(Number(amount) || 0, 0, 1);
    if (Math.abs(level - currentLightning) < 0.015) return currentLightning;
    currentLightning = level;
    // Puddle highlights react to the same flash as the sky without adding lights.
    puddleMaterial.emissiveIntensity = level * 0.9;
    return currentLightning;
  }

  return { group, blocks: BLOCKS, landmarks: LANDMARKS, setWetness, setLightning };
}
