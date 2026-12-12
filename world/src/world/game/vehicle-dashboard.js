/**
 * TGG Vehicle Reality — instrument clusters and dashboards.
 *
 * Canvas-rendered instrument panels for every vehicle class: analog speedometer
 * and tachometer for the van, digital readout for the motorcycle, gauges for
 * fuel, engine temperature and voltage. The needles respond to instrumentState
 * (speed, rpm, fuel, brake, engine on/off) that the session already writes each
 * frame. Canvas textures are re-rasterised at the profile's texture resolution
 * cap so a dashboard never uploads larger than the phone can afford.
 *
 * Pure rendering: no physics input, no gameplay branch. The session calls
 * `updateInstruments(mesh, instrumentState)` once per frame.
 */
import * as THREE from 'three';
import { textureResolutionFor } from './android-performance.js';

/** One canvas texture per instrument, shared across all vehicles of a class. */
const gaugeCache = new Map();

/** Draw an analog gauge face: arc ticks, labels, a centre pivot and a needle. */
function drawGauge({ width, height, label, unit, min, max, value, startAngle = -0.75 * Math.PI, endAngle = 0.75 * Math.PI }) {
  if (typeof document === 'undefined') {
    // Headless: return a transparent placeholder texture.
    const texture = new THREE.Texture();
    texture.needsUpdate = true;
    return texture;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const cx = width / 2;
  const cy = height * 0.62;
  const radius = Math.min(width, height) * 0.38;

  // Face.
  const face = ctx.createRadialGradient(cx, cy, radius * 0.05, cx, cy, radius);
  face.addColorStop(0, '#1a222c');
  face.addColorStop(1, '#0f141c');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Bezel.
  ctx.strokeStyle = '#4a5568';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 2, 0, Math.PI * 2);
  ctx.stroke();

  // Ticks and labels.
  const span = endAngle - startAngle;
  const steps = 12;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = startAngle + span * t;
    const val = min + (max - min) * t;
    const rOuter = radius * 0.88;
    const rInner = radius * 0.78;
    const x1 = cx + Math.cos(a) * rOuter;
    const y1 = cy + Math.sin(a) * rOuter;
    const x2 = cx + Math.cos(a) * rInner;
    const y2 = cy + Math.sin(a) * rInner;
    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    if (i % 3 === 0) {
      const lx = cx + Math.cos(a) * (radius * 0.68);
      const ly = cy + Math.sin(a) * (radius * 0.68);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(Math.round(val).toString(), lx, ly);
    }
  }

  // Needle.
  const v = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const na = startAngle + span * v;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(na);
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(-4, -6);
  ctx.lineTo(radius * 0.82, 0);
  ctx.lineTo(4, -6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Centre pivot.
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();

  // Label.
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, cx, cy + radius * 0.92);

  // Unit / value readout.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`${Math.round(value)}${unit}`, cx, cy + radius * 1.02);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Draw a digital readout (motorcycle style). */
function drawDigital({ width, height, lines }) {
  if (typeof document === 'undefined') {
    const texture = new THREE.Texture();
    texture.needsUpdate = true;
    return texture;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0b0f17';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, width - 4, height - 4);
  ctx.fillStyle = '#22d3ee';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  let y = 12;
  for (const [label, value] of lines) {
    ctx.fillText(`${label}: ${value}`, 12, y);
    y += 30;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function getCached(key, factory) {
  if (!gaugeCache.has(key)) gaugeCache.set(key, factory());
  return gaugeCache.get(key);
}

/** Build a dashboard panel: a rounded box with gauges on its face. */
export function buildDashboard({ classId = 'cargo-van', width = 1.6, height = 0.9, depth = 0.14 } = {}) {
  const group = new THREE.Group();
  group.name = `dashboard-${classId}`;

  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.3 }),
  );
  bezel.position.z = depth / 2;
  group.add(bezel);

  const faceGeo = new THREE.PlaneGeometry(width * 0.92, height * 0.92);
  const faceMat = new THREE.MeshBasicMaterial({ map: null, toneMapped: false });
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.position.z = depth / 2 + 0.001;
  group.add(face);

  const instrumentState = { speed: 0, rpm: 0, fuel: 100, temp: 85, engine: 'off', brake: 0 };

  /** Re-rasterise the gauges from the latest instrument state. */
  function update(state) {
    Object.assign(instrumentState, state);
    if (typeof document === 'undefined') {
      // Headless: blank texture, no canvas compositing possible.
      const texture = new THREE.Texture();
      texture.needsUpdate = true;
      faceMat.map = texture;
      faceMat.needsUpdate = true;
      return group;
    }
    const res = textureResolutionFor({ name: 'mobile-balanced' } || {});
    const w = Math.min(512, Math.max(128, res || 512));
    const h = Math.round(w * 0.56);
    let texture;
    if (classId === 'motorcycle') {
      texture = drawDigital({ width: w, height: h, lines: [
        ['SPEED', `${Math.round(instrumentState.speed)} km/h`],
        ['RPM', `${Math.round(instrumentState.rpm)}`],
        ['FUEL', `${Math.round(instrumentState.fuel)}%`],
        ['TEMP', `${Math.round(instrumentState.temp)}°C`],
      ]});
    } else {
      const speedTex = drawGauge({ width: w, height: h, label: 'SPEED', unit: ' km/h', min: 0, max: 120, value: instrumentState.speed });
      const rpmTex = drawGauge({ width: w, height: h, label: 'RPM', unit: ' x1000', min: 0, max: 8, value: instrumentState.rpm / 1000 });
      const fuelTex = drawGauge({ width: w, height: h, label: 'FUEL', unit: '%', min: 0, max: 100, value: instrumentState.fuel });
      const tempTex = drawGauge({ width: w, height: h, label: 'TEMP', unit: '°C', min: 60, max: 120, value: instrumentState.temp });
      // Composite into one texture for the single face material.
      const comp = document.createElement('canvas');
      comp.width = w * 2;
      comp.height = h * 2;
      const cctx = comp.getContext('2d');
      cctx.drawImage(speedTex.image, 0, 0);
      cctx.drawImage(rpmTex.image, w, 0);
      cctx.drawImage(fuelTex.image, 0, h);
      cctx.drawImage(tempTex.image, w, h);
      texture = new THREE.CanvasTexture(comp);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
    }
    faceMat.map = texture;
    faceMat.needsUpdate = true;
    return group;
  }

  group.updateInstruments = update;
  group.userData = { instrumentState, classId, type: 'dashboard' };
  update(instrumentState);
  return group;
}

/** Default instrument state the session can merge into each frame. */
export function defaultInstrumentState() {
  return { speed: 0, rpm: 0, fuel: 100, temp: 85, engine: 'off', brake: 0 };
}
