/**
 * Midtown art batching.
 *
 * The district is built from procedural canvas art, but a unique texture per
 * building face means a unique material and therefore a draw call per face.
 * This module packs those faces, the lit shop interiors and every sign into
 * shared atlases and merges the geometry that samples them. The street gains
 * detail without paying for it in draw calls, which is the scalable-detail
 * lever for both the PC and mobile profiles.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pbrMaterial } from '../reality/pbr-materials.js';

const hash = (n) => {
  const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

export const WALL_STYLES = {
  brick: { wall: '#4a3029', trim: '#6c4a3d', window: '#2b3742', lit: '#ffd9a0' },
  glass: { wall: '#283440', trim: '#3f5060', window: '#3c5364', lit: '#bfe3f2' },
  deco: { wall: '#5a5044', trim: '#8a7c66', window: '#2e3a44', lit: '#ffe0b0' },
  venue: { wall: '#241c24', trim: '#3a2c3a', window: '#1d222c', lit: '#ff8fb4' },
  radio: { wall: '#333a42', trim: '#4b555f', window: '#26333c', lit: '#9fe8d8' },
  bank: { wall: '#453f37', trim: '#6f6555', window: '#2a333c', lit: '#ffd8a6' },
  warehouse: { wall: '#3a3f44', trim: '#4f565c', window: '#232a30', lit: '#c9d6dd' },
};

const FACADE_TILE = 512;
const FACADE_COLS = 4;
const FACADE_ROWS = 4;
const FACADE_SLOTS = FACADE_COLS * FACADE_ROWS;
// One slot per atlas is reserved for a plain roof so the top of a building
// does not show a window grid when the camera looks down the avenue.
const ROOF_SLOT = FACADE_SLOTS - 1;
const BUILDINGS_PER_ATLAS = ROOF_SLOT;

function tileRect(index, cols, rows) {
  const col = index % cols;
  const row = Math.floor(index / cols);
  const w = 1 / cols;
  const h = 1 / rows;
  // Inset by one texel to keep mip levels from bleeding into the next tile.
  const insetX = 1.5 / (cols * FACADE_TILE);
  const insetY = 1.5 / (rows * FACADE_TILE);
  return {
    u0: col * w + insetX,
    u1: (col + 1) * w - insetX,
    v0: 1 - (row + 1) * h + insetY,
    v1: 1 - row * h - insetY,
  };
}

/** Different frontage rhythms for the blocks visible from Meridian's entrance.
 * Values are normalized within an existing atlas tile; no extra draw calls. */
export function planMidtownWindow(building, row, col) {
  const seed = hash(building.x * 3.1 + building.z * 1.7 + row * 12.7 + col * 5.3);
  if (building.z > -44) return {seed, width:.6, height:.56, offset:.2, top:.16, lit:seed>.52, glow:.55+seed*.45};
  const older = ['brick','warehouse'].includes(building.style);
  const ribbon = ['glass','radio'].includes(building.style);
  const pier = older && col % 4 === 3;
  const width = pier ? .38 : ribbon ? .83 : .60 + (col % 3 === 1 ? -.10 : .05);
  const height = older ? (row === 0 ? .44 : .60) : ribbon ? .41 : .52;
  const occupancy = older ? .78 : ribbon ? .84 : .70;
  const lit = seed > occupancy + (row % 3 === 0 ? .045 : -.035);
  return {seed,width,height,offset:(1-width)/2,top:older ? .19 : .24,lit,glow:.25+seed*.28};
}

function drawFacade(ctx, building, size = FACADE_TILE, emissive = null) {
  const palette = WALL_STYLES[building.style] || WALL_STYLES.brick;
  const scale = size / 512;
  ctx.save();
  ctx.fillStyle = palette.wall;
  ctx.fillRect(0, 0, size, size);

  // Vertical grain and rain streaks keep large walls from reading as flat
  // blocks when the camera moves.
  for (let x = 0; x < size; x += 16 * scale) {
    ctx.globalAlpha = 0.03 + hash(x + building.z) * 0.05;
    ctx.fillStyle = palette.trim;
    ctx.fillRect(x, 0, 7 * scale, size);
  }
  for (let i = 0; i < 22; i += 1) {
    const x = hash(building.x * 2.3 + i * 8.1) * size;
    const width = (2 + hash(i * 3.7 + building.z) * 9) * scale;
    const length = (120 + hash(i * 5.3 + building.x) * 620) * scale;
    const streak = ctx.createLinearGradient(0, 0, 0, length);
    streak.addColorStop(0, 'rgba(6,8,10,0.22)');
    streak.addColorStop(1, 'rgba(6,8,10,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(x, 0, width, length);
  }
  ctx.globalAlpha = 1;

  // Style-specific wall craft: brick courses, warehouse corrugation and the
  // vertical fluting on the deco blocks survive at street distance.
  if (building.style === 'brick') {
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = '#1a1210';
    for (let y = 0; y < size; y += 7 * scale) ctx.fillRect(0, y, size, 1);
    ctx.globalAlpha = 0.09;
    for (let row = 0; row < size / (7 * scale); row += 1) {
      const offset = row % 2 ? 7 * scale : 0;
      for (let x = offset; x < size; x += 14 * scale) ctx.fillRect(x, row * 7 * scale, 1, 7 * scale);
    }
    ctx.globalAlpha = 1;
  } else if (building.style === 'warehouse') {
    ctx.globalAlpha = 0.16;
    for (let x = 0; x < size; x += 11 * scale) {
      ctx.fillStyle = x % 2 ? '#1c2227' : '#59626a';
      ctx.fillRect(x, 0, 2 * scale, size);
    }
    ctx.globalAlpha = 1;
    // A high, small window row so warehouses do not get a hotel elevation.
    ctx.fillStyle = 'rgba(10,13,17,0.9)';
    for (let i = 0; i < 5; i += 1) ctx.fillRect(50 * scale + i * 84 * scale, 70 * scale, 58 * scale, 34 * scale);
    ctx.fillStyle = 'rgba(180,210,225,0.28)';
    for (let i = 0; i < 5; i += 1) ctx.fillRect(53 * scale + i * 84 * scale, 73 * scale, 52 * scale, 12 * scale);
  } else if (building.style === 'deco') {
    ctx.globalAlpha = 0.2;
    for (let x = 12 * scale; x < size; x += 34 * scale) {
      ctx.fillStyle = '#211d18';
      ctx.fillRect(x, 0, 3 * scale, size);
      ctx.fillStyle = '#b5a68c';
      ctx.fillRect(x + 3 * scale, 0, 2 * scale, size);
    }
    ctx.globalAlpha = 1;
  } else if (building.style === 'glass') {
    // Curtain wall: a continuous reflective ribbon instead of punched windows.
    ctx.fillStyle = 'rgba(8,13,20,0.55)';
    for (let y = 0; y < size; y += 42 * scale) ctx.fillRect(0, y, size, 4 * scale);
    ctx.globalAlpha = 0.3;
    for (let x = 0; x < size; x += 22 * scale) {
      ctx.fillStyle = '#8fb6c9';
      ctx.fillRect(x, 0, 1.5 * scale, size);
    }
    ctx.globalAlpha = 1;
  }

  const floors = Math.max(3, Math.round(building.height / 3.4));
  const columns = Math.max(3, Math.round(building.w / 4.2));
  const floorHeight = size / floors;
  const columnWidth = size / columns;

  for (let row = 0; row < floors; row += 1) {
    const rowTop = row * floorHeight;
    // Slab band with its shadow below it.
    ctx.fillStyle = palette.trim;
    ctx.globalAlpha = 0.26;
    ctx.fillRect(0, rowTop + floorHeight * 0.9, size, 4 * scale);
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, rowTop + floorHeight * 0.94, size, floorHeight * 0.06);
    ctx.globalAlpha = 1;
    for (let col = 0; col < columns; col += 1) {
      const window = planMidtownWindow(building, row, col);
      const { seed, lit } = window;
      const x = col * columnWidth + columnWidth * window.offset;
      const y = rowTop + floorHeight * window.top;
      const w = columnWidth * window.width;
      const h = floorHeight * window.height;

      // Recessed frame around each window, then glazing with a vertical
      // reflection gradient so panes read as glass rather than paint.
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#0b0e13';
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.globalAlpha = 1;
      const glass = ctx.createLinearGradient(x, y, x, y + h);
      if (lit) {
        glass.addColorStop(0, palette.lit);
        glass.addColorStop(0.55, building.z <= -44 ? '#9e846b' : palette.lit);
        glass.addColorStop(1, '#2a1d12');
      } else {
        glass.addColorStop(0, '#7d95a8');
        glass.addColorStop(0.35, palette.window);
        glass.addColorStop(1, '#0d141c');
      }
      ctx.globalAlpha = lit ? 0.9 : 0.85;
      ctx.fillStyle = glass;
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 1;
      // The same rectangle, painted into the atlas' emissive companion, is
      // what lets an occupied window actually light the wall after dark. Only
      // lit panes are copied, so the glow map is mostly black and costs one
      // extra texture for the whole atlas instead of one per building.
      if (lit && emissive) {
        emissive.globalAlpha = window.glow;
        emissive.fillStyle = palette.lit;
        emissive.fillRect(x, y, w, h);
        emissive.globalAlpha = 1;
      }

      // Mullion and transom.
      ctx.fillStyle = '#121820';
      ctx.globalAlpha = 0.8;
      ctx.fillRect(x + w * 0.49, y, 2, h);
      ctx.fillRect(x, y + h * 0.42, w, 2);
      ctx.globalAlpha = 1;

      if (lit && seed > 0.68) {
        ctx.fillStyle = 'rgba(30,22,16,0.5)';
        for (let line = 0; line < 6; line += 1) ctx.fillRect(x, y + line * (h * 0.09), w, 2);
      } else if (!lit && seed > 0.8) {
        ctx.fillStyle = 'rgba(240,190,130,0.32)';
        ctx.fillRect(x + w * 0.12, y + h * 0.2, w * 0.3, h * 0.7);
      }
      if (seed > 0.9) {
        ctx.fillStyle = '#454d56';
        ctx.fillRect(x + w * 0.18, y + h - 6, w * 0.45, 10);
      }
      if (seed > 0.84 && row > 0) {
        // Window box with a little planting.
        ctx.fillStyle = '#2e241c';
        ctx.fillRect(x - 2, y + h + 5, w + 4, 5 * scale);
        ctx.fillStyle = '#33513a';
        for (let leaf = 0; leaf < 4; leaf += 1) {
          ctx.beginPath();
          ctx.arc(x + 4 + leaf * (w / 4), y + h + 3, 3.5 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Sill catches the light.
      ctx.fillStyle = palette.trim;
      ctx.globalAlpha = 0.7;
      ctx.fillRect(x - 4, y + h + 4, w + 8, 4);
      ctx.globalAlpha = 1;
    }
  }

  // Street-level plinth; the shopfront sits on top of it.
  const plinth = ctx.createLinearGradient(0, size, 0, size - floorHeight);
  plinth.addColorStop(0, 'rgba(20,23,27,0.92)');
  plinth.addColorStop(1, 'rgba(20,23,27,0)');
  ctx.fillStyle = plinth;
  ctx.fillRect(0, size - floorHeight, size, floorHeight);

  // Posters and a painted ghost sign at street level make the wall feel used.
  for (let i = 0; i < 3; i += 1) {
    const x = 40 + hash(building.z + i * 7.3) * 380;
    ctx.fillStyle = ['#b8563f', '#3f6b78', '#c9a24a'][i % 3];
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x, size - 90 - i * 14, 30 * scale, 42 * scale);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawRoof(ctx, size) {
  ctx.fillStyle = '#2a2e34';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1400; i += 1) {
    ctx.fillStyle = hash(i * 3.1) > 0.5 ? 'rgba(180,186,194,0.08)' : 'rgba(8,10,13,0.1)';
    ctx.fillRect(hash(i * 1.7) * size, hash(i * 5.3) * size, 2, 2);
  }
  ctx.strokeStyle = 'rgba(12,14,18,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, (i / 6) * size);
    ctx.lineTo(size, (i / 6) * size);
    ctx.stroke();
  }
}

function mapBoxToTiles(geometry, rect, roofRect) {
  const uv = geometry.attributes.uv;
  // BoxGeometry faces: +x, -x, +y, -y, +z, -z, four vertices each.
  for (let face = 0; face < 6; face += 1) {
    const source = face === 2 || face === 3 ? roofRect : rect;
    for (let v = 0; v < 4; v += 1) {
      const i = face * 4 + v;
      const u = uv.getX(i);
      const t = uv.getY(i);
      uv.setXY(i, source.u0 + u * (source.u1 - source.u0), source.v0 + t * (source.v1 - source.v0));
    }
  }
  uv.needsUpdate = true;
  return geometry;
}

const MATERIAL_GROUPS = {
  rough: new Set(['brick', 'warehouse']),
  mid: new Set(['deco', 'bank', 'venue']),
  glass: new Set(['glass', 'radio']),
};

/**
 * Build every building shell into a handful of merged, atlas-mapped meshes.
 * Returns world-space meshes; the caller just adds them to the district root.
 */
export function buildFacadeBatches(buildings = []) {
  const atlases = [];
  const ensureAtlas = (index) => {
    if (atlases[index]) return atlases[index];
    const canvas = document.createElement('canvas');
    canvas.width = FACADE_TILE * FACADE_COLS;
    canvas.height = FACADE_TILE * FACADE_ROWS;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    // Only the lit windows are drawn here: everything else stays transparent
    // black, so the emissive map is a mask rather than a second wall texture.
    const emissiveCanvas = document.createElement('canvas');
    emissiveCanvas.width = canvas.width;
    emissiveCanvas.height = canvas.height;
    const emissiveCtx = emissiveCanvas.getContext('2d');
    const emissiveTexture = new THREE.CanvasTexture(emissiveCanvas);
    emissiveTexture.colorSpace = THREE.SRGBColorSpace;
    emissiveTexture.anisotropy = 4;
    const entry = {
      canvas,
      ctx,
      texture,
      emissiveCanvas,
      emissiveCtx,
      emissiveTexture,
      used: 0,
      geometries: { rough: [], mid: [], glass: [] },
    };
    drawRoof(ctx, FACADE_TILE);
    atlases[index] = entry;
    return entry;
  };

  buildings.forEach((building) => {
    if (building.style === 'lot' || building.custom) return;
    const atlasIndex = Math.floor(atlases.reduce((count, entry) => count + (entry?.used || 0), 0) / BUILDINGS_PER_ATLAS);
    const atlas = ensureAtlas(atlasIndex);
    if (atlas.used >= ROOF_SLOT) return;
    const slot = atlas.used;
    atlas.used += 1;
    const rect = tileRect(slot, FACADE_COLS, FACADE_ROWS);
    const roofRect = tileRect(ROOF_SLOT, FACADE_COLS, FACADE_ROWS);
    const col = slot % FACADE_COLS;
    const row = Math.floor(slot / FACADE_COLS);
    atlas.ctx.save();
    atlas.ctx.translate(col * FACADE_TILE, row * FACADE_TILE);
    atlas.emissiveCtx.save();
    atlas.emissiveCtx.translate(col * FACADE_TILE, row * FACADE_TILE);
    drawFacade(atlas.ctx, building, FACADE_TILE, atlas.emissiveCtx);
    atlas.ctx.restore();
    atlas.emissiveCtx.restore();

    const geometry = mapBoxToTiles(new THREE.BoxGeometry(building.w, building.height, building.d), rect, roofRect);
    geometry.translate(building.x, building.height / 2, building.z);
    const group = MATERIAL_GROUPS.rough.has(building.style)
      ? 'rough'
      : MATERIAL_GROUPS.glass.has(building.style)
        ? 'glass'
        : 'mid';
    atlas.geometries[group].push(geometry);
  });

  const meshes = [];
  atlases.forEach((atlas) => {
    atlas.texture.needsUpdate = true;
    atlas.emissiveTexture.needsUpdate = true;
    // `emissiveMap` is the lit-window mask; the district raises the intensity
    // with the city clock. White emissive keeps the panes their painted colour.
    const glow = { emissive: new THREE.Color('#ffffff'), emissiveMap: atlas.emissiveTexture, emissiveIntensity: 0.6 };
    const base = { map: atlas.texture, transparent: false, opacity: 1, ...glow };
    const materials = {
      rough: pbrMaterial('brick', base),
      mid: pbrMaterial('plaster', base),
      glass: pbrMaterial('steel-brushed', base),
    };
    Object.entries(atlas.geometries).forEach(([key, geometries]) => {
      if (!geometries.length) return;
      const merged = mergeGeometries(geometries, false);
      geometries.forEach((geometry) => geometry.dispose());
      if (!merged) return;
      const mesh = new THREE.Mesh(merged, materials[key]);
      mesh.name = `facade-batch-${key}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      meshes.push(mesh);
    });
  });
  return { meshes, atlases, materials: meshes.map((mesh) => mesh.material) };
}

// Ground-floor scenes painted into the existing shared atlas. Nothing here
// adds a collider, draws a separate prop, or provides a new playable interior.
export function planMidtownFrontage(building) {
  if (!building?.storefront || building.z > -44) return 'retail';
  return ({venue:'stage',radio:'booth',glass:'lobby',bank:'lobby',warehouse:'workshop'})[building.style] || 'retail';
}

function paintFrontageBackdrop(ctx, kind, palette) {
  ctx.fillStyle = 'rgba(7,12,17,0.8)';
  ctx.fillRect(12, 65, 232, 119);
  if (kind === 'stage') {
    ctx.fillStyle = '#352238';
    ctx.fillRect(20, 67, 216, 104);
    ctx.fillStyle = '#160f1c';
    for (let x = 22; x < 224; x += 17) ctx.fillRect(x, 67, 5, 104);
    ctx.fillRect(30, 166, 196, 12);
    for (const x of [48, 189]) {
      ctx.fillStyle = '#0c0e14';
      ctx.fillRect(x, 125, 20, 39);
      ctx.fillStyle = '#435060';
      ctx.fillRect(x + 4, 132, 12, 22);
    }
    ctx.fillStyle = palette.lit;
    ctx.globalAlpha = .64;
    ctx.fillRect(90, 81, 78, 3);
    ctx.globalAlpha = 1;
  } else if (kind === 'booth') {
    ctx.fillStyle = '#182c33';
    ctx.fillRect(33, 76, 190, 82);
    ctx.fillStyle = '#42606a';
    ctx.fillRect(45, 86, 163, 5);
    ctx.fillRect(125, 86, 5, 60);
    ctx.fillStyle = '#101b20';
    ctx.fillRect(42, 141, 173, 16);
    ctx.fillStyle = palette.lit;
    ctx.globalAlpha = .60;
    for (let i = 0; i < 9; i++) ctx.fillRect(51 + i * 18, 146, 6, 2 + i % 3);
    ctx.globalAlpha = 1;
  } else if (kind === 'lobby') {
    ctx.fillStyle = '#536065';
    ctx.fillRect(22, 78, 212, 83);
    ctx.fillStyle = '#adb0a7';
    ctx.fillRect(35, 80, 8, 79);
    ctx.fillRect(212, 80, 8, 79);
    ctx.fillStyle = '#212b30';
    ctx.fillRect(82, 131, 93, 30);
    ctx.fillStyle = '#857358';
    ctx.fillRect(79, 127, 100, 5);
  } else {
    ctx.fillStyle = '#3b464d';
    ctx.fillRect(25, 78, 206, 84);
    ctx.fillStyle = '#182027';
    for (let y = 83; y < 161; y += 9) ctx.fillRect(25, y, 206, 3);
    ctx.fillStyle = '#785f49';
    ctx.fillRect(48, 146, 56, 20);
    ctx.fillRect(173, 129, 29, 37);
  }
}

function drawInterior(ctx, building, palette, size = 256) {
  const scale = size / 256;
  const seed = hash(building.x * 1.9 + building.z * 2.7);
  ctx.save();
  ctx.scale(scale, scale);
  const room = ctx.createLinearGradient(0, 0, 0, 256);
  room.addColorStop(0, '#120e0b');
  room.addColorStop(0.32, '#2a1f17');
  room.addColorStop(0.72, '#241a14');
  room.addColorStop(1, '#0d0a09');
  ctx.fillStyle = room;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(255,214,160,0.16)';
  ctx.fillRect(0, 0, 256, 22);
  for (let i = 0; i < 4; i += 1) {
    const x = 34 + i * 62 + seed * 8;
    const glow = ctx.createRadialGradient(x, 30, 1, x, 30, 24);
    glow.addColorStop(0, 'rgba(255,235,205,0.95)');
    glow.addColorStop(0.25, 'rgba(255,205,140,0.5)');
    glow.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 26, 4, 52, 52);
    ctx.fillStyle = '#ffe2b4';
    ctx.fillRect(x - 7, 28, 14, 3);
    ctx.fillStyle = 'rgba(20,15,12,0.8)';
    ctx.fillRect(x - 1, 8, 2, 20);
  }

  const frontage = planMidtownFrontage(building);
  if (frontage !== 'retail') paintFrontageBackdrop(ctx, frontage, palette);
  for (let band = 0; frontage === 'retail' && band < 3; band += 1) {
    const y = 92 + band * 32;
    ctx.fillStyle = 'rgba(12,9,7,0.85)';
    ctx.fillRect(14, y, 228, 5);
    for (let i = 0; i < 12; i += 1) {
      const tone = hash(building.z + band * 9.1 + i * 3.3);
      ctx.fillStyle = tone > 0.6 ? palette.lit : tone > 0.3 ? '#8a6a4a' : '#3a4a52';
      ctx.globalAlpha = 0.5 + tone * 0.4;
      ctx.fillRect(18 + i * 19, y - 13, 9 + tone * 4, 13);
      ctx.globalAlpha = 1;
    }
  }

  ctx.fillStyle = '#3d2c1f';
  ctx.fillRect(0, 186, 256, 18);
  ctx.fillStyle = 'rgba(255,206,150,0.35)';
  ctx.fillRect(0, 186, 256, 3);
  ctx.fillStyle = '#14100d';
  for (let i = 0; i < 3; i += 1) {
    const x = 44 + i * 78;
    ctx.fillRect(x, 204, 7, 24);
    ctx.fillRect(x - 10, 224, 27, 5);
    ctx.beginPath();
    ctx.arc(x + 3, 204, 11, Math.PI, 0);
    ctx.fill();
  }

  (frontage === 'workshop' ? [] : frontage === 'stage' ? [[140, .8]] : [[84, 0.9], [176, 0.75]]).forEach(([x, bodyScale]) => {
    ctx.fillStyle = 'rgba(8,7,6,0.82)';
    ctx.beginPath();
    ctx.arc(x, 118, 9 * bodyScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 11 * bodyScale, 130, 22 * bodyScale, 58 * bodyScale);
  });

  for (let i = 0; i < 3; i += 1) {
    const x = 30 + i * 74 + seed * 22;
    const streak = ctx.createLinearGradient(x, 0, x + 60, 256);
    streak.addColorStop(0, 'rgba(190,215,235,0.1)');
    streak.addColorStop(1, 'rgba(190,215,235,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(x, 0, 34 + i * 5, 256);
  }
  const floor = ctx.createLinearGradient(0, 200, 0, 256);
  floor.addColorStop(0, 'rgba(120,90,60,0.12)');
  floor.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 200, 256, 56);
  ctx.restore();
}

// A small visual-only relief kit for the first drivable Midtown blocks.
export function planMidtownShopRelief(building) {
  if (!building?.storefront || building.custom || building.style === 'lot' ||
      ![building.x,building.z,building.w,building.d].every(Number.isFinite) ||
      building.w < 5 || building.d < 2 || building.z < -165 || building.z > -44) return [];
  const span = Math.min(11, building.w * .82);
  const front = building.z + building.d / 2;
  const venue = building.style === 'venue';
  const canopyDepth = venue ? 1.02 : .62;
  const part=(x,y,width,height,depth,tone)=>({x:building.x+x,y,z:front+depth/2+.034,width,height,depth,tone});
  return [
    part(-span*.48,2.20,.22,3.6,.20,0),
    part(span*.48,2.20,.22,3.6,.20,0),
    part(0,2.10,.13,3.2,.13,1),
    part(0,.64,span,.18,.27,0),
    part(0,3.86,span,.25,.23,1),
    part(0,4.24,span,.16,canopyDepth,1),
  ];
}

/** Merge the lit shop interiors into one atlas-backed mesh. */
export function buildShopfrontBatch(buildings = []) {
  const cols = 8;
  const rows = 8;
  const tile = 256;
  const canvas = document.createElement('canvas');
  canvas.width = cols * tile;
  canvas.height = rows * tile;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const geometries = [];
  let slot = 0;
  let reliefStores = 0;

  buildings.forEach((building) => {
    if (building.custom || !building.storefront || building.style === 'lot' || slot >= cols * rows) return;
    const palette = WALL_STYLES[building.style] || WALL_STYLES.brick;
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const rect = tileRect(slot, cols, rows);
    ctx.save();
    ctx.translate(col * tile, row * tile);
    drawInterior(ctx, building, palette, tile);
    ctx.restore();
    const relief = reliefStores < 12 ? planMidtownShopRelief(building) : [];
    if (relief.length) {
      reliefStores += 1;
      for (const [i,color] of [palette.wall,palette.trim].entries()) {
        ctx.fillStyle = color;
        ctx.fillRect(col * tile + 2 + i * 10, row * tile + 2, 8, 8);
      }
      for (const part of relief) {
        const box = new THREE.BoxGeometry(part.width,part.height,part.depth);
        const u = (col*tile + 6 + part.tone*10)/canvas.width;
        const v = 1 - (row*tile + 6)/canvas.height;
        for (let i=0;i<box.attributes.uv.count;i++) box.attributes.uv.setXY(i,u,v);
        box.translate(part.x,part.y,part.z);
        geometries.push(box);
      }
    }
    slot += 1;

    const width = building.w * 0.94;
    const front = mapPlaneToTile(new THREE.PlaneGeometry(width, 3.7), rect);
    front.translate(building.x, 2.25, building.z + building.d / 2 + 0.03);
    geometries.push(front);
    const back = mapPlaneToTile(new THREE.PlaneGeometry(width, 3.7), rect);
    // The rear frontage is the same tile turned by π and left with the front's
    // UVs: the turn itself un-mirrors the map for a viewer behind the block.
    // Flipping U on top of the turn (the earlier attempt at this) mirrored the
    // shop name a second time, which is the reversed lettering the alleys and
    // the far side of Studio Row used to show.
    back.rotateY(Math.PI);
    back.translate(building.x, 2.25, building.z - building.d / 2 - 0.03);
    geometries.push(back);
  });

  texture.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    emissive: '#fff2dd',
    emissiveMap: texture,
    emissiveIntensity: 0.5,
    roughness: 0.42,
    metalness: 0.08,
    side: THREE.FrontSide,
  });
  const merged = mergeGeometries(geometries, false);
  geometries.forEach((geometry) => geometry.dispose());
  const mesh = merged ? new THREE.Mesh(merged, material) : null;
  if (mesh) {
    mesh.name = 'shopfront-batch';
    mesh.receiveShadow = true;
  }
  return { mesh, material, texture };
}

function mapPlaneToTile(geometry, rect) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, rect.u0 + u * (rect.u1 - rect.u0), rect.v0 + v * (rect.v1 - rect.v0));
  }
  uv.needsUpdate = true;
  return geometry;
}

/**
 * A pool of sign atlases. Boards keep their own size and transform, but share
 * one material per atlas; `finish` bakes them into one mesh per atlas.
 */
export function createSignStudio({ atlases = 2, cols = 4, rows = 16, tileW = 512, tileH = 128 } = {}) {
  const pools = [];
  let active = 0;
  const makePool = () => {
    const canvas = document.createElement('canvas');
    canvas.width = cols * tileW;
    canvas.height = rows * tileH;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    // FrontSide, not DoubleSide: every board gets its own flipped rear face in
    // `board()`, and a double-sided plane sitting 4 mm behind another one
    // z-fought, leaking mirrored lettering through the correct face.
    const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.FrontSide, toneMapped: false });
    return { canvas, ctx, texture, material, used: 0, meshes: [] };
  };
  const poolAt = (index) => {
    while (pools.length <= index) pools.push(makePool());
    return pools[index];
  };
  // Touch the pools up front so materials exist before any board is built.
  for (let i = 0; i < atlases; i += 1) poolAt(i);

  function drawSign(pool, text, sub, { background = '#0e1118', color = '#f0a35e', align = 'center' }) {
    const ctx = pool.ctx;
    const slot = pool.used;
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    ctx.save();
    ctx.translate(col * tileW, row * tileH);
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, tileW, tileH);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.55;
    ctx.strokeRect(7, 7, tileW - 14, tileH - 14);
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    const x = align === 'center' ? tileW / 2 : 20;
    const maxWidth = tileW - 40;
    ctx.font = `700 ${Math.round(tileH * 0.36)}px "Helvetica Neue", Arial, sans-serif`;
    ctx.fillText(String(text).toUpperCase(), x, tileH * (sub ? 0.4 : 0.52), maxWidth);
    if (sub) {
      ctx.font = `500 ${Math.round(tileH * 0.16)}px "Helvetica Neue", Arial, sans-serif`;
      ctx.globalAlpha = 0.82;
      ctx.fillText(String(sub).toUpperCase(), x, tileH * 0.72, maxWidth);
    }
    ctx.restore();
    pool.texture.needsUpdate = true;
    return mapPlaneToTile(new THREE.PlaneGeometry(1, 1), tileRect(slot, cols, rows));
  }

  function board(text, sub, { width = 8, height = 2.4, color = '#f0a35e', background = '#0b0e14', origin = 'board', back = true } = {}) {
    let pool = poolAt(active);
    if (pool.used >= cols * rows) {
      active += 1;
      pool = poolAt(active);
    }
    const tileGeometry = drawSign(pool, text, sub, { background, color });
    const geometry = new THREE.PlaneGeometry(width, height);
    geometry.setAttribute('uv', tileGeometry.attributes.uv.clone());
    tileGeometry.dispose();
    const mesh = new THREE.Mesh(geometry, pool.material);
    mesh.userData.signOrigin = origin;

    // A sign is two planes sharing the atlas: the front, and a rear face that
    // carries the same artwork for the other side of the block. The rear is the
    // front geometry turned by π, so its UVs are the front's, unchanged.
    //
    // That is the whole fix for the reversed lettering: a π turn maps the
    // plane's +x onto -x, which is exactly the un-mirror a viewer on the far
    // side needs, because a plane seen from behind otherwise samples its map
    // reversed. Flipping U as well mirrored it a second time, so every rear
    // face read backwards — the retail fascia rows seen from Studio Row, every
    // blade sign walked past, and the rooftop billboards from the south. The
    // board's own facing was never the cause: turning the board turns the
    // viewer with it, so a rotation cannot change which way its lettering runs.
    // A board with a physical back — a rooftop billboard — still asks for
    // `back: false` and supplies its own metal panel.
    const pair = new THREE.Group();
    pair.add(mesh);
    if (back) {
      const backGeometry = geometry.clone();
      backGeometry.rotateY(Math.PI);
      backGeometry.translate(0, 0, -0.02);
      const backMesh = new THREE.Mesh(backGeometry, pool.material);
      backMesh.userData.signOrigin = origin;
      pair.add(backMesh);
      pool.meshes.push(backMesh);
    }

    pool.used += 1;
    pool.meshes.push(mesh);
    return pair;
  }

  /** Bake every board so far into one mesh per atlas, in world space. */
  function finish(root) {
    if (!root) return [];
    root.updateMatrixWorld(true);
    const meshes = [];
    pools.forEach((pool, index) => {
      if (!pool.meshes.length) return;
      // Batch per atlas AND per producer, so a ray through a reversed board
      // names the call site that drew it (`sign-batch-0:retail-fascia`) instead
      // of hiding every sign in one anonymous mesh.
      const byOrigin = new Map();
      pool.meshes.forEach((mesh) => {
        const origin = mesh.userData.signOrigin || 'board';
        if (!byOrigin.has(origin)) byOrigin.set(origin, []);
        byOrigin.get(origin).push(mesh);
      });
      byOrigin.forEach((list, origin) => {
        const geometries = list.map((mesh) => {
          mesh.updateWorldMatrix(true, false);
          return mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
        });
        const merged = mergeGeometries(geometries, false);
        geometries.forEach((geometry) => geometry.dispose());
        list.forEach((mesh) => {
          mesh.removeFromParent();
          mesh.geometry.dispose();
        });
        if (!merged) return;
        const mesh = new THREE.Mesh(merged, pool.material);
        mesh.name = `sign-batch-${index}:${origin}`;
        mesh.userData.signOrigin = origin;
        root.add(mesh);
        meshes.push(mesh);
      });
      pool.meshes = [];
    });
    return meshes;
  }

  return { board, finish, get materials() { return pools.map((pool) => pool.material); }, get textureCount() { return pools.length; } };
}

/** A soft additive pool of light for wet asphalt and shop spill. */
export function createLightPoolTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,0.36)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
