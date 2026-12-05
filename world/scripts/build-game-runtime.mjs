/**
 * Build the self-contained Three runtime embedded by offline game exports.
 * The generated file defines globalThis.THREE and globalThis.GLTFLoader.
 */
import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';

await mkdir('public', { recursive: true });
await build({
  stdin: {
    contents: `
      import * as THREE from 'three';
      import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
      globalThis.THREE = THREE;
      globalThis.GLTFLoader = GLTFLoader;
    `,
    resolveDir: process.cwd(),
    sourcefile: 'game-runtime-entry.js',
  },
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  outfile: 'public/game-runtime.js',
  legalComments: 'none',
});
console.log('Built public/game-runtime.js');
