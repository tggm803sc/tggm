/**
 * Photogrammetry-lite: shape-from-silhouette.
 *
 * The user walks around an object (or turns it) and takes 8–24 photos. We
 * segment the subject from the background, carve a voxel volume with every
 * silhouette, then extract a watertight surface with naive surface nets and
 * sample vertex colours from the photos. This runs entirely on-device.
 */
import * as THREE from 'three';
import { commit, newId, registerObject, setSelection } from '../core/state.js';
import { view, frameObject } from '../core/scene.js';
import { loadImage } from './capture.js';
import { materialForScan } from './texture.js';

const MASK_SIZE = 160;

function yieldFrame() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 0);
  });
}

export async function prepareMask(dataUrlOrImage, { tolerance = 0.3, size = MASK_SIZE } = {}) {
  const image = dataUrlOrImage instanceof HTMLImageElement ? dataUrlOrImage : await loadImage(dataUrlOrImage);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const side = Math.min(image.naturalWidth || image.width, image.naturalHeight || image.height);
  const sx = ((image.naturalWidth || image.width) - side) / 2;
  const sy = ((image.naturalHeight || image.height) - side) / 2;
  ctx.drawImage(image, sx, sy, side, side, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  // If the image already has alpha (cutout PNG), trust it.
  let hasAlpha = false;
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] < 240) {
      hasAlpha = true;
      break;
    }
  }

  const mask = new Uint8Array(size * size);
  let background = null;
  if (hasAlpha) {
    background = null;
    for (let i = 0; i < size * size; i += 1) mask[i] = data[i * 4 + 3] > 120 ? 1 : 0;
  } else {
    // Median border colour plus flood fill from the frame.
    const borderSamples = [];
    const band = 6;
    for (let x = 0; x < size; x += 2) {
      for (let y = 0; y < band; y += 2) {
        const indexes = [y * size + x, (size - 1 - y) * size + x];
        indexes.forEach((idx) => borderSamples.push([data[idx * 4], data[idx * 4 + 1], data[idx * 4 + 2]]));
      }
    }
    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < band; x += 2) {
        const indexes = [y * size + x, y * size + (size - 1 - x)];
        indexes.forEach((idx) => borderSamples.push([data[idx * 4], data[idx * 4 + 1], data[idx * 4 + 2]]));
      }
    }
    const median = [0, 1, 2].map((channel) => {
      const values = borderSamples.map((s) => s[channel]).sort((a, b) => a - b);
      return values[Math.floor(values.length / 2)] || 0;
    });
    background = median;
    const tol = 0.035 + THREE.MathUtils.clamp(tolerance, 0, 1) * 0.4;
    const maxDist = 441.673;
    const isBackgroundColor = (idx) => {
      const r = data[idx * 4];
      const g = data[idx * 4 + 1];
      const b = data[idx * 4 + 2];
      const d = Math.hypot(r - median[0], g - median[1], b - median[2]) / maxDist;
      return d < tol;
    };
    const visited = new Uint8Array(size * size);
    const queue = new Int32Array(size * size);
    let head = 0;
    let tail = 0;
    const push = (idx) => {
      if (visited[idx]) return;
      if (!isBackgroundColor(idx)) return;
      visited[idx] = 1;
      queue[tail++] = idx;
    };
    for (let x = 0; x < size; x += 1) {
      push(x);
      push((size - 1) * size + x);
    }
    for (let y = 0; y < size; y += 1) {
      push(y * size);
      push(y * size + size - 1);
    }
    while (head < tail) {
      const idx = queue[head++];
      const x = idx % size;
      const y = (idx / size) | 0;
      if (x > 0) push(idx - 1);
      if (x < size - 1) push(idx + 1);
      if (y > 0) push(idx - size);
      if (y < size - 1) push(idx + size);
    }
    for (let i = 0; i < size * size; i += 1) mask[i] = visited[i] ? 0 : 1;
  }

  // Erode the silhouette very slightly to remove background fringes.
  const eroded = new Uint8Array(mask);
  for (let y = 1; y < size - 1; y += 1) {
    for (let x = 1; x < size - 1; x += 1) {
      const i = y * size + x;
      if (!mask[i]) continue;
      const neighbours =
        mask[i - 1] + mask[i + 1] + mask[i - size] + mask[i + size];
      if (neighbours < 3) eroded[i] = 0;
    }
  }

  let foreground = 0;
  for (let i = 0; i < eroded.length; i += 1) foreground += eroded[i];
  return {
    mask: eroded,
    width: size,
    height: size,
    pixels: data,
    background,
    dataUrl: canvas.toDataURL('image/jpeg', 0.85),
    foregroundRatio: foreground / (size * size),
    canvas,
  };
}

export async function prepareScanViews(shots, {
  tolerance = 0.3,
  onProgress = () => {},
  progressStart = 0.02,
  progressEnd = 0.3,
} = {}) {
  if (!shots.length) throw new Error('Take or import at least four photos.');
  const prepared = [];
  for (let i = 0; i < shots.length; i += 1) {
    prepared.push(await prepareMask(shots[i].dataUrl || shots[i].image, { tolerance }));
    const span = Math.max(progressEnd - progressStart, 0.01);
    onProgress({
      phase: 'mask',
      value: progressStart + ((i + 1) / shots.length) * span,
      message: `Segmenting photo ${i + 1} of ${shots.length}`,
    });
  }
  return prepared;
}

function maskAt(prep, u, v) {
  if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
  const x = Math.min(prep.width - 1, Math.max(0, Math.round(u * (prep.width - 1))));
  const y = Math.min(prep.height - 1, Math.max(0, Math.round(v * (prep.height - 1))));
  return prep.mask[y * prep.width + x];
}

function sampleColor(prep, u, v) {
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  const x = Math.min(prep.width - 1, Math.max(0, Math.round(u * (prep.width - 1))));
  const y = Math.min(prep.height - 1, Math.max(0, Math.round(v * (prep.height - 1))));
  if (!prep.mask[y * prep.width + x]) return null;
  const idx = (y * prep.width + x) * 4;
  return [prep.pixels[idx] / 255, prep.pixels[idx + 1] / 255, prep.pixels[idx + 2] / 255];
}

/**
 * A legitimate thin subject (a standing person, a chair frame) can occupy well
 * under 1% of the voxel volume. Only a genuinely empty or one-voxel sliver
 * intersection is unusable; the old `N * N * 0.6` guard rejected real body
 * scans that sat just below the arbitrary threshold.
 */
export function hasUsableIntersection(voxels, resolution) {
  return Number(voxels) >= Math.max(24, Number(resolution) || 0);
}

export async function carveVisualHull(shots, options = {}) {
  const resolution = THREE.MathUtils.clamp(options.resolution ?? 46, 18, 80);
  const tolerance = options.tolerance ?? 0.3;
  const angles = shots.map((shot, i) => shot.angle ?? (i / shots.length) * Math.PI * 2);
  const onProgress = options.onProgress || (() => {});
  if (!shots.length) throw new Error('Take or import at least four photos.');

  onProgress({ phase: 'mask', value: 0.02, message: 'Reading silhouettes…' });
  const prepared = options.prepared || (await prepareScanViews(shots, { tolerance, onProgress }));

  const half = 1.12;
  const N = resolution;
  const occupancy = new Uint8Array(N * N * N);
  const cos = angles.map((a) => Math.cos(a));
  const sin = angles.map((a) => Math.sin(a));
  const us = new Float32Array(shots.length);
  const vs = new Float32Array(shots.length);
  let voxels = 0;

  for (let k = 0; k < N; k += 1) {
    const y = -half + ((k + 0.5) / N) * half * 2;
    if (k % 3 === 0) {
      onProgress({
        phase: 'carve',
        value: 0.3 + (k / N) * 0.4,
        message: `Carving volume · layer ${k + 1}/${N}`,
      });
      await yieldFrame();
    }
    for (let j = 0; j < N; j += 1) {
      const z = -half + ((j + 0.5) / N) * half * 2;
      for (let i = 0; i < N; i += 1) {
        const x = -half + ((i + 0.5) / N) * half * 2;
        let inside = true;
        for (let s = 0; s < prepared.length; s += 1) {
          const right = x * cos[s] - z * sin[s];
          const u = 0.5 + right / (half * 2);
          const v = 0.5 - y / (half * 2);
          if (!maskAt(prepared[s], u, v)) {
            inside = false;
            break;
          }
        }
        if (inside) {
          // Keep the volume in (z, y, x) order: surfaceNets reads the field
          // with z as the outer axis and y as the middle axis. Previously
          // these axes were transposed, which laid every scan on its side.
          occupancy[(j * N + k) * N + i] = 1;
          voxels += 1;
        }
      }
    }
  }

  if (!hasUsableIntersection(voxels, N)) {
    throw new Error(
      'The silhouettes did not intersect. Check that the subject stays centred and the background is plain, then lower the background threshold.',
    );
  }

  onProgress({ phase: 'mesh', value: 0.74, message: 'Extracting surface…' });
  await yieldFrame();
  const geometry = surfaceNets(occupancy, N, half, prepared, angles, cos, sin);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const rawSize = new THREE.Vector3();
  geometry.boundingBox.getSize(rawSize);
  if (options.normalize !== false) {
    const scale = 2.05 / Math.max(rawSize.x, rawSize.y, rawSize.z, 1e-6);
    geometry.scale(scale, scale, scale);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    geometry.translate(
      -(box.min.x + box.max.x) / 2,
      -box.min.y,
      -(box.min.z + box.max.z) / 2,
    );
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  onProgress({ phase: 'done', value: 1, message: 'Scan complete' });
  return {
    geometry,
    angles,
    half,
    stats: {
      voxels,
      vertices: geometry.attributes.position.count,
      triangles: geometry.index ? geometry.index.count / 3 : 0,
      views: prepared.length,
      resolution: N,
    },
    previews: prepared.map((p) => p.dataUrl),
    prepared,
  };
}

/**
 * Naive surface nets. Quads are oriented by the field gradient so lighting
 * stays consistent without a normal-flip pass.
 */
function surfaceNets(occupancy, N, half, prepared, angles, cos, sin) {
  const dim = N + 1;
  const field = new Uint8Array(dim * dim * dim);
  const at = (x, y, z) => {
    const cx = Math.min(N - 1, Math.max(0, x));
    const cy = Math.min(N - 1, Math.max(0, y));
    const cz = Math.min(N - 1, Math.max(0, z));
    return occupancy[(cz * N + cy) * N + cx];
  };
  for (let k = 0; k < dim; k += 1) {
    for (let j = 0; j < dim; j += 1) {
      for (let i = 0; i < dim; i += 1) {
        field[(k * dim + j) * dim + i] = at(i, j, k);
      }
    }
  }
  const fAt = (x, y, z) => field[(z * dim + y) * dim + x];
  const gridPos = (x, y, z) => [
    -half + (x / N) * half * 2,
    -half + (y / N) * half * 2,
    -half + (z / N) * half * 2,
  ];

  const positions = [];
  const cellVertex = new Int32Array(N * N * N).fill(-1);
  const corners = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
  ];
  const edgePairs = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  let vcount = 0;
  for (let k = 0; k < N; k += 1) {
    for (let j = 0; j < N; j += 1) {
      for (let i = 0; i < N; i += 1) {
        let insideCount = 0;
        for (const [dx, dy, dz] of corners) insideCount += fAt(i + dx, j + dy, k + dz);
        if (insideCount === 0 || insideCount === 8) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let count = 0;
        edgePairs.forEach(([a, b]) => {
          const ca = corners[a];
          const cb = corners[b];
          const fa = fAt(i + ca[0], j + ca[1], k + ca[2]);
          const fb = fAt(i + cb[0], j + cb[1], k + cb[2]);
          if (fa === fb) return;
          const pa = gridPos(i + ca[0], j + ca[1], k + ca[2]);
          const pb = gridPos(i + cb[0], j + cb[1], k + cb[2]);
          sx += (pa[0] + pb[0]) / 2;
          sy += (pa[1] + pb[1]) / 2;
          sz += (pa[2] + pb[2]) / 2;
          count += 1;
        });
        if (!count) continue;
        positions.push(sx / count, sy / count, sz / count);
        cellVertex[(k * N + j) * N + i] = vcount;
        vcount += 1;
      }
    }
  }

  const indices = [];
  const addQuad = (cells, axis) => {
    const idx = cells.map(([ci, cj, ck]) => {
      if (ci < 0 || cj < 0 || ck < 0 || ci >= N || cj >= N || ck >= N) return -1;
      return cellVertex[(ck * N + cj) * N + ci];
    });
    if (idx.some((v) => v < 0)) return;
    let [a, b, c, d] = idx;
    const av = positions.slice(a * 3, a * 3 + 3);
    const bv = positions.slice(b * 3, b * 3 + 3);
    const cv = positions.slice(c * 3, c * 3 + 3);
    const ab = [bv[0] - av[0], bv[1] - av[1], bv[2] - av[2]];
    const ac = [cv[0] - av[0], cv[1] - av[1], cv[2] - av[2]];
    const nx = ab[1] * ac[2] - ab[2] * ac[1];
    const ny = ab[2] * ac[0] - ab[0] * ac[2];
    const nz = ab[0] * ac[1] - ab[1] * ac[0];
    const dot = nx * axis[0] + ny * axis[1] + nz * axis[2];
    if (dot < 0) [b, d] = [d, b];
    indices.push(a, b, c, a, c, d);
  };

  for (let k = 1; k < N; k += 1) {
    for (let j = 1; j < N; j += 1) {
      for (let i = 0; i < N; i += 1) {
        const a = fAt(i, j, k);
        const b = fAt(i + 1, j, k);
        if (a === b) continue;
        const axis = a === 1 ? [1, 0, 0] : [-1, 0, 0];
        addQuad(
          [
            [i, j - 1, k - 1],
            [i, j, k - 1],
            [i, j, k],
            [i, j - 1, k],
          ],
          axis,
        );
      }
    }
  }
  for (let k = 1; k < N; k += 1) {
    for (let j = 0; j < N; j += 1) {
      for (let i = 1; i < N; i += 1) {
        const a = fAt(i, j, k);
        const b = fAt(i, j + 1, k);
        if (a === b) continue;
        const axis = a === 1 ? [0, 1, 0] : [0, -1, 0];
        addQuad(
          [
            [i - 1, j, k - 1],
            [i, j, k - 1],
            [i, j, k],
            [i - 1, j, k],
          ],
          axis,
        );
      }
    }
  }
  for (let k = 0; k < N; k += 1) {
    for (let j = 1; j < N; j += 1) {
      for (let i = 1; i < N; i += 1) {
        const a = fAt(i, j, k);
        const b = fAt(i, j, k + 1);
        if (a === b) continue;
        const axis = a === 1 ? [0, 0, 1] : [0, 0, -1];
        addQuad(
          [
            [i - 1, j - 1, k],
            [i, j - 1, k],
            [i, j, k],
            [i - 1, j, k],
          ],
          axis,
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);

  const colors = new Float32Array(vcount * 3);
  const p = new THREE.Vector3();
  for (let v = 0; v < vcount; v += 1) {
    p.set(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let s = 0; s < prepared.length; s += 1) {
      const right = p.x * cos[s] - p.z * sin[s];
      const u = 0.5 + right / (half * 2);
      const vv = 0.5 - p.y / (half * 2);
      const col = sampleColor(prepared[s], u, vv);
      if (col) {
        r += col[0];
        g += col[1];
        b += col[2];
        n += 1;
      }
    }
    if (n) {
      colors[v * 3] = r / n;
      colors[v * 3 + 1] = g / n;
      colors[v * 3 + 2] = b / n;
    } else {
      colors[v * 3] = 0.62;
      colors[v * 3 + 1] = 0.64;
      colors[v * 3 + 2] = 0.68;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function addScanToScene(result, { name = 'Object Scan', color, material } = {}) {
  if (!result?.geometry) return null;
  let mesh = result.mesh;
  if (!mesh) {
    const mat = material || materialForScan(result.texture, { color: color || '#ffffff' });
    mesh = new THREE.Mesh(result.geometry, mat);
  }
  mesh.name = name;
  mesh.userData.id = mesh.userData.id || newId('scan');
  mesh.userData.geo = { kind: 'raw' };
  mesh.userData.scan = {
    ...(result.scan || result.metadata || {}),
    stats: result.stats || result.metadata?.stats || null,
    createdAt: result.scan?.createdAt || Date.now(),
  };
  if (result.kind === 'environment') mesh.userData.type = 'Environment Scan';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.copy(view.controls.target);
  mesh.position.y = 0;
  view.world.add(mesh);
  registerObject(mesh);
  setSelection([mesh]);
  frameObject(mesh);
  commit(`Add ${result.kind === 'environment' ? 'environment' : '3D'} scan`);
  return mesh;
}
