#!/usr/bin/env node
import { lstat, open, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { summarizeBetaEvidence } from './lib/beta-evidence.mjs';

const usage = 'node world/scripts/summarize-beta-evidence.mjs --build CHECKOUT_SHA [--pr N --pr-head HEAD_SHA] ARTIFACT_DIR...';
const allowed = /^(?:(?:before-|after-)?[a-z0-9][a-z0-9-]{0,74})\.png$/;
const LIMIT = 4 * 1024 * 1024;

async function safeRead(root, name, cap, readPrefix = false) {
  const path = join(root, name);
  let pre;
  try { pre = await lstat(path); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  if (!pre.isFile() || (!readPrefix && pre.size > cap)) throw new Error('not a bounded regular file');
  // On Linux, no-follow prevents a symlink replacement between lstat and open.
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = (await import('node:fs')).constants;
  const file = await open(path, O_RDONLY | (O_NOFOLLOW ?? 0) | (O_NONBLOCK ?? 0));
  try {
    const info = await file.stat();
    if (!info.isFile() || (!readPrefix && info.size > cap)) throw new Error('not a bounded regular file');
    const buffer = Buffer.alloc(Math.min(info.size, cap));
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    return buffer.subarray(0, bytesRead);
  } finally { await file.close(); }
}

const hasPngHeader = buffer => buffer?.length >= 24 &&
  buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
  buffer.toString('ascii', 12, 16) === 'IHDR' && buffer.readUInt32BE(16) > 0 && buffer.readUInt32BE(20) > 0;

async function scan(root) {
  const result = { pngs: new Set() };
  try {
    const entry = await lstat(root);
    if (!entry.isDirectory()) throw new Error('not a direct artifact directory');
    const child = await readdir(root, { withFileTypes: true });
    if (child.length > 1000) throw new Error('artifact directory exceeds entry cap');
    for (const item of child.filter(entry => entry.isFile() && allowed.test(entry.name))) {
      try {
        if (hasPngHeader(await safeRead(root, item.name, 24, true))) result.pngs.add(item.name);
      } catch { /* Unavailable or malformed images cannot satisfy evidence. */ }
    }
    try {
      const buf = await safeRead(root, 'batch17-acceptance.json', LIMIT);
      if (buf) {
        const parsed = JSON.parse(buf.toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('malformed evidence');
        result.report = parsed;
      }
    } catch { result.reportError = true; }
    for (const [key, name, cap] of [['stamp', 'revision.txt', 512], ['walkability', 'walkability.log', 256 * 1024]]) {
      try { result[key] = (await safeRead(root, name, cap))?.toString('utf8'); }
      catch {
        // If a log was provided but is unsafe to read, preserve its absence
        // instead of mistaking it for an authoritative successful result.
        if (key === 'walkability') result.walkability = '';
      }
    }
  } catch { result.reportError = true; }
  return result;
}

function parse(args) {
  const options = {};
  const dirs = [];
  const names = new Set(['--build', '--pr', '--pr-head']);
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      if (!names.has(args[i]) || args[i] in options || !args[i+1] || args[i+1].startsWith('--')) throw new Error('invalid option');
      options[args[i]] = args[++i];
    } else dirs.push(args[i]);
  }
  if (dirs.length < 1 || dirs.length > 20) throw new Error('expected 1–20 artifact directories');
  if (Boolean(options['--pr']) !== Boolean(options['--pr-head'])) throw new Error('PR number and head must be provided together');
  if (options['--pr'] && !/^\d+$/.test(options['--pr'])) throw new Error('PR number must be decimal');
  return {
    expectedBuild: options['--build'],
    pr: options['--pr'] ? { number: Number(options['--pr']), head: options['--pr-head'] } : null,
    dirs,
  };
}

if (process.argv.slice(2).includes('--help')) {
  console.log(usage);
} else {
  try {
    const { expectedBuild, pr, dirs } = parse(process.argv.slice(2));
    summarizeBetaEvidence({ expectedBuild, pr }); // Validate identity before opening input.
    const artifactSets = await Promise.all(dirs.map(scan));
    const result = summarizeBetaEvidence({ expectedBuild, pr, artifactSets });
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = ({ pass: 0, fail: 1, blocked: 2, unknown: 3 })[result.status];
  } catch {
    // No raw error stack, filesystem path, argument value or evidence in stderr.
    process.stderr.write('Usage: ' + usage + '\n');
    process.exitCode = 2;
  }
}
