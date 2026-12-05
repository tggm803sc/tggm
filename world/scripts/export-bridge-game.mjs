#!/usr/bin/env node
/**
 * Regenerates the canonical playable game artifact through the real
 * exportGameHTML() path. The scene is a bridge the avatar can walk under and
 * over, so the exported controller's surface probe can be browser-checked
 * without hand-editing the HTML.
 */
import { writeFile } from 'node:fs/promises';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { app } from '../src/core/state.js';
import { view } from '../src/core/scene.js';
import { exportGameHTML } from '../src/game/exporter.js';

const OUT = new URL('../artifacts/wp2-game-export-fixed.html', import.meta.url);

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...options });
}

function box(name, size, position, color, options) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material(color, options));
  mesh.name = name;
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  view.world.add(mesh);
  return mesh;
}

function pickup(name, x, y, z) {
  const group = new THREE.Group();
  group.name = name;
  group.userData.gameTag = 'pickup';
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    material('#1de9b6', { emissive: '#1de9b6', emissiveIntensity: 1.3, roughness: 0.25, metalness: 0.3 }),
  );
  group.add(crystal);
  group.position.set(x, y, z);
  view.world.add(group);
}

const { char } = setupStudio();
app.project.name = 'Bridge Run';
app.project.film.title = 'Bridge Run';
char.group.position.set(0, 0, 7);

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
  };
}

// Ground and the bridge deck (top 4.2, underside 3.7) with four pillars.
box('Bridge Ground', [40, 2, 40], [0, -1, 0], '#1b222c', { roughness: 0.95 });
box('Bridge Deck', [12, 0.5, 6], [0, 3.95, 0], '#5d6b7a', { roughness: 0.55, metalness: 0.25 });
for (const x of [-5, 5]) {
  for (const z of [-2.5, 2.5]) {
    box(`Bridge Pillar ${x},${z}`, [0.7, 3.7, 0.7], [x, 1.85, z], '#39434f', { roughness: 0.7 });
  }
}

// Ten 0.4 m stairs from the ground up to the east edge of the deck, clear of
// the central path under the bridge.
for (let i = 0; i < 10; i++) {
  const top = 4.2 - (i + 1) * 0.4;
  box(`Bridge Step ${i + 1}`, [0.6, top, 3], [6.3 + i * 0.6, top / 2, 0], '#46515e');
}

// A few crates and two collectibles keep the artifact a playable game.
box('Crate A', [1.1, 1.1, 1.1], [7.5, 0.55, 6], '#7c5a3a', { roughness: 0.8 });
box('Crate B', [0.8, 0.8, 0.8], [8.6, 0.4, 4.8], '#8a6540', { roughness: 0.8 });
box('Crate C', [0.9, 0.9, 0.9], [-8, 0.45, -5], '#6d4f34', { roughness: 0.8 });
pickup('Deck Signal', 4, 4.2, 0);
pickup('Ground Signal', -6, 0.2, 6);

const captured = [];
const originalDocument = globalThis.document;
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;
const originalSetTimeout = globalThis.setTimeout;
globalThis.document = {
  createElement: () => ({ click() {}, remove() {} }),
  body: { appendChild() {} },
};
URL.createObjectURL = (blob) => {
  captured.push(blob);
  return 'blob:tgg-game-artifact';
};
URL.revokeObjectURL = () => {};
globalThis.setTimeout = () => 0;

let result;
try {
  result = await exportGameHTML({ filename: 'wp2-game-export-fixed.html' });
} finally {
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
  if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL;
  else delete URL.createObjectURL;
  if (originalRevokeObjectURL) URL.revokeObjectURL = originalRevokeObjectURL;
  else delete URL.revokeObjectURL;
  globalThis.setTimeout = originalSetTimeout;
}

const htmlBlob = captured.find((blob) => blob.type === 'text/html');
if (!htmlBlob) throw new Error('exportGameHTML did not produce an HTML blob.');
const html = Buffer.from(await htmlBlob.arrayBuffer());
const text = html.toString('utf8');
const checks = [
  ['scene spawn', text.includes('const SPAWN = [0,0,7];')],
  ['scene fallback', /const FALLBACK_Y = -2(?:\.0+)?;/.test(text)],
  ['grounded ledge guard', text.includes('floorAt(surfaceY,avatar.position.x,avatar.position.z,avatar.position.y,grounded,STEP_HEIGHT)')],
  ['airborne step rule', text.includes('grounded ? stepHeight : airborneStep')],
  ['authored avatar binding', text.includes('getObjectByName(PLAYER_TAG)')],
  ['follow-camera occlusion', text.includes('function occludeCamera(THREE, obstacles, target, desired')],
];
if (!result.avatarBound) throw new Error('the authored character was not bound for export');
const failed = checks.filter(([, ok]) => !ok);
if (failed.length) throw new Error(`artifact is missing: ${failed.map(([name]) => name).join(', ')}`);
if (result.spawn[0] !== 0 || result.spawn[1] !== 0 || result.spawn[2] !== 7) {
  throw new Error(`unexpected spawn ${JSON.stringify(result.spawn)}`);
}

await writeFile(OUT, html);
console.log(
  JSON.stringify(
    {
      artifact: 'artifacts/wp2-game-export-fixed.html',
      bytes: html.length,
      spawn: result.spawn,
      fallbackY: result.fallbackY,
      pickups: result.pickups,
      validation: result.validation.ok,
      warnings: result.warnings,
      avatarBound: result.avatarBound,
      playerTag: result.playerTag,
      checks: checks.map(([name]) => name),
    },
    null,
    2,
  ),
);
