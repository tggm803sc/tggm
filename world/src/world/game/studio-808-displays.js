/**
 * Decorative Studio 808 transport displays. The anonymous signal/levels are
 * authored art, not a readout of a recording or any player/audio data.
 */
import * as THREE from 'three';

const CELL = 64;
const WIDTH = CELL * 3;
const HEIGHT = 48;
const RGB = {
  bg: [14, 24, 30], lighter: [21, 34, 40], grid: [35, 56, 62],
  mint: [116, 202, 175], teal: [70, 133, 132], tealDark: [44, 91, 94],
  amber: [201, 150, 99], pale: [176, 207, 194],
};

function fill(data, x, y, width, height, color) {
  for (let row = y; row < y + height; row++) {
    for (let col = x; col < x + width; col++) {
      const i = ((HEIGHT - 1 - row) * WIDTH + col) * 4;
      data[i] = color[0];
      data[i + 1] = color[1];
      data[i + 2] = color[2];
      data[i + 3] = 255;
    }
  }
}

/** One shared 36 KiB texture, no mip chain, light, external image or animation. */
export function studio808DisplayMaterial() {
  const data = new Uint8Array(WIDTH * HEIGHT * 4);
  fill(data, 0, 0, WIDTH, HEIGHT, RGB.bg);
  for (let c = 0; c < 3; c++) {
    const left = c * CELL;
    fill(data, left + 3, 4, 58, 5, RGB.lighter);
    fill(data, left + 5, 5, 12, 2, RGB.pale);
    fill(data, left + 53, 5, 4, 2, RGB.amber);
    fill(data, left + 3, 40, 58, 3, RGB.lighter);
    for (let i = 0; i < 5; i++) fill(data, left + 6 + i * 11, 13, 1, 22, RGB.grid);
  }
  // Left: a static wave silhouette with a center reference line.
  fill(data, 5, 24, 54, 1, RGB.grid);
  for (let sample = 0; sample < 27; sample++) {
    const peak = Math.max(2, Math.round(2 + 10 * Math.abs(Math.sin(sample * 1.83) * Math.sin(sample * 0.14))));
    fill(data, 5 + sample * 2, 24 - peak, 1, peak * 2 + 1, RGB.mint);
  }
  // Center: the producer's three anonymous arrangement lanes.
  for (const [lane, color, blocks] of [
    [0, RGB.teal, [[0, 21], [23, 17], [43, 10]]],
    [1, RGB.tealDark, [[0, 15], [18, 16], [36, 17]]],
    [2, RGB.teal, [[5, 13], [23, 14], [43, 10]]],
  ]) {
    const y = 14 + lane * 8;
    for (const [offset, width] of blocks) {
      fill(data, CELL + 5 + offset, y, width, 5, color);
      fill(data, CELL + 5 + offset, y, width, 1, lane === 2 ? RGB.amber : RGB.mint);
    }
  }
  fill(data, CELL + 32, 11, 2, 26, RGB.amber);

  // Right: chunky level strips remain recognizable at mobile render scale.
  for (const [bar, segments] of [5, 7, 6, 8, 5, 7].entries()) {
    const x = CELL * 2 + 8 + bar * 8;
    for (let unit = 0; unit < 8; unit++) {
      const active = unit < segments;
      fill(data, x, 36 - unit * 3, 4, 2, !active ? RGB.grid : unit < 6 ? RGB.mint : RGB.amber);
    }
  }
  const map = new THREE.DataTexture(data, WIDTH, HEIGHT, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  // The surface emits a picture, not light. Keep the existing room lighting
  // and don't allocate a per-display material or dynamic GPU update.
  return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}

export function setStudio808DisplayCell(geometry, cell) {
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (cell * CELL + 1.5 + uv.getX(i) * (CELL - 3)) / WIDTH, (1.5 + uv.getY(i) * (HEIGHT - 3)) / HEIGHT);
  }
  uv.needsUpdate = true;
}
