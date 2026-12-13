import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createDeployRuntime, hashArtifact } from './runtime.mjs';
import { createDeployServer } from './server.mjs';

const PROJECT = 'tgg-world-rehearsal';
const MANIFEST = 'tgg-preview-build.json';
const sha = /^[a-f\d]{40}$/;
const entry = /^\.\/assets\/[a-zA-Z0-9_-]+\.js$/;

async function identify(directory, commit) {
  if (!sha.test(commit ?? '')) throw new Error('A full lowercase Git commit SHA is required');
  if (!(await fs.lstat(directory)).isDirectory()) throw new Error('Artifact root must be a real directory');
  const digest = await hashArtifact(directory); // also refuses linked artifact entries
  const marker = path.join(directory, MANIFEST);
  if ((await fs.stat(marker)).size > 16_384) throw new Error('Build marker exceeds the expected size');
  const provenance = JSON.parse(await fs.readFile(marker, 'utf8'));
  if (provenance.commit !== commit) throw new Error('Build marker does not match pinned commit');
  return { digest: digest.sha256, commit };
}

async function verifyServed({ origin, runtime, release, artifact }) {
  const integrity = await runtime.verifyRelease({ project: PROJECT });
  if (integrity.releaseId !== release.releaseId || integrity.artifactSha256 !== artifact.digest) {
    throw new Error('Active preview is not the expected verified release');
  }
  const get = async (name, mime) => {
    const response = await fetch(origin + '/' + name, { redirect: 'error', signal: AbortSignal.timeout(20_000) });
    if (response.status !== 200 || !response.headers.get('content-type')?.startsWith(mime)) {
      await response.body?.cancel();
      throw new Error('Preview smoke returned an unexpected status or content type for ' + name);
    }
    const data = await response.arrayBuffer();
    if (!data.byteLength) throw new Error('Preview returned an empty ' + name);
    return Buffer.from(data);
  };
  const marker = JSON.parse((await get(MANIFEST, 'application/json')).toString());
  if (marker.commit !== artifact.commit) throw new Error('Served preview commit mismatched');
  // The shared server can serve index.html for missing paths. Require the exact
  // World entry file and bytes, not an HTML fallback that happens to look valid.
  const site = await runtime.site(PROJECT);
  let worldFile;
  try { worldFile = await fs.readFile(path.join(site, 'world.html')); }
  catch { throw new Error('The release is missing its World entry HTML'); }
  const servedWorld = await get('world.html', 'text/html');
  if (!worldFile.equals(servedWorld)) throw new Error('Served World entry differed from its stored bytes');
  const html = servedWorld.toString();
  const moduleTag = html.match(/<script\b[^>]*\btype=["']module["'][^>]*>/gi) ?? [];
  const urls = moduleTag.map(tag => tag.match(/\bsrc=["']([^"']+)["']/i)?.[1]).filter(Boolean);
  if (urls.length !== 1 || !entry.test(urls[0])) throw new Error('World entry is not one local compiled module');
  const js = await get(urls[0].slice(2), 'text/javascript');
  return { commit: marker.commit, module: urls[0], moduleBytes: js.length };
}

export async function rehearseWorldPreview({ baseline, baselineCommit, candidate, candidateCommit }) {
  if (baselineCommit === candidateCommit) throw new Error('Baseline and candidate must pin different commits');
  const [before, next] = await Promise.all([identify(baseline, baselineCommit), identify(candidate, candidateCommit)]);
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-world-rehearsal-'));
  const runtime = createDeployRuntime({ root, defaultProject: PROJECT });
  const { server } = createDeployServer({
    runtime, host: '127.0.0.1', port: 0, defaultProject: PROJECT, corsOrigins: '',
    hostMap: {}, artifactRoot: root, token: crypto.randomBytes(32).toString('hex'),
  });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    const publish = async (artifactPath, pinned) => {
      const result = await runtime.deploy({ artifactPath, project: PROJECT, expectedSha256: pinned.digest, label: 'isolated-rehearsal' });
      if (result.warning) throw new Error('Rehearsal could not write its release journal');
      return result.release;
    };
    const first = await publish(baseline, before);
    const baselineSmoke = await verifyServed({ origin, runtime, release: first, artifact: before });
    const second = await publish(candidate, next);
    let candidateSmoke;
    let candidateError;
    try {
      candidateSmoke = await verifyServed({ origin, runtime, release: second, artifact: next });
    } catch (error) {
      candidateError = error.message;
    }
    const restored = await runtime.rollback({ project: PROJECT, releaseId: first.releaseId });
    if (restored.warning) throw new Error('Rehearsal could not write its rollback journal');
    const rollbackSmoke = await verifyServed({ origin, runtime, release: first, artifact: before });
    return { schema: 'tgg.deploy.world-rehearsal.v1', ok: !candidateError,
      baseline: { ...baselineSmoke, digest: before.digest },
      candidate: { commit: next.commit, digest: next.digest, smoke: candidateSmoke ?? null, error: candidateError ?? null },
      rollback: { ...rollbackSmoke, digest: before.digest }, productionChanged: false };
  } finally {
    if (server.listening) {
      server.closeAllConnections();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
    await fs.rm(root, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { baseline: { type: 'string' }, 'baseline-commit': { type: 'string' },
    candidate: { type: 'string' }, 'candidate-commit': { type: 'string' } } });
  try {
    if (!values.baseline || !values.candidate) throw new Error('Pass --baseline DIR --baseline-commit SHA --candidate DIR --candidate-commit SHA');
    const report = await rehearseWorldPreview({ baseline: values.baseline, baselineCommit: values['baseline-commit'],
      candidate: values.candidate, candidateCommit: values['candidate-commit'] });
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
