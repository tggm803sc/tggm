import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PROFILES, SMOKE_CHECKS, scorecardMarkdown } from './lib/playtest-scorecard.mjs';

const [out, outcome = 'skipped', stage = 'Browser matrix did not start.'] = process.argv.slice(2);
if (!out) throw new Error('Provide an output directory.');
await mkdir(out, { recursive: true });
const json = join(out, 'scorecard.json');
let prior;
try {
  prior = JSON.parse(await readFile(json, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
}
const valid = prior?.version === 1 && Array.isArray(prior.rows) && prior.rows.length > 0;
const fallback = !valid || prior.inProgress === true;
const mode = prior?.mode ?? (process.env.TGG_MATRIX_EXTENDED === 'true' ? 'scene-bank' : 'smoke');
let report = prior;
if (fallback) {
  const reason = outcome === 'success' ? 'Browser matrix exited without a complete scorecard.' : stage;
  const rows = valid ? prior.rows.map(row => row.status === 'untested' && row.reason === 'setup not completed'
    ? { ...row, reason } : row)
    : Object.keys(PROFILES).flatMap(profile => SMOKE_CHECKS.map(check => ({
      ...check, profile, status: 'untested', reason,
    })));
  report = {
    version: 1, createdAt: new Date().toISOString(), mode,
    engine: 'Chromium (not launched)', renderer: 'SwiftShader', physicalDevicesTested: false, profiles: PROFILES,
    ...(valid ? prior : {}), inProgress: false, setupError: prior?.setupError || reason,
    summary: Object.fromEntries(['passed', 'failed', 'untested'].map(status => [status, rows.filter(row => row.status === status).length])),
    rows,
  };
}
for (const [filename, content] of [
  ['scorecard.json', JSON.stringify(report, null, 2) + '\n'],
  ['scorecard.md', scorecardMarkdown(report)],
]) {
  const destination = join(out, filename), pending = destination + '.finalize';
  await writeFile(pending, content);
  await rename(pending, destination);
}
// An absent/partial report is fine for an already failed or skipped browser step,
// but a browser step that claims success still owes CI a complete result.
if (fallback && outcome === 'success') process.exitCode = 1;
