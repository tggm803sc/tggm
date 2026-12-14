import { defaultQualityFor } from './catalog.js';

const TARGETS = Object.freeze({
  android: Object.freeze({ label: 'Android phone', input: 'Touch first · landscape and portrait checks' }),
  desktop: Object.freeze({ label: 'Desktop PC', input: 'Keyboard and mouse · desktop viewport checks' }),
});

export function gameMakerTarget(target) {
  if (!Object.hasOwn(TARGETS, target)) return null;
  return Object.freeze({
    target, ...TARGETS[target], projectTypeId: 'game-3d', dimension: '3d',
    deviceId: target, qualityId: defaultQualityFor(target, '3d'), mode: 'new',
  });
}

// Pure data only. Creating a brief does not run or install anything.
export function gameMakerHandoff(target, rawBrief) {
  const preset = gameMakerTarget(target);
  const brief = typeof rawBrief === 'string' ? rawBrief.trim() : '';
  if (!preset || !brief || brief.length > 1600) return null;
  return {
    schema: 'tgg.android-game-maker.brief.v1', brief, projectTypeId: preset.projectTypeId,
    dimension: preset.dimension, deviceId: preset.deviceId, qualityId: preset.qualityId,
    inputReview: preset.input, workspace: 'isolated-new',
    verification: { build: 'not-run', browser: 'not-run', physicalDevice: 'not-run' },
    publish: false,
  };
}
