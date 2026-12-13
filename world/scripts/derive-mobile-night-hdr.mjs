#!/usr/bin/env node
// Reproduce the in-game mobile mip from the shipped CC0 Radiance source.
// Usage from world/: node scripts/derive-mobile-night-hdr.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { FloatType } from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

const dir = new URL('../src/world/assets/2026/', import.meta.url);
const original = await readFile(new URL('sky_night_1k.hdr', dir));
const parsed = new RGBELoader().setDataType(FloatType).parse(
  original.buffer.slice(original.byteOffset, original.byteOffset + original.byteLength),
);
if (parsed.width !== 1024 || parsed.height !== 512) throw new Error('Expected original 1024×512 night probe');
const width = parsed.width / 2, height = parsed.height / 2;
const header = Buffer.from('#?RADIANCE\n# 2x2 solid-angle weighted linear downsample of sky_night_1k.hdr (Poly Haven CC0)\nFORMAT=32-bit_rle_rgbe\n\n-Y ' + height + ' +X ' + width + '\n');
const rows = [header];
const row = Buffer.alloc(width * 4);
for (let y = 0; y < height; y++) {
  const topWeight = Math.sin(Math.PI * (2 * y + 0.5) / parsed.height);
  const lowWeight = Math.sin(Math.PI * (2 * y + 1.5) / parsed.height);
  for (let x = 0; x < width; x++) {
    const a = ((y * 2) * parsed.width + x * 2) * 4;
    const b = a + parsed.width * 4;
    const rgb = [0, 1, 2].map(k =>
      (topWeight * (parsed.data[a+k] + parsed.data[a+4+k]) +
       lowWeight * (parsed.data[b+k] + parsed.data[b+4+k])) / (2 * (topWeight + lowWeight)));
    const light = Math.max(...rgb);
    const exponent = light > 1e-32 ? Math.floor(Math.log2(light)) + 1 : -128;
    const scale = 256 * 2 ** (-exponent);
    for (let c = 0; c < 3; c++) row[c * width + x] = light > 1e-32 ? Math.min(255, Math.round(rgb[c] * scale)) : 0;
    row[3 * width + x] = exponent + 128;
  }
  rows.push(Buffer.from([2, 2, width >> 8, width & 255]));
  // Literal packets are legal Radiance RLE and deterministic across hosts.
  for (let c = 0; c < 4; c++) for (let offset = 0; offset < width; offset += 128) {
    const n = Math.min(128, width - offset), start = c * width + offset;
    rows.push(Buffer.from([n]), Buffer.from(row.subarray(start, start + n)));
  }
}
const mobile = Buffer.concat(rows);
await writeFile(new URL('sky_night_512.hdr', dir), mobile);
console.log(original.length + ' → ' + mobile.length + ' bytes; ' + width + '×' + height);
