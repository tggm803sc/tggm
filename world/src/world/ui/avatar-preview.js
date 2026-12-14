/**
 * SVG portrait used by the creation flow. The same avatar parameters drive the
 * 3D runtime, so the preview is a real preview of the chosen palette.
 */
import { resolveAvatarPalette } from '../avatar-config.js';

function hairShape(shape, color) {
  switch (shape) {
    case 'bald':
      return '';
    case 'bun':
      return `<ellipse cx="120" cy="74" rx="34" ry="30" fill="${color}"/><circle cx="120" cy="42" r="15" fill="${color}"/>`;
    case 'locs':
      return `<path d="M86 78 q-6 46 6 72" stroke="${color}" stroke-width="7" fill="none" stroke-linecap="round"/>
        <path d="M154 78 q6 46 -6 72" stroke="${color}" stroke-width="7" fill="none" stroke-linecap="round"/>
        <path d="M96 72 q-2 40 2 58" stroke="${color}" stroke-width="6" fill="none" stroke-linecap="round"/>
        <path d="M144 72 q2 40 -2 58" stroke="${color}" stroke-width="6" fill="none" stroke-linecap="round"/>
        <ellipse cx="120" cy="70" rx="36" ry="30" fill="${color}"/>`;
    case 'curls':
      return `<ellipse cx="120" cy="70" rx="38" ry="32" fill="${color}"/>
        <circle cx="92" cy="58" r="14" fill="${color}"/><circle cx="148" cy="58" r="14" fill="${color}"/>
        <circle cx="104" cy="46" r="13" fill="${color}"/><circle cx="136" cy="46" r="13" fill="${color}"/>`;
    case 'waves':
      return `<path d="M84 74 q10 -40 36 -40 q26 0 36 40 q-14 -18 -36 -14 q-22 -4 -36 14z" fill="${color}"/>
        <path d="M88 74 q28 -10 60 0" stroke="${color}" stroke-width="6" fill="none"/>`;
    case 'fade':
      return `<path d="M86 72 q6 -34 34 -34 q28 0 34 34 q-12 -12 -34 -12 q-22 0 -34 12z" fill="${color}"/>`;
    default:
      return `<path d="M84 76 q4 -42 36 -42 q32 0 36 42 q-16 -20 -36 -18 q-20 -2 -36 18z" fill="${color}"/>`;
  }
}

function accessoryShape(id, accent) {
  if (id === 'cap') return `<path d="M86 64 q8 -28 34 -28 q26 0 34 28z" fill="${accent}"/><rect x="150" y="58" width="28" height="7" rx="3" fill="${accent}"/>`;
  if (id === 'glasses') return `<rect x="94" y="78" width="22" height="12" rx="4" fill="none" stroke="#15181f" stroke-width="3"/><rect x="124" y="78" width="22" height="12" rx="4" fill="none" stroke="#15181f" stroke-width="3"/><path d="M116 84h8" stroke="#15181f" stroke-width="2"/>`;
  if (id === 'phones') return `<path d="M86 76 q0 -30 34 -30 q34 0 34 30" fill="none" stroke="${accent}" stroke-width="7"/><rect x="80" y="74" width="12" height="22" rx="5" fill="${accent}"/><rect x="148" y="74" width="12" height="22" rx="5" fill="${accent}"/>`;
  if (id === 'chain') return `<path d="M108 118 q12 14 24 0" fill="none" stroke="#e8c76a" stroke-width="4"/><circle cx="120" cy="130" r="4" fill="#e8c76a"/>`;
  return '';
}

export function avatarSvg(avatar, { flat = false } = {}) {
  const p = resolveAvatarPalette(avatar);
  const skin = p.skin.color;
  const top = p.outfit.top;
  const bottom = p.outfit.bottom;
  const shoes = p.outfit.shoes;
  const accent = p.outfit.accent;
  const hair = p.hairColor.color;
  const torsoWidth = Math.round(58 * p.build);
  const hipWidth = Math.round(44 * p.build);
  return `<svg viewBox="0 0 240 400" role="img" aria-label="Avatar preview" class="w-avatar-svg">
    <defs>
      <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1b2230"/><stop offset="1" stop-color="#0a0d12"/>
      </linearGradient>
      ${flat ? '' : '<filter id="soft"><feGaussianBlur stdDeviation="6"/></filter>'}
    </defs>
    <rect width="240" height="400" fill="url(#floor)"/>
    <ellipse cx="120" cy="352" rx="66" ry="12" fill="#000" opacity="0.45"${flat ? '' : ' filter="url(#soft)"'}/>
    <g stroke="none">
      <rect x="${120 - hipWidth / 2}" y="212" width="${hipWidth}" height="70" rx="8" fill="${bottom}"/>
      <rect x="${120 - hipWidth / 2 + 2}" y="272" width="${hipWidth / 2 - 4}" height="62" rx="8" fill="${bottom}"/>
      <rect x="${120 - 2}" y="272" width="${hipWidth / 2 - 4}" height="62" rx="8" fill="${bottom}"/>
      <rect x="${120 - hipWidth / 2 + 1}" y="330" width="${hipWidth / 2 - 2}" height="14" rx="5" fill="${shoes}"/>
      <rect x="${120 - 2}" y="330" width="${hipWidth / 2 - 2}" height="14" rx="5" fill="${shoes}"/>
      <rect x="${120 - torsoWidth / 2}" y="150" width="${torsoWidth}" height="72" rx="12" fill="${top}"/>
      <rect x="${120 - torsoWidth / 2}" y="206" width="${torsoWidth}" height="${Math.round(10 * p.build)}" rx="4" fill="${accent}" opacity="0.8"/>
      <rect x="${120 - torsoWidth / 2 - 14}" y="154" width="14" height="86" rx="7" fill="${top}"/>
      <rect x="${120 + torsoWidth / 2}" y="154" width="14" height="86" rx="7" fill="${top}"/>
      <circle cx="${120 - torsoWidth / 2 - 7}" cy="242" r="8" fill="${skin}"/>
      <circle cx="${120 + torsoWidth / 2 + 7}" cy="242" r="8" fill="${skin}"/>
      <rect x="113" y="134" width="14" height="18" rx="5" fill="${skin}"/>
      <ellipse cx="120" cy="104" rx="36" ry="40" fill="${skin}"/>
      <ellipse cx="106" cy="102" rx="4" ry="5" fill="#14100d"/>
      <ellipse cx="134" cy="102" rx="4" ry="5" fill="#14100d"/>
      <path d="M112 120 q8 6 16 0" stroke="#5a3626" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M88 96 q4 -8 12 -8" stroke="#14100d" stroke-width="2.5" fill="none" opacity="0.6"/>
      <path d="M140 88 q8 0 12 8" stroke="#14100d" stroke-width="2.5" fill="none" opacity="0.6"/>
      ${hairShape(p.hair.shape, hair)}
      ${accessoryShape(p.accessory.id, accent)}
    </g>
  </svg>`;
}
