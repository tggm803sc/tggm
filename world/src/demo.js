/**
 * First-run demo universe. Built directly (without undo commits) so opening
 * the app lands on a complete, directable scene.
 */
import * as THREE from 'three';
import { app, newId, registerObject, setSelection } from './core/state.js';
import { view, setCameraState } from './core/scene.js';
import { createProp } from './create/primitives.js';
import { createVfx } from './vfx/particles.js';
import { createCharacter, defaultCharacterParams } from './character/humanoid.js';
import { buildClip } from './anim/clips.js';
import { applyAt, syncClip } from './anim/timeline.js';

export function buildDemoScene() {
  const world = view.world;
  const add = (obj) => {
    world.add(obj);
    registerObject(obj);
    return obj;
  };

  const stageMat = new THREE.MeshStandardMaterial({
    color: '#0e1218',
    roughness: 0.28,
    metalness: 0.65,
  });
  const stage = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.75, 0.14, 96), stageMat);
  stage.position.set(0, 0.07, 0);
  stage.receiveShadow = true;
  stage.castShadow = true;
  stage.name = 'Hero Stage';
  stage.userData.id = newId('stage');
  add(stage);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.62, 0.022, 8, 160),
    new THREE.MeshStandardMaterial({
      color: '#f5b544',
      emissive: '#f5b544',
      emissiveIntensity: 1.35,
      roughness: 0.3,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.15;
  ring.userData.id = newId('ring');
  ring.name = 'Stage Edge Light';
  add(ring);

  const backdrop = new THREE.Mesh(
    new THREE.TorusGeometry(3.4, 0.05, 12, 120, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#4fd1c5', emissive: '#2bd4c4', emissiveIntensity: 1.15, roughness: 0.4 }),
  );
  backdrop.position.set(0, 2.6, -2.6);
  backdrop.rotation.z = Math.PI;
  backdrop.userData.id = newId('arch');
  backdrop.name = 'Neon Arch';
  add(backdrop);

  const char = createCharacter(
    defaultCharacterParams({
      name: 'Nova',
      height: 1.76,
      skin: '#8d5524',
      top: '#138f83',
      pants: '#151c27',
      shoes: '#0b0e13',
      hair: '#120d12',
      hairStyle: 'short',
      eyes: '#6ee7d8',
      shoulders: 0.55,
      face: {
        headWidth: 0.55,
        jaw: 0.5,
        cheek: 0.6,
        brow: 0.55,
        nose: 0.48,
        lips: 0.56,
        eyeSize: 0.52,
        eyeSpacing: 0.5,
        chin: 0.55,
      },
      expression: { smile: 0.4, jaw: 0.03, browRaise: 0.08, blink: 0, browAngle: 0 },
    }),
  );
  char.group.position.set(0, 0.14, 0);
  char.group.rotation.y = -0.18;
  add(char.group);
  app.characters.set(char.id, char);

  const crystal = createProp('crystal', { position: [-1.95, 0.14, -0.65] });
  crystal.name = 'Tuning Crystal';
  add(crystal);
  const crystal2 = createProp('crystal', { position: [2.0, 0.14, -0.9], rotation: 1.2, scale: 0.8 });
  crystal2.name = 'Tuning Crystal II';
  add(crystal2);

  const speaker = createProp('speaker', { position: [-2.4, 0.14, 1.1], rotation: 0.6 });
  speaker.name = 'Studio Monitor';
  add(speaker);
  const speaker2 = createProp('speaker', { position: [2.45, 0.14, 0.95], rotation: -0.6 });
  speaker2.name = 'Studio Monitor II';
  add(speaker2);

  const mic = createProp('microphone', { position: [0.75, 0.14, 0.95], scale: 1.8 });
  mic.name = 'Vocal Mic';
  add(mic);

  const aura = createVfx('aura', { colorA: '#4fd1c5', colorB: '#8b5cf6', opacity: 0.3, count: 140, size: 1.1 });
  aura.position.set(0, 0.2, 0);
  aura.name = 'Stage Aura';
  add(aura);

  const embers = createVfx('embers', { count: 130, spread: 2.8, colorA: '#f5b544', colorB: '#ff8a00', size: 1.2, opacity: 0.55 });
  embers.position.set(0, 0.16, 0);
  embers.name = 'Stage Embers';
  add(embers);

  const idle = buildClip(char, 'idle');
  const wave = buildClip(char, 'wave');
  if (!app.project.clips) app.project.clips = [];
  app.project.clips.push(idle, wave);
  app.project.activeClipId = idle.id;
  app.clips = app.project.clips;
  app.activeClipId = idle.id;
  syncClip();
  applyAt(0);

  app.project.name = 'TGG Creative Universe — Pilot';
  app.project.film = {
    title: 'Nova // Signal',
    logline: 'A new artist steps onto the TGG stage for the first time.',
    fps: 30,
    aspect: '16:9',
    shots: [
      {
        id: newId('shot'),
        name: 'Establishing',
        scene: 'INT. TGG STAGE — NIGHT',
        duration: 4,
        camera: {
          from: { position: [4.8, 2.6, 6.2], target: [0, 1.15, 0] },
          to: { position: [3.2, 2.1, 4.4], target: [0, 1.2, 0] },
        },
        subjectId: char.id,
        clipId: idle.id,
        action: 'Idle',
        prompt: 'Slow push-in on a solo artist under a neon arch, embers drifting.',
        transition: 'cut',
      },
      {
        id: newId('shot'),
        name: 'Medium — Wave',
        scene: 'INT. TGG STAGE — NIGHT',
        duration: 3.4,
        camera: {
          from: { position: [1.9, 1.75, 3.2], target: [0, 1.25, 0] },
          to: { position: [1.25, 1.6, 2.4], target: [0, 1.35, 0] },
        },
        subjectId: char.id,
        clipId: wave.id,
        action: 'Wave',
        prompt: 'Medium shot as the artist waves to the room, brass rim light.',
        transition: 'cut',
      },
      {
        id: newId('shot'),
        name: 'Close — Hero',
        scene: 'INT. TGG STAGE — NIGHT',
        duration: 3,
        camera: {
          from: { position: [0.95, 1.72, 1.7], target: [0, 1.58, 0] },
          to: { position: [0.55, 1.66, 1.2], target: [0, 1.6, 0] },
        },
        subjectId: char.id,
        clipId: wave.id,
        action: 'Smile',
        prompt: 'Close-up, shallow depth, a confident smile as the lights bloom.',
        transition: 'fade',
      },
    ],
  };

  app.project.env = {
    preset: 'studio',
    top: '#080c12',
    horizon: '#20303c',
    bottom: '#05070a',
    sun: '#fff0d6',
    sunIntensity: 2.3,
    sunPosition: [3.5, 7.5, 4.5],
    hemiSky: '#9fd4ff',
    hemiGround: '#1a1410',
    hemiIntensity: 0.75,
    rim: '#4fd1c5',
    rimIntensity: 1.5,
    ground: '#0b0f15',
    groundRoughness: 0.55,
    fog: '#05070a',
    fogDensity: 0.02,
    exposure: 0.98,
    stars: 0.25,
  };
  import('./vfx/environment.js').then(({ applyEnvironment }) => {
    applyEnvironment(app.project.env, { silent: true });
  });

  setSelection([char.group]);
  setCameraState({ position: [4.1, 2.5, 5.6], target: [0, 1.15, 0] }, true);
  return { char, stage };
}
