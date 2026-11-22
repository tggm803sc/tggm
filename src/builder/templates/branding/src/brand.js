/**
 * __PROJECT_NAME__ — generated brand system.
 */
export const BRAND = {
  name: '__PROJECT_NAME__',
  short: '__PROJECT_SHORT__',
  accent: '__ACCENT__',
  secondary: '__ACCENT_2__',
  ink: '#07100c',
  palette: ['__ACCENT__', '__ACCENT_2__', '#e9f0f7', '#0b1218', '#7d8b98'],
  voice: ['direct', 'warm', 'precise'],
};

function channel(value) {
  const hex = value.replace('#', '');
  return [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
}

export function luminance(hex) {
  const [r, g, b] = channel(hex).map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const first = luminance(a);
  const second = luminance(b);
  return Number(((Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)).toFixed(2));
}

export function brandMark({ name = BRAND.name, accent = BRAND.accent, secondary = BRAND.secondary } = {}) {
  const initials = String(name)
    .split(/\s+/)
    .map((word) => word[0] || '')
    .join('')
    .slice(0, 3)
    .toUpperCase() || 'TGG';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="${name} mark">
  <rect width="128" height="128" rx="28" fill="#07100c"/>
  <path d="M22 40h84M64 40v58" stroke="${accent}" stroke-width="9" stroke-linecap="round"/>
  <circle cx="64" cy="27" r="9" fill="${secondary}"/>
  <text x="64" y="116" fill="#e9f0f7" font-family="system-ui" font-size="11" font-weight="800" text-anchor="middle" letter-spacing="4">${initials}</text>
</svg>`;
}

export function brandBoard() {
  return {
    name: BRAND.name,
    tagline: '__BRIEF__',
    contrastOnInk: contrast(BRAND.accent, BRAND.ink),
    contrastOnPaper: contrast(BRAND.accent, '#f4f7f8'),
    mark: brandMark(),
    palette: BRAND.palette,
    tokens: {
      colors: { accent: BRAND.accent, secondary: BRAND.secondary, ink: BRAND.ink, paper: '#f4f7f8' },
      palette: BRAND.palette,
      type: { display: 'system-ui / 800 / -0.05em', body: 'system-ui / 400 / 1.6' },
      voice: BRAND.voice,
    },
  };
}
