import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const files = ['server.mjs', 'preview.html', 'package.json'];
await mkdir(join(root, 'dist'), { recursive: true });
const manifest = { project: '__PROJECT_NAME__', type: 'api', builtAt: new Date().toISOString(), files: [] };
for (const file of files) {
  const content = await readFile(join(root, file));
  manifest.files.push({ file, bytes: content.length });
}
await writeFile(join(root, 'dist', 'manifest.json'), JSON.stringify(manifest, null, 2));
await writeFile(join(root, 'dist', 'server.mjs'), await readFile(join(root, 'server.mjs')));
console.log(`API build complete · ${manifest.files.length} files · ${manifest.files.reduce((sum, entry) => sum + entry.bytes, 0)} bytes`);
