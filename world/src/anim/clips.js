/**
 * Procedural animation library. Every clip is generated as real keyframes on
 * the character rig, so it can be edited, blended, re-timed or exported.
 */
import * as THREE from 'three';
import { commit, emit, newId } from '../core/state.js';
import { addClip, syncClip } from './timeline.js';

const PI = Math.PI;

export const PROCEDURAL_CLIPS = [
  { id: 'idle', label: 'Idle', duration: 4, loop: true },
  { id: 'walk', label: 'Walk', duration: 1.1, loop: true },
  { id: 'run', label: 'Run', duration: 0.72, loop: true },
  { id: 'wave', label: 'Wave', duration: 2.4, loop: true },
  { id: 'dance', label: 'Dance', duration: 3.2, loop: true },
  { id: 'cheer', label: 'Cheer', duration: 2.0, loop: true },
  { id: 'jump', label: 'Jump', duration: 1.3, loop: false },
  { id: 'stretch', label: 'Stretch', duration: 3.0, loop: true },
];

function restQ(char, bone) {
  return char.rest[bone]?.clone() || new THREE.Quaternion();
}

function qOffset(char, bone, x = 0, y = 0, z = 0) {
  const e = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'XYZ'));
  return restQ(char, bone).multiply(e);
}

function keyBone(tracks, char, bone, frames) {
  const keys = frames.map(([t, x, y, z]) => ({ t, v: qOffset(char, bone, x, y, z).toArray() }));
  tracks.push({ targetId: char.id, bone, path: 'quaternion', keys });
}

function keyHips(tracks, char, frames) {
  const restY = char.restPositions.Hips.y;
  const keys = frames.map(([t, dy, dz = 0]) => ({
    t,
    v: [char.bones.Hips.position.x, restY + dy, char.bones.Hips.position.z + dz],
  }));
  tracks.push({ targetId: char.id, bone: 'Hips', path: 'position', keys });
}

function exprTrack(tracks, char, name, frames) {
  tracks.push({
    targetId: char.id,
    path: `expr:${name}`,
    keys: frames.map(([t, v]) => ({ t, v })),
  });
}

function cycle(duration, count, fn) {
  const frames = [];
  for (let i = 0; i <= count; i += 1) {
    const t = (i / count) * duration;
    frames.push(fn(t, (i / count) * Math.PI * 2));
  }
  return frames;
}

export function buildClip(char, kind) {
  if (!char) return null;
  const tracks = [];
  const definition = PROCEDURAL_CLIPS.find((c) => c.id === kind) || PROCEDURAL_CLIPS[0];
  const duration = definition.duration;
  const S = char.params.height / 1.78;

  if (kind === 'idle') {
    const hips = cycle(duration, 16, (t, a) => [t, Math.sin(a) * 0.008 * S]);
    keyHips(tracks, char, hips);
    keyBone(
      tracks,
      char,
      'Spine',
      cycle(duration, 16, (t, a) => [t, Math.sin(a * 0.5) * 0.02, Math.sin(a) * 0.015, 0]),
    );
    keyBone(
      tracks,
      char,
      'Chest',
      cycle(duration, 16, (t, a) => [t, Math.sin(a * 0.5 + 1) * 0.03, Math.sin(a * 0.5) * 0.02, 0]),
    );
    keyBone(
      tracks,
      char,
      'Neck',
      cycle(duration, 16, (t, a) => [t, Math.sin(a * 0.5 + 0.8) * 0.045, Math.sin(a * 0.5) * 0.04, 0]),
    );
    keyBone(
      tracks,
      char,
      'Head',
      cycle(duration, 16, (t, a) => [t, Math.sin(a * 0.5 + 0.4) * 0.03, Math.sin(a * 0.33) * 0.08, 0]),
    );
    keyBone(
      tracks,
      char,
      'UpperArmL',
      cycle(duration, 16, (t, a) => [t, Math.sin(a * 0.5) * 0.03, 0, 0.05 + Math.sin(a * 0.5) * 0.02]),
    );
    keyBone(
      tracks,
      char,
      'UpperArmR',
      cycle(duration, 16, (t, a) => [t, Math.sin(a * 0.5 + PI) * 0.03, 0, -0.05 - Math.sin(a * 0.5) * 0.02]),
    );
    exprTrack(tracks, char, 'smile', cycle(duration, 8, (t, a) => [t, 0.22 + Math.sin(a) * 0.08]));
    exprTrack(tracks, char, 'blink', [
      [0, 0],
      [duration * 0.45, 0],
      [duration * 0.47, 1],
      [duration * 0.49, 0],
      [duration, 0],
    ]);
  } else if (kind === 'walk' || kind === 'run') {
    const run = kind === 'run';
    const amp = run ? 0.85 : 0.48;
    const armAmp = run ? 0.8 : 0.4;
    const kneeAmp = run ? 1.15 : 0.6;
    keyHips(
      tracks,
      char,
      cycle(duration, 12, (t, a) => [t, Math.abs(Math.sin(a)) * (run ? 0.055 : 0.028) * S, 0]),
    );
    keyBone(tracks, char, 'Spine', cycle(duration, 12, (t, a) => [t, run ? 0.2 : 0.03, Math.sin(a) * 0.06, 0]));
    keyBone(tracks, char, 'Chest', cycle(duration, 12, (t, a) => [t, 0, Math.sin(a + PI) * 0.09, 0]));
    keyBone(tracks, char, 'Head', cycle(duration, 12, (t, a) => [t, run ? -0.12 : 0, Math.sin(a) * 0.04, 0]));
    ['L', 'R'].forEach((side) => {
      const phase = side === 'L' ? 0 : PI;
      keyBone(
        tracks,
        char,
        `Thigh${side}`,
        cycle(duration, 12, (t, a) => [t, Math.sin(a + phase) * amp, 0, 0]),
      );
      keyBone(
        tracks,
        char,
        `Shin${side}`,
        cycle(duration, 12, (t, a) => {
          const bend = Math.max(0, -Math.sin(a + phase + 0.5)) * kneeAmp;
          return [t, bend, 0, 0];
        }),
      );
      keyBone(
        tracks,
        char,
        `Foot${side}`,
        cycle(duration, 12, (t, a) => [t, Math.sin(a + phase + 0.4) * 0.22, 0, 0]),
      );
      keyBone(
        tracks,
        char,
        `UpperArm${side}`,
        cycle(duration, 12, (t, a) => [t, Math.sin(a + phase + PI) * armAmp, 0, side === 'L' ? 0.09 : -0.09]),
      );
      keyBone(
        tracks,
        char,
        `Forearm${side}`,
        cycle(duration, 12, (t, a) => [t, run ? 0.9 : 0.25 + Math.max(0, -Math.sin(a + phase)) * 0.2, 0, 0]),
      );
    });
  } else if (kind === 'wave') {
    keyBone(tracks, char, 'UpperArmR', [
      [0, 0, 0, 0],
      [0.45, -1.1, 0, -1.45],
      [1.0, -1.1, 0, -1.45],
      [1.6, -1.1, 0, -1.45],
      [2.2, 0, 0, 0],
      [2.4, 0, 0, 0],
    ]);
    keyBone(tracks, char, 'ForearmR', [
      [0, 0, 0, 0],
      [0.45, 0.9, 0, -0.3],
      [0.7, 0.9, 0, -0.9],
      [0.95, 0.9, 0, -0.1],
      [1.2, 0.9, 0, -0.9],
      [1.45, 0.9, 0, -0.1],
      [1.7, 0.9, 0, -0.7],
      [2.2, 0, 0, 0],
      [2.4, 0, 0, 0],
    ]);
    keyBone(tracks, char, 'Head', [
      [0, 0, 0, 0],
      [0.4, 0, 0.18, 0.05],
      [1.8, 0, 0.18, 0.05],
      [2.4, 0, 0, 0],
    ]);
    exprTrack(tracks, char, 'smile', [
      [0, 0.2],
      [0.4, 0.75],
      [1.8, 0.75],
      [2.4, 0.2],
    ]);
    exprTrack(tracks, char, 'browRaise', [
      [0, 0],
      [0.5, 0.4],
      [2.2, 0.2],
      [2.4, 0],
    ]);
  } else if (kind === 'dance') {
    keyHips(tracks, char, cycle(duration, 16, (t, a) => [t, Math.abs(Math.sin(a * 2)) * 0.04 * S, Math.sin(a) * 0.02]));
    keyBone(tracks, char, 'Hips', cycle(duration, 16, (t, a) => [t, 0, Math.sin(a * 2) * 0.12, Math.sin(a) * 0.08]));
    keyBone(tracks, char, 'Spine', cycle(duration, 16, (t, a) => [t, Math.sin(a * 2) * 0.1, Math.sin(a + 1) * 0.18, 0]));
    keyBone(tracks, char, 'Chest', cycle(duration, 16, (t, a) => [t, Math.sin(a * 2 + 1) * 0.08, Math.sin(a) * 0.2, 0]));
    keyBone(tracks, char, 'Head', cycle(duration, 16, (t, a) => [t, Math.sin(a * 2) * 0.12, Math.sin(a * 0.5) * 0.3, 0]));
    ['L', 'R'].forEach((side, i) => {
      const phase = i * PI;
      keyBone(
        tracks,
        char,
        `UpperArm${side}`,
        cycle(duration, 16, (t, a) => [t, Math.sin(a * 2 + phase) * 0.9, 0, (side === 'L' ? 1 : -1) * (0.55 + Math.sin(a * 2) * 0.35)]),
      );
      keyBone(
        tracks,
        char,
        `Forearm${side}`,
        cycle(duration, 16, (t, a) => [t, 0.9 + Math.sin(a * 2 + phase + 1) * 0.5, 0, 0]),
      );
      keyBone(
        tracks,
        char,
        `Thigh${side}`,
        cycle(duration, 16, (t, a) => [t, Math.sin(a * 2 + phase) * 0.22, 0, 0]),
      );
      keyBone(
        tracks,
        char,
        `Shin${side}`,
        cycle(duration, 16, (t, a) => [t, Math.max(0, -Math.sin(a * 2 + phase)) * 0.4, 0, 0]),
      );
    });
    exprTrack(tracks, char, 'smile', cycle(duration, 8, (t, a) => [t, 0.55 + Math.sin(a) * 0.2]));
  } else if (kind === 'cheer') {
    ['L', 'R'].forEach((side, i) => {
      keyBone(tracks, char, `UpperArm${side}`, [
        [0, 0, 0, 0],
        [0.35, -2.4, 0, i === 0 ? -0.5 : 0.5],
        [0.7, -2.7, 0, i === 0 ? -0.6 : 0.6],
        [1.0, -2.4, 0, i === 0 ? -0.5 : 0.5],
        [1.3, -2.7, 0, i === 0 ? -0.6 : 0.6],
        [2.0, 0, 0, 0],
      ]);
      keyBone(tracks, char, `Forearm${side}`, [
        [0, 0, 0, 0],
        [0.35, 0.5, 0, 0],
        [2.0, 0, 0, 0],
      ]);
    });
    keyHips(
      tracks,
      char,
      cycle(duration, 8, (t, a) => [t, Math.abs(Math.sin(a)) * 0.07 * S, 0]),
    );
    exprTrack(tracks, char, 'smile', [
      [0, 0.25],
      [0.35, 0.95],
      [1.8, 0.95],
      [2.0, 0.25],
    ]);
    exprTrack(tracks, char, 'jaw', [
      [0, 0.02],
      [0.35, 0.35],
      [1.8, 0.3],
      [2.0, 0.02],
    ]);
  } else if (kind === 'jump') {
    keyHips(tracks, char, [
      [0, 0],
      [0.22, -0.1 * S],
      [0.36, 0.34 * S],
      [0.55, 0.5 * S],
      [0.78, 0.36 * S],
      [0.95, 0],
      [1.3, 0],
    ]);
    keyBone(tracks, char, 'ThighL', [
      [0, 0, 0, 0],
      [0.22, -0.6, 0, 0],
      [0.5, 0.9, 0, 0],
      [0.8, 0.4, 0, 0],
      [1.0, 0, 0, 0],
      [1.3, 0, 0, 0],
    ]);
    keyBone(tracks, char, 'ThighR', [
      [0, 0, 0, 0],
      [0.22, -0.6, 0, 0],
      [0.5, 0.9, 0, 0],
      [0.8, 0.4, 0, 0],
      [1.0, 0, 0, 0],
      [1.3, 0, 0, 0],
    ]);
    keyBone(tracks, char, 'ShinL', [
      [0, 0, 0, 0],
      [0.22, 1.2, 0, 0],
      [0.5, 1.4, 0, 0],
      [0.8, 0.3, 0, 0],
      [1.0, 0, 0, 0],
      [1.3, 0, 0, 0],
    ]);
    keyBone(tracks, char, 'ShinR', [
      [0, 0, 0, 0],
      [0.22, 1.2, 0, 0],
      [0.5, 1.4, 0, 0],
      [0.8, 0.3, 0, 0],
      [1.0, 0, 0, 0],
      [1.3, 0, 0, 0],
    ]);
    ['L', 'R'].forEach((side) => {
      keyBone(tracks, char, `UpperArm${side}`, [
        [0, 0, 0, 0],
        [0.22, 0.7, 0, 0],
        [0.5, -1.7, 0, side === 'L' ? -0.4 : 0.4],
        [0.9, 0, 0, 0],
        [1.3, 0, 0, 0],
      ]);
    });
    exprTrack(tracks, char, 'jaw', [
      [0, 0.02],
      [0.35, 0.4],
      [0.9, 0.1],
      [1.3, 0.02],
    ]);
  } else if (kind === 'stretch') {
    keyBone(tracks, char, 'Spine', [
      [0, 0, 0, 0],
      [0.7, -0.18, 0, 0],
      [1.6, -0.22, 0.25, 0],
      [2.6, 0, 0, 0],
      [3.0, 0, 0, 0],
    ]);
    ['L', 'R'].forEach((side, i) => {
      keyBone(tracks, char, `UpperArm${side}`, [
        [0, 0, 0, 0],
        [0.8, -2.2, 0, i === 0 ? -0.9 : 0.9],
        [1.6, -2.4, 0, i === 0 ? -1.1 : 1.1],
        [2.4, 0, 0, 0],
        [3.0, 0, 0, 0],
      ]);
      keyBone(tracks, char, `Forearm${side}`, [
        [0, 0, 0, 0],
        [0.8, 0.3, 0, 0],
        [1.6, 0.15, 0, 0],
        [2.4, 0, 0, 0],
        [3.0, 0, 0, 0],
      ]);
    });
    keyHips(tracks, char, [
      [0, 0],
      [1.2, 0.03 * S],
      [2.4, 0],
      [3.0, 0],
    ]);
    exprTrack(tracks, char, 'blink', [
      [0, 0],
      [0.8, 1],
      [1.0, 0],
      [3.0, 0],
    ]);
  }

  return {
    id: newId('clip'),
    name: definition.label,
    duration,
    fps: 30,
    loop: definition.loop,
    tracks,
    source: 'procedural',
    characterId: char.id,
  };
}

export function addProceduralClip(char, kind) {
  const clip = buildClip(char, kind);
  if (!clip) return null;
  addClip(clip);
  syncClip();
  commit(`Add ${clip.name} clip`);
  emit('timeline:changed');
  return clip;
}

export function applyStaticPose(char, kind) {
  if (!char) return;
  const clip = buildClip(char, kind);
  const time = kind === 'jump' ? 0.55 : 0.5;
  // Apply a single representative frame without touching the active clip.
  const tracks = clip.tracks;
  tracks.forEach((track) => {
    const value = sampleFrame(track, time);
    if (value == null) return;
    if (track.path?.startsWith('expr:')) {
      char.setExpression({ [track.path.slice(5)]: value });
    } else if (track.bone) {
      const bone = char.bones[track.bone];
      if (!bone) return;
      if (track.path === 'quaternion') bone.quaternion.fromArray(value);
      else if (track.path === 'position') bone.position.fromArray(value);
    }
  });
  char.group.updateMatrixWorld(true);
  commit('Pose');
}

function sampleFrame(track, time) {
  const keys = track.keys;
  if (!keys?.length) return null;
  if (time <= keys[0].t) return keys[0].v;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (time >= a.t && time <= b.t) {
      const f = (time - a.t) / Math.max(b.t - a.t, 1e-6);
      if (Array.isArray(a.v)) {
        if (a.v.length === 4) {
          return new THREE.Quaternion().fromArray(a.v).slerp(new THREE.Quaternion().fromArray(b.v), f).toArray();
        }
        return a.v.map((v, idx) => THREE.MathUtils.lerp(v, b.v[idx] ?? v, f));
      }
      return THREE.MathUtils.lerp(a.v, b.v, f);
    }
  }
  return keys[keys.length - 1].v;
}
