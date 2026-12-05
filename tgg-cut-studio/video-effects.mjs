// TGG CUT STUDIO — Video Effects
export const FILTERS = ['none', 'grayscale', 'sepia', 'invert', 'warm', 'cool'];

export function colorAdjust({ brightness = 1, contrast = 1, saturation = 1 } = {}) {
  return { brightness: clamp(brightness, 0, 3), contrast: clamp(contrast, 0, 3), saturation: clamp(saturation, 0, 3) };
}
function clamp(v, min, max) { return Math.max(min, Math.min(max, Number(v))); }

export function applyFilter(name) {
  if (!FILTERS.includes(name)) throw new Error('unknown filter: ' + name);
  return { filter: name };
}

export function speedControl(rate) {
  const r = Number(rate);
  if (!Number.isFinite(r) || r <= 0) throw new Error('rate must be positive');
  return { playbackRate: r };
}

export function textOverlay({ text, start = 0, end = 5, x = 0.5, y = 0.9, size = 24, color = '#ffffff' } = {}) {
  if (!text) throw new Error('text required');
  return { type: 'text', text, start, end, x, y, size, color };
}

export function transition(type, duration = 0.5) {
  const allowed = ['cut', 'fade', 'dissolve', 'wipe'];
  if (!allowed.includes(type)) throw new Error('unknown transition');
  return { type, duration: Math.max(0, Number(duration)) };
}

export class KeyframeTrack {
  constructor() { this.frames = []; }
  add(time, value) { this.frames.push({ time: Number(time), value }); this.frames.sort((a, b) => a.time - b.time); return this; }
  valueAt(t) {
    if (!this.frames.length) return null;
    if (t <= this.frames[0].time) return this.frames[0].value;
    if (t >= this.frames[this.frames.length - 1].time) return this.frames[this.frames.length - 1].value;
    let i = 0;
    while (i < this.frames.length - 1 && this.frames[i + 1].time <= t) i++;
    const a = this.frames[i], b = this.frames[i + 1];
    const r = (t - a.time) / (b.time - a.time);
    if (typeof a.value === 'number') return a.value + (b.value - a.value) * r;
    return r < 0.5 ? a.value : b.value;
  }
}

export default { colorAdjust, applyFilter, speedControl, textOverlay, transition, KeyframeTrack, FILTERS };
