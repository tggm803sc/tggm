/**
 * TGG Avatar Studio — the local-first platform.
 *
 * These tests exercise the real modules the workspace uses: the identity
 * library, the save bridge, the offline pixel tools, the portrait composer, the
 * motion timeline and the GLB path. No test mocks the studio's own logic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  FACE_RIG_CONTROLS,
  defaultAvatarConfig,
  validateAvatarConfig,
} from '../src/world/avatar-config.js';
import {
  addCharacter,
  applyCharacterToSave,
  createMemoryStorage,
  deleteCharacter,
  duplicateCharacter,
  exportCharacter,
  exportLibrary,
  importCharacters,
  loadLibrary,
  normalizeAvatar,
  renameCharacter,
  restoreCharacterVersion,
  saveLibrary,
  updateCharacter,
} from '../src/world/studio/identity-store.js';
import { STYLE_PRESETS, applyStylePreset } from '../src/world/studio/presets.js';
import {
  adjustImage,
  compositeImage,
  createImageBuffer,
  cropImage,
  nearestPaletteEntry,
  removeBackground,
  resizeImage,
  sampleRegion,
} from '../src/world/studio/image-tools.js';
import { portraitSvg, svgToPngBlob } from '../src/world/studio/portrait.js';
import {
  addCue,
  createTimeline,
  moveCue,
  removeCue,
  sampleTimeline,
  sceneTimeline,
  timelineErrors,
  timelineSummary,
} from '../src/world/studio/motion.js';
import { describeGLB, exportAvatarGLB, glbFileName } from '../src/world/studio/glb.js';

const STUDIO_FILES = [
  '../src/world/studio/identity-store.js',
  '../src/world/studio/image-tools.js',
  '../src/world/studio/portrait.js',
  '../src/world/studio/motion.js',
  '../src/world/studio/glb.js',
  '../src/world/ui/avatar-studio-platform.js',
];

const solid = (width, height, [r, g, b, a = 255]) => {
  const image = createImageBuffer(width, height);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = r;
    image.data[i + 1] = g;
    image.data[i + 2] = b;
    image.data[i + 3] = a;
  }
  return image;
};

test('the identity library persists characters in local storage', () => {
  const storage = createMemoryStorage();
  const library = loadLibrary(storage);
  assert.deepEqual(library.characters, []);

  const result = addCharacter(library, { ...defaultAvatarConfig(), name: 'Buffy', hair: 'locs' }, { name: 'Buffy' });
  assert.equal(result.ok, true, result.errors?.join('; '));
  assert.equal(saveLibrary(storage, result.library).ok, true);

  const reloaded = loadLibrary(storage);
  assert.equal(reloaded.characters.length, 1);
  assert.equal(reloaded.characters[0].name, 'Buffy');
  assert.equal(reloaded.characters[0].avatar.hair, 'locs');
  assert.equal(reloaded.activeId, reloaded.characters[0].id);
});

test('duplicate, rename, version and revert keep identity', () => {
  const start = addCharacter(loadLibrary(createMemoryStorage()), { ...defaultAvatarConfig(), name: 'Buffy' }, { name: 'Buffy' });
  const id = start.character.id;

  const renamed = renameCharacter(start.library, id, 'Buffy Vance');
  assert.equal(renamed.ok, true);
  assert.equal(renamed.library.characters[0].name, 'Buffy Vance');
  assert.equal(renamed.library.characters[0].avatar.name, 'Buffy Vance');

  const edited = updateCharacter(renamed.library, id, { ...renamed.library.characters[0].avatar, hair: 'bun' });
  assert.equal(edited.ok, true, edited.errors?.join('; '));
  assert.equal(edited.character.versions.length, 2, 'the previous appearance is archived');

  const reverted = restoreCharacterVersion(edited.library, id, 0);
  assert.equal(reverted.ok, true);
  assert.equal(reverted.character.avatar.hair, start.character.avatar.hair, 'revert restores the archived appearance');
  assert.equal(reverted.character.name, 'Buffy Vance', 'revert keeps the current name');

  const copied = duplicateCharacter(reverted.library, id);
  assert.equal(copied.ok, true);
  assert.notEqual(copied.character.id, id);
  assert.match(copied.character.name, /copy/);

  const removed = deleteCharacter(copied.library, id);
  assert.equal(removed.ok, true);
  assert.equal(removed.library.characters.length, 1);
});

test('a character round-trips through export and import JSON', () => {
  const created = addCharacter(loadLibrary(createMemoryStorage()), {
    ...defaultAvatarConfig(),
    name: 'Export Test',
    skin: 'mahogany',
    hair: 'braids',
    outfit: 'stage',
  }, { name: 'Export Test', tags: ['Lead', 'lead'] });

  const text = exportCharacter(created.character);
  const parsed = JSON.parse(text);
  assert.equal(parsed.format, 'tgg-avatar-character');
  assert.equal(parsed.character.tags[0], 'lead');

  const imported = importCharacters(text);
  assert.equal(imported.ok, true, imported.errors?.join('; '));
  assert.equal(imported.characters.length, 1);
  assert.equal(imported.characters[0].name, 'Export Test');
  assert.equal(imported.characters[0].avatar.skin, 'mahogany');
  assert.equal(imported.characters[0].avatar.hair, 'braids');
  assert.equal(imported.characters[0].avatar.faceRig.jawWidth, created.character.avatar.faceRig.jawWidth);

  const bundle = exportLibrary(created.library);
  const bundleImport = importCharacters(bundle);
  assert.equal(bundleImport.ok, true);
  assert.equal(bundleImport.characters.length, 1);
});

test('a bad character file is refused instead of partly imported', () => {
  const invalid = importCharacters(JSON.stringify({
    format: 'tgg-avatar-character',
    character: { name: 'Broken', avatar: { name: 'Broken', bodyType: 'no-such-body' } },
  }));
  assert.equal(invalid.ok, false);
  assert.match(invalid.errors[0], /body type/i);

  assert.equal(importCharacters('not json').ok, false);
  assert.equal(importCharacters('{}').ok, false);
});

test('a legacy avatar migrates with defaults and keeps its choices', () => {
  const character = normalizeAvatar({
    name: 'Legacy',
    skin: 'mahogany',
    hair: 'locs',
    outfit: 'stage',
  }, 'Legacy');
  assert.equal(character.skin, 'mahogany');
  assert.equal(character.hair, 'locs');
  assert.equal(character.outfit, 'stage');
  assert.equal(Object.keys(character.faceRig).length, Object.keys(FACE_RIG_CONTROLS).length);
  assert.equal(character.identityId, 'casual-man-cc0', 'an old save still resolves to its licensed body');
  assert.equal(validateAvatarConfig(character).ok, true);
});

test('applying a character changes the look and never the career', () => {
  const save = {
    profile: {
      name: 'Buffy',
      cash: 12500,
      reputation: 44,
      xp: 3300,
      skills: { vocals: 4 },
      avatar: { ...defaultAvatarConfig(), name: 'Buffy' },
    },
    missions: { active: 'ch2-showcase', completed: ['intro', 'm1'] },
    releases: [{ id: 'first-single', state: 'released' }],
    progress: { missionsCompleted: ['intro'] },
  };
  const created = addCharacter(loadLibrary(createMemoryStorage()), {
    ...defaultAvatarConfig(),
    name: 'Stage Look',
    hair: 'bun',
    outfit: 'stage',
  }, { name: 'Stage Look' });

  const applied = applyCharacterToSave(save, created.character);
  assert.equal(applied.ok, true, applied.errors?.join('; '));
  assert.equal(applied.save.profile.avatar.hair, 'bun');
  assert.equal(applied.save.profile.name, 'Stage Look');
  assert.equal(applied.save.profile.cash, 12500);
  assert.equal(applied.save.profile.reputation, 44);
  assert.deepEqual(applied.save.missions, save.missions);
  assert.deepEqual(applied.save.releases, save.releases);
  assert.deepEqual(applied.save.progress, save.progress);
});

test('every style preset is a valid save and keeps the name and identity', () => {
  const base = { ...defaultAvatarConfig(), name: 'Preset Test' };
  STYLE_PRESETS.forEach((preset) => {
    const applied = applyStylePreset(base, preset.id);
    assert.equal(applied.ok, true, `${preset.id}: ${applied.errors?.join('; ')}`);
    assert.equal(applied.avatar.name, 'Preset Test');
    assert.equal(applied.avatar.identityId, base.identityId);
    assert.equal(validateAvatarConfig(applied.avatar).ok, true);
  });
  assert.equal(applyStylePreset(base, 'nope').ok, false);
});

test('image adjustments are clamped and resampling keeps the image size in step', () => {
  const grey = solid(2, 2, [100, 100, 100, 255]);
  const bright = adjustImage(grey, { brightness: 100 });
  assert.equal(bright.data[0], 255, 'brightness clamps at white');
  const dark = adjustImage(grey, { brightness: -100 });
  assert.equal(dark.data[0], 0, 'brightness clamps at black');
  assert.equal(grey.data[0], 100, 'the source image is not modified');

  const resized = resizeImage(solid(2, 2, [10, 20, 30, 255]), 4, 4);
  assert.equal(resized.width, 4);
  assert.equal(resized.height, 4);
  assert.equal(resized.data[0], 10);
  assert.equal(resized.data[3], 255);

  const cropped = cropImage(solid(6, 6, [7, 8, 9, 255]), 2, 2, 3, 3);
  assert.equal(cropped.width, 3);
  assert.equal(cropped.data[0], 7);
});

test('backdrop removal cuts the connected border colour and keeps the subject', () => {
  const image = solid(5, 5, [255, 255, 255, 255]);
  for (let y = 1; y <= 3; y += 1) {
    for (let x = 1; x <= 3; x += 1) {
      const index = (y * 5 + x) * 4;
      image.data[index] = 220;
      image.data[index + 1] = 20;
      image.data[index + 2] = 20;
    }
  }
  const cut = removeBackground(image, { tolerance: 30 });
  const centre = (2 * 5 + 2) * 4;
  const corner = 0;
  assert.equal(cut.image.data[corner + 3], 0, 'the border becomes transparent');
  assert.equal(cut.image.data[centre + 3], 255, 'the subject stays opaque');
  assert.equal(cut.image.data[centre], 220, 'the subject keeps its colour');
  assert.ok(cut.percent > 0 && cut.percent < 100);
  assert.equal(cut.background, '#ffffff');
});

test('compositing and palette matching use real pixels', () => {
  const base = solid(3, 3, [0, 0, 0, 0]);
  const patch = solid(1, 1, [255, 0, 0, 255]);
  const composed = compositeImage(base, patch, 1, 1);
  const index = (1 * 3 + 1) * 4;
  assert.deepEqual([...composed.data.slice(index, index + 4)], [255, 0, 0, 255]);

  const sample = sampleRegion(solid(4, 4, [138, 83, 52, 255]), 2, 2, 1);
  assert.equal(sample.hex, '#8a5334');

  const match = nearestPaletteEntry('#8a5334', [
    { id: 'porcelain', color: '#f5e6d3' },
    { id: 'umber', color: '#8a5334' },
    { id: 'dark', color: '#2a1e15' },
  ]);
  assert.equal(match.id, 'umber');
});

test('the portrait is deterministic, expression-aware and has no photo claim', () => {
  const avatar = { ...defaultAvatarConfig(), name: 'Buffy', eyes: 'green', hair: 'curls' };
  const first = portraitSvg(avatar, { background: 'studio', lighting: 'key', framing: 'medium' });
  const second = portraitSvg(avatar, { background: 'studio', lighting: 'key', framing: 'medium' });
  assert.equal(first, second);
  assert.match(first, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.match(first, /viewBox="0 0 600 720"/);
  assert.match(first, /data-expression="neutral"/);
  assert.match(first, /<title>TGG portrait/);
  assert.match(first, /fill="url\(#bg\)"/);

  const surprised = portraitSvg(avatar, { expression: 'surprised' });
  assert.match(surprised, /data-expression="surprised"/);
  assert.notEqual(surprised, first);

  const transparent = portraitSvg(avatar, { background: 'transparent' });
  assert.equal(transparent.includes('fill="url(#bg)"'), false, 'transparent portraits draw no backdrop');

  const named = portraitSvg(avatar, { name: 'Buffy <script>' });
  assert.equal(named.includes('<script>'), false, 'names are escaped into the SVG');
});

test('PNG export refuses outside a browser instead of faking a file', async () => {
  await assert.rejects(() => svgToPngBlob('<svg/>'), /needs a browser/);
});

test('the motion timeline samples visemes and refuses bad data', () => {
  let timeline = createTimeline({
    duration: 2,
    expression: 'smile',
    cues: [{ at: 0, viseme: 'rest' }, { at: 1, viseme: 'AA' }],
  });
  const start = sampleTimeline(timeline, 0);
  assert.equal(start.id, 'rest');
  const middle = sampleTimeline(timeline, 0.95);
  assert.ok(middle.jaw > 0 && middle.jaw < 0.62, 'cues crossfade into the next shape');
  const end = sampleTimeline(timeline, 1);
  assert.equal(end.id, 'AA');
  assert.equal(end.expression, 'smile');

  const added = addCue(timeline, { at: 1.5, viseme: 'O' });
  assert.equal(added.ok, true);
  assert.equal(timelineSummary(added.timeline).cues, 3);

  const moved = moveCue(added.timeline, 1, 1.25);
  assert.equal(moved.ok, true);
  assert.equal(moved.timeline.cues[1].at, 1.25);

  const removed = removeCue(moved.timeline, 0);
  assert.equal(removed.ok, true);
  assert.equal(removed.timeline.cues.length, 2);

  assert.equal(addCue(timeline, { at: 0, viseme: 'NOPE' }).ok, false);
  assert.equal(removeCue(timeline, 99).ok, false);
  assert.deepEqual(timelineErrors({ duration: 0, cues: [] }).length > 0, true);

  const scene = sceneTimeline('performance');
  assert.equal(scene.duration, 5);
  assert.ok(scene.cues.length > 3);
});

test('GLB containers are described honestly and junk is rejected', () => {
  assert.equal(describeGLB(new Uint8Array([1, 2, 3])).ok, false);
  assert.match(describeGLB(new Uint8Array(32)).errors[0], /magic|empty/i);
  assert.equal(glbFileName('Buffy Vance!!'), 'buffy-vance-studio.glb');
  assert.equal(glbFileName(''), 'tgg-character-studio.glb');
});

test('the core studio modules contain no network calls or provider keys', () => {
  const forbidden = [/\bfetch\s*\(/, /XMLHttpRequest/, /api[_-]?key/i, /GEMINI/i, /openai/i, /https?:\/\/(?!www\.w3\.org)/i];
  STUDIO_FILES.forEach((relative) => {
    const source = readFileSync(new URL(relative, import.meta.url), 'utf8');
    forbidden.forEach((pattern) => {
      const match = source.match(pattern);
      assert.equal(match, null, `${relative} contains ${match?.[0]}`);
    });
  });
});

test('a real GLB export can be reopened and verified', { timeout: 180000 }, async () => {
  // The exporter writes GLB through FileReader; Node has the APIs but not the
  // constructor. This shim is only for the Node test — the browser has both.
  class NodeFileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.();
      });
    }

    readAsDataURL(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString('base64')}`;
        this.onloadend?.();
      });
    }
  }
  const hadDocument = 'document' in globalThis;
  globalThis.FileReader = NodeFileReader;
  globalThis.document = {};
  try {
    const result = await exportAvatarGLB(
      { ...defaultAvatarConfig(), name: 'Export Test', identityId: 'studio-2026', bodySource: 'procedural' },
      { profile: 'pc', name: 'Export Test' },
    );
    assert.equal(result.ok, true, result.error || (result.errors || []).join('; '));
    assert.ok(result.buffer.byteLength > 20000, `GLB too small: ${result.buffer.byteLength} bytes`);
    assert.equal(result.version, 2);
    assert.ok(result.meshes > 0);
    assert.ok(result.triangles > 0);
    assert.equal(result.filename, 'export-test-studio.glb');
    assert.ok(result.validation?.ok, (result.validation?.errors || []).join('; '));

    const reopened = describeGLB(result.buffer);
    assert.equal(reopened.ok, true, reopened.errors.join('; '));
    assert.equal(reopened.bytes, result.buffer.byteLength);
    assert.ok(reopened.materials > 0);
  } finally {
    delete globalThis.FileReader;
    if (!hadDocument) delete globalThis.document;
  }
});
