/**
 * Measure the shared cast clip library against every modular outfit.
 *
 * The clips are pure FK authored on the male rig, so on a rig with longer legs
 * the soles end up below the pavement. This script loads the real GLBs, samples
 * each clip on each outfit, and prints the corrections.
 *
 * It is the source of truth for `src/world/game/cast-calibration.js`: the
 * runtime applies the baked constants instead of measuring at load, and
 * `test/world-cast-calibration.test.js` re-runs this measurement to keep the
 * constants honest.
 *
 * Usage:
 *   node scripts/measure-cast-calibration.mjs            # human table
 *   node scripts/measure-cast-calibration.mjs --json     # machine output
 *   node scripts/measure-cast-calibration.mjs --write    # rewrite the baked module
 *   node scripts/measure-cast-calibration.mjs --samples=48
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const ROOT = new URL('../', import.meta.url);
const CAST = new URL('src/world/assets/characters/cast/', ROOT);

export const OUTFITS = ['male-suit', 'female-suit', 'male-hoodie', 'female-punk'];

async function loadGlb(url) {
  const glb = await readFile(url);
  const buffer = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);
  return new GLTFLoader().parseAsync(buffer, '');
}

/** How far below y=0 the bind pose sits, so the figure can be planted first. */
export function groundOffsetOf(scene) {
  const box = new THREE.Box3();
  let lowest = Infinity;
  scene.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    node.computeBoundingBox();
    box.copy(node.boundingBox).applyMatrix4(node.matrixWorld);
    lowest = Math.min(lowest, box.min.y);
  });
  return Number.isFinite(lowest) && Math.abs(lowest) > 0.002 ? -lowest : 0;
}

/** The one bone whose translation moves spine and feet together. */
export function rootBoneOf(scene) {
  let bone = null;
  scene.traverse((node) => {
    if (!bone && node.isBone && node.name === 'Root') bone = node;
  });
  return bone;
}

/** Lowest skinned vertex of `clip` on a correctly rebound clone of `scene`. */
export function lowestPointOf(scene, clip, offset = 0, samples = 24) {
  const model = cloneSkinned(scene);
  model.position.y = offset;
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).play();
  const meshes = [];
  model.traverse((node) => {
    if (node.isSkinnedMesh) meshes.push(node);
  });
  const box = new THREE.Box3();
  let lowest = Infinity;
  for (let i = 0; i < samples; i += 1) {
    mixer.setTime((clip.duration * i) / samples);
    model.updateMatrixWorld(true);
    for (const mesh of meshes) {
      mesh.computeBoundingBox();
      box.copy(mesh.boundingBox).applyMatrix4(mesh.matrixWorld);
      lowest = Math.min(lowest, box.min.y);
    }
  }
  return lowest;
}

/** Shift a clip's root Y, or pin a rotation-only clip to rest + lift. */
export function liftClipRoot(clip, boneName, lift, rest) {
  const trackName = `${boneName}.position`;
  const track = clip.tracks.find((entry) => entry.name === trackName);
  if (track) {
    for (let i = 1; i < track.values.length; i += 3) track.values[i] += lift;
    return clip;
  }
  const base = rest || { x: 0, y: 0, z: 0 };
  clip.tracks.push(
    new THREE.VectorKeyframeTrack(trackName, [0, clip.duration], [
      base.x, base.y + lift, base.z,
      base.x, base.y + lift, base.z,
    ]),
  );
  return clip;
}

export async function measureCast({ samples = 24 } = {}) {
  const library = await loadGlb(new URL('cast-clips.glb', CAST));
  const clips = (library.animations || []).slice().sort((a, b) => a.name.localeCompare(b.name));
  if (!clips.length) throw new Error('cast-clips.glb carries no animations');

  const rows = [];
  for (const outfit of OUTFITS) {
    const gltf = await loadGlb(new URL(`${outfit}.glb`, CAST));
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    const offset = groundOffsetOf(scene);
    const root = rootBoneOf(scene);
    const pelvis = scene.getObjectByName('Body');
    const pelvisY = pelvis ? pelvis.getWorldPosition(new THREE.Vector3()).y : null;
    const lifts = {};
    const residual = {};
    for (const clip of clips) {
      const raw = lowestPointOf(scene, clip, offset, samples);
      const lift = Number.isFinite(raw) ? -raw : 0;
      lifts[clip.name] = Number(lift.toFixed(4));
      const fitted = clip.clone();
      liftClipRoot(fitted, root.name, Math.max(0, lift), root.position);
      const after = lowestPointOf(scene, fitted, offset, samples);
      residual[clip.name] = Number(after.toFixed(4));
    }
    const liftValues = Object.values(lifts);
    rows.push({
      outfit,
      pelvisY: pelvisY == null ? null : Number(pelvisY.toFixed(4)),
      root: root?.name || null,
      groundOffset: Number(offset.toFixed(4)),
      clips: clips.length,
      lifts,
      residual,
      maxLift: Number(Math.max(...liftValues, 0).toFixed(4)),
      liftSpread: Number((Math.max(...liftValues) - Math.min(...liftValues)).toFixed(4)),
      worstResidual: Number(Math.min(...Object.values(residual), 0).toFixed(4)),
    });
  }
  return { clipNames: clips.map((clip) => clip.name), rows };
}

export function calibrationModule({ clipNames, rows, samples }) {
  const body = rows
    .map((row) => {
      const lifts = Object.entries(row.lifts)
        .map(([clip, lift]) => `      ${JSON.stringify(clip)}: ${lift},`)
        .join('\n');
      return [
        `  ${JSON.stringify(row.outfit)}: {`,
        `    root: ${JSON.stringify(row.root)},`,
        `    pelvisY: ${row.pelvisY},`,
        `    groundOffset: ${row.groundOffset},`,
        `    lifts: {`,
        lifts,
        `    },`,
        `  },`,
      ].join('\n');
    })
    .join('\n');
  return `/**
 * Baked ground calibration for the shared cast clip library.
 *
 * GENERATED by \`node scripts/measure-cast-calibration.mjs --write\`. Do not edit
 * by hand: the numbers come from sampling every clip on every outfit GLB.
 *
 * Why baked rather than measured at load: the outfits and the clip library are
 * fixed files, so the 28 corrections are deterministic. Measuring them in the
 * browser cost a scene clone and ${samples} pose samples per clip on every load,
 * for numbers that never change. \`test/world-cast-calibration.test.js\`
 * re-measures the real GLBs and fails if these constants drift.
 *
 * Only the clip set is measured (${clipNames.length} clips), and only the four
 * catalogue outfits. A new outfit or clip must be measured by the same script.
 */
export const CAST_CALIBRATION_SAMPLES = ${samples};

/** Millimetres of sole movement this calibration is expected to be exact within. */
export const CAST_CALIBRATION_TOLERANCE = 0.003;

export const CAST_CALIBRATION = {
${body}
};

export function calibrationFor(outfitId) {
  return CAST_CALIBRATION[outfitId] || null;
}

/** The Root Y correction a clip needs on this outfit, or 0. */
export function liftFor(outfitId, clipName) {
  const entry = CAST_CALIBRATION[outfitId];
  const value = entry?.lifts?.[clipName];
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function groundOffsetFor(outfitId) {
  return CAST_CALIBRATION[outfitId]?.groundOffset || 0;
}
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const samplesArg = process.argv.find((arg) => arg.startsWith('--samples='));
  const samples = samplesArg ? Number(samplesArg.split('=')[1]) : 48;
  const started = performance.now();
  const result = await measureCast({ samples });
  const elapsed = performance.now() - started;
  if (process.argv.includes('--write')) {
    const target = new URL('../src/world/game/cast-calibration.js', import.meta.url);
    await writeFile(target, calibrationModule({ ...result, samples }));
    console.log(`wrote ${fileURLToPath(target)} (${result.rows.length} outfits x ${result.clipNames.length} clips, ${samples} samples, ${elapsed.toFixed(0)} ms)`);
  } else if (process.argv.includes('--json')) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`clip library: ${result.clipNames.join(', ')}`);
    console.log(`measured ${result.rows.length} outfits x ${result.clipNames.length} clips (${samples} samples) in ${elapsed.toFixed(0)} ms\n`);
    for (const row of result.rows) {
      console.log(`${row.outfit.padEnd(12)} pelvis ${row.pelvisY}  ground ${row.groundOffset}  maxLift ${row.maxLift}  spread ${row.liftSpread}  worstResidual ${row.worstResidual}`);
      for (const [clip, lift] of Object.entries(row.lifts)) {
        console.log(`   ${clip.padEnd(12)} lift ${String(lift).padEnd(8)} residual ${row.residual[clip]}`);
      }
    }
  }
}
