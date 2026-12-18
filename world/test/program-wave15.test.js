/**
 * Wave 15 — shadow descriptors/cascades, spot cookies and area lights.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupStudio } from '../test-support/studio-harness.js';
import { view } from '../src/core/scene.js';
import { insertSerialized, loadLocal, saveLocal, serializeObjectForLibrary } from '../src/core/project.js';
import {
  addLight,
  applyLightSettings,
  clearSpotCookie,
  createLight,
  rectAreaLightSupportReport,
  setSpotCookie,
  spotCookieInfo,
} from '../src/create/lights.js';
import {
  SHADOW_LIMITS,
  applyShadowSettings,
  cascadeSplits,
  normalizeShadowSettings,
  shadowReport,
  shadowSettings,
  validateShadowSettings,
} from '../src/create/shadow-settings.js';

const PNG_1X1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';

beforeEach(() => {
  setupStudio();
});

test('directional lights start with a readable shadow descriptor', () => {
  const light = createLight('directional');
  assert.ok(light.shadow);
  assert.equal(light.shadow.mapSize.x, 1024);
  const settings = shadowSettings(light);
  assert.equal(settings.cascades, 1);
  assert.equal(settings.extent, 8);
  assert.equal(settings.far, 40);
  const report = shadowReport(light);
  assert.equal(report.castShadow, true);
  assert.equal(report.renderedCascades, 1);
  assert.equal(report.splits.length, 1);
  assert.equal(report.splits[0], 40);
  assert.match(report.note, /one shadow map per light/);
  assert.equal(shadowSettings(createLight('ambient')), null);
  assert.equal(shadowReport(createLight('ambient')).castShadow, false);
});

test('shadow settings validate and normalize to the supported range', () => {
  assert.equal(validateShadowSettings({}).ok, true);
  assert.equal(validateShadowSettings(null).ok, false);
  const invalid = validateShadowSettings({ mapSize: 1000, cascades: 5, bias: 2, near: 5, far: 1, extent: 0 });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.length >= 4, invalid.errors.join(' '));
  assert.match(invalid.errors.join(' '), /power of two/);

  const normalized = normalizeShadowSettings({ mapSize: 3000, cascades: 9, splitLambda: 3, extent: 500, near: 8, far: 4 });
  assert.equal(normalized.mapSize, SHADOW_LIMITS.mapSize[1]);
  assert.equal(normalized.cascades, SHADOW_LIMITS.cascades[1]);
  assert.equal(normalized.splitLambda, 1);
  assert.equal(normalized.extent, SHADOW_LIMITS.extent[1]);
  assert.ok(normalized.far > normalized.near);
});

test('applying a shadow descriptor drives the map, camera and cascade report', () => {
  const light = createLight('directional', { castShadow: true });
  applyShadowSettings(light, {
    mapSize: 2048,
    bias: -0.002,
    normalBias: 0.03,
    radius: 3,
    cascades: 4,
    splitLambda: 0.7,
    extent: 20,
    near: 0.2,
    far: 120,
  });
  assert.equal(light.shadow.mapSize.x, 2048);
  assert.equal(light.shadow.bias, -0.002);
  assert.equal(light.shadow.normalBias, 0.03);
  assert.equal(light.shadow.radius, 3);
  assert.equal(light.shadow.camera.left, -20);
  assert.equal(light.shadow.camera.right, 20);
  assert.equal(light.shadow.camera.far, 120);
  const report = shadowReport(light);
  assert.equal(report.cascades, 4);
  assert.equal(report.splits.length, 4);
  report.splits.forEach((split, index) => {
    if (index > 0) assert.ok(split > report.splits[index - 1], 'splits increase');
    assert.ok(split <= 120);
  });
  assert.equal(shadowSettings(light).extent, 20);
});

test('cascade splits blend logarithmic and uniform distances', () => {
  const uniform = cascadeSplits({ cascades: 3, splitLambda: 0, near: 1, far: 100 });
  assert.deepEqual(uniform, [34, 67, 100]);
  const logarithmic = cascadeSplits({ cascades: 3, splitLambda: 1, near: 1, far: 100 });
  assert.ok(logarithmic[0] < uniform[0], 'log split hugs the near plane');
  assert.equal(cascadeSplits({ cascades: 9, near: 1, far: 10 }).length, SHADOW_LIMITS.cascades[1]);
  assert.deepEqual(cascadeSplits({ cascades: 1, near: 0.5, far: 40 }), [40]);
});

test('spot cookies attach to the light map and can be cleared', () => {
  const spot = createLight('spot');
  const applied = setSpotCookie(spot, PNG_1X1, { name: 'gobo.png' });
  assert.equal(applied.ok, true, applied.message);
  assert.ok(spot.map, 'light.map carries the cookie');
  const info = spotCookieInfo(spot);
  assert.equal(info.hasCookie, true);
  assert.equal(info.name, 'gobo.png');
  assert.equal(info.width, 1);
  assert.equal(info.height, 1);
  assert.equal(spot.map.userData.dataUrl, PNG_1X1);

  assert.equal(spotCookieInfo(createLight('point')).hasCookie, false);
  assert.equal(setSpotCookie(spot, 'not-an-image').ok, false);
  assert.equal(setSpotCookie(createLight('point'), PNG_1X1).ok, false);

  const cleared = clearSpotCookie(spot);
  assert.equal(cleared.ok, true);
  assert.equal(spot.map, null);
  assert.equal(spotCookieInfo(spot).hasCookie, false);
  assert.equal(clearSpotCookie(spot).ok, false);
});

test('area lights are real RectAreaLights with editable size', () => {
  const area = createLight('rectArea', { width: 3, height: 1.5, intensity: 8 });
  assert.equal(area.isRectAreaLight, true);
  assert.equal(area.width, 3);
  assert.equal(area.height, 1.5);
  assert.equal(area.intensity, 8);
  assert.equal(area.castShadow, false, 'area lights cannot cast shadows');
  assert.equal(area.shadow, undefined);
  assert.equal(rectAreaLightSupportReport().initialized, true);

  applyLightSettings(area, { width: 30, height: 0 });
  assert.equal(area.width, 20);
  assert.equal(area.height, 0.1);
});

test('shadow, cookie and area settings survive library and project round-trips', () => {
  const sun = addLight('directional', { name: 'Sun Key' });
  applyShadowSettings(sun, { mapSize: 2048, bias: -0.0015, cascades: 3, splitLambda: 0.65, extent: 18, far: 90 });
  const spot = addLight('spot', { name: 'Gobo Spot' });
  setSpotCookie(spot, PNG_1X1, { name: 'gobo.png' });
  const area = addLight('rectArea', { name: 'Softbox', width: 2.5, height: 1.2 });

  const sunPayload = serializeObjectForLibrary(sun);
  assert.equal(sunPayload.light.shadow.mapSize, 2048);
  assert.equal(sunPayload.light.shadow.cascades, 3);
  assert.equal(sunPayload.light.shadow.extent, 18);
  const restoredSun = insertSerialized(sunPayload);
  assert.equal(restoredSun.isDirectionalLight, true);
  assert.equal(restoredSun.shadow.mapSize.x, 2048);
  assert.equal(restoredSun.shadow.bias, -0.0015);
  assert.equal(restoredSun.userData.shadowCascades, 3);
  assert.equal(restoredSun.shadow.camera.right, 18);
  assert.equal(restoredSun.shadow.camera.far, 90);

  const spotPayload = serializeObjectForLibrary(spot);
  assert.equal(spotPayload.light.cookie.name, 'gobo.png');
  assert.ok(spotPayload.light.cookie.dataUrl.startsWith('data:image/png'));
  const restoredSpot = insertSerialized(spotPayload);
  assert.equal(restoredSpot.isSpotLight, true);
  assert.equal(spotCookieInfo(restoredSpot).hasCookie, true);
  assert.equal(restoredSpot.map.userData.dataUrl, PNG_1X1);

  const areaPayload = serializeObjectForLibrary(area);
  assert.equal(areaPayload.light.kind, 'RectAreaLight');
  assert.equal(areaPayload.light.width, 2.5);
  const restoredArea = insertSerialized(areaPayload);
  assert.equal(restoredArea.isRectAreaLight, true, 'no PointLight fallback');
  assert.equal(restoredArea.width, 2.5);
  assert.equal(restoredArea.height, 1.2);

  assert.equal(saveLocal().ok, true);
  assert.equal(loadLocal().ok, true);
  const reloadedArea = view.world.children.find((node) => node.isRectAreaLight);
  assert.ok(reloadedArea, 'area light restored from the project document');
  assert.equal(reloadedArea.width, 2.5);
  const reloadedSun = view.world.children.find((node) => node.isDirectionalLight && node.shadow.mapSize.x === 2048);
  assert.ok(reloadedSun, 'shadow settings restored from the project document');
  assert.equal(reloadedSun.userData.shadowCascades, 3);
  const reloadedSpot = view.world.children.find((node) => node.isSpotLight && node.map);
  assert.ok(reloadedSpot, 'spot cookie restored from the project document');
});
