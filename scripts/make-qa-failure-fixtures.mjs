/**
 * TGG World — QA failure fixtures.
 *
 * Builds the two doctored files the runtime failure certification serves in place
 * of a delivered LOD, so the demonstration exercises the real loader rather than
 * a mock:
 *
 * 1. `tampered/lod0.glb` — the delivered block's bytes with one byte of the
 *    binary chunk flipped. Same length, different digest: the loader's checksum
 *    refusal has to catch it.
 * 2. `missing-texture/lod0.glb` — a GLB whose only material asks for a texture
 *    index the file does not contain. Its digest matches the reference served
 *    with it, so package integrity passes and the failure happens where a real
 *    missing texture would: while the renderer resolves the resource.
 *
 * Nothing here writes into `public/assets/world`: the files live under
 * `artifacts/` and are served by the QA run, so a delivered asset is never
 * altered on disk.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const DELIVERED = join(ROOT, 'public/assets/world/tgg.textured-block/1.0.1');
const OUT = join(ROOT, 'artifacts/world-staging/fixtures');

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function readGlb(bytes) {
  if (bytes.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  const jsonLength = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8'));
  const binOffset = 20 + jsonLength;
  const binLength = bytes.readUInt32LE(binOffset);
  const binType = bytes.readUInt32LE(binOffset + 4);
  return { json, bin: bytes.subarray(binOffset + 8, binOffset + 8 + binLength), binType, binLength };
}

function writeGlb({ json, bin, binType, binLength }) {
  let jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
  const padding = (4 - (jsonBytes.length % 4)) % 4;
  if (padding) jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(padding, 0x20)]);
  const total = 12 + 8 + jsonBytes.length + 8 + binLength;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBytes.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binLength, 0);
  binHeader.writeUInt32LE(binType, 4);
  return Buffer.concat([header, jsonHeader, jsonBytes, binHeader, bin]);
}

async function main() {
  await mkdir(join(OUT, 'tampered'), { recursive: true });
  await mkdir(join(OUT, 'missing-texture'), { recursive: true });

  const original = await readFile(join(DELIVERED, 'lod/pc/lod0.glb'));
  const { json, bin, binType, binLength } = readGlb(original);

  // 1. One flipped byte inside the binary chunk. Length is unchanged, so this
  //    cannot be confused with a truncated delivery.
  const tampBin = Buffer.from(bin);
  tampBin[Math.floor(tampBin.length / 2)] ^= 0xff;
  const tampered = writeGlb({ json, bin: tampBin, binType, binLength });
  await writeFile(join(OUT, 'tampered/lod0.glb'), tampered);

  // 2. The material points at a texture the file does not have. The GLB itself
  //    is rebuilt, so its digest is the one the reference has to declare.
  const missingJson = JSON.parse(JSON.stringify(json));
  const material = missingJson.materials?.[0];
  if (!material?.pbrMetallicRoughness?.baseColorTexture) {
    throw new Error('the delivered block no longer has a base colour texture to point past');
  }
  // One texture stays in the file, so the dangling thing is the material's index
  // rather than a missing array.
  missingJson.textures = [{ source: 0 }];
  material.pbrMetallicRoughness.baseColorTexture.index = 7;
  const missing = writeGlb({ json: missingJson, bin, binType, binLength });
  await writeFile(join(OUT, 'missing-texture/lod0.glb'), missing);

  const reference = JSON.parse(await readFile(join(DELIVERED, 'scene-ref.pc.json'), 'utf8'));
  reference.levels = reference.levels.map((level, index) =>
    index === 0 ? { ...level, path: 'lod/pc/lod0.glb', bytes: missing.length, sha256: sha256(missing) } : level,
  );
  reference.scene = { ...reference.scene, sha256: sha256(missing) };
  reference.qaFixture = 'missing-texture: material references texture 7 of 1';
  await writeFile(join(OUT, 'missing-texture/scene-ref.pc.json'), `${JSON.stringify(reference, null, 2)}\n`);

  const report = {
    format: 'tgg.world.qa-failure-fixtures.v1',
    source: 'public/assets/world/tgg.textured-block/1.0.1/lod/pc/lod0.glb',
    sourceBytes: original.length,
    sourceSha256: sha256(original),
    tampered: { bytes: tampered.length, sha256: sha256(tampered), note: 'one byte flipped, length unchanged' },
    missingTexture: {
      bytes: missing.length,
      sha256: sha256(missing),
      note: 'material requests texture 7, the file carries 1',
      level: reference.levels[0],
    },
  };
  await writeFile(join(OUT, 'fixtures.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(`world-qa-fixtures: ${error.message}`);
  process.exitCode = 1;
});

