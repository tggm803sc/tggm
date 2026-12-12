// Fixed local Family Garage preview contract. No persisted queue or model execution.
export const BUILD_PATH = '/__tgg/studio/build';
export const PREVIEW_PREFIX = '/__tgg/studio/preview/';
export const PREVIEW_HREF = PREVIEW_PREFIX + 'world.html';

export function parseGarageRequest(wire) {
  const ws = '[ \\t\\r\\n]*', sep = ws + ':' + ws, comma = ws + ',' + ws;
  const scene = '"scene"' + sep + '"family-garage"';
  const preset = '"preset"' + sep + '"(realistic-garage|ai)"';
  const exact = new RegExp('^' + ws + '\\{' + ws + '(?:' + scene + comma + preset + '|' +
    preset + comma + scene + ')' + ws + '\\}' + ws + '(?![\\s\\S])');
  if (typeof wire !== 'string' || wire.length > 256) return null;
  const parsed = exact.exec(wire);
  return parsed ? parsed[1] || parsed[2] : null;
}

export function createGarageBuildService({build, sourceCommit}) {
  if (typeof build !== 'function' || !/^[a-f0-9]{40}$/.test(sourceCommit)) throw new TypeError('Verified build source required');
  let running = false, artifact = null;
  return {
    get artifact() { return artifact; },
    async request(wire) {
      const preset = parseGarageRequest(wire);
      if (!preset) return {code: 400, result: {state: 'blocked', message: 'Only the reviewed Family Garage preset is supported.'}};
      if (preset === 'ai') return {code: 503, result: {state: 'blocked', message: 'The worker is not attached. Use the reviewed garage preset for a local preview.'}};
      if (running) return {code: 409, result: {state: 'busy', message: 'A local garage build is already running.'}};
      if (!artifact) {
        running = true;
        try {
          const output = await build();
          if (!output || typeof output !== 'string') throw new Error('Missing output');
          artifact = output;
        } catch {
          return {code: 500, result: {state: 'failed', message: 'The local build or garage regressions failed. Check the launcher terminal.'}};
        } finally {
          running = false;
        }
      }
      return {code: 200, result: {
        state: 'ready', scene: 'family-garage', preset: 'realistic-garage',
        source: 'curated', checks: {build: 'passed', tests: 'passed'}, sourceCommit,
        previewHref: PREVIEW_HREF,
      }};
    },
  };
}
