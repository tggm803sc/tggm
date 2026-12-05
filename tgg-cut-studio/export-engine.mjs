// TGG CUT STUDIO — Export Engine
const SUPPORTED_FORMATS = ['webm', 'mp4'];

export function createExportJob({ format = 'webm', segments = [], onProgress } = {}) {
  if (!SUPPORTED_FORMATS.includes(format)) throw new Error('unsupported format: ' + format);
  if (!Array.isArray(segments)) throw new Error('segments must be array');
  return { id: 'exp_' + Date.now(), format, segments, status: 'queued', progress: 0, output: null, error: null, onProgress };
}

export async function runExport(job, renderer) {
  // renderer is an injected function (browser technology) returning a Blob/File
  job.status = 'running';
  try {
    if (typeof renderer !== 'function') throw new Error('no renderer provided');
    const out = await renderer(job, (p) => { job.progress = p; if (job.onProgress) job.onProgress(p); });
    if (!out || !out.size) throw new Error('export produced no output file');
    job.output = out;
    job.status = 'completed';
    job.progress = 100;
    return job;
  } catch (e) {
    job.status = 'failed';
    job.error = e && e.message ? e.message : String(e);
    return job;
  }
}

export function isSuccess(job) {
  return job.status === 'completed' && !!job.output && job.output.size > 0;
}

export default { createExportJob, runExport, isSuccess, SUPPORTED_FORMATS };
