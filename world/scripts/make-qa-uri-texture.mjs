#!/usr/bin/env node
/**
 * TGG World — QA delivery whose texture is referenced by URI and is not there.
 *
 * The block's GLBs embed their textures, so no runtime texture request could
 * ever 404. This fixture is the other case: a real package, accepted by the real
 * importer, whose level GLB declares `images[0].uri` and carries no image bytes.
 * The mapped texture is deliberately absent from the published directory, so the
 * browser's own texture request is the thing that fails.
 *
 * Why a package and not a hand-written directory: `npm run world:qa:uri-texture`
 * builds with `buildPackage`, writes `artifacts/handoff/tgg.qa.uri-texture-<v>.tggworld.json`,
 * and then publishes with the same `scripts/world-import.mjs --unpack` the
 * delivered assets use. Every packaged file's digest is computed from the bytes
 * that travel, and `importPackage` validates the result. The texture is not
 * declared in the manifest because it is not packaged — the consumer discovers it
 * by reading the level's glTF, exactly as the runtime does.
 *
 * The delivery is published under `public/assets/world-qa` with its own ledger,
 * so `public/assets/world` and the production asset ledger are never touched.
 *
 *   node scripts/make-qa-uri-texture.mjs [--out <dir>] [--package <file>] [--report <file>]
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import './lib/dom-shims.mjs';
import { buildPackage, serialisePackage, sha256Hex } from '../src/graphics/handoff.js';
import { writeGLB } from '../src/graphics/pipeline.js';

const ROOT = process.cwd();
const ASSET_ID = 'tgg.qa.uri-texture';
const VERSION = '0.0.0-qa';
/** Where the texture would live in the published directory. */
const TEXTURE_FILE = 'textures/tgg-qa-missing-texture.png';
/** How the level refers to it: glTF URIs are relative to the GLB's own directory. */
const TEXTURE_URI = `../../${TEXTURE_FILE}`;
const DEFAULT_OUT = join(ROOT, 'public/assets/world-qa');
const DEFAULT_PACKAGE = join(ROOT, `artifacts/handoff/${ASSET_ID}-${VERSION}.tggworld.json`);
const DEFAULT_REPORT = join(ROOT, 'artifacts/world-staging/uri-texture-fixture.json');

function parseArgs(argv) {
  const args = { out: DEFAULT_OUT, package: DEFAULT_PACKAGE, report: DEFAULT_REPORT };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--out' || arg === '--package' || arg === '--report') {
      const value = argv[index + 1];
      if (!value || value.startsWith('-')) throw new Error(`${arg} needs a value`);
      args[arg.slice(2)] = value;
      index += 1;
    } else {
      throw new Error(`unknown option ${arg}`);
    }
  }
  return args;
}

/** A panel the Studio could have exported: geometry only, no image bytes. */
function sourceScene(name = 'QA URI texture source') {
  const group = new THREE.Group();
  group.name = name;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.6, 2, 2),
    new THREE.MeshStandardMaterial({ name: 'qa-panel', color: '#b8bec4', roughness: 0.8 }),
  );
  mesh.name = 'qa-panel';
  group.add(mesh);
  return group;
}

function pad(bytes, fill = 0) {
  const padding = (4 - (bytes.length % 4)) % 4;
  return padding ? Buffer.concat([bytes, Buffer.alloc(padding, fill)]) : bytes;
}

/**
 * One quad whose material asks for an external PNG. No `bufferView` on the image,
 * so the only way to get its pixels is to request the URI — which is the point.
 */
function uriTexturedGlb({ uri = TEXTURE_URI, size = 1.6 } = {}) {
  const half = size / 2;
  const parts = [
    { array: new Float32Array([-half, -half, 0, half, -half, 0, half, half, 0, -half, half, 0]), target: 34962 },
    { array: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), target: 34962 },
    { array: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), target: 34962 },
    { array: new Uint16Array([0, 1, 2, 0, 2, 3]), target: 34963 },
  ];
  const bufferViews = [];
  const chunks = [];
  let offset = 0;
  for (const part of parts) {
    const bytes = Buffer.from(part.array.buffer, part.array.byteOffset, part.array.byteLength);
    if (offset % 4) {
      const padding = Buffer.alloc(4 - (offset % 4));
      chunks.push(padding);
      offset += padding.length;
    }
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target: part.target });
    chunks.push(bytes);
    offset += bytes.length;
  }
  const bin = pad(Buffer.concat(chunks));
  const json = {
    asset: { version: '2.0', generator: 'TGG World QA fixture · make-qa-uri-texture' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'qa-uri-texture panel' }],
    meshes: [
      {
        name: 'qa-uri-texture panel',
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
            indices: 3,
            material: 0,
            mode: 4,
          },
        ],
      },
    ],
    materials: [
      {
        name: 'qa-uri-texture',
        pbrMetallicRoughness: {
          baseColorFactor: [0.75, 0.78, 0.8, 1],
          baseColorTexture: { index: 0 },
          metallicFactor: 0.1,
          roughnessFactor: 0.7,
        },
      },
    ],
    textures: [{ sampler: 0, source: 0 }],
    images: [{ uri }],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 4,
        type: 'VEC3',
        min: [-half, -half, 0],
        max: [half, half, 0],
      },
      { bufferView: 1, componentType: 5126, count: 4, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: 4, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: 6, type: 'SCALAR' },
    ],
    bufferViews,
    buffers: [{ byteLength: bin.length }],
  };

  const jsonBytes = pad(Buffer.from(JSON.stringify(json), 'utf8'), 0x20);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBytes.length + 8 + bin.length, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBytes.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(bin.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, jsonBytes, binHeader, bin]);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const source = await writeGLB(sourceScene());
  const optimized = await writeGLB(sourceScene('QA URI texture optimized'));
  const level = uriTexturedGlb();

  const pkg = await buildPackage({
    assetId: ASSET_ID,
    version: VERSION,
    name: 'QA URI texture delivery',
    createdAt: '2026-11-29T00:00:00.000Z',
    targetProfile: 'pc',
    source: { buffer: source },
    optimized: { buffer: optimized },
    chains: {
      pc: { levels: [{ index: 0, distance: 0, buffer: level }] },
      android: { levels: [{ index: 0, distance: 0, buffer: level }] },
    },
  });
  if (!pkg.ok) throw new Error(`package build failed: ${JSON.stringify(pkg.errors)}`);

  const text = serialisePackage(pkg);
  await mkdir(dirname(args.package), { recursive: true });
  await writeFile(args.package, text);
  const packageSha256 = await sha256Hex(new TextEncoder().encode(text));

  // Publish with the same tool the delivered assets use. A fresh QA directory
  // each run, so a stale texture from an earlier attempt cannot hide the 404.
  await rm(args.out, { recursive: true, force: true });
  await mkdir(args.out, { recursive: true });
  const published = spawnSync(
    process.execPath,
    ['scripts/world-import.mjs', args.package, '--unpack', args.out, '--json'],
    { encoding: 'utf8' },
  );
  if (published.status !== 0) {
    throw new Error(`world-import refused the QA delivery: ${published.stderr || published.stdout}`);
  }

  const versionDir = join(args.out, ASSET_ID, VERSION);
  const ledger = JSON.parse(await readFile(join(args.out, 'asset-ledger.json'), 'utf8'));
  const reference = JSON.parse(await readFile(join(versionDir, 'scene-ref.pc.json'), 'utf8'));
  const texturePath = join(versionDir, TEXTURE_FILE);
  const levels = [];
  for (const chain of reference.availableProfiles) {
    const chainReference = JSON.parse(await readFile(join(versionDir, `scene-ref.${chain}.json`), 'utf8'));
    for (const entry of chainReference.levels) {
      const bytes = await readFile(join(versionDir, entry.path));
      levels.push({
        chain,
        index: entry.index,
        path: `assets/world-qa/${ASSET_ID}/${VERSION}/${entry.path}`,
        bytes: bytes.length,
        sha256: await sha256Hex(bytes),
        declaresTextureUri: TEXTURE_URI,
      });
    }
  }

  const relative = (path) => (path.startsWith(ROOT) ? path.slice(ROOT.length + 1) : path);
  const report = {
    format: 'tgg.world.qa-uri-texture.v1',
    generatedBy: 'scripts/make-qa-uri-texture.mjs (`npm run world:qa:uri-texture`)',
    assetId: ASSET_ID,
    version: VERSION,
    publishedTo: relative(args.out),
    package: {
      path: relative(args.package),
      bytes: Buffer.byteLength(text),
      sha256: packageSha256,
      manifestSha256: reference.provenance.manifestSha256,
    },
    texture: {
      uri: TEXTURE_URI,
      resolvedFrom: `assets/world-qa/${ASSET_ID}/${VERSION}/lod/<chain>/lod0.glb`,
      url: `assets/world-qa/${ASSET_ID}/${VERSION}/${TEXTURE_FILE}`,
      packaged: false,
      onDisk: existsSync(texturePath),
      note: 'declared by the level GLB image, absent from the package and the published directory',
    },
    levels,
    ledger: {
      path: `${relative(args.out)}/asset-ledger.json`,
      entry: ledger.assets[ASSET_ID],
    },
    importer: {
      command: `node scripts/world-import.mjs ${args.package} --unpack ${args.out}`,
      exitCode: published.status,
      stdout: published.stdout.trim().split('\n').slice(0, 3),
    },
  };
  await mkdir(dirname(args.report), { recursive: true });
  await writeFile(args.report, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(`world-qa-uri-texture: ${error.message}`);
  process.exitCode = 1;
});
