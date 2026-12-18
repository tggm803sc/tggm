/**
 * The cargo van's cab interior.
 *
 * `makeVan` owns the exterior shell; this module owns everything the driver
 * touches or looks at from the seat. Keeping it separate is what lets the
 * cockpit be rebuilt without editing the vehicle body, and it gives the toe
 * solver a real contact anchor on each pedal instead of guessing from a pedal
 * mesh centre.
 *
 * Everything here is still procedural three.js geometry and canvas textures —
 * no downloaded interior art, no photoreal claim. The wing-mirror glass uses a
 * static environment cube to read as glass; it is not a live render target.
 */
import { cockpitRadioKey, cockpitTach, paintCockpitRadio, paintNeedle } from './cockpit-readout.js';
import { identifyCockpitMirror } from './cockpit-mirrors.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function mat(color, options = {}) {
  // Interior trim must not mirror the whole sky: at a grazing angle a rough
  // dielectric picks up a bright environment reflection and the dash reads as
  // a white slab. Chrome and mirror glass override this with a higher value.
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    metalness: 0.06,
    envMapIntensity: 0,
    ...options,
  });
}

/** Deterministic speckle so two builds of the cab look the same. */
function speckle(ctx, width, height, count, alpha) {
  let seed = 0x2f6e2b1;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let index = 0; index < count; index += 1) {
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * (0.35 + random() * 0.65)})`;
    ctx.fillRect(Math.floor(random() * width), Math.floor(random() * height), 1, 1);
  }
}

function fabricTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2b2520';
  ctx.fillRect(0, 0, 128, 128);
  speckle(ctx, 128, 128, 900, 0.05);
  ctx.strokeStyle = 'rgba(196, 174, 142, 0.18)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  for (let y = 10; y < 128; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function gaugeTexture(kind) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const face = ctx.createRadialGradient(128, 112, 12, 128, 128, 126);
  face.addColorStop(0, '#122229');
  face.addColorStop(0.72, '#0b141a');
  face.addColorStop(1, '#060b0f');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3d5a63';
  ctx.lineWidth = 3;
  ctx.stroke();
  const speed = kind === 'speed';
  const labels = speed ? 7 : 3;
  const steps = 24;
  for (let index = 0; index <= steps; index += 1) {
    const fraction = index / steps;
    const angle = 2.2 - fraction * 4.4;
    const major = index % 4 === 0;
    const inner = major ? 88 : 98;
    const outer = 108;
    ctx.strokeStyle = major ? '#dfe9e6' : '#6f8b90';
    ctx.lineWidth = major ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(128 - Math.sin(angle) * inner, 128 - Math.cos(angle) * inner);
    ctx.lineTo(128 - Math.sin(angle) * outer, 128 - Math.cos(angle) * outer);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e6f1ee';
  ctx.font = '700 22px "Helvetica Neue", Arial, sans-serif';
  for (let index = 0; index < labels; index += 1) {
    const fraction = index / (labels - 1);
    const angle = 2.2 - fraction * 4.4;
    const value = speed ? Math.round(fraction * 120) : null;
    const label = speed ? String(value) : ['E', '1/2', 'F'][index];
    ctx.fillText(label, 128 - Math.sin(angle) * 72, 128 - Math.cos(angle) * 72);
  }
  ctx.fillStyle = '#8aa6a9';
  ctx.font = '600 15px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(speed ? 'km/h' : 'FUEL', 128, 178);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function mirrorEnvironment() {
  const faces = [];
  for (let index = 0; index < 6; index += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 32);
    gradient.addColorStop(0, '#0a1522');
    gradient.addColorStop(0.5, '#1d3c53');
    gradient.addColorStop(0.6, '#f0a35e');
    gradient.addColorStop(0.65, '#0a0f16');
    gradient.addColorStop(1, '#04060a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
    faces.push(canvas);
  }
  const cube = new THREE.CubeTexture(faces);
  cube.colorSpace = THREE.SRGBColorSpace;
  cube.needsUpdate = true;
  return cube;
}

function makeClusterScreen() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.31, 0.21),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  mesh.name = 'van-cluster-screen';
  return { canvas, ctx, texture, mesh };
}

/**
 * The centre-stack display doubles as the reversing camera. It is its own
 * small screen rather than an overlay on the cluster: a driver reversing needs
 * the guide lines where the eye already goes, and the cluster keeps the speed.
 */
function makeReverseScreen() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.16),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  mesh.name = 'van-reverse-screen';
  return { canvas, ctx, texture, mesh };
}

/** Camera feed, or the radio when the van is not reversing. */
export function drawReverseScreen(screen, { direction = 'D', speed = 0, radio } = {}) {
  const { ctx, canvas, texture } = screen;
  const width = canvas.width;
  const height = canvas.height;
  ctx.fillStyle = '#05080a';
  ctx.fillRect(0, 0, width, height);
  if (direction === 'R') {
    // A road wedge in perspective with two amber guide lines and distance
    // ticks: enough to place the rear corners against a kerb at night.
    ctx.fillStyle = '#131a1f';
    ctx.beginPath();
    ctx.moveTo(width * 0.2, height);
    ctx.lineTo(width * 0.8, height);
    ctx.lineTo(width * 0.62, 26);
    ctx.lineTo(width * 0.38, 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e8b46a';
    ctx.lineWidth = 1.5;
    [0.5, 0.68].forEach((inset) => {
      ctx.beginPath();
      ctx.moveTo(width * (0.5 - (0.5 - inset) * 0.35), height);
      ctx.lineTo(width * (0.5 - (0.5 - inset) * 0.14), 26);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(width * (0.5 + (0.5 - inset) * 0.35), height);
      ctx.lineTo(width * (0.5 + (0.5 - inset) * 0.14), 26);
      ctx.stroke();
    });
    ctx.strokeStyle = 'rgba(232, 180, 106, 0.55)';
    ctx.lineWidth = 1;
    [0.68, 0.86].forEach((row) => {
      ctx.beginPath();
      ctx.moveTo(width * (0.5 - 0.3 * (1 - row)), height * row);
      ctx.lineTo(width * (0.5 + 0.3 * (1 - row)), height * row);
      ctx.stroke();
    });
    ctx.fillStyle = '#ffb36b';
    ctx.textAlign = 'left';
    ctx.font = '700 12px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('REV CAM', 8, 16);
    ctx.fillStyle = '#9fb7b3';
    ctx.font = '600 10px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(`${speed} KM/H`, width - 52, 16);
  } else {
    ctx.fillStyle = '#0b1116';
    ctx.fillRect(6, 6, width - 12, height - 12);
    ctx.fillStyle = '#d8cfbd';
    ctx.textAlign = 'left';
    ctx.font = '700 15px "Helvetica Neue", Arial, sans-serif';
    paintCockpitRadio(ctx,radio,{x:16,y:30,width:canvas.width-32});
    ctx.fillStyle='#7ec2c1';ctx.font='600 10px system-ui, sans-serif';
    ctx.fillText(radio?.status||'STANDBY',16,63,canvas.width-32);
  }
  ctx.strokeStyle = '#24343a';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  texture.needsUpdate = true;
}

export function drawClusterScreen(screen, speed, fuel, direction, engine, brake, rpm=0) {
  const { ctx, canvas, texture } = screen;
  ctx.fillStyle = '#071014';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#29454a';
  ctx.lineWidth = 2;
  ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#d9f1ed';
  ctx.font = '700 46px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(String(speed).padStart(3, '0'), 148, 58);
  ctx.fillStyle = '#8fb5b2';
  ctx.font = '600 11px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('KM/H', 148, 74);
  ctx.textAlign = 'center';
  ctx.fillStyle = direction === 'R' ? '#ff9b6a' : direction === 'D' ? '#f0c47a' : '#9fb7b3';
  ctx.font = '700 42px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(direction, 205, 60);
  ctx.fillStyle = '#8fb5b2';
  ctx.font = '600 10px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('DRIVE', 205, 76);
  ctx.strokeStyle='#53686a';ctx.lineWidth=1.5;ctx.beginPath();
  ctx.arc(32,40,18,Math.PI*.84,Math.PI*2.16);ctx.stroke();
  paintNeedle(ctx,32,40,15,Math.PI*(.84+1.32*rpm/8000),{powered:engine==='running',acc:'#b6f7ff'});
  ctx.fillText('RPM',32,68);
  ctx.fillStyle = '#13272b';
  ctx.fillRect(12, 89, 142, 7);
  ctx.fillStyle = fuel <= 15 ? '#ff7b6d' : '#6fd2b0';
  ctx.fillRect(12, 89, 142 * Math.max(0, Math.min(100, fuel)) / 100, 7);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb7b3';
  ctx.font = '600 10px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(`FUEL ${Math.round(fuel)}%`, 12, 84);
  ctx.textAlign = 'right';
  ctx.fillStyle = engine === 'running' ? '#6fd2b0' : '#ffb36b';
  ctx.fillText(engine === 'running' ? 'ENGINE RUN' : engine === 'stalled' ? 'ENGINE STALL' : 'ENGINE OFF', 244, 84);
  if (brake) {
    ctx.fillStyle = '#ff7b6d';
    ctx.fillText('BRAKE', 244, 104);
  }
  texture.needsUpdate = true;
}

/** Write simulation state into the cockpit instruments. */
export function updateVanInstruments(van, { speed = 0, fuel = 0, brake = 0, direction = 'N', engine = 'off', radio, rpm } = {}) {
  const instruments = van?.userData?.instruments;
  if (!instruments) return false;
  const kmh = Math.min(120, Math.max(0, Math.round(Math.abs(Number(speed) || 0) * 3.6)));
  const fuelAmount = Math.min(100, Math.max(0, Number(fuel) || 0));
  const drive = direction === 'D' || direction === 'R' ? direction : 'N';
  const engineState = engine === 'running' ? 'running' : engine === 'stalled' ? 'stalled' : 'off';
  const brakeOn = Number(brake) > 0.05;
  const reversing = drive === 'R';
  instruments.speedNeedle.material.color.set(engineState==='running'?'#ffd089':'#947b64');
  instruments.speedNeedle.rotation.z = 2.2 - (kmh / 120) * 4.4;
  instruments.fuelNeedle.rotation.z = 2.2 - (fuelAmount / 100) * 4.4;
  instruments.brakeLampMaterial.color.set(brakeOn ? '#ff5a4f' : '#3a1312');
  instruments.engineLampMaterial.color.set(
    engineState === 'running' ? '#5fe0a0' : engineState === 'stalled' ? '#ffb36b' : '#3a2a18',
  );
  // The gauge haloes are backlit trim, not a lamp: they lift the printed faces
  // out of the dash at night without adding a light to the cab budget.
  if (instruments.backlightMaterial) {
    instruments.backlightMaterial.color.set(engineState === 'running' ? '#ffb36b' : '#3a2a18');
  }
  const tach=cockpitTach(speed,engineState,rpm);
  const key = `${kmh}|${Math.round(fuelAmount)}|${drive}|${engineState}|${brakeOn ? 1 : 0}|${tach}|${cockpitRadioKey(radio)}`;
  if (key !== instruments.key) {
    instruments.key = key;
    drawClusterScreen(instruments.screen, kmh, fuelAmount, drive, engineState, brakeOn,tach);
    if (instruments.reverseScreen) drawReverseScreen(instruments.reverseScreen, { direction: drive, speed: kmh, radio });
  }
  instruments.speedKmh = kmh;
  instruments.rpm=tach;
  instruments.radio=radio;
  instruments.fuel = Math.round(fuelAmount);
  instruments.direction = drive;
  instruments.engine = engineState;
  instruments.brake = brakeOn;
  instruments.reversing = reversing;
  return true;
}

/**
 * Build the cab. Anchors are unchanged from the 2.3 camera work: the wheel at
 * `(-0.55, 1.31, 1.78)`, the eye line at `y 1.64`, and the pedal faces at
 * `z 1.88`, so the authored camera poses, hand grips and foot targets all keep
 * working.
 */
export function buildVanCockpit() {
  const group = new THREE.Group();
  group.name = 'van-cockpit';

  const fabric = fabricTexture();
  const dashMat = mat('#171b21', { roughness: 0.86, metalness: 0.04 });
  // Unlit so the dash top stays dark under the bright sky environment, like
  // the cluster face.
  const dashSoft = new THREE.MeshBasicMaterial({ color: '#1c2026' });
  const piano = mat('#0a0c10', { roughness: 0.2, metalness: 0.34 });
  const chrome = mat('#9aa3ad', { roughness: 0.26, metalness: 0.92, envMapIntensity: 1.1 });
  const rubber = mat('#101114', { roughness: 0.97 });
  const seatFabric = mat('#3a332c', { roughness: 0.95, map: fabric });
  const seatTrim = mat('#4a4036', { roughness: 0.88 });
  const headliner = mat('#8c857a', { roughness: 0.98 });
  const doorMat = mat('#242830', { roughness: 0.9 });
  const mirrorMaterial = new THREE.MeshStandardMaterial({
    color: '#dbeaf5',
    metalness: 1,
    roughness: 0.06,
    envMap: mirrorEnvironment(),
    envMapIntensity: 1.5,
  });

  // Static body panels are merged by material: the cab gained detail without
  // gaining a draw call for every rounded panel.
  const shell = [];
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3(1, 1, 1);
  const addShell = (width, height, depth, radius, material, [x, y, z], [rx, ry, rz] = [0, 0, 0]) => {
    euler.set(rx, ry, rz);
    quaternion.setFromEuler(euler);
    position.set(x, y, z);
    shell.push({
      geometry: new RoundedBoxGeometry(width, height, depth, 3, radius),
      material,
      matrix: new THREE.Matrix4().compose(position, quaternion, scale),
    });
  };
  const mergeShell = (parent) => {
    const byMaterial = new Map();
    shell.forEach((part) => {
      const list = byMaterial.get(part.material) || [];
      list.push(part.geometry.clone().applyMatrix4(part.matrix));
      byMaterial.set(part.material, list);
      part.geometry.dispose();
    });
    byMaterial.forEach((geometries, material) => {
      const merged = mergeGeometries(geometries, false);
      geometries.forEach((geometry) => geometry.dispose());
      parent.add(new THREE.Mesh(merged, material));
    });
    shell.length = 0;
  };

  // ------------------------------------------------------------- dashboard
  const dashboard = new THREE.Group();
  dashboard.name = 'van-dashboard';
  group.add(dashboard);

  addShell(2.0, 0.2, 0.26, 0.05, dashMat, [0, 1.11, 2.02]);
  addShell(1.92, 0.28, 0.22, 0.06, dashMat, [0, 0.9, 2.0]);
  // A brow above the gauges, not a solid block through them: the 2.3-style
  // housing sat at gauge height and hid both faces from the driver's eye.
  addShell(0.66, 0.06, 0.24, 0.03, dashMat, [-0.55, 1.648, 1.9], [0.2, 0, 0]);
  addShell(0.66, 0.025, 0.06, 0.01, dashMat, [-0.55, 1.424, 1.855]);
  addShell(0.58, 0.3, 0.2, 0.04, dashMat, [0.04, 1.13, 1.945]);
  addShell(0.46, 0.2, 0.025, 0.015, dashSoft, [0.62, 1.03, 1.885]);
  addShell(0.42, 0.1, 0.2, 0.02, dashSoft, [0.62, 1.16, 1.94]);
  addShell(0.12, 0.05, 0.03, 0.01, chrome, [0.62, 0.99, 1.872]);
  addShell(1.88, 0.014, 0.022, 0.005, chrome, [0, 1.185, 1.885]);

  // Gauge binnacle. The faces are printed canvases now, not bare circles.
  // The amber halo is unlit trim around each face; it is what makes the printed
  // scale readable at night without adding a PointLight to the cab.
  const backlightMaterial = new THREE.MeshBasicMaterial({ color: '#3a2a18', toneMapped: false });
  const buildGauge = (x, kind, needleColor, name) => {
    const gauge = new THREE.Group();
    gauge.name = `van-gauge-${name}`;
    gauge.position.set(x, 1.53, 1.885);
    gauge.rotation.y = Math.PI;
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.1, 32),
      new THREE.MeshBasicMaterial({ map: gaugeTexture(kind), toneMapped: false }),
    );
    gauge.add(face);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.101, 0.006, 6, 32), chrome);
    ring.position.z = 0.004;
    gauge.add(ring);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.004, 6, 32), backlightMaterial);
    halo.name = `van-gauge-backlight-${name}`;
    halo.position.z = 0.006;
    gauge.add(halo);
    const needle = new THREE.Mesh(
      new THREE.BoxGeometry(0.006, 0.082, 0.003),
      new THREE.MeshBasicMaterial({ color: needleColor, toneMapped: false }),
    );
    needle.name = `van-${name}-needle`;
    needle.position.set(0, 0.04, 0.009);
    // Rest at zero on the printed scale; updateVanInstruments sweeps from here.
    needle.rotation.z = 2.2;
    gauge.add(needle);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.009, 12), chrome);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 0.011;
    gauge.add(hub);
    dashboard.add(gauge);
    return needle;
  };
  const speedNeedle = buildGauge(-0.65, 'speed', '#ffb36b', 'speed');
  const fuelNeedle = buildGauge(-0.45, 'fuel', '#7fe0c2', 'fuel');

  // Cluster screen and bezel.
  const clusterScreen = makeClusterScreen();
  clusterScreen.mesh.position.set(0.04, 1.385, 1.838);
  // PlaneGeometry faces +z; the driver sits at a lower z, so the screen turns
  // to face the seat rather than the windshield.
  clusterScreen.mesh.rotation.y = Math.PI;
  dashboard.add(clusterScreen.mesh);
  const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.02), piano);
  screenBezel.position.set(0.04, 1.385, 1.85);
  dashboard.add(screenBezel);

  // Reversing camera display in the centre stack. It sits proud of the blank
  // radio panel by a few millimetres so the merged dash shell cannot eat it.
  const reverseScreen = makeReverseScreen();
  reverseScreen.mesh.position.set(0.62, 1.03, 1.8615);
  reverseScreen.mesh.rotation.y = Math.PI;
  dashboard.add(reverseScreen.mesh);
  const reverseBezel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.02), piano);
  reverseBezel.name = 'van-reverse-bezel';
  reverseBezel.position.set(0.62, 1.03, 1.874);
  dashboard.add(reverseBezel);
  drawReverseScreen(reverseScreen, { direction: 'N', speed: 0 });

  const brakeLampMaterial = new THREE.MeshBasicMaterial({ color: '#3a1312', toneMapped: false });
  const engineLampMaterial = new THREE.MeshBasicMaterial({ color: '#3a2a18', toneMapped: false });
  const brakeLamp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.018, 0.006), brakeLampMaterial);
  brakeLamp.name = 'van-brake-lamp';
  brakeLamp.position.set(-0.79, 1.4, 1.9);
  const engineLamp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.018, 0.006), engineLampMaterial);
  engineLamp.name = 'van-engine-lamp';
  engineLamp.position.set(-0.31, 1.4, 1.9);
  dashboard.add(brakeLamp, engineLamp);

  // Centre stack: vents, HVAC and a radio panel.
  const stack = new THREE.Group();
  stack.name = 'van-center-stack';
  dashboard.add(stack);
  [-0.32, 0.4].forEach((x, index) => {
    const vent = new THREE.Group();
    vent.name = `van-vent-${index === 0 ? 'left' : 'right'}`;
    vent.position.set(x, 1.4, 1.875);
    const recess = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.085, 0.02), rubber);
    vent.add(recess);
    for (let slat = -1; slat <= 1; slat += 1) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.008, 0.012), chrome);
      bar.position.set(0, slat * 0.021, 0.014);
      vent.add(bar);
    }
    stack.add(vent);
  });
  const hvac = new THREE.Group();
  hvac.name = 'van-hvac-panel';
  hvac.position.set(0.04, 1.13, 1.87);
  hvac.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.02), piano));
  [-0.16, 0.16].forEach((x) => {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.025, 16), chrome);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(x, 0.0, 0.02);
    hvac.add(knob);
  });
  for (let index = 0; index < 3; index += 1) {
    const button = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.022, 0.012), chrome);
    button.position.set(-0.05 + index * 0.06, -0.065, 0.016);
    hvac.add(button);
  }
  const hazard = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.03, 0.015),
    new THREE.MeshBasicMaterial({ color: '#c4553f' }),
  );
  hazard.name = 'van-hazard-button';
  hazard.position.set(0, 0.062, 0.018);
  hvac.add(hazard);
  stack.add(hvac);

  // ---------------------------------------------------------- steering wheel
  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'van-steering-wheel';
  steeringWheel.position.set(-0.55, 1.31, 1.78);
  steeringWheel.rotation.x = -0.25;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.028, 12, 36), rubber);
  steeringWheel.add(rim);
  // Three spokes: 9, 3 and 6 o'clock, matching the grips.
  [-Math.PI / 2, Math.PI / 2, 0].forEach((angle, index) => {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.035), chrome);
    spoke.position.set(Math.sin(angle) * 0.095, -Math.cos(angle) * 0.095, 0);
    spoke.rotation.z = -angle;
    if (index === 2) spoke.scale.set(0.7, 1, 1);
    steeringWheel.add(spoke);
  });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 18), piano);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(hub);
  const badge = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.004, 6, 20), chrome);
  badge.position.z = 0.028;
  steeringWheel.add(badge);
  // Indicator and wiper stalks sit behind the wheel where a driver expects
  // them, not floating on the dash.
  [-1, 1].forEach((side) => {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.12), chrome);
    stalk.position.set(side * 0.1, 0.03, 0.09);
    stalk.rotation.z = side * 0.35;
    steeringWheel.add(stalk);
  });

  // Grips are empties on the rim: the reach solver and the acceptance
  // measurement share one source of truth.
  const gripLeft = new THREE.Object3D();
  gripLeft.name = 'van-wheel-grip-left';
  gripLeft.position.set(-0.135, 0.118, 0);
  steeringWheel.add(gripLeft);
  const gripRight = new THREE.Object3D();
  gripRight.name = 'van-wheel-grip-right';
  gripRight.position.set(0.135, 0.118, 0);
  steeringWheel.add(gripRight);

  // First-person hands: palm, four fingers over the rim and a thumb. These are
  // only visible from the cockpit camera, where the body is hidden.
  const cockpitHands = new THREE.Group();
  cockpitHands.name = 'van-cockpit-hands';
  cockpitHands.visible = false;
  const handSkin = mat('#c98f70', { roughness: 0.78 });
  const sleeveMat = mat('#232833', { roughness: 0.9 });
  [-1, 1].forEach((side) => {
    // The driver's side of the wheel is local -z, so the hand and forearm sit
    // between the eye and the rim rather than behind it.
    const palm = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.085, 0.06, 3, 0.022), handSkin);
    palm.position.set(side * 0.135, 0.118, -0.052);
    palm.rotation.z = side * 0.12;
    cockpitHands.add(palm);
    for (let finger = 0; finger < 4; finger += 1) {
      const digit = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.035, 4, 6), handSkin);
      digit.rotation.x = Math.PI / 2;
      digit.position.set(side * 0.135 + (finger - 1.5) * 0.017, 0.105, -0.014);
      cockpitHands.add(digit);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.03, 4, 6), handSkin);
    thumb.rotation.z = side * Math.PI * 0.42;
    thumb.position.set(side * 0.09, 0.132, -0.035);
    cockpitHands.add(thumb);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.3, 6, 8), sleeveMat);
    sleeve.position.set(side * 0.19, -0.02, -0.24);
    sleeve.rotation.z = side * 0.55;
    sleeve.rotation.x = -0.4;
    cockpitHands.add(sleeve);
  });
  steeringWheel.add(cockpitHands);

  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.42, 14), dashMat);
  column.rotation.x = Math.PI / 2 - 0.25;
  column.position.set(-0.55, 1.24, 1.98);
  group.add(column);
  const columnShroud = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.12, 0.26, 2, 0.03), dashMat);
  columnShroud.position.set(-0.55, 1.22, 1.98);
  columnShroud.rotation.x = -0.25;
  group.add(columnShroud);
  group.add(steeringWheel);

  // ------------------------------------------------------------------ seats
  const seats = new THREE.Group();
  seats.name = 'van-seats';
  group.add(seats);
  [-0.55, 0.55].forEach((x, index) => {
    const seat = new THREE.Group();
    seat.name = `van-seat-${index === 0 ? 'left' : 'right'}`;
    addShellTo(seat, 0.4, 0.62, 0.46, 0.03, dashMat, [0, 0.72, 1.2]);
    addShellTo(seat, 0.52, 0.14, 0.5, 0.05, seatFabric, [0, 1.03, 1.2]);
    addShellTo(seat, 0.5, 0.62, 0.13, 0.05, seatFabric, [0, 1.35, 0.93], [0.08, 0, 0]);
    addShellTo(seat, 0.09, 0.5, 0.16, 0.03, seatTrim, [-0.235, 1.32, 1.0], [0.08, 0, 0]);
    addShellTo(seat, 0.09, 0.5, 0.16, 0.03, seatTrim, [0.235, 1.32, 1.0], [0.08, 0, 0]);
    addShellTo(seat, 0.28, 0.16, 0.11, 0.035, seatFabric, [0, 1.74, 0.9]);
    [-0.08, 0.08].forEach((offset) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), chrome);
      post.position.set(offset, 1.62, 0.92);
      seat.add(post);
    });
    // Stitching follows the bolsters rather than being painted on.
    [-0.16, 0.16].forEach((offset) => {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.42, 0.006), seatTrim);
      seam.position.set(offset, 1.36, 0.865);
      seat.add(seam);
    });
    seat.position.x = x;
    seats.add(seat);
  });

  // Seatbelts: one strap per seat from the B-pillar to a buckle beside the hip.
  const beltMaterial = mat('#20242b', { roughness: 0.9 });
  [-0.55, 0.55].forEach((x, index) => {
    const belt = new THREE.Group();
    belt.name = `van-seatbelt-${index === 0 ? 'left' : 'right'}`;
    const top = new THREE.Vector3(x - 0.3, 1.98, 1.02);
    const bottom = new THREE.Vector3(x - 0.08, 1.22, 1.06);
    const direction = new THREE.Vector3().subVectors(top, bottom);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, direction.length(), 0.012), beltMaterial);
    strap.position.copy(top).add(bottom).multiplyScalar(0.5);
    strap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    belt.add(strap);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.03), chrome);
    buckle.position.copy(bottom);
    belt.add(buckle);
    group.add(belt);
  });

  // The cab footwell is cut into the lower body for real pedal clearance. These
  // panels seal that opening from the cabin, or the street shows under the dash.
  const footwell = new THREE.Group();
  footwell.name = 'van-footwell';
  group.add(footwell);
  const footwellMat = mat('#20242b', { roughness: 0.95, metalness: 0.02 });
  const firewall = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.82, 0.05), footwellMat);
  firewall.position.set(0, 0.74, 2.14);
  footwell.add(firewall);
  // Covers the whole cut, including under the seat; a short pan left a hole
  // under the driver through which the street was visible.
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.03, 1.4), footwellMat);
  floorPan.position.set(0, 0.37, 1.5);
  footwell.add(floorPan);
  [-1.02, 1.02].forEach((x) => {
    const kick = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.5), footwellMat);
    kick.position.set(x, 0.74, 1.92);
    footwell.add(kick);
  });

  // ----------------------------------------------------------------- pedals
  const pedals = new THREE.Group();
  pedals.name = 'van-pedals';
  group.add(pedals);
  const pedalMaterials = { pad: rubber, rib: chrome };
  const accelerators = makePedal(0.16, 0.2, 0.04, -0.36, 0.56, 1.88, 3, pedalMaterials);
  const brakes = makePedal(0.19, 0.14, 0.05, -0.62, 0.56, 1.88, 4, pedalMaterials);
  accelerators.pad.name = 'van-accelerator-pedal';
  brakes.pad.name = 'van-brake-pedal';
  pedals.add(accelerators.group, brakes.group);
  const armTop = 0.72;
  [
    [-0.36, 1.88],
    [-0.62, 1.88],
  ].forEach(([x, z]) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.2, 0.026), chrome);
    arm.position.set(x, armTop - 0.1, z + 0.045);
    arm.rotation.x = -0.16;
    pedals.add(arm);
  });
  const deadPedal = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.3, 0.04, 3, 0.02), rubber);
  deadPedal.position.set(-0.93, 0.52, 1.86);
  deadPedal.rotation.x = -0.3;
  pedals.add(deadPedal);

  const contactBrake = new THREE.Object3D();
  contactBrake.name = 'van-toe-contact-brake';
  contactBrake.position.set(0, 0.015, -0.026);
  brakes.pad.add(contactBrake);
  const contactAccelerator = new THREE.Object3D();
  contactAccelerator.name = 'van-toe-contact-accelerator';
  contactAccelerator.position.set(0, 0.02, -0.021);
  accelerators.pad.add(contactAccelerator);
  const gearLever = makeGearLever({ rubber, chrome, piano });
  group.add(gearLever);

  // ------------------------------------------------------------------ doors
  const doors = new THREE.Group();
  doors.name = 'van-doors';
  group.add(doors);
  [-1.145, 1.145].forEach((x, index) => {
    const card = new THREE.Group();
    card.name = `van-door-card-${index === 0 ? 'left' : 'right'}`;
    addShellTo(card, 0.07, 0.8, 1.16, 0.02, doorMat, [x, 1.08, 1.48]);
    addShellTo(card, 0.14, 0.07, 0.5, 0.025, dashSoft, [x - Math.sign(x) * 0.06, 1.07, 1.4]);
    addShellTo(card, 0.02, 0.2, 0.3, 0.01, dashMat, [x - Math.sign(x) * 0.075, 0.72, 1.35]);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 0.22), chrome);
    pull.position.set(x - Math.sign(x) * 0.07, 1.33, 1.24);
    card.add(pull);
    const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.015, 0.09), piano);
    switchPlate.position.set(x - Math.sign(x) * 0.13, 1.105, 1.32);
    card.add(switchPlate);
    const speakerRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.01, 6, 24), chrome);
    speakerRing.rotation.y = Math.PI / 2;
    speakerRing.position.set(x - Math.sign(x) * 0.04, 0.8, 1.72);
    card.add(speakerRing);
    const speaker = new THREE.Mesh(new THREE.CircleGeometry(0.078, 24), rubber);
    // Face the cabin: the left door points +x, the right door -x.
    speaker.rotation.y = -Math.sign(x) * Math.PI / 2;
    speaker.position.set(x - Math.sign(x) * 0.045, 0.8, 1.72);
    card.add(speaker);
    doors.add(card);
  });

  // -------------------------------------------------- headliner and mirrors
  const head = new THREE.Group();
  head.name = 'van-headliner';
  group.add(head);
  addShellTo(head, 1.98, 0.035, 1.42, 0.01, headliner, [0, 2.12, 1.6]);
  const dome = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.1), new THREE.MeshBasicMaterial({ color: '#ffe3b0' }));
  dome.name = 'van-dome-light';
  dome.position.set(0.02, 2.095, 1.38);
  head.add(dome);
  [-1, 1].forEach((side) => {
    const visor = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.025, 0.22, 2, 0.01), headliner);
    visor.position.set(side * 0.46, 2.05, 2.0);
    visor.rotation.x = -0.35;
    head.add(visor);
  });
  const rearview = new THREE.Group();
  rearview.name = 'van-rearview-mirror';
  const mirrorArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), dashMat);
  mirrorArm.position.set(0, 2.14, 2.02);
  rearview.add(mirrorArm);
  const mirrorHousing = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.13, 0.05, 2, 0.02), dashMat);
  mirrorHousing.position.set(0, 2.04, 1.99);
  rearview.add(mirrorHousing);
  const mirrorFace = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.1, 0.006), mirrorMaterial);
  mirrorFace.position.set(0, 2.04, 1.962);
  rearview.add(identifyCockpitMirror(mirrorFace,'rear'));
  head.add(rearview);

  // Wing mirrors live outside the glass but belong to the cab presentation.
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.035), chrome);
    arm.position.set(side * 1.13, 1.47, 2.03);
    group.add(arm);
    const housing = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.16, 0.06, 2, 0.02), dashMat);
    housing.position.set(side * 1.2, 1.48, 2.1);
    group.add(housing);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.13, 0.01), mirrorMaterial);
    glass.position.set(side * 1.2, 1.48, 2.066);
    group.add(identifyCockpitMirror(glass,side<0?'left':'right'));
  });

  // ------------------------------------------------------------- floor mats
  [-0.55, 0.55].forEach((x) => {
    const matMesh = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.02, 0.72, 2, 0.02), rubber);
    matMesh.position.set(x, 0.41, 1.62);
    group.add(matMesh);
    const heel = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.012, 0.2, 2, 0.01), dashMat);
    heel.position.set(x, 0.424, 1.52);
    group.add(heel);
  });
  // Driver's side step and A-pillar trims.
  [-1.145, 1.145].forEach((x) => {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.34, 0.56), dashMat);
    step.position.set(x * 1.03, 0.54, 1.58);
    group.add(step);
    const pillar = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.72, 0.09, 2, 0.02), dashMat);
    pillar.position.set(x * 0.9, 1.9, 2.2);
    pillar.rotation.x = -0.15;
    group.add(pillar);
  });

  // Wipers parked at the base of the windscreen. They are geometry, not an
  // effect: from the cockpit eye the blades are the only thing marking where
  // the glass ends when the weather turns.
  const wipers = new THREE.Group();
  wipers.name = 'van-wipers';
  [-0.62, -0.22].forEach((x, index) => {
    const pivot = new THREE.Group();
    pivot.name = `van-wiper-${index === 0 ? 'left' : 'right'}`;
    pivot.position.set(x, 1.305, 2.19);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.014, 0.014), rubber);
    arm.position.x = 0.21;
    pivot.add(arm);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.022, 0.012), rubber);
    blade.position.set(0.4, 0.012, 0.004);
    pivot.add(blade);
    wipers.add(pivot);
  });
  group.add(wipers);

  // Passenger grab handle on the A-pillar, at the height a hand actually
  // reaches when the cab is moving.
  const grab = new THREE.Group();
  grab.name = 'van-grab-handle';
  grab.position.set(0.95, 1.66, 2.12);
  const grabBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 8), dashMat);
  grabBar.rotation.x = Math.PI / 2;
  grab.add(grabBar);
  [-0.1, 0.1].forEach((dz) => {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.02), dashMat);
    mount.position.set(-0.03, 0, dz);
    grab.add(mount);
  });
  group.add(grab);

  const cabinLight = new THREE.PointLight('#ffd6a4', 0.8, 3.0, 2);
  cabinLight.name = 'van-cabin-light';
  cabinLight.position.set(0.1, 1.98, 1.3);
  group.add(cabinLight);

  // Merge the static dash shell into its named group last, then hang the
  // dynamic assemblies on the van so tests and QA can still find each one.
  mergeShell(dashboard);

  // A deep top pad filled the lower frame with a pale shelf in the cockpit
  // camera, so the pad is now a shallow lip at the windshield edge.
  const dashTop = new THREE.Mesh(
    new RoundedBoxGeometry(2.02, 0.08, 0.22, 4, 0.03),
    new THREE.MeshStandardMaterial({ color: '#1b1f25', roughness: 0.95, metalness: 0.02, envMapIntensity: 0 }),
  );
  dashTop.name = 'van-dash-top';
  dashTop.position.set(0, 1.27, 2.1);
  dashboard.add(dashTop);

  const brakeLampGroup = { brakeLamp, engineLamp, brakeLampMaterial, engineLampMaterial };
  return {
    group,
    dashboard,
    controls: {
      steeringWheel,
      accelerator: accelerators.pad,
      brakePedal: brakes.pad,
      gearLever,
    },
    instruments: {
      ...brakeLampGroup,
      speedNeedle,
      fuelNeedle,
      screen: clusterScreen,
      reverseScreen,
      backlightMaterial,
      reversing: false,
      speedKmh: 0,
      fuel: 0,
      direction: 'N',
      engine: 'off',
      brake: false,
      key: '',
    },
    cockpitHands,
    wheelGrips: { left: gripLeft, right: gripRight },
    pedalContacts: { brake: contactBrake, accelerator: contactAccelerator },
  };
}

/** A pedal pad on an arm, with rubber ribs on the face nearest the driver. */
function makePedal(width, height, depth, x, y, z, ribs, materials) {
  const group = new THREE.Group();
  group.name = `van-pedal-${x < -0.5 ? 'brake' : 'accelerator'}`;
  const pad = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), materials.pad);
  pad.position.set(x, y, z);
  pad.rotation.x = -0.18;
  for (let index = 0; index < ribs; index += 1) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.012, 0.012), materials.rib);
    rib.position.set(0, (index - (ribs - 1) / 2) * (height / (ribs + 1)), -depth / 2 - 0.004);
    pad.add(rib);
  }
  group.add(pad);
  return { group, pad };
}

function makeGearLever({ rubber, chrome, piano }) {
  const group = new THREE.Group();
  group.name = 'van-gear-lever';
  group.position.set(0.1, 0.92, 1.48);
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.09, 0.16, 12), rubber);
  boot.position.y = 0.02;
  group.add(boot);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.26, 10), chrome);
  shaft.position.y = 0.1;
  group.add(shaft);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), piano);
  knob.position.y = 0.25;
  group.add(knob);
  return group;
}

/** Local rounded shell helper for a named sub-group (seats, doors, headliner). */
function addShellTo(parent, width, height, depth, radius, material, [x, y, z], [rx, ry, rz] = [0, 0, 0]) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 3, radius), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}
