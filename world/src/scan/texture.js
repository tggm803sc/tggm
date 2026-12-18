/**
 * Bakes a cylindrical atlas from the same segmented source views that drove
 * the silhouette carve. Each atlas texel is projected back to the nearest
 * captured view and sampled from the real source pixels.
 *
 * This is a projection bake, not a photogrammetry texture solve. It preserves
 * captured colour on the reconstructed surface and is honest about its limits:
 * hidden surfaces and seams use a surface-colour fallback.
 */
import * as THREE from 'three';

const TAU = Math.PI * 2;

function normAngle(a) {
  let out = a % TAU;
  if (out < 0) out += TAU;
  return out;
}

function angleDistance(a, b) {
  const d = Math.abs(normAngle(a) - normAngle(b));
  return Math.min(d, TAU - d);
}

function samplePixel(prepared, u, v) {
  if (!prepared?.pixels || !prepared.width || !prepared.height) return null;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  const x = Math.min(prepared.width - 1, Math.max(0, Math.round(u * (prepared.width - 1))));
  const y = Math.min(prepared.height - 1, Math.max(0, Math.round(v * (prepared.height - 1))));
  const p = (y * prepared.width + x) * 4;
  const mask = prepared.mask;
  if (mask && !mask[y * prepared.width + x]) return null;
  const rgb = [prepared.pixels[p], prepared.pixels[p + 1], prepared.pixels[p + 2]];
  // Reject bright neutral fringes even when flood fill leaks into an enclosed
  // background pocket between an object's limbs or fins.
  if (rgb.every((channel) => channel > 224) && Math.max(...rgb) - Math.min(...rgb) < 20) return null;
  if (prepared.background) {
    const border = prepared.background;
    const distance = Math.hypot(rgb[0] - border[0], rgb[1] - border[1], rgb[2] - border[2]) / 441.673;
    // Flood-fill can leave enclosed background pockets between fins or legs.
    // Never bake those pixels into the scan texture.
    if (distance < 0.05) return null;
  }
  return [rgb[0], rgb[1], rgb[2], prepared.pixels[p + 3] || 255];
}

export function materialForScan(texture, { color = '#b9c4c9' } = {}) {
  const params = {
    color: new THREE.Color(color),
    roughness: 0.72,
    metalness: 0.02,
    side: THREE.DoubleSide,
  };
  let material;
  if (texture?.canvas) {
    const map = new THREE.CanvasTexture(texture.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.userData.dataUrl = texture.dataUrl;
    map.needsUpdate = true;
    material = new THREE.MeshStandardMaterial({ ...params, color: 0xffffff, map, vertexColors: false });
    material.userData.textures = { map: texture.dataUrl };
  } else {
    material = new THREE.MeshStandardMaterial({ ...params, vertexColors: true });
  }
  material.userData.scanMaterial = true;
  return material;
}

export function addCylindricalUVs(geometry) {
  const pos = geometry.attributes.position;
  if (!pos) return null;
  pos.needsUpdate = true;
  const box = new THREE.Box3().setFromBufferAttribute(pos);
  const minY = box.min.y;
  const height = Math.max(box.max.y - box.min.y, 1e-6);
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    uv[i * 2] = normAngle(Math.atan2(z, x) + Math.PI) / TAU;
    uv[i * 2 + 1] = (y - minY) / height;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.attributes.uv.needsUpdate = true;
  return { minY, maxY: box.max.y, height };
}

export function buildScanTexture(geometry, prepared, sourceAngles, { half = 1.1, width = 512, height = 256 } = {}) {
  if (typeof document === 'undefined' || !geometry?.attributes?.position || !prepared?.length) return null;
  const pos = geometry.attributes.position;
  if (!pos.count) return null;
  const uvInfo = addCylindricalUVs(geometry);
  if (!uvInfo) return null;
  const box = new THREE.Box3().setFromBufferAttribute(pos);
  const minY = box.min.y;
  const ySpan = Math.max(box.max.y - minY, 1e-6);

  const ANG = 96;
  const YB = 48;
  const radii = new Float32Array(ANG * YB);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const a = normAngle(Math.atan2(z, x));
    const ai = Math.min(ANG - 1, Math.floor((a / TAU) * ANG));
    const yi = Math.min(YB - 1, Math.max(0, Math.floor(((y - minY) / ySpan) * YB)));
    const r = Math.hypot(x, z);
    const key = yi * ANG + ai;
    if (r > radii[key]) radii[key] = r;
  }
  // Fill empty cells from angular neighbours so the atlas has no hard holes
  // where the surface-net mesh is sparse.
  for (let y = 0; y < YB; y += 1) {
    for (let a = 0; a < ANG; a += 1) {
      const key = y * ANG + a;
      if (radii[key] > 0) continue;
      for (let d = 1; d < ANG; d += 1) {
        const l = radii[y * ANG + ((a - d + ANG) % ANG)];
        const r = radii[y * ANG + ((a + d) % ANG)];
        if (l > 0 || r > 0) {
          radii[key] = Math.max(l, r);
          break;
        }
      }
    }
  }

  const src = sourceAngles && sourceAngles.length ? sourceAngles : prepared.map((_, i) => (i / prepared.length) * TAU);
  const ordered = src.map((angle, index) => ({ angle: normAngle(angle), index })).sort((a, b) => a.angle - b.angle);

  // A neutral foreground fallback for surfaces that no source view can see.
  let fallback = [120, 120, 120, 255];
  let n = 0;
  const avg = [0, 0, 0];
  for (const prep of prepared) {
    if (!prep?.pixels || !prep.mask) continue;
    const count = Math.min(prep.mask.length, 512);
    for (let i = 0; i < count; i += Math.max(1, Math.floor(prep.mask.length / count))) {
      if (!prep.mask[i]) continue;
      const p = i * 4;
      avg[0] += prep.pixels[p];
      avg[1] += prep.pixels[p + 1];
      avg[2] += prep.pixels[p + 2];
      n += 1;
    }
  }
  if (n) fallback = [Math.round(avg[0] / n), Math.round(avg[1] / n), Math.round(avg[2] / n), 255];

  if (typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(width, height);
  const out = image.data;
  let sampled = 0;

  for (let py = 0; py < height; py += 1) {
    const v = 1 - (py + 0.5) / height;
    const y = minY + v * ySpan;
    const yi = Math.min(YB - 1, Math.max(0, Math.floor(v * YB)));
    for (let px = 0; px < width; px += 1) {
      const u = (px + 0.5) / width;
      const a = normAngle(u * TAU);
      const ai = Math.min(ANG - 1, Math.floor((a / TAU) * ANG));
      let r = radii[yi * ANG + ai];
      if (!r) {
        for (let d = 1; d < ANG && !r; d += 1) {
          r = Math.max(radii[yi * ANG + ((ai - d + ANG) % ANG)], radii[yi * ANG + ((ai + d) % ANG)]);
        }
      }
      if (!r) r = half * 0.35;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;

      let color = null;
      // Try the nearest usable camera, then the next nearest. A source view
      // that did not see this point (mask=0) must not contribute a colour.
      const candidates = [0, 1, -1, 2, -2, 3, -3, 4, -4].map((offset) => {
        const slot = modulo(candidateIndex(ordered, a, offset), ordered.length);
        return ordered[slot];
      });
      for (const candidate of candidates) {
        if (!candidate) continue;
        const prep = prepared[candidate.index];
        const angle = candidate.angle;
        const right = x * Math.cos(angle) - z * Math.sin(angle);
        const su = 0.5 + right / (2 * half);
        const sv = 0.5 - y / (2 * half);
        color = samplePixel(prep, su, sv);
        if (color) break;
      }
      if (!color) color = fallback;
      else sampled += 1;
      const idx = (py * width + px) * 4;
      out[idx] = color[0];
      out[idx + 1] = color[1];
      out[idx + 2] = color[2];
      out[idx + 3] = color[3] ?? 255;
    }
  }
  const filtered = medianFilter(out, width, height);
  ctx.putImageData(new ImageData(filtered, width, height), 0, 0);
  return {
    canvas,
    width,
    height,
    dataUrl: canvas.toDataURL('image/jpeg', 0.86),
    sampledRatio: sampled / (width * height),
    method: 'cylindrical-source-atlas',
    note: 'Projection-baked from captured source pixels; hidden surfaces use surface-colour fallback.',
  };
}

function medianFilter(data, width, height) {
  const src = new Uint8ClampedArray(data);
  const out = new Uint8ClampedArray(data.length);
  const values = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        values.length = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const sx = Math.min(width - 1, Math.max(0, x + dx));
            const sy = Math.min(height - 1, Math.max(0, y + dy));
            values.push(src[(sy * width + sx) * 4 + channel]);
          }
        }
        values.sort((a, b) => a - b);
        out[p + channel] = values[4];
      }
      out[p + 3] = 255;
    }
  }
  return out;
}

function modulo(value, n) {
  return ((value % n) + n) % n;
}

function candidateIndex(ordered, angle, offset) {
  if (!ordered.length) return -1;
  // Binary search for the closest source angle, then walk outward.
  let lo = 0;
  let hi = ordered.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (ordered[mid].angle < angle) lo = mid + 1;
    else hi = mid - 1;
  }
  return lo + offset;
}
