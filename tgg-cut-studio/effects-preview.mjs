// Effects preview rendering helpers
export function cssFilterString({ brightness = 1, contrast = 1, saturation = 1, filter = 'none' } = {}) {
  const f = [];
  f.push(`brightness(${brightness})`);
  f.push(`contrast(${contrast})`);
  f.push(`saturate(${saturation})`);
  if (filter === 'grayscale') f.push('grayscale(1)');
  if (filter === 'sepia') f.push('sepia(1)');
  if (filter === 'invert') f.push('invert(1)');
  if (filter === 'warm') f.push('sepia(0.3) saturate(1.2)');
  if (filter === 'cool') f.push('hue-rotate(180deg) saturate(0.9)');
  return f.join(' ');
}

export function applyToCanvas(ctx, img, effects) {
  ctx.filter = cssFilterString(effects);
  ctx.drawImage(img, 0, 0);
  ctx.filter = 'none';
}

export default { cssFilterString, applyToCanvas };
