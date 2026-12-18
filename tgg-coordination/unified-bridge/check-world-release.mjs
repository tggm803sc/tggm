#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { auditWorldRelease, githubReader } from './world-release-readiness.mjs';

const [pr, lane, evidencePath, ...extra] = process.argv.slice(2);
if (!/^[1-9]\d*$/.test(pr || '') || !lane || extra.length) {
  console.error('Usage: node tgg-coordination/unified-bridge/check-world-release.mjs PR world|route|android-performance [reviewer-evidence.json]');
  process.exitCode = 2;
} else {
  try {
    const result = await auditWorldRelease({ number: Number(pr), lane,
      read: githubReader({ token: process.env.GH_TOKEN }),
      evidence: evidencePath ? JSON.parse(await readFile(evidencePath, 'utf8')) : null });
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.status === 'blocked' ? 1 : 0;
  } catch (error) {
    console.error('World release audit could not finish: ' + (error instanceof SyntaxError ? 'invalid GitHub or reviewer JSON' : error.message));
    process.exitCode = 2;
  }
}
