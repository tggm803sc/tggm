import { readFile, mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FACE_KIT_FILES } from '../src/world/avatar/local-face-runtime.js';

const folder = process.argv[2];
if (!folder || process.argv.length !== 3) throw new Error('Usage: node scripts/prepare-local-face-kit.mjs /path/to/four-reviewed-files');
const source = resolve(folder);
const dest = fileURLToPath(new URL('../public/face-scan-kit/', import.meta.url));
const verified = [];
for (const entry of FACE_KIT_FILES) {
  const bytes = await readFile(join(source,entry.file));
  if (bytes.length !== entry.size || createHash('sha256').update(bytes).digest('hex') !== entry.sha256) {
    throw new Error(`${entry.file} does not match the pinned kit; nothing changed.`);
  }
  verified.push({ file:entry.file, bytes });
}
await mkdir(dest,{ recursive:true });
for (const { file,bytes } of verified) {
  const temp = join(dest,`.${randomUUID()}.tmp`);
  try {
    await writeFile(temp,bytes,{ flag:'wx' });
    await rename(temp,join(dest,file));
  } finally { await rm(temp,{ force:true }); }
}
console.log('Verified private kit installed locally. No network requests. Do not ship these files without third-party notice review.');
