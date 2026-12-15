import { createHash } from 'node:crypto';

// Official workflow ID and repo ID from the existing GitHub Actions integration.
const repoId = 1388398924;
const workflowId = 444931651;
const workflowPath = '.github/workflows/tgg-world-extended-beta.yml';
const sha = /^[0-9a-f]{40}$/;
const maxBytes = 48 * 1024 * 1024; // Existing shelf hard cap; never raises its configured limit.
const id = x => Number.isSafeInteger(x) && x > 0;
const jobSteps = new Map([
  ['Build exact beta candidate', ['Package the exact production bytes for both shards']],
  ['Beta routes (keyboard)', [
    'Verify and unpack the exact beta candidate', 'Play the assigned story and family garage routes']],
  ['Beta routes (touch)', [
    'Verify and unpack the exact beta candidate', 'Play the assigned story and family garage routes']],
  ['continuous', ['Collect both shards and require all four routes to pass']],
]);

/**
 * Server/runner-side adapter, not imported by the Worker and never a network caller.
 * Inputs must come from independently trusted GitHub API connections and the
 * named artifact fetched through that same trusted connection; never from PR
 * text, logs, JSON uploaded by a user, or a browser identity receipt. This
 * function checks consistency, not transport or signature provenance.
 * tarBytes and checksumFile are the two named members of that exact archive;
 * the transport ZIP's digest and size are not the tested inner tar digest/size.
 */
export function adaptTrustedExtendedBeta({
  requestedBuildRevision, run, jobs, artifact, tarBytes, checksumFile,
} = {}) {
  const fail = error => ({ok: false, error});
  if (typeof requestedBuildRevision !== 'string' || !sha.test(requestedBuildRevision))
    return fail('invalid_build_revision');
  // Only a first-attempt explicit main run: other events may use a synthetic
  // merge revision, and Actions artifact metadata does not prove retry attempt.
  if (!id(run?.id) || run.workflow_id !== workflowId || run.path !== workflowPath ||
      run.repository?.id !== repoId || run.head_repository?.id !== repoId ||
      run.event !== 'workflow_dispatch' || run.head_branch !== 'main' || run.run_attempt !== 1 ||
      run.status !== 'completed' || run.conclusion !== 'success' || run.head_sha !== requestedBuildRevision)
    return fail('trusted_beta_run_required');
  if (!Array.isArray(jobs) || ![...jobSteps].every(([name, checks]) => {
    const matching = jobs.filter(j => j?.name === name);
    if (matching.length !== 1) return false;
    const j = matching[0];
    return id(j.id) && j.run_id === run.id && j.run_attempt === 1 && j.head_sha === requestedBuildRevision &&
      j.status === 'completed' && j.conclusion === 'success' && Array.isArray(j.steps) &&
      checks.every(check => {
        const steps = j.steps.filter(s => s?.name === check);
        return steps.length === 1 && steps[0].status === 'completed' && steps[0].conclusion === 'success';
      });
  })) return fail('named_beta_checks_required');
  if (!id(artifact?.id) || artifact.expired !== false ||
      artifact.name !== 'tgg-beta-build-' + requestedBuildRevision ||
      artifact.workflow_run?.id !== run.id || artifact.workflow_run?.repository_id !== repoId ||
      artifact.workflow_run?.head_repository_id !== repoId ||
      artifact.workflow_run?.head_branch !== 'main' || artifact.workflow_run?.head_sha !== requestedBuildRevision)
    return fail('run_bound_beta_artifact_required');
  if (!(tarBytes instanceof Uint8Array) || tarBytes.byteLength === 0 || tarBytes.byteLength > maxBytes ||
      typeof checksumFile !== 'string' || checksumFile.length !== 86)
    return fail('tested_tar_required');
  const digest = createHash('sha256').update(tarBytes).digest('hex');
  if (checksumFile !== digest + '  world-beta-dist.tar\n')
    return fail('tested_tar_hash_mismatch');
  return {ok: true, receipt: {schema: 'tgg.qa.artifact-test-receipt.v1',
    receiptId: 'github-actions:' + run.id + ':1:' + artifact.id, status: 'PASS',
    buildRevision: requestedBuildRevision, artifactSha256: digest, artifactBytes: tarBytes.byteLength}};
}
