/**
 * TGG Avatar Studio — offline portrait composer.
 *
 * Builds a deterministic SVG bust from the same avatar parameters the 3D world
 * renders: face shape, eye colour, brows, skin finish, hair, facial hair,
 * expression and accessories. This is a drawing, not a generated photo; the UI
 * never labels it as AI. It renders on a phone without WebGL, exports as PNG in
 * the browser, and is testable as a string in Node.
 */
import {
  STUDIO_APPEARANCE,
  resolveAvatarPalette,
  resolveFaceExpression,
  resolveFaceRig,
} from '../avatar-config.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

function escapeXml(value) {
  return String(value ?? '').replace(/[<>&"']/g, (character) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;',
    "'": '&apos;',
  })[character]);
}

export function mixHex(a, b, t = 0.5) {
  const parse = (hex) => {
    const value = String(hex || '#000000').replace('#', '');
    const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
    const number = Number.parseInt(full.slice(0, 6), 16) || 0;
    return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
  };
  const [ar, ag, ab] = parse(a);
  const [br, bg, bb] = parse(b);
  const ratio = clamp(num(t, 0.5), 0, 1);
  const to = (x, y) => Math.round(x + (y - x) * ratio).toString(16).padStart(2, '0');
  return `#${to(ar, br)}${to(ag, bg)}${to(ab, bb)}`;
}

export const PORTRAIT_BACKGROUNDS = Object.freeze([
  { id: 'studio', label: 'Studio grey', stops: ['#39414d', '#171b22'], vignette: '#05070a' },
  { id: 'warm', label: 'Warm room', stops: ['#5a4331', '#221812'], vignette: '#0d0805' },
  { id: 'neon', label: 'Neon street', stops: ['#3a1450', '#0b0f1c'], vignette: '#04030a', glow: '#7cf6c9' },
  { id: 'daylight', label: 'Daylight', stops: ['#d8e3ee', '#8ea3b8'], vignette: '#5b6b7c' },
  { id: 'charcoal', label: 'Charcoal', stops: ['#23262b', '#0b0d10'], vignette: '#000000' },
  { id: 'transparent', label: 'Transparent', stops: null, vignette: null },
]);

export const PORTRAIT_LIGHTING = Object.freeze([
  { id: 'key', label: 'Key left', from: '#fff3e2', to: '#241a14', strength: 0.42, angle: 120 },
  { id: 'rim', label: 'Rim right', from: '#d8ecff', to: '#141a24', strength: 0.5, angle: 20 },
  { id: 'soft', label: 'Soft top', from: '#ffffff', to: '#3a3f48', strength: 0.28, angle: 90 },
  { id: 'dramatic', label: 'Dramatic', from: '#ffd9a8', to: '#0b0b0f', strength: 0.62, angle: 135 },
]);

export const PORTRAIT_FRAMINGS = Object.freeze([
  { id: 'close', label: 'Close-up', scale: 1.3, offsetY: 90 },
  { id: 'medium', label: 'Head and shoulders', scale: 1, offsetY: 0 },
  { id: 'wide', label: 'Wide', scale: 0.82, offsetY: -40 },
]);

const FACE_SHAPES = {
  oval: { w: 1, h: 1, jaw: 0.14, chin: 0.04, cheek: 0.06, forehead: 0.1 },
  angular: { w: 1.01, h: 1.02, jaw: 0.26, chin: 0.08, cheek: 0.14, forehead: 0.03 },
  round: { w: 1.06, h: 0.97, jaw: 0.04, chin: 0, cheek: 0.16, forehead: 0.16 },
  long: { w: 0.94, h: 1.07, jaw: 0.15, chin: 0.06, cheek: 0.04, forehead: 0.02 },
  square: { w: 1.05, h: 1.01, jaw: 0.3, chin: 0.1, cheek: 0.08, forehead: 0.08 },
  heart: { w: 1.02, h: 1, jaw: 0.03, chin: 0.02, cheek: 0.12, forehead: 0.15 },
  diamond: { w: 0.96, h: 1.04, jaw: 0.08, chin: 0.04, cheek: 0.17, forehead: 0.01 },
};

const EXPRESSIONS = {
  neutral: { brow: 0, browTilt: 0, smile: 0, lid: 1, open: 0 },
  smile: { brow: 0.14, browTilt: -0.1, smile: 1, lid: 0.92, open: 0.1 },
  frown: { brow: -0.24, browTilt: 0.24, smile: -1, lid: 0.96, open: 0.02 },
  surprised: { brow: 0.4, browTilt: 0, smile: 0, lid: 1.18, open: 0.62 },
  thinking: { brow: -0.08, browTilt: 0.32, smile: -0.3, lid: 0.9, open: 0.06 },
  listen: { brow: 0.2, browTilt: -0.06, smile: 0.3, lid: 1, open: 0.14 },
  angry: { brow: -0.34, browTilt: 0.5, smile: -0.9, lid: 1.02, open: 0.12 },
  sad: { brow: -0.2, browTilt: -0.24, smile: -0.8, lid: 0.84, open: 0.05 },
  confident: { brow: 0.24, browTilt: -0.16, smile: 0.75, lid: 0.9, open: 0.08 },
  tired: { brow: -0.14, browTilt: 0.06, smile: 0.05, lid: 0.66, open: 0.04 },
};

const HAIR_GROUP = {
  cap: 'short', fade: 'short', buzz: 'buzz', crop: 'short', crew: 'short', undercut: 'undercut',
  pixie: 'pixie', part: 'part', shag: 'short', curls: 'curls', waves: 'waves', long: 'long',
  locs: 'locs', braids: 'braids', cornrows: 'braids', twist: 'curls', frohawk: 'frohawk',
  bun: 'bun', ponytail: 'ponytail', bob: 'bob', none: 'bald',
};

function hairSvg(style, color, cx, cy, rx, ry, shade) {
  const group = HAIR_GROUP[style] || 'short';
  const cap = `<path d="M${cx - rx * 1.02} ${cy - ry * 0.14} C${cx - rx * 1.04} ${cy - ry * 0.96} ${cx + rx * 1.04} ${cy - ry * 0.96} ${cx + rx * 1.02} ${cy - ry * 0.14} C${cx + rx * 0.72} ${cy - ry * 0.44} ${cx - rx * 0.72} ${cy - ry * 0.46} ${cx - rx * 1.02} ${cy - ry * 0.14} Z" fill="${color}"/>`;
  const longBack = `<path d="M${cx - rx * 1.16} ${cy - ry * 0.5} C${cx - rx * 1.3} ${cy + ry * 0.7} ${cx - rx * 1.05} ${cy + ry * 1.25} ${cx - rx * 0.8} ${cy + ry * 1.35} L${cx + rx * 0.8} ${cy + ry * 1.35} C${cx + rx * 1.05} ${cy + ry * 1.25} ${cx + rx * 1.3} ${cy + ry * 0.7} ${cx + rx * 1.16} ${cy - ry * 0.5} Z" fill="${color}" opacity="0.96"/>`;
  switch (group) {
    case 'bald':
      return '';
    case 'buzz':
      return `<path d="M${cx - rx * 0.98} ${cy - ry * 0.2} C${cx - rx * 1.02} ${cy - ry * 0.92} ${cx + rx * 1.02} ${cy - ry * 0.92} ${cx + rx * 0.98} ${cy - ry * 0.2} C${cx + rx * 0.66} ${cy - ry * 0.36} ${cx - rx * 0.66} ${cy - ry * 0.36} ${cx - rx * 0.98} ${cy - ry * 0.2} Z" fill="${color}" opacity="0.5"/>`;
    case 'undercut':
      return `<path d="M${cx - rx * 1.02} ${cy - ry * 0.3} C${cx - rx * 0.9} ${cy - ry * 1} ${cx + rx * 1.06} ${cy - ry * 0.98} ${cx + rx * 0.92} ${cy - ry * 0.62} C${cx + rx * 0.5} ${cy - ry * 0.9} ${cx - rx * 0.3} ${cy - ry * 0.78} ${cx - rx * 1.02} ${cy - ry * 0.3} Z" fill="${color}"/>`;
    case 'pixie':
      return `${cap}<path d="M${cx + rx * 0.55} ${cy - ry * 0.82} q${rx * 0.5} ${ry * 0.28} ${rx * 0.42} ${ry * 0.62} q${-rx * 0.2} ${-ry * 0.4} ${-rx * 0.5} ${-ry * 0.5} Z" fill="${color}"/>`;
    case 'part':
      return `<path d="M${cx - rx * 1.02} ${cy - ry * 0.16} C${cx - rx * 1.02} ${cy - ry * 0.98} ${cx + rx * 0.86} ${cy - ry * 1.02} ${cx + rx * 1.04} ${cy - ry * 0.28} C${cx + rx * 0.4} ${cy - ry * 0.58} ${cx - rx * 0.1} ${cy - ry * 0.44} ${cx - rx * 0.2} ${cy - ry * 0.74} C${cx - rx * 0.48} ${cy - ry * 0.44} ${cx - rx * 0.8} ${cy - ry * 0.4} ${cx - rx * 1.02} ${cy - ry * 0.16} Z" fill="${color}"/>`;
    case 'curls':
      return `${longBack}${cap}<g fill="${color}">${Array.from({ length: 7 }, (_, index) => {
        const angle = -Math.PI * 0.9 + (index / 6) * Math.PI * 1.8;
        return `<circle cx="${(cx + Math.cos(angle) * rx * 0.98).toFixed(1)}" cy="${(cy - ry * 0.42 + Math.sin(angle) * ry * 0.62).toFixed(1)}" r="${(rx * 0.2).toFixed(1)}"/>`;
      }).join('')}</g>`;
    case 'waves':
      return `${longBack}<path d="M${cx - rx * 1.04} ${cy - ry * 0.18} C${cx - rx * 1.1} ${cy - ry * 1} ${cx + rx * 1.08} ${cy - ry * 1} ${cx + rx * 1.04} ${cy - ry * 0.18} q${-rx * 0.5} ${ry * 0.26} ${-rx * 0.9} 0 q${rx * 0.2} ${-ry * 0.5} ${rx * 0.9} ${-ry * 0.34} q${rx * 0.4} ${-ry * 0.2} ${rx * 0.9} ${ry * 0.34} q${-rx * 0.5} ${ry * 0.2} ${-rx * 0.9} 0 Z" fill="${color}"/>`;
    case 'long':
      return `${longBack}${cap}<path d="M${cx - rx * 1.02} ${cy - ry * 0.1} q${rx * 0.5} ${ry * 0.6} ${rx * 0.16} ${ry * 1.1} l${rx * 0.5} 0 q${-rx * 0.4} ${-ry * 0.4} ${-rx * 0.1} ${-ry * 1.1} Z" fill="${color}" opacity="0.85"/><path d="M${cx + rx * 1.02} ${cy - ry * 0.1} q${-rx * 0.5} ${ry * 0.6} ${-rx * 0.16} ${ry * 1.1} l${-rx * 0.5} 0 q${rx * 0.4} ${-ry * 0.4} ${rx * 0.1} ${-ry * 1.1} Z" fill="${color}" opacity="0.85"/>`;
    case 'locs':
      return `${cap}${Array.from({ length: 9 }, (_, index) => {
        const t = index / 8;
        const x = cx - rx * 0.96 + t * rx * 1.92;
        return `<path d="M${x.toFixed(1)} ${cy - ry * 0.1} q${((t - 0.5) * 20).toFixed(1)} ${ry * 0.7} ${((t - 0.5) * 26).toFixed(1)} ${ry * 1.25}" stroke="${color}" stroke-width="${(rx * 0.1).toFixed(1)}" stroke-linecap="round" fill="none"/>`;
      }).join('')}`;
    case 'braids':
      return `${cap}${Array.from({ length: 10 }, (_, index) => {
        const t = index / 9;
        const x = cx - rx * 1.08 + t * rx * 2.16;
        return `<path d="M${x.toFixed(1)} ${cy - ry * 0.2} q${((t - 0.5) * 16).toFixed(1)} ${ry * 0.8} ${((t - 0.5) * 20).toFixed(1)} ${ry * 1.4}" stroke="${mixHex(color, shade, 0.25)}" stroke-width="${(rx * 0.075).toFixed(1)}" stroke-linecap="round" fill="none"/><circle cx="${(x + (t - 0.5) * 20).toFixed(1)}" cy="${(cy + ry * 1.2).toFixed(1)}" r="${(rx * 0.045).toFixed(1)}" fill="${mixHex(color, '#e8c76a', 0.55)}"/>`;
      }).join('')}`;
    case 'frohawk':
      return `${cap}<path d="M${cx - rx * 0.24} ${cy - ry * 0.86} q${rx * 0.24} ${-ry * 0.72} ${rx * 0.5} ${-ry * 0.1} q${-rx * 0.12} ${ry * 0.36} ${-rx * 0.5} ${ry * 0.1} Z" fill="${color}"/>`;
    case 'bun':
      return `${longBack}${cap}<circle cx="${cx}" cy="${(cy - ry * 1.05).toFixed(1)}" r="${(rx * 0.32).toFixed(1)}" fill="${color}"/>`;
    case 'ponytail':
      return `${cap}<path d="M${(cx + rx * 0.86).toFixed(1)} ${(cy - ry * 0.5).toFixed(1)} q${rx * 0.62} ${ry * 0.5} ${rx * 0.38} ${ry * 1.4} q${-rx * 0.36} ${-ry * 0.1} ${-rx * 0.44} ${-ry * 0.7} q${-rx * 0.14} ${-ry * 0.5} ${rx * 0.06} ${-ry * 0.7} Z" fill="${color}"/>`;
    case 'bob':
      return `<path d="M${cx - rx * 1.14} ${cy - ry * 0.42} C${cx - rx * 1.24} ${cy + ry * 0.36} ${cx - rx * 1.02} ${cy + ry * 0.7} ${cx - rx * 0.78} ${cy + ry * 0.74} L${cx + rx * 0.78} ${cy + ry * 0.74} C${cx + rx * 1.02} ${cy + ry * 0.7} ${cx + rx * 1.24} ${cy + ry * 0.36} ${cx + rx * 1.14} ${cy - ry * 0.42} C${cx + rx * 0.7} ${cy - ry * 1.1} ${cx - rx * 0.7} ${cy - ry * 1.1} ${cx - rx * 1.14} ${cy - ry * 0.42} Z" fill="${color}"/>`;
    default:
      return cap;
  }
}

function facialHairSvg(id, color, cx, cy, rx, ry) {
  if (!id || id === 'clean') return '';
  const tone = mixHex(color, '#2a1a12', 0.4);
  const stubble = id === 'stubble' || id === 'designer-stubble';
  const opacity = stubble ? 0.32 : 0.72;
  const goatee = id === 'goatee' || id === 'chin-strap';
  const mustacheOnly = id === 'mustache';
  const beard = `<path d="M${cx - rx * 0.72} ${cy + ry * 0.22} C${cx - rx * 0.84} ${cy + ry * 0.72} ${cx - rx * 0.36} ${cy + ry * 1.02} ${cx} ${cy + ry * 1.02} C${cx + rx * 0.36} ${cy + ry * 1.02} ${cx + rx * 0.84} ${cy + ry * 0.72} ${cx + rx * 0.72} ${cy + ry * 0.22} C${cx + rx * 0.46} ${cy + ry * 0.46} ${cx - rx * 0.46} ${cy + ry * 0.46} ${cx - rx * 0.72} ${cy + ry * 0.22} Z" fill="${tone}" opacity="${opacity}"/>`;
  const chin = `<path d="M${cx - rx * 0.34} ${cy + ry * 0.58} C${cx - rx * 0.3} ${cy + ry * 0.96} ${cx + rx * 0.3} ${cy + ry * 0.96} ${cx + rx * 0.34} ${cy + ry * 0.58} C${cx + rx * 0.16} ${cy + ry * 0.7} ${cx - rx * 0.16} ${cy + ry * 0.7} ${cx - rx * 0.34} ${cy + ry * 0.58} Z" fill="${tone}" opacity="0.8"/>`;
  const lip = `<path d="M${cx - rx * 0.34} ${cy + ry * 0.4} q${rx * 0.18} ${-ry * 0.1} ${rx * 0.34} 0 q${rx * 0.16} ${-ry * 0.1} ${rx * 0.34} 0 q${-rx * 0.2} ${ry * 0.14} ${-rx * 0.34} ${ry * 0.06} q${-rx * 0.2} ${ry * 0.08} ${-rx * 0.34} ${-ry * 0.06} Z" fill="${tone}" opacity="0.75"/>`;
  if (mustacheOnly) return lip;
  if (goatee) return `${chin}${lip}`;
  if (id === 'chin-strap') return `<path d="M${cx - rx * 0.9} ${cy - ry * 0.02} q${rx * 0.1} ${ry * 0.7} ${rx * 0.5} ${ry * 0.86} q${rx * 0.4} ${-ry * 0.16} ${rx * 0.5} ${-ry * 0.86}" stroke="${tone}" stroke-width="${rx * 0.1}" fill="none"/>`;
  return `${beard}${lip}`;
}

/**
 * Compose a portrait SVG.
 *
 * options: background, lighting, framing, expression, viseme {jaw, wide, round},
 * name (shown only in the accessible title), aspect (e.g. 'square' for a
 * profile photo), transparentBackground.
 */
export function portraitSvg(avatar = {}, options = {}) {
  const palette = resolveAvatarPalette(avatar);
  const rig = resolveFaceRig(avatar);
  const look = palette.studio || {};
  const shape = FACE_SHAPES[look.face] || FACE_SHAPES.oval;
  const expressionId = options.expression || resolveFaceExpression(avatar);
  const pose = EXPRESSIONS[expressionId] || EXPRESSIONS.neutral;
  const background = PORTRAIT_BACKGROUNDS.find((entry) => entry.id === options.background) || PORTRAIT_BACKGROUNDS[0];
  const lighting = PORTRAIT_LIGHTING.find((entry) => entry.id === options.lighting) || PORTRAIT_LIGHTING[0];
  const framing =
    PORTRAIT_FRAMINGS.find((entry) => entry.id === options.framing) ||
    PORTRAIT_FRAMINGS.find((entry) => entry.id === 'medium');
  const skin = palette.skin.color;
  const skinShade = mixHex(skin, '#2a140c', 0.34);
  const skinLight = mixHex(skin, '#fff0e2', 0.34);
  const hairColor = palette.hairColor.color;
  const eyeOption = STUDIO_APPEARANCE.eyes.find((entry) => entry.id === look.eyes);
  const eyeColor = eyeOption?.color || '#4a2c18';
  const outfit = palette.outfit;
  const accent = avatar.accent || outfit.accent || '#7cf6c9';
  const viseme = options.viseme && typeof options.viseme === 'object' ? options.viseme : null;

  const canvasW = options.aspect === 'square' ? 720 : 600;
  const canvasH = 720;
  const cx = canvasW / 2;
  const baseRx = canvasW * 0.245;
  const baseRy = 200;
  const rx = baseRx * shape.w * (0.94 + 0.08 * num(rig.jawWidth, 1));
  const ry = baseRy * shape.h * (0.96 + 0.05 * num(rig.chinHeight, 1));
  const cy = 300 - (shape.h - 1) * 60;
  const eyeY = cy - ry * 0.13;
  const eyeX = rx * 0.37 * num(rig.eyeSpacing, 1);
  const eyeR = 22 * num(rig.eyeSize, 1);
  const lid = clamp(pose.lid * (viseme ? 1 : 1), 0.35, 1.3);
  const smile = clamp(pose.smile + (options.smile || 0), -1, 1);
  const mouthOpen = clamp((pose.open + (viseme ? num(viseme.jaw, 0) * 0.55 : 0)) * 1.0, 0, 0.9);
  const mouthWide = clamp(1 + (viseme ? (num(viseme.wide, 0.4) - 0.4) * 0.5 : 0), 0.8, 1.2);
  const mouthY = cy + ry * 0.48;
  const mouthW = rx * 0.42 * num(rig.mouthWidth, 1) * mouthWide;
  const lipThickness = 7 * num(rig.lipThickness, 1);
  const browY = eyeY - eyeR * 1.5;
  const browThickness = 7 * (palette.studio?.brow?.thick || 1);

  const defs = `
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0.2" y2="1">
        ${background.stops ? `<stop offset="0" stop-color="${background.stops[0]}"/><stop offset="1" stop-color="${background.stops[1]}"/>` : ''}
      </linearGradient>
      <radialGradient id="vignette" cx="0.5" cy="0.38" r="0.72">
        <stop offset="0.45" stop-color="#000000" stop-opacity="0"/>
        <stop offset="1" stop-color="${background.vignette || '#000000'}" stop-opacity="0.55"/>
      </radialGradient>
      <radialGradient id="faceLight" cx="${lighting.angle > 90 ? 0.32 : 0.7}" cy="0.34" r="0.75">
        <stop offset="0" stop-color="${skinLight}" stop-opacity="${lighting.strength}"/>
        <stop offset="0.6" stop-color="${skinLight}" stop-opacity="0"/>
        <stop offset="1" stop-color="${skinShade}" stop-opacity="${lighting.strength * 0.9}"/>
      </radialGradient>
      <linearGradient id="torso" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${outfit.top}"/><stop offset="1" stop-color="${outfit.bottom}"/>
      </linearGradient>
      <filter id="grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="noise"/>
        <feColorMatrix type="saturate" values="0"/>
        <feComponentTransfer><feFuncA type="linear" slope="0.05"/></feComponentTransfer>
      </filter>
    </defs>`;

  const backgroundLayer = background.id === 'transparent'
    ? ''
    : `<rect width="${canvasW}" height="${canvasH}" fill="url(#bg)"/><rect width="${canvasW}" height="${canvasH}" fill="url(#vignette)"/>${background.glow ? `<circle cx="${canvasW * 0.82}" cy="${canvasH * 0.2}" r="150" fill="${background.glow}" opacity="0.14"/>` : ''}`;

  const shoulders = `
    <g>
      <path d="M${cx - rx * 2.35} ${canvasH + 40} C${cx - rx * 2.1} ${cy + ry * 1.35} ${cx - rx * 0.9} ${cy + ry * 0.98} ${cx} ${cy + ry * 0.98} C${cx + rx * 0.9} ${cy + ry * 0.98} ${cx + rx * 2.1} ${cy + ry * 1.35} ${cx + rx * 2.35} ${canvasH + 40} Z" fill="url(#torso)"/>
      <path d="M${cx - rx * 0.42} ${cy + ry * 0.98} q${rx * 0.42} ${ry * 0.2} ${rx * 0.84} 0" stroke="${accent}" stroke-width="${rx * 0.06}" fill="none" opacity="0.75"/>
      <rect x="${cx - rx * 0.14}" y="${(cy + ry * 0.82).toFixed(1)}" width="${rx * 0.28}" height="${ry * 0.3}" rx="${rx * 0.06}" fill="${skinShade}"/>
    </g>`;

  const ears = `
    <ellipse cx="${(cx - rx * 0.99).toFixed(1)}" cy="${(cy + ry * 0.04).toFixed(1)}" rx="${(rx * 0.12 * num(rig.earSize, 1)).toFixed(1)}" ry="${(ry * 0.16 * num(rig.earSize, 1)).toFixed(1)}" fill="${skin}" transform="rotate(${-8 * num(rig.earAngle, 1)} ${(cx - rx * 0.99).toFixed(1)} ${(cy + ry * 0.04).toFixed(1)})"/>
    <ellipse cx="${(cx + rx * 0.99).toFixed(1)}" cy="${(cy + ry * 0.04).toFixed(1)}" rx="${(rx * 0.12 * num(rig.earSize, 1)).toFixed(1)}" ry="${(ry * 0.16 * num(rig.earSize, 1)).toFixed(1)}" fill="${skin}" transform="rotate(${8 * num(rig.earAngle, 1)} ${(cx + rx * 0.99).toFixed(1)} ${(cy + ry * 0.04).toFixed(1)})"/>`;

  const head = `
    <path d="M${cx} ${(cy - ry).toFixed(1)} C${(cx + rx * 0.86).toFixed(1)} ${(cy - ry).toFixed(1)} ${(cx + rx).toFixed(1)} ${(cy - ry * 0.36).toFixed(1)} ${(cx + rx).toFixed(1)} ${(cy + ry * 0.02).toFixed(1)} C${(cx + rx * 0.98).toFixed(1)} ${(cy + ry * (0.5 + shape.jaw * 0.6)).toFixed(1)} ${(cx + rx * 0.48).toFixed(1)} ${(cy + ry * (0.9 + shape.chin * 0.4)).toFixed(1)} ${cx} ${(cy + ry * (0.96 + shape.chin * 0.35)).toFixed(1)} C${(cx - rx * 0.48).toFixed(1)} ${(cy + ry * (0.9 + shape.chin * 0.4)).toFixed(1)} ${(cx - rx * 0.98).toFixed(1)} ${(cy + ry * (0.5 + shape.jaw * 0.6)).toFixed(1)} ${(cx - rx).toFixed(1)} ${(cy + ry * 0.02).toFixed(1)} C${(cx - rx).toFixed(1)} ${(cy - ry * 0.36).toFixed(1)} ${(cx - rx * 0.86).toFixed(1)} ${(cy - ry).toFixed(1)} ${cx} ${(cy - ry).toFixed(1)} Z" fill="${skin}"/>
    <path d="M${(cx - rx * 0.97).toFixed(1)} ${(cy + ry * 0.08).toFixed(1)} C${(cx - rx * 0.8).toFixed(1)} ${(cy + ry * 0.64).toFixed(1)} ${(cx - rx * 0.35).toFixed(1)} ${(cy + ry * 0.86).toFixed(1)} ${cx} ${(cy + ry * 0.9).toFixed(1)} L${cx} ${(cy + ry * 0.99).toFixed(1)} C${(cx - rx * 0.46).toFixed(1)} ${(cy + ry * 0.94).toFixed(1)} ${(cx - rx * 0.94).toFixed(1)} ${(cy + ry * 0.56).toFixed(1)} ${(cx - rx).toFixed(1)} ${(cy + ry * 0.02).toFixed(1)} Z" fill="${skinShade}" opacity="0.35"/>
    <path d="M${(cx + rx * 0.97).toFixed(1)} ${(cy + ry * 0.08).toFixed(1)} C${(cx + rx * 0.8).toFixed(1)} ${(cy + ry * 0.64).toFixed(1)} ${(cx + rx * 0.35).toFixed(1)} ${(cy + ry * 0.86).toFixed(1)} ${cx} ${(cy + ry * 0.9).toFixed(1)} L${cx} ${(cy + ry * 0.99).toFixed(1)} C${(cx + rx * 0.46).toFixed(1)} ${(cy + ry * 0.94).toFixed(1)} ${(cx + rx * 0.94).toFixed(1)} ${(cy + ry * 0.56).toFixed(1)} ${(cx + rx).toFixed(1)} ${(cy + ry * 0.02).toFixed(1)} Z" fill="${skinShade}" opacity="0.18"/>
    <ellipse cx="${cx}" cy="${(cy - ry * 0.02).toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="url(#faceLight)" opacity="0.9"/>
    <path d="M${(cx - rx * 0.42).toFixed(1)} ${(cy + ry * 0.1).toFixed(1)} q${rx * 0.42} ${ry * 0.16} ${rx * 0.84} 0" stroke="${skinShade}" stroke-width="${Math.max(1, rx * 0.012).toFixed(1)}" fill="none" opacity="0.4"/>`;

  const blush = `
    <ellipse cx="${(cx - rx * 0.56).toFixed(1)}" cy="${(cy + ry * 0.2).toFixed(1)}" rx="${(rx * 0.2).toFixed(1)}" ry="${(ry * 0.08).toFixed(1)}" fill="${mixHex(skin, '#c2543f', 0.35)}" opacity="0.22"/>
    <ellipse cx="${(cx + rx * 0.56).toFixed(1)}" cy="${(cy + ry * 0.2).toFixed(1)}" rx="${(rx * 0.2).toFixed(1)}" ry="${(ry * 0.08).toFixed(1)}" fill="${mixHex(skin, '#c2543f', 0.35)}" opacity="0.22"/>`;

  const eyes = [-1, 1].map((side) => {
    const x = cx + side * eyeX;
    const openY = eyeR * 0.74 * lid;
    const tilt = side * (num(rig.eyeAngle, 1) - 1) * 6;
    return `
      <g transform="rotate(${tilt.toFixed(1)} ${x.toFixed(1)} ${eyeY.toFixed(1)})">
        <ellipse cx="${x.toFixed(1)}" cy="${eyeY.toFixed(1)}" rx="${(eyeR * 1.05).toFixed(1)}" ry="${openY.toFixed(1)}" fill="#f3ece2"/>
        <circle cx="${(x + side * eyeR * 0.06).toFixed(1)}" cy="${eyeY.toFixed(1)}" r="${(eyeR * 0.52).toFixed(1)}" fill="${eyeColor}"/>
        <circle cx="${(x + side * eyeR * 0.06).toFixed(1)}" cy="${eyeY.toFixed(1)}" r="${(eyeR * 0.23).toFixed(1)}" fill="#0a0806"/>
        <circle cx="${(x + side * eyeR * 0.2).toFixed(1)}" cy="${(eyeY - eyeR * 0.2).toFixed(1)}" r="${(eyeR * 0.11).toFixed(1)}" fill="#ffffff" opacity="0.9"/>
        <path d="M${(x - eyeR * 1.05).toFixed(1)} ${eyeY.toFixed(1)} q${(eyeR * 0.5).toFixed(1)} ${(-openY * 0.95).toFixed(1)} ${(eyeR * 2.1).toFixed(1)} 0" stroke="#231610" stroke-width="${(eyeR * 0.11).toFixed(1)}" fill="none" stroke-linecap="round"/>
        <path d="M${(x - eyeR * 1.05).toFixed(1)} ${(eyeY + eyeR * 0.02).toFixed(1)} q${(eyeR * 0.55).toFixed(1)} ${(openY * 0.75).toFixed(1)} ${(eyeR * 2.1).toFixed(1)} 0" stroke="${skinShade}" stroke-width="${(eyeR * 0.08).toFixed(1)}" fill="none" stroke-linecap="round" opacity="0.6"/>
      </g>`;
  }).join('');

  const browOffset = pose.brow * 10;
  const brows = [-1, 1].map((side) => {
    const x0 = cx + side * eyeX * 0.9;
    const arch = 10 + (palette.studio?.brow?.arch || 0.2) * 14;
    const tilt = pose.browTilt * 8 * -side;
    return `<path d="M${(x0 - eyeR * 1.05).toFixed(1)} ${(browY - browOffset).toFixed(1)} q${(eyeR * 0.9).toFixed(1)} ${(-arch - tilt).toFixed(1)} ${(eyeR * 2.05).toFixed(1)} ${(tilt * 0.5).toFixed(1)}" stroke="${mixHex(hairColor, skin, 0.24)}" stroke-width="${browThickness.toFixed(1)}" stroke-linecap="round" fill="none"/>`;
  }).join('');

  const noseBridge = `
    <path d="M${(cx - rx * 0.05 * num(rig.noseBridgeWidth, 1)).toFixed(1)} ${(eyeY + eyeR * 0.7).toFixed(1)} q${(rx * 0.03).toFixed(1)} ${(ry * 0.18 * num(rig.noseLength, 1)).toFixed(1)} ${(rx * 0.01).toFixed(1)} ${(ry * 0.24 * num(rig.noseLength, 1)).toFixed(1)}" stroke="${skinShade}" stroke-width="${(rx * 0.09 * num(rig.noseWidth, 1)).toFixed(1)}" fill="none" stroke-linecap="round" opacity="0.5"/>
    <ellipse cx="${cx}" cy="${(cy + ry * 0.24).toFixed(1)}" rx="${(rx * 0.1 * num(rig.noseTipWidth, 1)).toFixed(1)}" ry="${(ry * 0.05 * num(rig.noseTipHeight, 1)).toFixed(1)}" fill="${skinLight}" opacity="0.8"/>
    <ellipse cx="${(cx - rx * 0.075 * num(rig.nostrilWidth, 1)).toFixed(1)}" cy="${(cy + ry * 0.28).toFixed(1)}" rx="${(rx * 0.028).toFixed(1)}" ry="${(ry * 0.016).toFixed(1)}" fill="${mixHex(skin, '#34180f', 0.65)}" opacity="0.65"/>
    <ellipse cx="${(cx + rx * 0.075 * num(rig.nostrilWidth, 1)).toFixed(1)}" cy="${(cy + ry * 0.28).toFixed(1)}" rx="${(rx * 0.028).toFixed(1)}" ry="${(ry * 0.016).toFixed(1)}" fill="${mixHex(skin, '#34180f', 0.65)}" opacity="0.65"/>`;

  const lipColor = mixHex(skin, '#8a3a38', 0.42);
  const upperLip = `M${(cx - mouthW).toFixed(1)} ${mouthY.toFixed(1)} q${(mouthW * 0.4).toFixed(1)} ${(-lipThickness * (0.9 + smile * 0.4)).toFixed(1)} ${(mouthW * 0.5).toFixed(1)} ${(-lipThickness * 0.2).toFixed(1)} q${(mouthW * 0.1).toFixed(1)} ${(-lipThickness * 0.5).toFixed(1)} ${(mouthW * 0.5).toFixed(1)} ${(lipThickness * 0.2).toFixed(1)} q${(mouthW * 0.4).toFixed(1)} ${(lipThickness * (0.5 + smile * 0.4)).toFixed(1)} ${(mouthW * 0.6).toFixed(1)} ${(-lipThickness * 0.2).toFixed(1)}`;
  const lowerLip = `M${(cx - mouthW).toFixed(1)} ${mouthY.toFixed(1)} q${(mouthW * 0.5).toFixed(1)} ${(lipThickness * (1.9 + mouthOpen * 5) + smile * 2).toFixed(1)} ${(mouthW * 1.0).toFixed(1)} 0 q${(mouthW * 0.5).toFixed(1)} ${(lipThickness * 0.2).toFixed(1)} ${(mouthW * 1).toFixed(1)} 0`;
  const mouth = `
    ${mouthOpen > 0.12 ? `<path d="M${(cx - mouthW * 0.82).toFixed(1)} ${mouthY.toFixed(1)} q${(mouthW * 0.82).toFixed(1)} ${(lipThickness * 4 * mouthOpen).toFixed(1)} ${(mouthW * 1.64).toFixed(1)} 0 q${(-mouthW * 0.82).toFixed(1)} ${(lipThickness * 1.4).toFixed(1)} ${(-mouthW * 1.64).toFixed(1)} 0 Z" fill="#3a1618"/>` : ''}
    <path d="${upperLip} Z" fill="${lipColor}"/>
    <path d="${lowerLip} Z" fill="${mixHex(lipColor, '#e8a08a', 0.22)}"/>
    <path d="M${(cx - mouthW).toFixed(1)} ${mouthY.toFixed(1)} q${mouthW.toFixed(1)} ${(smile * lipThickness * 1.4 + 1).toFixed(1)} ${(mouthW * 2).toFixed(1)} 0" stroke="${mixHex(lipColor, '#2a0e0c', 0.6)}" stroke-width="${Math.max(1, lipThickness * 0.28).toFixed(1)}" fill="none" stroke-linecap="round"/>`;

  const hair = hairSvg(palette.hair.shape || 'cap', hairColor, cx, cy, rx, ry, skin);
  const beard = facialHairSvg(look.facialHair, hairColor, cx, cy, rx, ry);

  const accessory = (() => {
    const id = palette.accessory.id;
    if (id === 'glasses' || id === 'sunglasses') {
      const tint = id === 'sunglasses' ? '#101015' : '#cfe4ef';
      return `<g opacity="${id === 'sunglasses' ? 0.86 : 0.55}"><rect x="${(cx - eyeX - eyeR * 1.2).toFixed(1)}" y="${(eyeY - eyeR * 0.66).toFixed(1)}" width="${(eyeR * 2.4).toFixed(1)}" height="${(eyeR * 1.32).toFixed(1)}" rx="${(eyeR * 0.24).toFixed(1)}" fill="${tint}" stroke="#15181f" stroke-width="${(eyeR * 0.11).toFixed(1)}"/><rect x="${(cx + eyeX - eyeR * 1.2).toFixed(1)}" y="${(eyeY - eyeR * 0.66).toFixed(1)}" width="${(eyeR * 2.4).toFixed(1)}" height="${(eyeR * 1.32).toFixed(1)}" rx="${(eyeR * 0.24).toFixed(1)}" fill="${tint}" stroke="#15181f" stroke-width="${(eyeR * 0.11).toFixed(1)}"/><path d="M${(cx - eyeX + eyeR * 1.2).toFixed(1)} ${(eyeY - eyeR * 0.1).toFixed(1)} h${(eyeX * 2 - eyeR * 2.4).toFixed(1)}" stroke="#15181f" stroke-width="${(eyeR * 0.1).toFixed(1)}"/></g>`;
    }
    if (id === 'cap' || id === 'beanie') {
      return `<path d="M${(cx - rx * 1.06).toFixed(1)} ${(cy - ry * 0.5).toFixed(1)} q${(rx * 0.1).toFixed(1)} ${(-ry * 0.78).toFixed(1)} ${rx.toFixed(1)} ${(-ry * 0.8).toFixed(1)} q${(rx * 0.9).toFixed(1)} ${(ry * 0.02).toFixed(1)} ${rx.toFixed(1)} ${(ry * 0.8).toFixed(1)} Z" fill="${accent}"/><rect x="${(cx - rx * 1.1).toFixed(1)}" y="${(cy - ry * 0.54).toFixed(1)}" width="${(rx * 2.2).toFixed(1)}" height="${(ry * 0.1).toFixed(1)}" rx="${(ry * 0.04).toFixed(1)}" fill="${mixHex(accent, '#000000', 0.3)}"/>`;
    }
    if (id === 'chain' || id === 'necklace') {
      return `<path d="M${(cx - rx * 0.44).toFixed(1)} ${(cy + ry * 0.94).toFixed(1)} q${(rx * 0.44).toFixed(1)} ${(ry * 0.2).toFixed(1)} ${(rx * 0.88).toFixed(1)} 0" stroke="#e8c76a" stroke-width="${(rx * 0.035).toFixed(1)}" fill="none"/><circle cx="${cx}" cy="${(cy + ry * 1.04).toFixed(1)}" r="${(rx * 0.045).toFixed(1)}" fill="#e8c76a"/>`;
    }
    if (id === 'phones') {
      return `<path d="M${(cx - rx * 1.04).toFixed(1)} ${(cy - ry * 0.1).toFixed(1)} q0 ${(-ry * 0.86).toFixed(1)} ${rx.toFixed(1)} ${(-ry * 0.9).toFixed(1)} q${rx.toFixed(1)} ${(ry * 0.04).toFixed(1)} ${rx.toFixed(1)} ${(ry * 0.9).toFixed(1)}" stroke="${accent}" stroke-width="${(rx * 0.09).toFixed(1)}" fill="none"/><rect x="${(cx - rx * 1.16).toFixed(1)}" y="${(cy - ry * 0.2).toFixed(1)}" width="${(rx * 0.2).toFixed(1)}" height="${(ry * 0.34).toFixed(1)}" rx="${(rx * 0.07).toFixed(1)}" fill="${accent}"/><rect x="${(cx + rx * 0.96).toFixed(1)}" y="${(cy - ry * 0.2).toFixed(1)}" width="${(rx * 0.2).toFixed(1)}" height="${(ry * 0.34).toFixed(1)}" rx="${(rx * 0.07).toFixed(1)}" fill="${accent}"/>`;
    }
    if (id === 'earrings') {
      return `<circle cx="${(cx - rx * 0.99).toFixed(1)}" cy="${(cy + ry * 0.2).toFixed(1)}" r="${(rx * 0.05).toFixed(1)}" fill="#e8c76a"/><circle cx="${(cx + rx * 0.99).toFixed(1)}" cy="${(cy + ry * 0.2).toFixed(1)}" r="${(rx * 0.05).toFixed(1)}" fill="#e8c76a"/>`;
    }
    return '';
  })();

  const framingLayer = `
    <g transform="translate(${cx} ${cy}) scale(${framing.scale}) translate(${-cx} ${-cy + framing.offsetY})">`;

  const label = `TGG portrait of ${escapeXml(palette.identity?.label || 'a character')}${options.name ? ` named ${escapeXml(options.name)}` : ''}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvasW} ${canvasH}" width="${canvasW}" height="${canvasH}" role="img" aria-label="${escapeXml(options.name ? `Portrait of ${options.name}` : 'Character portrait')}" data-expression="${escapeXml(expressionId)}" data-lighting="${lighting.id}" data-background="${background.id}">
  <title>${label}</title>
  ${defs}
  ${backgroundLayer}
  ${framingLayer}
    ${shoulders}
    ${ears}
    ${head}
    ${blush}
    ${hair}
    ${brows}
    ${eyes}
    ${noseBridge}
    ${mouth}
    ${beard}
    ${accessory}
  </g>
  <rect width="${canvasW}" height="${canvasH}" filter="url(#grain)" opacity="0.5"/>
</svg>`;
}

/**
 * Rasterise an SVG string to a PNG blob in the browser. Rejects where there is
 * no DOM (Node tests) rather than pretending the export happened.
 */
export async function svgToPngBlob(svg, { width = 1200, height = 1440 } = {}) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    throw new Error('PNG export needs a browser.');
  }
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const image = await new Promise((resolve, reject) => {
      const next = new Image();
      next.onload = () => resolve(next);
      next.onerror = () => reject(new Error('The portrait could not be rasterised.'));
      next.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(width));
    canvas.height = Math.max(1, Math.floor(height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser has no 2D canvas context.');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((result) => (result ? resolve(result) : reject(new Error('PNG encoding failed.'))), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
