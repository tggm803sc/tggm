export const GARAGE_PRESET = Object.freeze({ scene: 'family-garage', preset: 'realistic-garage' });
export const BUILD_HREF = '/__tgg/studio/build';
export const PREVIEW_HREF = '/__tgg/studio/preview/world.html';

export const localStudio = ({ protocol, hostname }) =>
  ['http:', 'https:'].includes(protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(hostname);

export function buildOutcome(status, value) {
  if ([401, 403, 404, 405].includes(status) || value?.state === 'blocked')
    return { text: 'Local Studio is unavailable or not authorized. Open the local Studio session and retry.' };
  if (value?.state === 'busy') return { text: 'The local builder is busy. Retry when its current build finishes.' };
  if (status === 200 && value?.state === 'ready' && value.scene === GARAGE_PRESET.scene &&
    value.preset === GARAGE_PRESET.preset && value.source === 'curated' &&
    value.checks?.build === 'passed' && value.checks?.tests === 'passed' &&
    value.previewHref === PREVIEW_HREF) {
    return { text: 'Curated garage draft built. The local build and tests passed.', href: PREVIEW_HREF };
  }
  return { text: 'No verified preview was returned. Check local Studio and retry.' };
}
