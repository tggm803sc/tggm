import { randomUUID } from 'node:crypto';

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

const STAGES = Object.freeze(['preparing', 'testing', 'runtime', 'compiling']);

export function createGarageBuildService({build, sourceCommit}) {
  if (typeof build !== 'function' || !/^[a-f0-9]{40}$/.test(sourceCommit)) throw new TypeError('Verified build source required');
  let job = null, closed = false;

  function resultFor(current) {
    const common = {jobId: current.id, state: current.state, stage: current.stage};
    if (current.state === 'ready') return {...common, scene: 'family-garage', preset: 'realistic-garage',
      source: 'curated', checks: {build: 'passed', tests: 'passed'}, sourceCommit, previewHref: PREVIEW_HREF};
    return current.message ? {...common,message:current.message} : common;
  }

  async function run(current) {
    const signal=current.controller.signal;
    try {
      signal.throwIfAborted();
      const artifact=await build({
        signal,
        checkpoint(stage) {
          signal.throwIfAborted();
          if (STAGES.indexOf(stage) !== STAGES.indexOf(current.stage)+1) throw new Error('Unexpected build stage');
          current.stage=stage;
        },
      });
      signal.throwIfAborted();
      if (!artifact || typeof artifact!=='string') throw new Error('Missing output');
      current.artifact=artifact;
      current.state=current.stage='ready';
    } catch {
      current.state=current.stage=signal.aborted?'cancelled':'failed';
      current.message=signal.aborted?'Build stopped. No preview was released.':
        'The local build or garage regressions failed. Check the launcher terminal.';
    }
  }

  function cancel(current) {
    if (current.state!=='running') return;
    current.stage='cancelling';
    current.controller.abort();
  }

  return {
    get artifact() { return job?.state==='ready'?job.artifact:null; },
    start(wire) {
      const preset=parseGarageRequest(wire);
      if (!preset) return {code:400,result:{state:'blocked',message:'Only the reviewed Family Garage preset is supported.'}};
      if (preset==='ai' || closed) return {code:503,result:{state:'blocked',message:closed?
        'The local build launcher is stopping.':'The worker is not attached. Use the reviewed garage preset for a local preview.'}};
      if (job?.state==='running') return {code:409,result:{state:'busy',message:'A local garage build is already running.'}};
      if (job?.state==='ready') return {code:200,result:resultFor(job)};
      const current={id:randomUUID(),state:'running',stage:'preparing',controller:new AbortController()};
      job=current;
      current.settled=Promise.resolve().then(()=>run(current));
      return {code:202,result:resultFor(current)};
    },
    status(id) {
      return job?.id===id?{code:200,result:resultFor(job)}:{code:404,result:{state:'blocked',message:'Build job not found.'}};
    },
    cancel(id) {
      if (job?.id!==id) return this.status(id);
      if (job.state!=='running') return this.status(id);
      cancel(job);
      return {code:202,result:resultFor(job)};
    },
    async stop() {
      closed=true;
      if (job) { cancel(job);await job.settled; }
    },
  };
}
