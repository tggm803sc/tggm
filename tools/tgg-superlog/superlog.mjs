import { constants } from 'node:fs';
import { open, lstat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const MAX_BYTES = 5 * 1024 * 1024;
const MAX_LINE_BYTES = 16 * 1024;
const sha = /^[a-f0-9]{40}$/i;
const approvedEvents = new Set([
  'auth.login', 'auth.login.denied', 'auth.claim', 'auth.claim.denied',
  'job.queued', 'job.started', 'job.failed', 'job.completed',
  'registry.import', 'access.denied',
]);
const ciPatterns = [
  ['setup', /(?:failed to (?:install|download) browsers|failed to fetch.{0,300}\b403\b|\bENOSPC\b|no space left on device|npm ci.{0,80}failed)/i],
  ['artifact', /(?:artifact storage quota|failed to createartifact|no files were found with the provided path.{0,500}no artifacts will be uploaded)/i],
  ['assertion', /(?:AssertionError|\bERR_ASSERTION\b|^\s*not ok \d+\b|^\s*# fail [1-9]\d*)/i],
];

export function inspectBuffer(bytes, {kind, expectedRevision, observedRevision, truncated = false, sourceChanged = false}) {
  if (!Buffer.isBuffer(bytes) || bytes.length > MAX_BYTES || !['ci', 'audit'].includes(kind)) throw new Error('invalid log input');
  if (kind === 'ci' && ![expectedRevision, observedRevision].every(v => typeof v === 'string' && sha.test(v))) throw new Error('full expected and observed revisions required');
  const revision = kind === 'audit' ? 'not_applicable' :
    expectedRevision.toLowerCase() === observedRevision.toLowerCase() ? 'matched_supplied_revision' : 'stale';
  const counts = kind === 'ci' ? {setup: 0, artifact: 0, assertion: 0} : {};
  let lines = 0, ignored = 0;
  let body = bytes;
  // Drop the first potentially partial line; never emit original text, labels or payloads.
  if (truncated) {
    const newline = bytes.indexOf(10);
    body = newline < 0 ? bytes.subarray(bytes.length) : bytes.subarray(newline + 1);
  }
  for (const line of body.toString('utf8').split('\n')) {
    if (!line.trim()) continue;
    lines++;
    if (!line.endsWith('\r') && Buffer.byteLength(line) > MAX_LINE_BYTES ||
        line.endsWith('\r') && Buffer.byteLength(line) > MAX_LINE_BYTES + 1) { ignored++; continue; }
    if (kind === 'audit') {
      try {
        const row = JSON.parse(line);
        const event = row && !Array.isArray(row) ? row.event : null;
        if (approvedEvents.has(event)) counts[event] = (counts[event] ?? 0) + 1;
        else ignored++;
      } catch { ignored++; }
      continue;
    }
    const cleaned = line.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '');
    for (const [label, pattern] of ciPatterns) if (pattern.test(cleaned)) counts[label]++;
  }
  const categories = Object.keys(counts).filter(key => counts[key] > 0);
  const verdict = sourceChanged ? 'source_changed' : revision === 'stale' ? 'stale' :
    !lines ? 'no_evidence' : kind === 'audit' ? 'audit_summary' :
    categories.length === 1 ? categories[0] + '_signals' :
    categories.length > 1 ? 'mixed_signals' : 'unclassified';
  return {format:'tgg.superlog.v1', kind, revision, verdict, bytesRead:bytes.length,
    truncated, lines, ignored, counts, advisoryOnly:true};
}

export async function inspectFile(path, options) {
  const initial = await lstat(path);
  if (!initial.isFile()) throw new Error('regular file required');
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.ino !== initial.ino || stat.dev !== initial.dev) throw new Error('regular file required');
    const start = Math.max(0, stat.size - MAX_BYTES);
    const bytes = Buffer.alloc(stat.size - start);
    let used = 0;
    while (used < bytes.length) {
      const { bytesRead } = await file.read(bytes, used, bytes.length - used, start + used);
      if (!bytesRead) break;
      used += bytesRead;
    }
    const latest = await file.stat();
    const sourceChanged = latest.size !== stat.size || latest.mtimeMs !== stat.mtimeMs || used !== bytes.length;
    return inspectBuffer(bytes.subarray(0, used), {...options, truncated: start > 0, sourceChanged});
  } finally { await file.close(); }
}
async function cli() {
  const [kind, file, expectedRevision, observedRevision, ...extra] = process.argv.slice(2);
  if (!file || extra.length || (kind === 'audit' && (expectedRevision || observedRevision))) throw new Error('invalid arguments');
  const report = await inspectFile(file, {kind, expectedRevision, observedRevision});
  process.stdout.write(JSON.stringify(report) + '\n');
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  cli().catch(() => {
    // File names can also contain sensitive data, so don't echo them or OS errors.
    process.stderr.write('Superlog could not read the supplied regular log file or verify the arguments.\n');
    process.exitCode = 2;
  });
}
