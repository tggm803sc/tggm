/**
 * Studio 808 — interior control room and the session scene.
 */
import * as THREE from 'three';
import { roofVolume } from './weather-exclusion.js';
import { box, material, signBoard } from './meshes.js';
import { defineDoorExit } from './door-exits.js';
import { dressInterior } from './interior-dressing.js';
import { roomMixState } from './concert-staging.js';
import { buildStudio808Signature } from './signature-furniture.js';
import { musicRoomDressing, mountNextgenSceneDressing } from './nextgen-scene-dressing.js';

function acousticPanel(x, y, z, rotationY = 0) {
  const panel = box(1.2, 1.2, 0.14, material('#2a2228', { roughness: 0.95 }), [x, y, z]);
  panel.rotation.y = rotationY;
  return panel;
}

/** The mission and walk-in versions use the same 3D desk. */
export function installStudioRoomMixer(root, {deskY=1.164,deskZ=3.41,screenY=2.5,screenZ=4,facing=Math.PI}={}) {
  // Physical desk strips: visible travel on three controls, not decorative rails.
  const caps = [];
  const rack = material('#252731', { metalness: .32 });
  for (let i = 0; i < 3; i++) {
    const x = -1.18 + 1.18 * i;
    root.add(box(.087,.014,.62,rack,[x,deskY,deskZ]));
    const cap = box(.23,.073,.145,material(['#e8d6b0','#8ce5b8','#81c7e8'][i],{metalness:.32}),[x,deskY+.037,deskZ]);
    cap.name = 'studio-808-' + ['trim-fader','low-eq','high-eq'][i];
    root.add(cap);
    caps.push(cap);
  }
  // Screen with a waveform.
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 512;
  screenCanvas.height = 256;
  const ctx = screenCanvas.getContext('2d');
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  let currentMix = roomMixState(), lastPaint = -Infinity, livePeak = 0;
  function paintMixer(samples = null) {
    if (!ctx) return;
    ctx.fillStyle = '#0b1214';
    ctx.fillRect(0, 0, 512, 256);
    ctx.font = 'bold 23px sans-serif';
    ctx.fillStyle = '#8ae8c7';
    ctx.fillText(samples ? 'STUDIO 808 · SIGNAL' : 'STUDIO 808 · READY',22,35);
    ctx.font = '17px monospace';
    ctx.fillText('TRIM  '+currentMix.gainDb+'   LOW  '+currentMix.lowDb+'   HIGH  '+currentMix.highDb+' dB',22,65);
    ctx.strokeStyle = '#36595b';
    ctx.beginPath();ctx.moveTo(20,148);ctx.lineTo(492,148);ctx.stroke();
    let peak = 0;
    if (samples?.length) {
      ctx.strokeStyle = '#86ebc4';ctx.lineWidth = 2;ctx.beginPath();
      for (let i=0;i<samples.length;i++) {
        const level=(samples[i]-128)/128;
        peak=Math.max(peak,Math.abs(level));
        const x=20+472*i/(samples.length-1), y=148-level*62;
        if (i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      ctx.stroke();
    }
    livePeak = peak;
    ctx.fillStyle='#23333c';ctx.fillRect(20,217,472,13);
    ctx.fillStyle=peak>.9?'#ffc18b':'#6fe2b8';ctx.fillRect(20,217,472*peak,13);
    screenTexture.needsUpdate = true;
  }
  const roomMixer = {
    chain:()=>({...currentMix}),
    snapshot:()=>({ ...currentMix, livePeak, travel:caps.map(cap=>cap.position.z) }),
    adjust(key,step){ this.update({...currentMix,[key]:currentMix[key]+step}); },
    update(chain,samples=null) {
      currentMix=roomMixState(chain);
      ['gainDb','lowDb','highDb'].forEach((key,i)=>{caps[i].position.z=deskZ+currentMix[key]/(i===0?24:18)*.24;});
      const at=performance.now();
      if (!samples || at-lastPaint>=75){lastPaint=samples?at:-Infinity;paintMixer(samples);}
    },
  };
  root.userData.roomMixer = roomMixer;
  paintMixer();
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.6),
    new THREE.MeshBasicMaterial({ map: screenTexture }),
  );
  screen.position.set(0, screenY, screenZ);
  screen.rotation.y = facing;
  screen.name='studio-808-booth-waveform';
  root.add(screen);
  return roomMixer;
}

export function buildStudio({ settings = {} } = {}) {
  const withPracticals = (settings.dynamicLights ?? 4) > 0;
  const root = new THREE.Group();
  root.name = 'scene-studio';
  const colliders = [];

  const width = 16;
  const depth = 13;
  const height = 4.6;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ color: '#2a2320', roughness: 0.85 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.name='studio-808-session-polished-floor';
  floor.receiveShadow = true;
  root.add(floor);

  const wallMat = material('#3a2a2c', { roughness: 0.95 });
  root.add(box(width, height, 0.3, wallMat, [0, height / 2, -depth / 2]));
  root.add(box(width, height, 0.3, wallMat, [0, height / 2, depth / 2]));
  root.add(box(0.3, height, depth, wallMat, [-width / 2, height / 2, 0]));
  root.add(box(0.3, height, depth, wallMat, [width / 2, height / 2, 0]));
  const ceiling = box(width, 0.2, depth, material('#211b1c'), [0, height, 0]);
  root.add(ceiling);
  colliders.push(
    { minX: -width / 2 - 0.4, maxX: -width / 2 + 0.4, minZ: -depth / 2, maxZ: depth / 2, tag: 'wall' },
    { minX: width / 2 - 0.4, maxX: width / 2 + 0.4, minZ: -depth / 2, maxZ: depth / 2, tag: 'wall' },
    { minX: -width / 2, maxX: width / 2, minZ: -depth / 2 - 0.4, maxZ: -depth / 2 + 0.4, tag: 'wall' },
    { minX: -width / 2, maxX: width / 2, minZ: depth / 2 - 0.4, maxZ: depth / 2 + 0.4, tag: 'wall' },
  );

  // Acoustic treatment.
  for (let i = 0; i < 6; i += 1) {
    root.add(acousticPanel(-5.5 + i * 2.2, 2.6, -depth / 2 + 0.22));
    root.add(acousticPanel(-5.5 + i * 2.2, 2.6, depth / 2 - 0.22));
  }

  // Live room window.
  const windowGlass = box(5.4, 1.9, 0.12, new THREE.MeshStandardMaterial({ color: '#3c5361', metalness: 0.6, roughness: 0.1, transparent: true, opacity: 0.5 }), [-4, 2.7, -depth / 2 + 0.3]);
  root.add(windowGlass);
  if (withPracticals) {
    const liveRoom = new THREE.PointLight('#ffcf9a', 160, 14, 2);
    liveRoom.position.set(-4, 2.6, -depth / 2 - 2);
    root.add(liveRoom);
  }

  // Console desk.
  const desk = box(4.4, 0.9, 1.5, material('#1b1c22', { metalness: 0.35 }), [0, 0.55, 3.2]);
  root.add(desk);
  const consoleTop = box(4.2, 0.16, 1.2, material('#262a33', { metalness: 0.5 }), [0, 1.06, 3.2]);
  root.add(consoleTop);
  const ledMat = new THREE.MeshBasicMaterial({ color: '#7cf6c9' });
  for (let i = 0; i < 16; i += 1) {
    const led = box(0.06, 0.05, 0.05, ledMat, [-1.7 + i * 0.22, 1.16, 2.8]);
    root.add(led);
  }
  const roomMixer = installStudioRoomMixer(root);
  // Monitors.
  [-1.6, 1.6].forEach((x) => {
    const monitor = box(0.6, 0.9, 0.6, material('#14161a', { roughness: 0.6 }), [x, 1.75, 1.8]);
    root.add(monitor);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 16), material('#2a2d33'));
    cone.rotation.x = Math.PI / 2;
    cone.position.set(x, 1.7, 2.12);
    root.add(cone);
  });
  if (withPracticals) {
    const screenGlow = new THREE.PointLight('#7cf6c9', 110, 12, 2);
    screenGlow.position.set(0, 2.2, 2.6);
    root.add(screenGlow);
  }

  // Gold records.
  for (let i = 0; i < 6; i += 1) {
    const frame = box(0.8, 1.0, 0.08, material('#1b1a1c'), [-4.5 + i * 1.7, 2.9, 3.0]);
    frame.rotation.y = Math.PI;
    root.add(frame);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 20), material('#e8c76a', { metalness: 0.9, roughness: 0.25 }));
    disc.rotation.x = Math.PI / 2;
    disc.position.set(-4.5 + i * 1.7, 2.9, 2.94);
    root.add(disc);
  }
  const empty = box(0.9, 1.1, 0.06, material('#2a2528'), [11 - 11 + 6.4, 2.9, 3.0]);
  empty.rotation.y = Math.PI;
  root.add(empty);

  // Couch and coffee table.
  root.add(box(3, 0.7, 1.2, material('#3d2b33', { roughness: 0.95 }), [-5, 0.35, 1.5]));
  root.add(box(3, 0.6, 0.3, material('#4a333d', { roughness: 0.95 }), [-5, 0.7, 0.95]));
  const table = box(1.6, 0.1, 0.9, material('#2c2a28'), [-5, 0.5, 3]);
  root.add(table);
  root.add(box(0.12, 0.5, 0.12, material('#2c2a28'), [-5.6, 0.25, 3]));
  root.add(box(0.12, 0.5, 0.12, material('#2c2a28'), [-4.4, 0.25, 3]));

  // Door and signage.
  root.add(box(2.2, 3.2, 0.16, material('#191b20', { metalness: 0.4 }), [0, 1.6, depth / 2 - 0.18]));
  const doorSign = signBoard('STUDIO 808', 'CONTROL ROOM · SESSION LIVE', { width: 4, height: 1.2, color: '#f0a35e', background: '#120e12' });
  doorSign.position.set(0, 3.6, depth / 2 - 0.3);
  doorSign.rotation.y = Math.PI;
  root.add(doorSign);

  // The control room always keeps one practical: without it the interior is
  // unreadable on the mobile profile, which has no other dynamic lights.
  const practical = new THREE.PointLight('#ffd2a0', withPracticals ? 460 : 175, 18, 2);
  practical.position.set(0, 4.0, 0);
  root.add(practical);
  if (withPracticals) {
    const rim = new THREE.PointLight('#7cf6c9', 90, 14, 2);
    rim.position.set(-5, 2.8, 2.5);
    root.add(rim);
  }

  // Console interaction marker.
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.15, 30),
    new THREE.MeshBasicMaterial({ color: '#7cf6c9', transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.position.set(0, 0.04, 1.9);
  root.add(marker);

  const npcs = [
    {
      id: 'maya-osei',
      position: { x: 4.6, z: 1.4 },
      heading: -1.1,
      label: 'Maya Osei',
      name: 'Maya',
      role: 'Producer · Studio 808',
      lines: {
        idle: 'The console is warm. That is the only free thing in this room.',
        near: 'Eight bars. Four tracks. Make me not delete it.',
      },
    },
  ];

  // The room's finish: skirting, a rug under the console, ceiling pendants,
  // pooled practical light, a plant in each corner and framed records.
  dressInterior(root, {
    kind: 'studio',
    palette: { trim: '#f0a35e', accent: '#7cf6c9', light: '#ffd2a0' },
    bounds: { minX: -7.4, maxX: 7.4, minZ: -6, maxZ: 6 },
    ceiling: height,
    profile: settings?.id || settings?.profile || 'pc',
  });

  // Signature equipment: the large-format console, the outboard wall, two tape
  // decks, the producer position and the floor lamp. Decoration only — no
  // colliders, so the console ring the player walks to is unchanged.
  const signature = buildStudio808Signature({ withPracticals });
  root.add(signature.group);
  root.userData.signature = signature;

  const nextgenDressing=mountNextgenSceneDressing(root,musicRoomDressing({
    kind:'studio-808-session',ceiling:height,north:-depth/2+.46,
    span:4.8,trim:'#f0a35e',accent:'#7cf6c9',
  }),[floor]);
  return {
    root,
    roomMixer,
    nextgenDressing,
    nextgenReflectors:nextgenDressing.getReflectors,
    colliders,
    npcs,
    spawn: { x: 0, z: -4.5, heading: 0 },
    // The room had geometry but no walkable surface, so the foot solver had no
    // floor beneath the spawn. Publish the studio floor for the gate and solver.
    grounds: [{ minX: -7.4, maxX: 7.4, minZ: -6, maxZ: 6, top: 0, y: 0, tag: 'studio-floor' }],
    indoor: true,
    ceiling: height,
    weatherExclusions: [roofVolume('studio', 0, 0, width, depth, height + 0.1)],
    console: { x: 0, z: 1.9, radius: 2.4 },
    bounds: { minX: -7.4, maxX: 7.4, minZ: -6, maxZ: 6 },
    // The south wall opens onto Studio Row. The front step is the district, so a
    // player who walks out of a free-roam session ends up outside 808 rather
    // than in the last mission scene they entered from.
    doorExit: defineDoorExit({
      from: 'scene-studio',
      to: 'scene-district',
      axis: 'z',
      z: 5.6,
      minX: -1.0,
      maxX: 1.0,
      spawn: { x: -124, z: -112.8, heading: Math.PI },
      label: 'Studio 808 · Studio Row · back on the street',
    }),
    map: {
      roads: [],
      buildings: [{ x: 0, z: 0, w: width, d: depth, label: 'Studio 808' }],
      zones: [{ x: 0, z: 1.9, r: 2.4, label: 'Console' }],
    },
  };
}
