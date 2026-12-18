/**
 * The standalone game exporter uses the shared GLB builder, so shader fallbacks,
 * validation and omission warnings match the normal export path.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { app } from '../src/core/state.js';
import { view } from '../src/core/scene.js';
import { applyShaderAsset, createShaderGraphAsset, starterGraph } from '../src/vfx/shader-graph.js';
import { SURFACE_PROBE_SOURCE, buildGameGLB, exportGameHTML } from '../src/game/exporter.js';
import { PLAYER_CAPSULE, tagAuthoredAvatar } from '../src/game/avatar.js';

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

beforeEach(() => {
  setupStudio();
});

function glbJson(buffer) {
  const view = new DataView(buffer);
  const jsonLength = view.getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
}

function addGameWorld() {
  const graph = starterGraph('Game Export Graph');
  graph.nodes.find((node) => node.type === 'color').params.color = '#ff0044';
  const graphMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial());
  graphMesh.name = 'Game Shader Prop';
  const applied = applyShaderAsset(graphMesh, createShaderGraphAsset(graph).payload);
  assert.equal(applied.ok, true, applied.message);
  view.world.add(graphMesh);

  const plain = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
  plain.name = 'Game Plain Prop';
  view.world.add(plain);

  const customShader = new THREE.ShaderMaterial({
    name: 'Game Legacy Shader',
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 1.0, 0.0, 1.0); }',
  });
  const customMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), customShader);
  customMesh.name = 'Game Custom Shader Mesh';
  view.world.add(customMesh);

  const pointGeometry = new THREE.BufferGeometry();
  pointGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
  const points = new THREE.Points(pointGeometry, new THREE.PointsMaterial());
  points.name = 'Game Points';
  view.world.add(points);

  const pickup = new THREE.Group();
  pickup.name = 'Game Pickup';
  pickup.userData.gameTag = 'pickup';
  pickup.position.set(2, 0, 0);
  pickup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.25), new THREE.MeshStandardMaterial({ color: '#22ccff' })));
  view.world.add(pickup);

  return { graphMesh, plain, customMesh, customShader, points, pickup };
}

test('game GLB uses the shared shader fallback and reports omissions, not pickups', async () => {
  const { graphMesh, customMesh, points, pickup } = addGameWorld();
  const liveMaterial = graphMesh.material;

  const built = await buildGameGLB();
  assert.equal(built.ok, true, built.message);
  assert.equal(built.materialReport.shaderFallbacks.length, 1);
  assert.equal(built.materialReport.shaderFallbacks[0].object, 'Game Shader Prop');
  assert.equal(built.materialReport.skipped.shaderMeshes.length, 1);
  assert.equal(built.materialReport.skipped.points.length, 1);
  assert.equal(built.warnings.length, 3);
  assert.match(built.warnings[0], /Game Shader Prop/);
  assert.match(built.warnings[0], /PBR fallback/);
  assert.match(built.warnings[1], /Game Custom Shader Mesh/);
  assert.match(built.warnings[1], /skipped from GLB export/);
  assert.match(built.warnings[2], /Game Points/);
  assert.doesNotMatch(built.warnings.join(' '), /Game Pickup/, 'pickups are intentionally recreated by the game');
  assert.equal(built.validation.ok, true);
  const json = glbJson(built.data);
  const materialNames = (json.materials || []).map((material) => material.name);
  assert.ok(materialNames.some((name) => /Game Export Graph \(PBR fallback\)/.test(name)), 'fallback material is in the GLB');
  assert.ok(!materialNames.some((name) => /Game Legacy Shader/.test(name)), 'custom shader material is omitted');
  const nodeNames = (json.nodes || []).map((node) => node.name || '');
  assert.ok(nodeNames.some((name) => /Game.Shader.Prop/.test(name)), 'shader mesh is exported');
  assert.ok(!nodeNames.some((name) => /Game.Pickup/.test(name)), 'pickup is recreated by the controller, not baked');

  assert.equal(graphMesh.material, liveMaterial, 'live shader material restored');
  assert.equal(graphMesh.material.isShaderMaterial, true);
  assert.equal(customMesh.visible, true);
  assert.equal(points.visible, true);
  assert.equal(pickup.visible, true, 'pickup visibility restored after the build');
});

function surfaceRuntime() {
  return new Function(`${SURFACE_PROBE_SOURCE} return { createSurfaceProbe, collectibleBaseY, floorAt };`)();
}

test('terrain-aware spawn and collectible heights use the probed surface', () => {
  const { createSurfaceProbe, collectibleBaseY } = surfaceRuntime();
  const root = new THREE.Group();
  const terrain = new THREE.Mesh(new THREE.BoxGeometry(10, 2, 10), new THREE.MeshStandardMaterial());
  terrain.position.y = 3;
  root.add(terrain);

  // A skinned character above the terrain must not become the spawn surface.
  const skinned = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial());
  skinned.isSkinnedMesh = true;
  skinned.position.y = 20;
  root.add(skinned);

  const probe = createSurfaceProbe(THREE, root);
  const top = probe(0, 0);
  assert.ok(Math.abs(top - 4) < 1e-6, `expected the terrain surface at 4, got ${top}`);
  assert.equal(probe(20, 0), 0, 'off-terrain probes use the default fallback');
  assert.ok(Math.abs(collectibleBaseY(0.4, top) - 4.65) < 1e-6, 'collectibles rise above the surface');
  assert.equal(collectibleBaseY(9, top), 9, 'authored heights above the surface are kept');
  assert.ok(Math.abs(collectibleBaseY(0.4, 0) - 0.65) < 1e-6, 'no surface keeps the default hover');
});

test('terrain holes fall through to the floor below or the configured fallback', () => {
  const { createSurfaceProbe } = surfaceRuntime();
  const ring = new THREE.Mesh(new THREE.RingGeometry(2, 5, 32), new THREE.MeshStandardMaterial());
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 3;

  const openHole = new THREE.Group();
  openHole.add(ring);
  const openProbe = createSurfaceProbe(THREE, openHole);
  assert.equal(openProbe(0, 0), 0, 'an empty hole uses the default fallback');
  assert.ok(Math.abs(openProbe(3.5, 0.5) - 3) < 1e-6, 'the rim is still a surface');

  const floor = new THREE.Mesh(new THREE.BoxGeometry(20, 2, 20), new THREE.MeshStandardMaterial());
  floor.position.y = 0; // top at y=1, below the hole
  const flooredHole = new THREE.Group();
  flooredHole.add(ring.clone(), floor);
  const floorProbe = createSurfaceProbe(THREE, flooredHole);
  assert.ok(Math.abs(floorProbe(0, 0) - 1) < 1e-6, 'a hole over a floor falls through to the floor');
});

test('walking off the scene surface is a real fall, while an empty scene keeps its fallback floor', () => {
  const { createSurfaceProbe } = surfaceRuntime();
  const root = new THREE.Group();
  const stage = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, 4), new THREE.MeshStandardMaterial());
  stage.position.y = 0.1;
  root.add(stage);

  const probe = createSurfaceProbe(THREE, root);
  assert.equal(probe.hasSurface(0, 0, 0.2, 0.6), true, 'the stage is a floor');
  assert.equal(probe.hasSurface(8, 0, 0.2, 0.6), false, 'off the stage there is no floor');
  assert.equal(probe.hasSurface(0, 0, -30, 0.6), false, 'below the stage there is no floor');

  const empty = new THREE.Group();
  const emptyProbe = createSurfaceProbe(THREE, empty);
  assert.equal(emptyProbe.hasSurface(8, 0, 0.2, 0.6), true, 'an empty scene keeps the fallback world');
});

test('overlapping surfaces use the topmost hit', () => {
  const { createSurfaceProbe } = surfaceRuntime();
  const root = new THREE.Group();
  const lower = new THREE.Mesh(new THREE.BoxGeometry(10, 2, 10), new THREE.MeshStandardMaterial());
  lower.position.y = 1; // top at y=2
  const upper = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 4), new THREE.MeshStandardMaterial());
  upper.position.y = 5; // top at y=6
  root.add(lower, upper);

  const probe = createSurfaceProbe(THREE, root);
  assert.ok(Math.abs(probe(0, 0) - 6) < 1e-6, 'the higher overlapping surface wins');
  assert.ok(Math.abs(probe(4, 4) - 2) < 1e-6, 'outside the overlap the lower surface remains');
});

test('walking under an overhead surface keeps the floor below the step height', () => {
  const { createSurfaceProbe } = surfaceRuntime();
  const root = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.BoxGeometry(20, 2, 20), new THREE.MeshStandardMaterial());
  ground.position.y = -1; // top at y=0
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 8), new THREE.MeshStandardMaterial());
  bridge.position.y = 4; // top at y=4.2
  const step = new THREE.Mesh(new THREE.BoxGeometry(2, 0.4, 2), new THREE.MeshStandardMaterial());
  step.position.set(3, 0.2, 0); // top at y=0.4
  root.add(ground, bridge, step);

  const probe = createSurfaceProbe(THREE, root, -6);
  assert.ok(Math.abs(probe(0, 0) - 4.2) < 1e-6, 'the topmost probe still sees the bridge');
  assert.ok(Math.abs(probe(0, 0, 0, 0.6) - 0) < 1e-6, 'the ground wins under the bridge');
  assert.ok(Math.abs(probe(0, 0, 1, 0.6) - 0) < 1e-6, 'a jump below the bridge does not snap onto its roof');
  assert.ok(Math.abs(probe(3, 0, 0, 0.6) - 0.4) < 1e-6, 'a step within the step height is walkable');
  assert.ok(Math.abs(probe(0, 0, 4.2, 0) - 4.2) < 1e-6, 'standing on the bridge keeps its top');
  assert.ok(Math.abs(probe.nearest(0, 0, 0) - 0) < 1e-6, 'a spawn nearest the ground stays under the bridge');
  assert.ok(Math.abs(probe.nearest(0, 0, 4.2) - 4.2) < 1e-6, 'a spawn at the deck stays on the bridge');
});

test('falling past a roof is not caught by the walking step allowance', () => {
  const { createSurfaceProbe, floorAt } = surfaceRuntime();
  const root = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.BoxGeometry(20, 2, 20), new THREE.MeshStandardMaterial());
  ground.position.y = -1; // top at y=0
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 8), new THREE.MeshStandardMaterial());
  bridge.position.y = 4; // top at y=4.2
  root.add(ground, bridge);

  const probe = createSurfaceProbe(THREE, root, -6);
  // The walking allowance alone would lift a faller back onto the roof.
  assert.ok(Math.abs(probe(0, 0, 3.9, 0.6) - 4.2) < 1e-6, 'the step allowance reaches the roof');
  const falling = floorAt(probe, 0, 0, 3.9, false, 0.6);
  assert.ok(Math.abs(falling.floorY - 0) < 1e-6, 'an airborne faller keeps the ground floor');
  assert.equal(falling.grounded, false, 'an airborne faller stays ungrounded');

  // Walking off the deck drops the floor below the feet and clears grounded.
  const ledge = floorAt(probe, 5, 0, 4.2, true, 0.6);
  assert.ok(Math.abs(ledge.floorY - 0) < 1e-6, 'off the deck the floor is the ground');
  assert.equal(ledge.grounded, false, 'walking off a ledge clears grounded');

  // Simulate the fall: it never moves upward or lands on the roof.
  let feet = 3.9;
  let vy = 0;
  let grounded = false;
  for (let frame = 0; frame < 240; frame++) {
    const step = floorAt(probe, 0, 0, feet, grounded, 0.6);
    grounded = step.grounded;
    vy -= 13 / 60;
    const next = feet + vy / 60;
    assert.ok(next <= feet + 1e-9, 'the fall never snaps upward');
    feet = next;
    if (feet <= step.floorY) {
      feet = step.floorY;
      vy = 0;
      grounded = true;
    }
  }
  assert.ok(Math.abs(feet - 0) < 1e-6, `the fall lands on the ground below the roof, got ${feet}`);
  assert.equal(grounded, true);
});

test('true voids use the embedded scene fallback instead of zero', () => {
  const { createSurfaceProbe } = surfaceRuntime();
  const root = new THREE.Group();
  const platform = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 4), new THREE.MeshStandardMaterial());
  platform.position.set(6, 10, 0); // top at y=11
  root.add(platform);

  const probe = createSurfaceProbe(THREE, root, -6);
  assert.equal(probe(0, 0), -6, 'the top probe uses the scene fallback');
  assert.equal(probe(0, 0, 0, 0.6), -6, 'the walkable probe uses the scene fallback');
  assert.equal(probe(6, 0, 10, 0), -6, 'a surface above the reference is not a floor');
  assert.equal(probe(6, 0, 11, 0), 11, 'the platform is a floor when the reference reaches it');
  assert.equal(probe.nearest(0, 0, 0), -6, 'the nearest-surface probe uses the scene fallback');
});

test('the authored character is tagged for export and its GLB node survives', async () => {
  const tagged = tagAuthoredAvatar(view.world);
  assert.equal(tagged.ok, true);
  assert.equal(tagged.node.name, PLAYER_CAPSULE.tagName);

  const built = await buildGameGLB();
  assert.equal(built.ok, true, built.message);
  const nodeNames = (glbJson(built.data).nodes || []).map((node) => node.name || '');
  assert.ok(nodeNames.includes(PLAYER_CAPSULE.tagName), `GLB nodes: ${nodeNames.join(', ')}`);

  tagged.restore();
  assert.equal(tagged.node.name, 'Nova', 'the live scene name is restored after export');
});

async function captureExport(options) {
  const originalDocument = globalThis.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalSetTimeout = globalThis.setTimeout;
  let capturedBlob = null;
  globalThis.document = {
    createElement: () => ({ click() {}, remove() {} }),
    body: { appendChild() {} },
  };
  URL.createObjectURL = (blob) => {
    capturedBlob = blob;
    return 'blob:tgg-game-test';
  };
  URL.revokeObjectURL = () => {};
  globalThis.setTimeout = () => 0;
  try {
    const result = await exportGameHTML(options);
    return { result, html: capturedBlob ? await capturedBlob.text() : '' };
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL;
    else delete URL.createObjectURL;
    if (originalRevokeObjectURL) URL.revokeObjectURL = originalRevokeObjectURL;
    else delete URL.revokeObjectURL;
    globalThis.setTimeout = originalSetTimeout;
  }
}

test('the exported game binds the authored character and occludes the camera', async () => {
  addGameWorld();
  const { result, html } = await captureExport({ filename: 'binding-test.html' });
  assert.equal(result.avatarBound, true);
  assert.equal(result.playerTag, PLAYER_CAPSULE.tagName);
  assert.match(html, new RegExp(`const PLAYER_TAG = "${PLAYER_CAPSULE.tagName}";`));
  assert.match(html, /getObjectByName\(PLAYER_TAG\)/);
  assert.match(html, /avatar\.userData\.bound=PLAYER_TAG;/);
  assert.match(html, /id="diag"/);
  assert.match(html, /e\.code==='KeyH'/);
  assert.match(html, /PICKUP_RADIUS\.toFixed\(2\)/);
  assert.match(html, /body\.visible=false; visor\.visible=false;/);
  assert.match(html, /function occludeCamera\(THREE, obstacles, target, desired/);
  assert.match(html, /occludeCamera\(THREE, sceneMeshes, target, desired\)/);
  assert.match(html, /const sceneMeshes=\[\];/);
  assert.match(html, /id="loading"/);
  assert.match(html, /loadingEl\.classList\.add\('done'\)/);
  assert.match(html, /id="pause"/);
  assert.match(html, /function setPaused\(next\)/);
  assert.match(html, /e\.code==='Escape'\|\|e\.code==='KeyP'/);
  assert.match(html, /id="error"/);
  assert.match(html, /id="retryBtn"/);
  assert.match(html, /function pickupDistance\(a, b\)/);
  assert.match(html, /pickupDistance\(g\.position,avatar\.position\)/);
  assert.match(html, /const GAME_SETTINGS = \{/);
  assert.match(html, /id="lookSensitivity"/);
  assert.match(html, /id="showHints"/);
  assert.match(html, /const MOBILE_QUALITY=\{"profile":"mobile"/);
  assert.match(html, /matchMedia\('\(pointer:coarse\)'\)\.matches\|\|innerWidth<760/);
  assert.match(html, /id="interact"/);
  assert.match(html, /Signal node · /);
  assert.match(html, /function saveCheckpoint\(\)/);
  assert.match(html, /function restoreCheckpoint\(\)/);
  assert.match(html, /id="winStats"/);
  assert.match(html, /id="time"/);
  assert.match(html, /surfaceY\.hasSurface\(avatar\.position\.x,avatar\.position\.z,avatar\.position\.y,floorStep\)/);
  assert.match(html, /if\(avatar\.position\.y < SPAWN\[1\]-25\)\{/);
  assert.match(html, /respawns\+\+/);
  assert.deepEqual(result.manifest.hud.pauseKeys, ['Escape', 'KeyP']);
  assert.ok(result.budget.meshes > 0);
  assert.ok(result.budget.glbBytes > 0);
});

test('export warnings can cancel before download and expose the budget', async () => {
  addGameWorld();
  let seen = null;
  const { result, html } = await captureExport({
    confirmWarnings: (warnings, budget) => {
      seen = { warnings, budget };
      return false;
    },
  });
  assert.equal(result.cancelled, true);
  assert.equal(html, '');
  assert.ok(seen.warnings.length > 0);
  assert.ok(seen.budget.meshes > 0);
});

test('the configured spawn point overrides the first character in the export', async () => {
  addGameWorld();
  app.project.game = { spawn: [2.5, 0.25, -3.5] };
  const { result, html } = await captureExport({ filename: 'spawn-test.html' });
  assert.deepEqual(result.spawn, [2.5, 0.25, -3.5]);
  assert.deepEqual(result.manifest.scene.spawn, [2.5, 0.25, -3.5]);
  assert.match(html, /const SPAWN = \[2\.5,0\.25,-3\.5\];/);
});

test('the active point from a multiple-spawn list is exported', async () => {
  addGameWorld();
  app.project.game = {
    spawns: [
      { name: 'Entrance', spawn: [1, 0, 2] },
      { name: 'Stage', spawn: [4.5, 0.5, -6] },
    ],
    spawnIndex: 1,
  };
  const { result, html } = await captureExport({ filename: 'spawns-test.html' });
  assert.deepEqual(result.spawn, [4.5, 0.5, -6]);
  assert.match(html, /const SPAWN = \[4\.5,0\.5,-6\];/);
});

test('the exported inline game module parses as JavaScript', async () => {
  addGameWorld();
  const { html } = await captureExport({ filename: 'syntax-test.html' });
  const source = html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(source, 'the export carries one inline module');
  const dataUrl = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
  await assert.rejects(import(dataUrl), (error) => {
    assert.notEqual(error.name, 'SyntaxError', `exported module has a syntax error: ${error.message}`);
    return true;
  });
});

test('exportGameHTML returns the shared validation and warning report', async () => {
  addGameWorld();
  const voidFloor = new THREE.Mesh(new THREE.BoxGeometry(20, 2, 20), new THREE.MeshStandardMaterial());
  voidFloor.position.y = -10; // scene floor at -11
  view.world.add(voidFloor);
  const originalDocument = globalThis.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalSetTimeout = globalThis.setTimeout;
  globalThis.document = {
    createElement: () => ({ click() {}, remove() {} }),
    body: { appendChild() {} },
  };
  let capturedBlob = null;
  URL.createObjectURL = (blob) => {
    capturedBlob = blob;
    return 'blob:tgg-game-test';
  };
  URL.revokeObjectURL = () => {};
  globalThis.setTimeout = () => 0;
  try {
    const result = await exportGameHTML({ filename: 'game-test.html' });
    assert.equal(result.ok, true);
    assert.equal(result.filename, 'game-test.html');
    assert.ok(result.size > 1000);
    assert.equal(result.pickups, 1);
    assert.equal(result.validation.ok, true);
    assert.equal(result.warnings.length, 3);
    assert.equal(result.materialReport.shaderFallbacks.length, 1);
    assert.match(result.warnings[0], /PBR fallback/);
    assert.deepEqual(result.spawn, [0, 0, 0], 'spawn follows the scene character');
    assert.ok(Math.abs(result.fallbackY + 11) < 1e-6, 'fallback follows the scene bounds');
    const exportedHtml = await capturedBlob.text();
    assert.match(exportedHtml, /const SPAWN = \[0,0,0\];/);
    assert.match(exportedHtml, /const FALLBACK_Y = -11;/);
    assert.match(exportedHtml, /let surfaceY=\(\)=>FALLBACK_Y;/);
    assert.match(exportedHtml, /surfaceY=createSurfaceProbe\(THREE, gltf\.scene, FALLBACK_Y\)/);
    assert.match(exportedHtml, /surfaceY\.nearest\(SPAWN\[0\],SPAWN\[2\],SPAWN\[1\]\)/);
    assert.match(exportedHtml, /surfaceY\.hasSurface\(avatar\.position\.x,avatar\.position\.z,avatar\.position\.y,floorStep\)/);
    assert.match(exportedHtml, /const step=hasFloor\?floorAt\(surfaceY,avatar\.position\.x,avatar\.position\.z,avatar\.position\.y,grounded,STEP_HEIGHT\):\{floorY:-Infinity,grounded:false\}/);
    assert.match(exportedHtml, /grounded=step\.grounded;/);
    assert.match(exportedHtml, /if\(avatar\.position\.y<=step\.floorY\)/);
    assert.match(exportedHtml, /if\(avatar\.position\.y < SPAWN\[1\]-25\)\{/);
    assert.match(exportedHtml, /respawns\+\+/);
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL;
    else delete URL.createObjectURL;
    if (originalRevokeObjectURL) URL.revokeObjectURL = originalRevokeObjectURL;
    else delete URL.revokeObjectURL;
    globalThis.setTimeout = originalSetTimeout;
  }
});
