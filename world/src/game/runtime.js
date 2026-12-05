/**
 * Playable third-person mode. Turn the scene into a game instantly: pickups,
 * jump physics, a follow camera, touch support and live score.
 */
import * as THREE from 'three';
import { app, commit, emit, newId, registerObject, setSelection } from '../core/state.js';
import { view, getCameraState, setCameraState } from '../core/scene.js';
import { anyCharacter } from '../character/humanoid.js';
import { createProp } from '../create/primitives.js';
import { player as timelinePlayer } from '../anim/timeline.js';
import { createPlaceholderAvatar, PLAYER_CAPSULE } from './avatar.js';
import { occludeCamera } from './camera-occlusion.js';
import { pickupRadius } from './pickup-config.js';
import { normaliseSpawn } from './spawn-config.js';
import { pickupDistance } from './pickup-distance.js';
import { normaliseGameSettings } from './game-settings.js';
import { createCheckpoint } from './checkpoint.js';
import { joystickVector } from './joystick.js';
import { readGamepad } from './gamepad.js';
import { bestScore, recordBestScore } from './score-record.js';
import { createGameAudio } from './game-audio.js';
import { collectAuthoredPickups } from './collectible-run.js';
import { pickupPrompt } from './interaction-prompt.js';
import { collectibleScore, tagCollectibleType } from './collectible-types.js';
import { collectMovingPlatforms, tagMovingPlatform, updateMovingPlatforms } from './moving-platforms.js';

export const game = {
  active: false,
  score: 0,
  best: 0,
  prompt: '',
  collected: 0,
  total: 0,
  time: 0,
  won: false,
  speed: 0,
  paused: false,
  checkpoint: false,
};

let avatar = null;
let avatarWasCharacter = false;
let avatarSavedTransform = null;
let fallbackAvatar = null;
let marker = null;
let collectibles = [];
let movingPlatforms = [];
let keys = new Set();
let cameraYaw = 0;
let cameraPitch = 0.22;
let cameraDist = 4.2;
let velocityY = 0;
let grounded = true;
let basePose = null;
let lastEmit = 0;
let dragging = false;
let lastPointer = { x: 0, y: 0 };
let savedCamera = null;
let obstacles = [];
let floorCeiling = 100;
let spawnPoint = [0, 0, 0];
let runSettings = normaliseGameSettings();
let checkpoint = null;
let gamepadJump = false;
const audio = createGameAudio({ enabled: () => runSettings.sound });
const handlers = {};
const PLAY_STEP_HEIGHT = 0.6;
const floorRay = new THREE.Raycaster();
const floorDown = new THREE.Vector3(0, -1, 0);
const floorOrigin = new THREE.Vector3();

function isWithin(object, root) {
  let node = object;
  while (node) {
    if (node === root) return true;
    node = node.parent;
  }
  return false;
}

function on(el, event, fn, opts) {
  el.addEventListener(event, fn, opts);
  const list = handlers[event] || (handlers[event] = []);
  list.push([el, fn, opts]);
}

function clearHandlers() {
  Object.entries(handlers).forEach(([event, list]) => {
    list.forEach(([el, fn, opts]) => el.removeEventListener(event, fn, opts));
    delete handlers[event];
  });
}

function isTypingTarget(target) {
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName) || target?.isContentEditable;
}

function groundHeightAt(x, z, feetY) {
  if (!obstacles.length) return 0;
  floorOrigin.set(x, floorCeiling, z);
  floorRay.set(floorOrigin, floorDown);
  const hits = floorRay.intersectObjects(obstacles, false);
  const limit = feetY + PLAY_STEP_HEIGHT;
  let best = -Infinity;
  for (const hit of hits) {
    if (hit.point.y <= limit && hit.point.y > best) best = hit.point.y;
  }
  return best;
}

export function setJoystick(x, y) {
  app.game.joystick = { x, y };
}

export function requestJump() {
  if (app.game.active) app.game.jumpQueued = true;
}

export function startGame({ spawn } = {}) {
  if (game.active) {
    if (game.paused) resumeGame();
    return snapshot();
  }
  const point = normaliseSpawn(spawn ?? app.project?.game?.spawn, [0, 0, 0]);
  spawnPoint = [...point];
  runSettings = normaliseGameSettings(app.project?.game?.settings);
  checkpoint = null;
  game.active = true;
  game.paused = false;
  game.score = 0;
  game.best = bestScore(app.project?.id);
  game.prompt = '';
  game.collected = 0;
  game.time = 0;
  game.won = false;
  game.speed = 0;
  game.checkpoint = false;
  app.game.active = true;
  app.game.joystick = { x: 0, y: 0 };
  app.game.jumpQueued = false;
  gamepadJump = false;
  document.body.classList.add('game-mode');
  if (view.transform) view.transform.visible = false;

  timelinePlayer.playing = false;

  const char = anyCharacter();
  if (char) {
    avatar = char.group;
    avatarWasCharacter = true;
    avatarSavedTransform = {
      position: char.group.position.clone(),
      quaternion: char.group.quaternion.clone(),
    };
    basePose = char.capturePose();
    char.group.position.set(point[0], point[1], point[2]);
    char.group.rotation.set(0, Math.PI, 0);
  } else {
    avatarWasCharacter = false;
    fallbackAvatar = createPlaceholderAvatar();
    fallbackAvatar.userData.id = newId('player');
    fallbackAvatar.position.set(point[0], point[1], point[2]);
    view.world.add(fallbackAvatar);
    registerObject(fallbackAvatar);
    avatar = fallbackAvatar;
  }

  marker = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.5, 40),
    new THREE.MeshBasicMaterial({ color: '#f5b544', transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.position.y = 0.02;
  avatar.add(marker);

  obstacles = [];
  view.world.traverse((object) => {
    if (!object.isMesh || object.isSkinnedMesh || object.userData?.helper) return;
    if (object.userData?.gameTag === 'pickup' || isWithin(object, avatar)) return;
    obstacles.push(object);
  });
  const worldBounds = new THREE.Box3().setFromObject(view.world);
  floorCeiling = Number.isFinite(worldBounds.max.y) ? worldBounds.max.y + 5 : 100;

  collectibles = collectAuthoredPickups(view.world);
  movingPlatforms = collectMovingPlatforms(view.world);
  game.total = collectibles.length;

  savedCamera = getCameraState();
  const cam = savedCamera;
  cameraYaw = Math.atan2(cam.position[0] - avatar.position.x, cam.position[2] - avatar.position.z);
  cameraPitch = 0.22;
  cameraDist = 4.2;

  bindInput();
  emit('game:start', { total: game.total, settings: runSettings });
  emit('game:tick', snapshot());
  view.frameCallbacks.add(tick);
  return snapshot();
}

export function pauseGame() {
  if (!game.active || game.paused) return snapshot();
  game.paused = true;
  keys.clear();
  app.game.jumpQueued = false;
  emit('game:pause', { paused: true });
  emit('game:tick', snapshot());
  return snapshot();
}

export function resumeGame() {
  if (!game.active || !game.paused) return snapshot();
  game.paused = false;
  emit('game:pause', { paused: false });
  emit('game:tick', snapshot());
  return snapshot();
}

export function togglePause() {
  return game.paused ? resumeGame() : pauseGame();
}

export function stopGame() {
  if (!game.active) return;
  game.best = recordBestScore(app.project?.id, game.score).best;
  audio.close();
  game.active = false;
  game.paused = false;
  game.checkpoint = false;
  checkpoint = null;
  app.game.active = false;
  document.body.classList.remove('game-mode');
  view.frameCallbacks.delete(tick);
  clearHandlers();
  if (marker) {
    marker.parent?.remove(marker);
    marker.geometry.dispose();
    marker.material.dispose();
    marker = null;
  }
  if (fallbackAvatar) {
    view.world.remove(fallbackAvatar);
    fallbackAvatar.traverse?.((o) => o.userData?.id && app.registry.delete(o.userData.id));
    fallbackAvatar = null;
  }
  if (avatar && avatarWasCharacter && avatarSavedTransform) {
    avatar.position.copy(avatarSavedTransform.position);
    avatar.quaternion.copy(avatarSavedTransform.quaternion);
    const char = app.characters.get(avatar.userData.id);
    if (char) {
      if (basePose) char.applyPose(basePose);
      if (timelinePlayer.clip) {
        timelinePlayer.time = Math.min(timelinePlayer.time, timelinePlayer.clip.duration || 0);
        app.hooks.applyTimelineFrame?.(timelinePlayer.time);
      }
    }
  }
  avatar = null;
  obstacles = [];
  updateMovingPlatforms(movingPlatforms, 0);
  movingPlatforms = [];
  basePose = null;
  keys = new Set();
  app.game.joystick = { x: 0, y: 0 };
  game.prompt = '';
  if (view.transform) view.transform.visible = app.selection.length > 0;
  if (savedCamera) setCameraState(savedCamera, true);
  savedCamera = null;
  emit('game:stop', { score: game.score, best: game.best });
}

function bindInput() {
  on(window, 'keydown', (event) => {
    if (!game.active || isTypingTarget(event.target)) return;
    if (event.code === 'Escape') {
      stopGame();
      return;
    }
    if (event.code === 'KeyP') {
      event.preventDefault();
      togglePause();
      return;
    }
    if (game.paused) return;
    if (event.code === 'KeyC') {
      saveCheckpoint();
      return;
    }
    if (event.code === 'KeyR') {
      restoreCheckpoint();
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      requestJump();
      return;
    }
    keys.add(event.code);
  });
  on(window, 'keyup', (event) => keys.delete(event.code));
  on(window, 'blur', () => keys.clear());
  const dom = view.renderer.domElement;
  on(dom, 'pointerdown', (event) => {
    if (!game.active) return;
    dragging = true;
    lastPointer = { x: event.clientX, y: event.clientY };
    dom.setPointerCapture?.(event.pointerId);
  });
  on(dom, 'pointermove', (event) => {
    if (!game.active || !dragging) return;
    const dx = event.clientX - lastPointer.x;
    const dy = event.clientY - lastPointer.y;
    lastPointer = { x: event.clientX, y: event.clientY };
    cameraYaw -= dx * 0.0055 * runSettings.lookSensitivity;
    cameraPitch = THREE.MathUtils.clamp(cameraPitch + dy * 0.003 * runSettings.lookSensitivity, -0.2, 0.85);
  });
  on(dom, 'pointerup', () => {
    dragging = false;
  });
  on(dom, 'wheel', (event) => {
    if (!game.active) return;
    cameraDist = THREE.MathUtils.clamp(cameraDist + event.deltaY * 0.0025, 2.2, 9);
  }, { passive: true });
}

function moveInput(pad = readGamepad(null)) {
  const joy = joystickVector(app.game.joystick || {});
  let x = joy.x + (pad.connected ? pad.x : 0);
  let z = joy.z + (pad.connected ? pad.z : 0);
  let strength = Math.max(joy.strength, pad.connected ? pad.strength : 0);
  let keyed = false;
  if (keys.has('KeyW') || keys.has('ArrowUp')) { z -= 1; keyed = true; }
  if (keys.has('KeyS') || keys.has('ArrowDown')) { z += 1; keyed = true; }
  if (keys.has('KeyA') || keys.has('ArrowLeft')) { x -= 1; keyed = true; }
  if (keys.has('KeyD') || keys.has('ArrowRight')) { x += 1; keyed = true; }
  if (keyed) strength = 1;
  const len = Math.hypot(x, z);
  if (len > 1) {
    x /= len;
    z /= len;
  }
  return {
    x,
    z,
    strength,
    run: joy.run || pad.run || keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

function currentGamepad() {
  try {
    return readGamepad(navigator.getGamepads?.()[0]);
  } catch {
    return readGamepad(null);
  }
}

function tick(delta) {
  if (!game.active || !avatar || game.paused) return;
  game.time += delta;
  const pad = currentGamepad();
  if (pad.jump && !gamepadJump) app.game.jumpQueued = true;
  gamepadJump = pad.jump;
  updateMovingPlatforms(movingPlatforms, game.time);
  const input = moveInput(pad);
  const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
  const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
  const move = new THREE.Vector3()
    .addScaledVector(forward, -input.z)
    .addScaledVector(right, input.x);
  const speed = (input.run ? 5.2 : 2.7) * (input.strength || 1);
  const moving = move.lengthSq() > 0.001;
  if (moving) {
    move.normalize();
    avatar.position.addScaledVector(move, speed * delta);
    const targetYaw = Math.atan2(move.x, move.z);
    const current = avatar.rotation.y;
    let diff = targetYaw - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    avatar.rotation.y = current + diff * Math.min(1, delta * 12);
  }
  game.speed = moving ? speed : 0;

  const ground = groundHeightAt(avatar.position.x, avatar.position.z, avatar.position.y);
  if (app.game.jumpQueued && grounded) {
    velocityY = 4.6;
    grounded = false;
    app.game.jumpQueued = false;
    audio.cue('jump');
  }
  velocityY -= 12.5 * delta;
  avatar.position.y += velocityY * delta;
  if (avatar.position.y <= ground) {
    avatar.position.y = ground;
    velocityY = 0;
    grounded = true;
  }
  if (avatar.position.y < spawnPoint[1] - 25) {
    avatar.position.set(spawnPoint[0], spawnPoint[1], spawnPoint[2]);
    velocityY = 0;
    grounded = true;
    emit('game:respawn', { position: spawnPoint });
  }

  if (avatarWasCharacter) animateAvatar(avatar, moving ? speed : 0, game.time);

  const collectRadius = pickupRadius(app.project?.game?.pickupRadius);
  collectibles.forEach((item) => {
    if (!item.visible || !item.parent) return;
    const dist = pickupDistance(item.position, avatar.position);
    if (dist < collectRadius) {
      item.visible = false;
      game.collected += 1;
      game.score += collectibleScore(item);
      audio.cue('pickup');
      emit('game:pickup', { object: item, score: game.score });
      if (game.collected >= game.total && !game.won) {
        game.won = true;
        game.score += 500;
        game.best = recordBestScore(app.project?.id, game.score).best;
        audio.cue('win');
        emit('game:won', snapshot());
      }
    }
  });
  game.prompt = pickupPrompt(collectibles, avatar.position, { range: collectRadius * 2 })?.text || '';

  const target = avatar.position.clone().add(new THREE.Vector3(0, PLAYER_CAPSULE.eyeHeight, 0));
  const horizontal = cameraDist * Math.cos(cameraPitch);
  const rawDesired = new THREE.Vector3(
    target.x + Math.sin(cameraYaw) * horizontal,
    target.y + cameraDist * Math.sin(cameraPitch) + 0.4,
    target.z + Math.cos(cameraYaw) * horizontal,
  );
  const desired = occludeCamera(THREE, obstacles, target, rawDesired);
  view.camera.position.lerp(desired, Math.min(1, delta * 9));
  view.controls.target.lerp(target, Math.min(1, delta * 10));
  view.camera.lookAt(view.controls.target);
  if (marker) marker.rotation.z += delta * 0.4;

  const now = performance.now();
  if (now - lastEmit > 100) {
    lastEmit = now;
    emit('game:tick', snapshot());
  }
}

function animateAvatar(group, speed, elapsed) {
  const char = app.characters.get(group.userData.id);
  if (!char) return;
  char.resetPose();
  const t = elapsed * (speed > 4 ? 11 : 7.2);
  const amp = Math.min(1, speed / 3) * 0.75;
  if (amp < 0.02) return;
  const swing = Math.sin(t) * amp;
  const bones = char.bones;
  const set = (name, x, y = 0, z = 0) => {
    const bone = bones[name];
    const rest = char.rest[name];
    if (!bone || !rest) return;
    bone.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)));
  };
  set('ThighL', swing, 0, 0);
  set('ThighR', -swing, 0, 0);
  set('ShinL', Math.max(0, -Math.sin(t)) * amp * 1.1, 0, 0);
  set('ShinR', Math.max(0, Math.sin(t)) * amp * 1.1, 0, 0);
  set('UpperArmL', -swing * 0.9, 0, 0.06);
  set('UpperArmR', swing * 0.9, 0, -0.06);
  set('ForearmL', 0.25 + Math.max(0, swing) * 0.4, 0, 0);
  set('ForearmR', 0.25 + Math.max(0, -swing) * 0.4, 0, 0);
  group.updateMatrixWorld(true);
}

export function saveCheckpoint() {
  if (!game.active || !avatar) return { ok: false, message: 'Start Play first.' };
  checkpoint = createCheckpoint({
    position: avatar.position.toArray(),
    score: game.score,
    collected: game.collected,
    total: game.total,
    time: game.time,
    won: game.won,
    visible: collectibles.map((item) => item.visible),
  });
  game.checkpoint = Boolean(checkpoint);
  emit('game:checkpoint', { action: 'saved', checkpoint });
  emit('game:tick', snapshot());
  return checkpoint
    ? { ok: true, message: 'Checkpoint saved.' }
    : { ok: false, message: 'That checkpoint position is not valid.' };
}

export function restoreCheckpoint() {
  if (!game.active || !avatar) return { ok: false, message: 'Start Play first.' };
  if (!checkpoint) return { ok: false, message: 'Save a checkpoint first.' };
  avatar.position.fromArray(checkpoint.position);
  velocityY = 0;
  grounded = true;
  game.score = checkpoint.score;
  game.collected = checkpoint.collected;
  game.time = checkpoint.time;
  game.won = checkpoint.won;
  collectibles.forEach((item, index) => {
    if (index < checkpoint.visible.length) item.visible = checkpoint.visible[index];
  });
  emit('game:checkpoint', { action: 'restored', checkpoint });
  emit('game:tick', snapshot());
  return { ok: true, message: 'Checkpoint restored.' };
}

export function restartGame() {
  if (game.active) stopGame();
  return startGame();
}

export function snapshot() {
  return {
    score: game.score,
    best: game.best,
    prompt: game.prompt,
    collected: game.collected,
    total: game.total,
    time: game.time,
    won: game.won,
    speed: game.speed,
    paused: game.paused,
    checkpoint: game.checkpoint,
  };
}

export function tagSelectionAsMovingPlatform(motion = {}) {
  if (!app.selection.length) return { ok: false, message: 'Select a platform first.' };
  const results = app.selection.map((object) => tagMovingPlatform(object, motion));
  commit('Tag moving platform');
  return { ok: results.every((result) => result.ok), message: results[0]?.message || 'Moving platform tagged.' };
}

export function tagSelectionAsPickup(enabled = true, type = 'signal') {
  if (!app.selection.length) return { ok: false, message: 'Select objects to tag.' };
  app.selection.forEach((obj) => {
    if (enabled) {
      tagCollectibleType(obj, type);
    } else {
      delete obj.userData.gameTag;
      delete obj.userData.collectibleType;
    }
  });
  commit(enabled ? 'Tag pickups' : 'Untag pickups');
  return { ok: true, message: `${app.selection.length} object(s) tagged as ${enabled ? type : 'props'}.` };
}

export function spawnPickupRing(count = 6, radius = 4.2, type = 'signal') {
  const created = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const prop = createProp('crystal', {
      position: [Math.cos(angle) * radius, 0, Math.sin(angle) * radius],
      scale: 0.75,
    });
    prop.name = `Collectible ${i + 1}`;
    tagCollectibleType(prop, type);
    view.world.add(prop);
    registerObject(prop);
    created.push(prop);
  }
  setSelection(created);
  commit('Spawn pickups');
  return { ok: true, message: `${count} collectibles spawned.`, created };
}

export function gameInfo() {
  return snapshot();
}
