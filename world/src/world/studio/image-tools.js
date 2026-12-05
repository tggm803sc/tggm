/**
 * TGG Avatar Studio — offline pixel tools.
 *
 * Everything here is a pure function over an RGBA buffer, so it runs in the
 * browser without a provider, a key or a model download, and it is testable in
 * Node. These are image operations, not AI generation: no function in this file
 * invents detail that was not in the source.
 */

const byte = (value) => Math.max(0, Math.min(255, Math.round(value)));

export function hexToRgb(hex) {
  const value = String(hex || '').replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const parsed = Number.parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(parsed)) return { r: 255, g: 255, b: 255 };
  return { r: (parsed >> 16) & 255, g: (parsed >> 8) & 255, b: parsed & 255 };
}

export function rgbToHex({ r, g, b }) {
  return `#${[r, g, b].map((value) => byte(value).toString(16).padStart(2, '0')).join('')}`;
}

export function createImageBuffer(width, height, fill = [0, 0, 0, 0]) {
  const w = Math.max(0, Math.floor(Number(width) || 0));
  const h = Math.max(0, Math.floor(Number(height) || 0));
  const data = new Uint8ClampedArray(w * h * 4);
  const [r = 0, g = 0, b = 0, a = 0] = fill;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  }
  return { width: w, height: h, data };
}

export function cloneImageBuffer(image) {
  return { width: image.width, height: image.height, data: new Uint8ClampedArray(image.data) };
}

export function pixelAt(image, x, y) {
  const px = Math.max(0, Math.min(image.width - 1, Math.floor(x)));
  const py = Math.max(0, Math.min(image.height - 1, Math.floor(y)));
  const index = (py * image.width + px) * 4;
  return {
    r: image.data[index],
    g: image.data[index + 1],
    b: image.data[index + 2],
    a: image.data[index + 3],
  };
}

/**
 * Brightness, contrast, saturation and warmth in one pass.
 * Ranges: brightness -100..100, contrast -100..100, saturation -100..100,
 * warmth -100..100. The result is clamped, never wrapped.
 */
export function adjustImage(image, { brightness = 0, contrast = 0, saturation = 0, warmth = 0 } = {}) {
  const out = cloneImageBuffer(image);
  const bright = (Math.max(-100, Math.min(100, Number(brightness) || 0)) / 100) * 255;
  const c = Math.max(-100, Math.min(100, Number(contrast) || 0));
  const contrastFactor = (259 * (c + 255)) / (255 * (259 - c));
  const sat = 1 + Math.max(-100, Math.min(100, Number(saturation) || 0)) / 100;
  const warm = (Math.max(-100, Math.min(100, Number(warmth) || 0)) / 100) * 60;
  const data = out.data;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] + bright;
    let g = data[i + 1] + bright;
    let b = data[i + 2] + bright;
    r = contrastFactor * (r - 128) + 128;
    g = contrastFactor * (g - 128) + 128;
    b = contrastFactor * (b - 128) + 128;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = luma + (r - luma) * sat + warm;
    g = luma + (g - luma) * sat + warm * 0.25;
    b = luma + (b - luma) * sat - warm;
    data[i] = byte(r);
    data[i + 1] = byte(g);
    data[i + 2] = byte(b);
  }
  return out;
}

/** Bilinear resample. Upscaling is interpolation, not detail invention. */
export function resizeImage(image, width, height) {
  const w = Math.max(1, Math.floor(Number(width) || 1));
  const h = Math.max(1, Math.floor(Number(height) || 1));
  if (w === image.width && h === image.height) return cloneImageBuffer(image);
  const out = createImageBuffer(w, h);
  const sx = image.width / w;
  const sy = image.height / h;
  const sample = (x, y) => {
    const px = Math.max(0, Math.min(image.width - 1, x));
    const py = Math.max(0, Math.min(image.height - 1, y));
    return (py * image.width + px) * 4;
  };
  for (let y = 0; y < h; y += 1) {
    const fy = Math.min(image.height - 1, (y + 0.5) * sy - 0.5);
    const y0 = Math.floor(fy);
    const y1 = Math.min(image.height - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x += 1) {
      const fx = Math.min(image.width - 1, (x + 0.5) * sx - 0.5);
      const x0 = Math.floor(fx);
      const x1 = Math.min(image.width - 1, x0 + 1);
      const tx = fx - x0;
      const i00 = sample(x0, y0);
      const i10 = sample(x1, y0);
      const i01 = sample(x0, y1);
      const i11 = sample(x1, y1);
      const o = (y * w + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        const top = image.data[i00 + channel] * (1 - tx) + image.data[i10 + channel] * tx;
        const bottom = image.data[i01 + channel] * (1 - tx) + image.data[i11 + channel] * tx;
        out.data[o + channel] = byte(top * (1 - ty) + bottom * ty);
      }
    }
  }
  return out;
}

export function upscaleImage(image, factor = 2) {
  const scale = Math.max(1, Math.min(8, Math.floor(Number(factor) || 2)));
  return resizeImage(image, image.width * scale, image.height * scale);
}

/** Crop outside the buffer is transparent rather than an error. */
export function cropImage(image, x, y, width, height) {
  const w = Math.max(1, Math.floor(Number(width) || 1));
  const h = Math.max(1, Math.floor(Number(height) || 1));
  const out = createImageBuffer(w, h);
  const ox = Math.floor(Number(x) || 0);
  const oy = Math.floor(Number(y) || 0);
  for (let row = 0; row < h; row += 1) {
    const sourceY = oy + row;
    if (sourceY < 0 || sourceY >= image.height) continue;
    for (let col = 0; col < w; col += 1) {
      const sourceX = ox + col;
      if (sourceX < 0 || sourceX >= image.width) continue;
      const from = (sourceY * image.width + sourceX) * 4;
      const to = (row * w + col) * 4;
      out.data[to] = image.data[from];
      out.data[to + 1] = image.data[from + 1];
      out.data[to + 2] = image.data[from + 2];
      out.data[to + 3] = image.data[from + 3];
    }
  }
  return out;
}

/** Source-over composite of `overlay` onto `base` at (dx, dy). */
export function compositeImage(base, overlay, dx = 0, dy = 0, { opacity = 1 } = {}) {
  const out = cloneImageBuffer(base);
  const alphaScale = Math.max(0, Math.min(1, Number(opacity)));
  const left = Math.floor(Number(dx) || 0);
  const top = Math.floor(Number(dy) || 0);
  for (let y = 0; y < overlay.height; y += 1) {
    const ty = top + y;
    if (ty < 0 || ty >= out.height) continue;
    for (let x = 0; x < overlay.width; x += 1) {
      const tx = left + x;
      if (tx < 0 || tx >= out.width) continue;
      const from = (y * overlay.width + x) * 4;
      const to = (ty * out.width + tx) * 4;
      const sa = (overlay.data[from + 3] / 255) * alphaScale;
      if (sa <= 0) continue;
      const da = out.data[to + 3] / 255;
      const oa = sa + da * (1 - sa);
      for (let channel = 0; channel < 3; channel += 1) {
        const over = overlay.data[from + channel];
        const under = out.data[to + channel];
        out.data[to + channel] = byte((over * sa + under * da * (1 - sa)) / (oa || 1));
      }
      out.data[to + 3] = byte(oa * 255);
    }
  }
  return out;
}

/** Average colour of a square region, used by the photo colour sampler. */
export function sampleRegion(image, x, y, radius = 4) {
  const r = Math.max(0, Math.floor(Number(radius) || 0));
  const cx = Math.floor(Number(x) || 0);
  const cy = Math.floor(Number(y) || 0);
  let count = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumA = 0;
  for (let py = cy - r; py <= cy + r; py += 1) {
    if (py < 0 || py >= image.height) continue;
    for (let px = cx - r; px <= cx + r; px += 1) {
      if (px < 0 || px >= image.width) continue;
      const index = (py * image.width + px) * 4;
      const alpha = image.data[index + 3] / 255;
      sumR += image.data[index] * alpha;
      sumG += image.data[index + 1] * alpha;
      sumB += image.data[index + 2] * alpha;
      sumA += alpha;
      count += 1;
    }
  }
  if (!count || !sumA) return { r: 0, g: 0, b: 0, a: 0, hex: '#000000', samples: count };
  const color = {
    r: Math.round(sumR / sumA),
    g: Math.round(sumG / sumA),
    b: Math.round(sumB / sumA),
    a: Math.round((sumA / count) * 255),
    samples: count,
  };
  return { ...color, hex: rgbToHex(color) };
}

/** Closest entry in `palette` (each with a `color` hex) to the supplied colour. */
export function nearestPaletteEntry(hex, palette = []) {
  const target = hexToRgb(hex);
  let best = null;
  let bestDistance = Infinity;
  palette.forEach((entry) => {
    if (!entry?.color) return;
    const candidate = hexToRgb(entry.color);
    // Weighted RGB distance: the eye is more sensitive to green than blue.
    const distance =
      2 * (target.r - candidate.r) ** 2 +
      4 * (target.g - candidate.g) ** 2 +
      3 * (target.b - candidate.b) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = entry;
    }
  });
  return best ? { ...best, distance: Math.round(Math.sqrt(bestDistance)) } : null;
}

function borderSamples(image) {
  const picks = [
    [0, 0],
    [image.width - 1, 0],
    [0, image.height - 1],
    [image.width - 1, image.height - 1],
    [Math.floor(image.width / 2), 0],
    [Math.floor(image.width / 2), image.height - 1],
  ];
  return picks.map(([x, y]) => pixelAt(image, x, y));
}

function colorDistance(a, b) {
  return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
}

/**
 * Remove a flat backdrop sampled from the image border.
 *
 * This is a chroma-style flood fill, not segmentation: it removes connected
 * pixels close to the border colour and leaves everything else alone. Hair,
 * glass and a busy background are beyond it, and the UI says so instead of
 * promising a matte. Semi-transparent source pixels below 12 alpha already
 * count as background.
 */
export function removeBackground(image, { tolerance = 42, feather = true } = {}) {
  const limit = Math.max(1, Math.min(200, Number(tolerance) || 42));
  const samples = borderSamples(image);
  const background = {
    r: Math.round(samples.reduce((sum, c) => sum + c.r, 0) / samples.length),
    g: Math.round(samples.reduce((sum, c) => sum + c.g, 0) / samples.length),
    b: Math.round(samples.reduce((sum, c) => sum + c.b, 0) / samples.length),
  };
  const out = cloneImageBuffer(image);
  const { width, height, data } = out;
  const total = width * height;
  const visited = new Uint8Array(total);
  const removedMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const matches = (index) => {
    const offset = index * 4;
    if (data[offset + 3] < 12) return true;
    return (
      colorDistance(
        { r: data[offset], g: data[offset + 1], b: data[offset + 2] },
        background,
      ) <= limit
    );
  };
  const push = (index) => {
    if (index < 0 || index >= total || visited[index]) return;
    if (!matches(index)) {
      visited[index] = 1;
      return;
    }
    visited[index] = 1;
    queue[tail++] = index;
  };
  for (let x = 0; x < width; x += 1) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    push(y * width);
    push(y * width + width - 1);
  }
  while (head < tail) {
    const index = queue[head++];
    removedMask[index] = 1;
    data[index * 4 + 3] = 0;
    const x = index % width;
    const y = (index - x) / width;
    if (x > 0) push(index - 1);
    if (x < width - 1) push(index + 1);
    if (y > 0) push(index - width);
    if (y < height - 1) push(index + width);
  }
  if (feather) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        if (removedMask[index]) continue;
        const edge =
          (x > 0 && removedMask[index - 1]) ||
          (x < width - 1 && removedMask[index + 1]) ||
          (y > 0 && removedMask[index - width]) ||
          (y < height - 1 && removedMask[index + width]);
        if (edge) {
          const offset = index * 4 + 3;
          data[offset] = Math.min(data[offset], 170);
        }
      }
    }
  }
  let removed = 0;
  for (let index = 0; index < total; index += 1) if (removedMask[index]) removed += 1;
  return {
    image: out,
    removed,
    total,
    percent: total ? Math.round((removed / total) * 100) : 0,
    background: rgbToHex(background),
  };
}
