import { Color, Group, Vector3 } from 'three';
import { refreshApartmentFurniture } from '../world/game/apartment-furniture.js';
import { BUILD_ZONE, FURNITURE_CATALOG, ROOM_FORMAT, validateRoom } from '../world/life/furniture-room.js';

export const IMAGE_SIZE = Object.freeze({ width: 900, height: 720 });
export const IMAGE_STYLES = Object.freeze(['catalog', 'blueprint']);
const VIEWS = Object.freeze({ product: [3, 2.3, 3], front: [0, 0, 1], top: [0, 1, 0] });
export const IMAGE_VIEWS = Object.freeze(Object.keys(VIEWS));
const STEP = 0.25;

export const imageMakerCatalog = FURNITURE_CATALOG;

function oneItemRoom(asset) {
  const fixture = { format: ROOM_FORMAT, unit: '2b', items: [] };
  const center = { x: (BUILD_ZONE.minX + BUILD_ZONE.maxX) / 2, z: (BUILD_ZONE.minZ + BUILD_ZONE.maxZ) / 2 };
  const candidates = [];
  for (let x = Math.ceil(BUILD_ZONE.minX / STEP) * STEP; x <= BUILD_ZONE.maxX; x += STEP) {
    for (let z = Math.ceil(BUILD_ZONE.minZ / STEP) * STEP; z <= BUILD_ZONE.maxZ; z += STEP) {
      candidates.push({ x, z });
    }
  }
  const score = (p) => (p.x - center.x) ** 2 + (p.z - center.z) ** 2;
  candidates.sort((a, b) => score(a) - score(b));
  for (const { x, z } of candidates) {
    for (const rotation of [0, 180, 90, 270]) {
      fixture.items[0] = { id: 'image-maker-fixture', catalogId: asset.id, x, z, rotation };
      const checked = validateRoom(fixture);
      if (checked.ok) return checked.room;
    }
  }
  throw new Error('This catalog item is not supported in the current 2B preview zone.');
}

function disposePreview(root) {
  const geometries = new Set();
  const materials = new Set();
  root.traverse((node) => {
    if (node.isMesh) {
      geometries.add(node.geometry);
      if (Array.isArray(node.material)) node.material.forEach((m) => materials.add(m));
      else materials.add(node.material);
    }
  });
  geometries.forEach((x) => x.dispose());
  materials.forEach((x) => x.dispose());
}

function assetGeometry(asset, visit) {
  // The room and lease below are disposable constructor arguments, not a career
  // record. Nothing reads localStorage or mounts a scene into the game.
  const root = new Group();
  const scene = { root, colliders: [] };
  const fixture = { world: { life: { apartment: {
    lease: { unitId: '2b' }, keys: true, furnitureRoom: oneItemRoom(asset),
  } } } };
  try {
    refreshApartmentFurniture(scene, fixture, disposePreview);
    const object = scene.playerFurniture?.group.children[0];
    if (!object) throw new Error('TGG did not build the requested catalog geometry.');
    object.position.set(0, 0, 0);
    object.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    object.traverse((mesh) => { if (mesh.isMesh) visit(mesh); });
  } finally {
    disposePreview(root);
  }
}

/** Raster input from the actual arrangement of game meshes. No WebGL needed. */
export function makeFurnitureImagePlan({ catalogId, view = 'product', style = 'catalog' } = {}) {
  const asset = imageMakerCatalog.find((item) => item.id === catalogId);
  if (!asset || !IMAGE_VIEWS.includes(view) || !IMAGE_STYLES.includes(style)) {
    throw new Error('Select a valid TGG catalog item, view, and style.');
  }
  const camera = new Vector3(...VIEWS[view]).normalize();
  const axis = new Vector3(0, view === 'top' ? 0 : 1, view === 'top' ? -1 : 0);
  const right = axis.clone().cross(camera).normalize();
  const up = camera.clone().cross(right);
  const light = new Vector3(-3, 6, 4).normalize();
  const faces = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const bs = new Vector3(), cs = new Vector3(), normal = new Vector3();
  const gradient = new Color();
  assetGeometry(asset, (mesh) => {
    const position = mesh.geometry?.attributes?.position;
    const index = mesh.geometry?.index;
    const material = mesh.material;
    if (!position || !material?.color) return;
    const size = index?.count ?? position.count;
    const read = (vector, i) =>
      vector.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    for (let n = 0; n + 2 < size; n += 3) {
      read(a, n); read(b, n + 1); read(c, n + 2);
      normal.crossVectors(bs.subVectors(b, a), cs.subVectors(c, a)).normalize();
      if (normal.dot(camera) <= 0.0001) continue;
      const points = [a, b, c].map((p) => [p.dot(right), -p.dot(up)]);
      const strength = 0.54 + 0.46 * Math.max(0, normal.dot(light));
      if (style === 'blueprint') gradient.set('#54abc8').multiplyScalar(strength * 0.70);
      else gradient.copy(material.color).multiplyScalar(strength);
      faces.push({ points, fill: '#' + gradient.getHexString(), depth: (a.dot(camera) + b.dot(camera) + c.dot(camera)) / 3 });
    }
  });
  if (!faces.length) throw new Error('TGG did not return any visible faces for this image.');
  faces.sort((a, b) => a.depth - b.depth);
  const reference = {
    format: 'tgg.furniture-image.v1',
    referenceId: 'tgg-2b-furniture:' + asset.id,
    catalogId: asset.id,
    label: asset.label,
    source: 'TGG World 2B build catalog / runtime apartment-furniture geometry',
    dimensionsM: { width: asset.w, height: asset.h, depth: asset.d },
    render: { ...IMAGE_SIZE, style, view, output: 'image/png', rendition: 'tgg-canvas-ortho-v1' },
    gamePlacement: false,
    modelExport: false,
  };
  return { reference, faces, fileStem: 'tgg-' + asset.id + '-' + view + '-' + style };
}

export function drawFurnitureImage(context, plan) {
  const { width, height, style } = plan.reference.render;
  context.clearRect(0, 0, width, height);
  const blueprint = style === 'blueprint';
  if (blueprint) {
    context.fillStyle = '#0c2032';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = '#203951';
    context.lineWidth = 1;
    context.beginPath();
    for (let x = 20; x < width; x += 24) { context.moveTo(x, 0); context.lineTo(x, height); }
    for (let y = 20; y < height; y += 24) { context.moveTo(0, y); context.lineTo(width, y); }
    context.stroke();
  }
  const points = plan.faces.flatMap((face) => face.points);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((width - 150) / Math.max(0.01, maxX - minX), (height - 180) / Math.max(0.01, maxY - minY));
  const project = ([x, y]) => [width / 2 + (x - (minX + maxX) / 2) * scale, height / 2 + (y - (minY + maxY) / 2) * scale];
  context.lineWidth = 0.8;
  for (const face of plan.faces) {
    const [a, b, c] = face.points.map(project);
    context.beginPath();
    context.moveTo(...a); context.lineTo(...b); context.lineTo(...c); context.closePath();
    context.fillStyle = face.fill;
    context.strokeStyle = face.fill;
    context.stroke();
    context.fill();
  }
  if (blueprint) {
    const { width: w, depth: d, height: h } = plan.reference.dimensionsM;
    context.fillStyle = '#d7edff';
    context.font = 'bold 25px sans-serif';
    context.fillText(plan.reference.label, 36, 43);
    context.font = '17px monospace';
    context.fillText('W ' + w.toFixed(2) + ' m   H ' + h.toFixed(2) + ' m   D ' + d.toFixed(2) + ' m (catalog dimensions)', 36, height - 36);
  }
}
