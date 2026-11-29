#!/usr/bin/env node
/**
 * TGG World — verify a delivered handoff package and print the scene reference
 * a loader would consume.
 *
 *   node scripts/world-import.mjs <package.tggworld.json> [--profile pc|android] [--ledger <file>] [--json]
 *
 * This is the consumer side of the contract in
 * docs/engineering/TGG-WORLD-ASSET-HANDOFF-CONTRACT-2026-11-28.md. It parses the
 * delivery, re-hashes every file, checks every manifest reference, then prints a
 * reference. It loads no scene, writes no save and mutates no asset.
 *
 * `--ledger <file>` additionally records the verified delivery in a small asset
 * ledger: the new entry becomes `current`, the version it replaces is kept as
 * `previous` so a loader can roll back. Recording is opt-in, because verifying a
 * package should not change anything by itself.
 *
 * Exit codes: 0 verified, 1 rejected (or a ledger conflict), 2 usage or
 * unreadable input.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { SUPPORTED_PROFILES, canonicalProfile, importPackage, sha256Hex } from '../src/graphics/handoff.js';

const SCENE_REF_FORMAT = 'tgg.world.scene-ref.v1';
const LEDGER_FORMAT = 'tgg.world.asset-ledger.v1';

function usage(message) {
  if (message) console.error(`world-import: ${message}`);
  console.error('usage: node scripts/world-import.mjs <package.tggworld.json> [--profile pc|android] [--ledger <file>] [--json]');
  process.exit(2);
}

function parseArgs(argv) {
  const args = { file: null, profile: null, ledger: null, json: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') args.json = true;
    else if (arg === '--profile') args.profile = argv[++index] || null;
    else if (arg.startsWith('--profile=')) args.profile = arg.slice('--profile='.length);
    else if (arg === '--ledger') args.ledger = argv[++index] || null;
    else if (arg.startsWith('--ledger=')) args.ledger = arg.slice('--ledger='.length);
    else if (arg.startsWith('-')) usage(`unknown option ${arg}`);
    else if (args.file) usage('only one package can be verified at a time');
    else args.file = arg;
  }
  return args;
}

function formatBytes(value) {
  return `${Number(value).toLocaleString('en-US')} B`;
}

/** The object a loader needs, and nothing it does not. */
function sceneReference(manifest, { profile, manifestSha256, packageSha256, packageBytes, checks }) {
  const levels = manifest.lod[profile].map((level) => ({
    index: level.level,
    distance: level.distance,
    path: level.path,
    sha256: level.sha256,
    bytes: level.bytes,
    triangles: level.triangles ?? 0,
    meshes: level.meshes ?? 0,
    drawCalls: level.drawCalls ?? 0,
  }));
  const root = levels[0];
  return {
    format: SCENE_REF_FORMAT,
    key: `${manifest.assetId}@${manifest.version}`,
    assetId: manifest.assetId,
    version: manifest.version,
    name: manifest.name,
    profile,
    availableProfiles: SUPPORTED_PROFILES.filter((id) => manifest.lod[id]?.length),
    scene: {
      root: root.path,
      sha256: root.sha256,
      triangles: root.triangles,
      meshes: root.meshes,
      drawCalls: root.drawCalls,
    },
    levels,
    source: { path: manifest.source.path, sha256: manifest.source.sha256, triangles: manifest.source.triangles ?? 0 },
    materials: manifest.materials || [],
    textures: (manifest.textures || []).map((texture) => ({
      slot: texture.slot,
      path: texture.path,
      width: texture.width,
      height: texture.height,
      sha256: texture.sha256,
    })),
    provenance: {
      createdAt: manifest.createdAt,
      targetProfile: manifest.targetProfile,
      producer: manifest.producer,
      manifestSha256,
      packageSha256,
      packageBytes,
      files: manifest.totals?.files ?? 0,
      bytes: manifest.totals?.bytes ?? 0,
      checks: checks.filter((check) => check.ok).length,
    },
  };
}

/* ----------------------------------------------------------------- ledger */

async function readLedger(path) {
  let raw;
  try {
    raw = await readFile(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return { format: LEDGER_FORMAT, updatedAt: null, assets: {} };
    throw error;
  }
  const parsed = JSON.parse(raw);
  if (parsed?.format !== LEDGER_FORMAT || typeof parsed.assets !== 'object' || parsed.assets === null) {
    throw new Error(`${path} is not a ${LEDGER_FORMAT} ledger.`);
  }
  return parsed;
}

function ledgerEntry(reference, recordedAt) {
  return {
    version: reference.version,
    profile: reference.profile,
    availableProfiles: reference.availableProfiles,
    root: reference.scene.root,
    rootSha256: reference.scene.sha256,
    levels: reference.levels.length,
    triangles: reference.scene.triangles,
    packageSha256: reference.provenance.packageSha256,
    manifestSha256: reference.provenance.manifestSha256,
    createdAt: reference.provenance.createdAt,
    recordedAt,
  };
}

/**
 * One entry per asset id: `current` plus the version it replaced. Recording the
 * same version and bytes again changes nothing; the same version with different
 * bytes is refused, because that would silently replace a delivered asset.
 */
function applyToLedger(ledger, reference, recordedAt) {
  const entry = ledgerEntry(reference, recordedAt);
  const asset = ledger.assets[reference.assetId] || { current: null, previous: null };

  if (asset.current?.version === entry.version) {
    if (asset.current.packageSha256 !== entry.packageSha256) {
      return {
        changed: false,
        conflict: `${reference.assetId}@${entry.version} is already recorded with package ${asset.current.packageSha256}; ` +
          'deliver a new version instead of replacing it.',
        current: asset.current,
        previous: asset.previous,
        ledger,
      };
    }
    return { changed: false, conflict: null, current: asset.current, previous: asset.previous, ledger };
  }

  const next = {
    ...ledger,
    format: LEDGER_FORMAT,
    updatedAt: recordedAt,
    assets: { ...ledger.assets, [reference.assetId]: { current: entry, previous: asset.current || null } },
  };
  return { changed: true, conflict: null, current: entry, previous: asset.current || null, ledger: next };
}

/* ------------------------------------------------------------------- main */

const args = parseArgs(process.argv.slice(2));
if (!args.file) usage('a package path is required');
if (args.profile && !SUPPORTED_PROFILES.includes(canonicalProfile(args.profile))) {
  usage(`unknown profile ${args.profile}; use ${SUPPORTED_PROFILES.join(' or ')}`);
}

let text;
try {
  text = await readFile(args.file, 'utf8');
} catch (error) {
  console.error(`world-import: cannot read ${basename(args.file)}: ${error.code || error.message}`);
  process.exit(2);
}

const result = await importPackage(text);
if (!result.ok) {
  console.error(`world-import: ${basename(args.file)} was rejected.`);
  for (const error of result.errors) console.error(`  ${error.id}: ${error.message}`);
  process.exit(1);
}

const manifest = result.manifest;
const profile = canonicalProfile(args.profile || manifest.targetProfile);
// Validation already requires both chains; this guards the profile argument
// rather than trusting it.
if (!manifest.lod?.[profile]?.length) {
  console.error(`world-import: ${manifest.assetId}@${manifest.version} has no ${profile} chain.`);
  process.exit(1);
}

const packageSha256 = await sha256Hex(new TextEncoder().encode(text));
const manifestSha256 = await sha256Hex(new TextEncoder().encode(JSON.stringify(manifest)));
const reference = sceneReference(manifest, {
  profile,
  manifestSha256,
  packageSha256,
  packageBytes: Buffer.byteLength(text),
  checks: result.checks,
});

let ledgerResult = null;
if (args.ledger) {
  try {
    const ledger = await readLedger(args.ledger);
    const applied = applyToLedger(ledger, reference, new Date().toISOString());
    if (applied.conflict) {
      console.error(`world-import: ledger conflict — ${applied.conflict}`);
      process.exit(1);
    }
    if (applied.changed) {
      await mkdir(dirname(args.ledger), { recursive: true });
      const temporary = `${args.ledger}.${process.pid}.tmp`;
      await writeFile(temporary, `${JSON.stringify(applied.ledger, null, 2)}\n`);
      await rename(temporary, args.ledger);
    }
    ledgerResult = { path: args.ledger, changed: applied.changed, current: applied.current, previous: applied.previous };
  } catch (error) {
    console.error(`world-import: ledger ${args.ledger} could not be used: ${error.message}`);
    process.exit(2);
  }
}

if (args.json) {
  process.stdout.write(`${JSON.stringify(ledgerResult ? { ...reference, ledger: ledgerResult } : reference, null, 2)}\n`);
} else {
  const passed = result.checks.filter((check) => check.ok).length;
  console.log(`TGG World import · ${reference.key}${args.profile && profile !== canonicalProfile(manifest.targetProfile) ? ` · ${profile} chain` : ''}`);
  console.log(
    `verified ${passed}/${result.checks.length} checks · ${manifest.totals.files} files · ${formatBytes(manifest.totals.bytes)} · package ${formatBytes(reference.provenance.packageBytes)}`,
  );
  console.log(`package sha256 ${packageSha256}`);
  console.log(`source ${manifest.source.sha256} · ${manifest.source.triangles ?? 0} tris`);
  console.log(`profile ${profile}${profile === canonicalProfile(manifest.targetProfile) ? ' (manifest target)' : ` (manifest target ${manifest.targetProfile})`}`);
  console.log('');
  console.log(`scene root  ${reference.scene.root} · ${reference.scene.triangles} tris · ${reference.scene.meshes} meshes · ${reference.scene.drawCalls} draw calls`);
  for (const level of reference.levels) {
    console.log(`  LOD${level.index}  ${String(level.distance).padStart(3)} m  ${level.path.padEnd(20)} ${String(level.triangles).padStart(6)} tris  ${formatBytes(level.bytes)}`);
  }
  const materialLabel = (material) => {
    const slots = Object.keys(material.slots || {});
    return slots.length ? `${material.name} (${slots.join('/')})` : material.name;
  };
  console.log(`materials   ${reference.materials.length ? reference.materials.map(materialLabel).join(', ') : 'none'}`);
  console.log(`textures    ${reference.textures.length ? reference.textures.map((texture) => `${texture.slot} ${texture.width}×${texture.height}`).join(', ') : 'none'}`);
  if (ledgerResult) {
    console.log(
      `ledger      ${args.ledger} · ${ledgerResult.changed ? 'recorded' : 'already recorded'} ${ledgerResult.current.version} · ` +
        `previous ${ledgerResult.previous ? ledgerResult.previous.version : 'none'}`,
    );
  }
  console.log('');
  console.log('Printed only: no scene, renderer, save or asset was touched.');
}
