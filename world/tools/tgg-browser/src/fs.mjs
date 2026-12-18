import { readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

/** Recursively list files under `dir`, with forward-slash paths. */
export async function walk(dir, base = dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, base, out);
    else out.push(relative(base, full).split('\\').join('/'));
  }
  return out;
}
