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

const STAGES = Object.freeze({
  preparing: 'Preparing the local garage draft…',
  testing: 'Running local garage tests…',
  runtime: 'Checking the garage runtime…',
  compiling: 'Compiling the private game preview…',
  cancelling: 'Cancellation requested. Waiting for the local builder to stop…',
});

export function buildJobHref(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(id) ? BUILD_HREF + '/' + id : null;
}

export function buildProgress(http, value, expectedId) {
  if (!buildJobHref(value?.jobId) || (expectedId !== undefined && value.jobId !== expectedId)) return null;
  if ([200, 202].includes(http) && value.state === 'running' &&
      Object.hasOwn(STAGES, value.stage)) return { active: true, text: STAGES[value.stage] };
  if (http === 200 && value.state === 'cancelled') return { text: 'The local builder confirmed cancellation. No preview was published.' };
  if (http === 200 && value.state === 'failed') return { text: 'The local garage build failed. Open the local Studio for details, or retry.' };
  const ready = buildOutcome(http, value);
  return ready.href ? ready : null;
}
