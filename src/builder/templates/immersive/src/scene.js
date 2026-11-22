import * as THREE from '../vendor/three.module.js';
import {
  createWorld,
  advanceWorld,
  dayFactor,
  resolveCollision,
  qualityFor,
  QUALITY_SETTINGS,
  skyColor,
  weatherFactor,
  interact as interactWorld,
} from './world.js';
import { activeEvent, eventModifiers } from './simulation.js';
import { loadPlacedAsset } from './placed-asset.js';
import { createInterior, createLandscape } from './components.js';

const UP = new THREE.Vector3(0, 1, 0);
const BUILDING_COLORS = [0x25303b, 0x1d2732, 0x2c3442, 0x333c48, 0x202b36];
const CAR_COLORS = [0xf0a35e, 0x7cf6c9, 0x8db9ff, 0xd9e3ef];
const SIGNAL_COLORS = [0x7cf6c9, 0xf0a35e, 0x8db9ff];

function boxMesh(w, h, d, color, roughness = 0.8) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.15 }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createRain(count) {
  const positions = new Float32Array(Math.max(1, count) * 3);
  for (let index = 0; index < count; index += 1) {
    positions[index * 3] = (Math.random() - 0.5) * 90;
    positions[index * 3 + 1] = Math.random() * 28;
    positions[index * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0x9fc9e8, size: 0.09, transparent: true, opacity: 0.65, depthWrite: false }),
  );
  points.frustumCulled = false;
  points.visible = false;
  return points;
}

export function createExperience(canvas, { quality = 'balanced', seed = 1, onState = () => {}, accent = '#7cf6c9' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0b1118, 40, 110);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 220);
  camera.position.set(8, 7, 16);

  const hemi = new THREE.HemisphereLight(0x9fc9e8, 0x18202a, 0.75);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd9b0, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -48;
  sun.shadow.camera.right = 48;
  sun.shadow.camera.top = 48;
  sun.shadow.camera.bottom = -48;
  sun.shadow.camera.far = 140;
  scene.add(sun);
  const fill = new THREE.PointLight(accent, 12, 30);
  fill.position.set(0, 8, 8);
  scene.add(fill);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 150),
    new THREE.MeshStandardMaterial({ color: 0x111820, roughness: 0.96 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const roadMaterial = new THREE.MeshStandardMaterial({ color: 0x191f27, roughness: 0.84 });
  for (const [x, z, w, d] of [[0, 0, 16, 150], [0, 0, 150, 16], [0, -46, 150, 12], [46, 0, 12, 150]]) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMaterial);
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, 0.012, z);
    road.receiveShadow = true;
    scene.add(road);
  }
  const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xd7b66b });
  for (let z = -70; z <= 70; z += 10) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 4), lineMaterial);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.018, z);
    scene.add(line);
  }
  for (let x = -70; x <= 70; x += 10) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.18), lineMaterial);
    line.rotation.x = -Math.PI / 2;
    line.position.set(x, 0.018, 0);
    scene.add(line);
  }

  const buildings = [];
  const windowMaterials = [];
  const buildingPositions = [
    [-30, -28, 15, 10, 24], [-12, -30, 10, 14, 18], [16, -28, 16, 11, 27], [34, -31, 13, 16, 20],
    [-39, 0, 12, 15, 19], [-23, 0, 10, 10, 30], [22, 0, 11, 13, 22], [39, 0, 12, 12, 26],
    [-32, 30, 16, 12, 21], [-14, 32, 12, 9, 16], [17, 31, 14, 12, 25], [36, 34, 12, 13, 18],
    [-54, -18, 14, 15, 17], [54, 18, 14, 15, 28], [-52, 18, 10, 12, 22],
  ];
  buildingPositions.forEach(([x, z, w, d, h], index) => {
    const building = boxMesh(w, h, d, BUILDING_COLORS[index % BUILDING_COLORS.length], 0.74);
    building.position.set(x, h / 2, z);
    scene.add(building);
    buildings.push({ x, z, w, d, h, mesh: building });
    const windowMaterial = new THREE.MeshStandardMaterial({
      color: 0x11151b,
      emissive: new THREE.Color(accent),
      emissiveIntensity: 0.02,
      roughness: 0.3,
      metalness: 0.2,
    });
    windowMaterials.push(windowMaterial);
    const rows = Math.max(2, Math.floor(h / 4));
    for (let row = 0; row < rows; row += 1) {
      for (let col = -1; col <= 1; col += 1) {
        const window = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.45), windowMaterial);
        window.position.set(x + col * 2.2, 3 + row * 3, z + d / 2 + 0.015);
        scene.add(window);
      }
    }
  });

  const lampMaterial = new THREE.MeshStandardMaterial({ color: 0x2b3541, roughness: 0.7 });
  const bulbs = [];
  const lampPositions = [[-13, -13], [13, -13], [-13, 13], [13, 13], [-34, 18], [34, -18]];
  lampPositions.forEach(([x, z], index) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.4, 8), lampMaterial);
    pole.position.set(x, 2.2, z);
    scene.add(pole);
    const bulbMaterial = new THREE.MeshStandardMaterial({ color: 0xffe0a8, emissive: 0xffc36d, emissiveIntensity: 0.2 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), bulbMaterial);
    bulb.position.set(x, 4.5, z);
    scene.add(bulb);
    bulbs.push(bulbMaterial);
    if (index < 4) {
      const light = new THREE.PointLight(0xffc36d, 0, 14);
      light.position.set(x, 4.3, z);
      scene.add(light);
      bulb.userData.light = light;
    }
  });

  // Reusable environment components: a park and a walk-in interior block.
  const landscape = createLandscape({ x: -24, z: 18, width: 22, depth: 18, seed });
  scene.add(landscape.group);
  const interior = createInterior({ x: 26, z: 18, width: 10, depth: 8, height: 3.2, accent });
  scene.add(interior.group);

  const player = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.38, 0.82, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x7cf6c9, roughness: 0.35, metalness: 0.3, emissive: 0x0e2b22 }),
  );
  body.position.y = 0.95;
  body.castShadow = true;
  player.add(body);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.1), new THREE.MeshStandardMaterial({ color: 0x081014, emissive: 0x7cf6c9, emissiveIntensity: 0.8 }));
  visor.position.set(0, 1.34, 0.34);
  player.add(visor);
  player.position.set(0, 0, 8);
  scene.add(player);

  const shadowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.66, 32),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.4, side: THREE.DoubleSide }),
  );
  shadowRing.rotation.x = -Math.PI / 2;
  shadowRing.position.y = 0.03;
  player.add(shadowRing);

  const beaconPositions = [[-8, 8], [12, -10], [-14, -14]];
  const beacons = beaconPositions.map(([x, z], index) => {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.2, 0.08, 10, 48),
      new THREE.MeshStandardMaterial({
        color: SIGNAL_COLORS[index],
        emissive: SIGNAL_COLORS[index],
        emissiveIntensity: 0.8,
        roughness: 0.25,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.2;
    group.add(ring);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8),
      new THREE.MeshBasicMaterial({ color: SIGNAL_COLORS[index] }),
    );
    pillar.position.y = 1.1;
    group.add(pillar);
    group.position.set(x, 0, z);
    scene.add(group);
    return { id: `signal-${String.fromCharCode(97 + index)}`, group, ring, changed: false, x, z, color: SIGNAL_COLORS[index] };
  });

  const vehicles = [];
  const vehicleMaterial = CAR_COLORS.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.5 }));
  for (let index = 0; index < 8; index += 1) {
    const car = boxMesh(1.1, 0.55, 2.2, CAR_COLORS[index % CAR_COLORS.length], 0.3);
    car.position.set(-34 + index * 9, 0.35, index % 2 ? -2.2 : 2.2);
    scene.add(car);
    vehicles.push({ mesh: car, axis: index % 2 ? 'x' : 'z', speed: 4 + (index % 3) * 1.5, offset: index * 11 });
  }

  const people = [];
  for (let index = 0; index < 12; index += 1) {
    const person = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.18, 0.42, 4, 8),
      new THREE.MeshStandardMaterial({ color: index % 3 === 0 ? 0xf0a35e : 0x9aabbb, roughness: 0.8 }),
    );
    torso.position.y = 0.55;
    person.add(torso);
    person.position.set(-21 + index * 3.6, 0, index % 2 ? 15 : -17);
    scene.add(person);
    people.push({ mesh: person, speed: 0.8 + (index % 4) * 0.22, phase: index * 0.8 });
  }

  const rain = createRain(760);
  scene.add(rain);

  let world = createWorld(seed);
  world.quality = quality === 'immersive' ? 'immersive' : quality;
  const input = { forward: 0, right: 0, sprint: false };
  let yaw = Math.PI;
  let pitch = 0.22;
  let distance = 8;
  let firstPerson = false;
  let timeSpeed = quality === 'immersive' ? 2 : 1;
  let qualityId = quality;
  let renderFrames = 0;
  let fps = 0;
  let fpsElapsed = 0;
  let stateTimer = 0;
  let last = performance.now();
  let running = true;
  let placedAsset = null;

  function applyQuality(id) {
    qualityId = QUALITY_SETTINGS[id] ? id : 'balanced';
    const settings = qualityFor(qualityId);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio));
    renderer.shadowMap.enabled = settings.shadows;
    sun.castShadow = settings.shadows;
    rain.geometry.setDrawRange(0, settings.rain);
    scene.fog.near = 30;
    scene.fog.far = settings.drawDistance + 40;
    sun.shadow.mapSize.set(settings.shadows ? 2048 : 512, settings.shadows ? 2048 : 512);
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
    renderer.shadowMap.needsUpdate = true;
    world.quality = qualityId;
  }

  function resize() {
    const width = Math.max(1, canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, canvas.clientHeight || window.innerHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function setInput(next) {
    Object.assign(input, next || {});
  }

  function orbit(dx, dy) {
    yaw -= dx * 0.0045;
    pitch = Math.max(-0.12, Math.min(0.85, pitch + dy * 0.003));
  }

  function zoom(delta) {
    distance = Math.max(3.5, Math.min(16, distance + delta * 0.006));
  }

  function nearestBeacon() {
    let nearest = null;
    let best = 3.4;
    for (const beacon of beacons) {
      const dx = player.position.x - beacon.x;
      const dz = player.position.z - beacon.z;
      const distanceTo = Math.hypot(dx, dz);
      if (distanceTo < best) {
        best = distanceTo;
        nearest = beacon;
      }
    }
    return nearest;
  }

  function interact() {
    const beacon = nearestBeacon();
    if (!beacon) return { ok: false, message: 'Move closer to a signal ring.' };
    const result = interactWorld(world, beacon.id);
    world = result.world;
    if (!beacon.changed) {
      beacon.changed = true;
      beacon.ring.material.color.set(0xf0a35e);
      beacon.ring.material.emissive.set(0xf0a35e);
      beacon.group.scale.setScalar(1.16);
      const burst = new THREE.Mesh(
        new THREE.TorusGeometry(1.8, 0.03, 8, 48),
        new THREE.MeshBasicMaterial({ color: 0xf0a35e, transparent: true, opacity: 0.8 }),
      );
      burst.rotation.x = Math.PI / 2;
      burst.position.y = 1.2;
      beacon.group.add(burst);
    }
    return { ok: true, message: result.message, state: getState() };
  }

  function toggleCamera() {
    firstPerson = !firstPerson;
    return firstPerson ? 'first-person' : 'third-person';
  }

  function getState() {
    return {
      project: '__PROJECT_NAME__',
      time: world.time,
      day: world.day,
      weather: world.weather,
      event: activeEvent(world),
      interacted: world.interacted,
      completed: world.completed,
      objective: world.objective,
      quality: qualityId,
      fps: Math.round(fps),
      camera: firstPerson ? 'first-person' : 'third-person',
      position: { x: Number(player.position.x.toFixed(2)), z: Number(player.position.z.toFixed(2)) },
      beacons: beacons.map((beacon) => ({ id: beacon.id, changed: beacon.changed })),
      near: nearestBeacon()?.id || null,
      timeSpeed,
      sound: world.sound,
      asset: placedAsset?.name || null,
    };
  }

  function update(delta) {
    placedAsset?.mixer?.update(delta);
    world = advanceWorld(world, delta, timeSpeed);
    const mods = eventModifiers(world);
    const day = dayFactor(world.time);
    const weather = weatherFactor(world.weather);
    const sunAngle = ((world.time - 6) / 24) * Math.PI * 2;
    sun.position.set(Math.cos(sunAngle) * 58, Math.max(4, Math.sin(sunAngle) * 54), Math.sin(sunAngle * 0.7) * 42);
    sun.intensity = 0.18 + day * 2.15 * (1 - weather * 0.45);
    hemi.intensity = 0.22 + day * 0.62;
    fill.intensity = 5 + (1 - day) * 16;
    const sky = skyColor(world.time, world.weather);
    scene.background = new THREE.Color(sky[0], sky[1], sky[2]);
    scene.fog.color.setRGB(sky[0] * 0.9, sky[1] * 0.92, sky[2] * 0.95);
    const glow = mods.glow;
    windowMaterials.forEach((material) => { material.emissiveIntensity = 0.02 + glow * 0.9; });
    bulbs.forEach((material) => { material.emissiveIntensity = 0.18 + glow * 1.4; });
    scene.traverse((object) => {
      if (object.isPointLight && object !== fill) object.intensity = glow * 14;
    });

    const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3().crossVectors(UP, forward).normalize();
    const speed = (input.sprint ? 10.5 : 6.2) * delta;
    const move = new THREE.Vector3()
      .addScaledVector(forward, input.forward * speed)
      .addScaledVector(right, -input.right * speed);
    if (move.lengthSq() > 0) {
      const next = resolveCollision(
        { x: player.position.x + move.x, z: player.position.z + move.z },
        0.52,
        buildings,
      );
      player.position.x = Math.max(-66, Math.min(66, next.x));
      player.position.z = Math.max(-66, Math.min(66, next.z));
      body.rotation.y = Math.atan2(move.x, move.z);
      body.position.y = 0.95 + Math.sin(performance.now() * 0.012) * 0.02 * Math.min(1, move.length());
    }
    shadowRing.material.opacity = 0.25 + Math.sin(performance.now() * 0.003) * 0.1;

    vehicles.forEach((car, index) => {
      const span = 78;
      const travel = (performance.now() * 0.001 * car.speed * mods.traffic + car.offset) % span;
      if (car.axis === 'x') {
        car.mesh.position.x = -39 + travel;
        car.mesh.position.z = index % 2 ? -1.9 : 1.9;
        car.mesh.rotation.y = Math.PI / 2;
      } else {
        car.mesh.position.z = -39 + travel;
        car.mesh.position.x = index % 2 ? -1.9 : 1.9;
        car.mesh.rotation.y = 0;
      }
    });
    people.forEach((person, index) => {
      const travel = (performance.now() * 0.001 * person.speed * mods.crowd + person.phase) % 36;
      person.mesh.position.z = -18 + travel;
      person.mesh.position.x = index % 2 ? 9.5 : -9.5;
      person.mesh.position.y = Math.abs(Math.sin(performance.now() * 0.008 + index)) * 0.08;
    });

    beacons.forEach((beacon, index) => {
      beacon.ring.rotation.z += delta * (0.4 + index * 0.1);
      const scale = 1 + Math.sin(performance.now() * 0.002 + index) * 0.04;
      beacon.group.scale.setScalar(beacon.changed ? scale * 1.12 : scale);
    });

    const rainOpacity = world.weather === 'rain' ? 0.55 : world.weather === 'storm' ? 0.8 : 0;
    rain.visible = rainOpacity > 0;
    rain.material.opacity = rainOpacity;
    if (rain.visible) {
      const positions = rain.geometry.attributes.position;
      for (let index = 0; index < positions.count; index += 1) {
        let y = positions.getY(index) - delta * (world.weather === 'storm' ? 38 : 24);
        if (y < 0) y = 26 + Math.random() * 6;
        positions.setY(index, y);
      }
      positions.needsUpdate = true;
    }

    if (firstPerson) {
      camera.position.set(player.position.x, 1.65, player.position.z);
      camera.lookAt(
        player.position.x + Math.sin(yaw) * 10,
        1.65 - Math.tan(pitch) * 10,
        player.position.z + Math.cos(yaw) * 10,
      );
    } else {
      const target = new THREE.Vector3(player.position.x, 1.1, player.position.z);
      const cameraOffset = new THREE.Vector3(
        Math.sin(yaw) * -distance,
        distance * (0.8 + pitch),
        Math.cos(yaw) * -distance,
      );
      camera.position.copy(target).add(cameraOffset);
      camera.lookAt(target);
    }

    stateTimer += delta;
    if (stateTimer >= 0.25) {
      stateTimer = 0;
      onState(getState());
    }
  }

  function loop(now) {
    if (!running) return;
    try {
      // Catch up simulation time in bounded fixed steps. Slow or throttled
      // frames must not slow the clock, weather or movement to a crawl.
      const elapsed = Math.min(1, Math.max(0.001, (now - last) / 1000));
      last = now;
      let remaining = elapsed;
      while (remaining > 0) {
        const step = Math.min(0.05, remaining);
        update(step);
        remaining -= step;
      }
      renderer.render(scene, camera);
      renderFrames += 1;
      fpsElapsed += elapsed;
      if (fpsElapsed >= 1) {
        fps = renderFrames / fpsElapsed;
        renderFrames = 0;
        fpsElapsed = 0;
        window.parent?.postMessage({ type: 'builder:perf', fps, quality: qualityId, time: world.time, weather: world.weather }, '*');
      }
    } catch (error) {
      // A single bad frame must not permanently stop the 4D simulation.
      console.error('TGG scene frame error', error);
    } finally {
      requestAnimationFrame(loop);
    }
  }

  applyQuality(quality);
  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(loop);
  loadPlacedAsset(scene)
    .then((asset) => {
      if (!asset) return;
      placedAsset = asset;
      window.parent?.postMessage({ type: 'builder:asset-loaded', name: asset.name, clips: asset.clips.length }, '*');
    })
    .catch((error) => console.warn('Placed asset could not be loaded:', error));

  const api = {
    getState,
    setInput,
    orbit,
    zoom,
    interact,
    toggleCamera,
    // Deterministic hooks for automated acceptance and debugging. They drive
    // the same update/render path as the real-time loop.
    step: (deltaSeconds = 0.016, render = false) => {
      update(Math.max(0.001, Math.min(0.1, Number(deltaSeconds) || 0.016)));
      if (render) renderer.render(scene, camera);
      return getState();
    },
    moveTo: (x, z) => {
      player.position.x = Math.max(-66, Math.min(66, Number(x) || 0));
      player.position.z = Math.max(-66, Math.min(66, Number(z) || 0));
      return getState();
    },
    setQuality: (id) => { applyQuality(id); return qualityId; },
    setTimeSpeed: (speed) => { timeSpeed = Math.max(0.1, Math.min(16, Number(speed) || 1)); return timeSpeed; },
    destroy: () => { running = false; window.removeEventListener('resize', resize); renderer.dispose(); },
  };
  window.__TGG_SCENE__ = api;
  window.parent?.postMessage({ type: 'builder:ready', state: getState(), webgl: true }, '*');
  return api;
}
