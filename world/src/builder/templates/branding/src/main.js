import { BRAND, brandBoard, contrast } from './brand.js';

const board = brandBoard();
document.getElementById('mark').innerHTML = board.mark;
document.getElementById('brand-name').textContent = BRAND.name;
document.getElementById('tagline').textContent = board.tagline;
document.getElementById('contrast').textContent = `${board.contrastOnInk}:1 on ink`;
const palette = document.getElementById('palette');
BRAND.palette.forEach((color) => {
  const swatch = document.createElement('div');
  swatch.className = 'swatch';
  swatch.style.background = color;
  const label = document.createElement('span');
  label.textContent = `${color} · ${contrast(color, '#ffffff')}:1`;
  swatch.append(label);
  palette.append(swatch);
});
const voice = document.getElementById('voice');
BRAND.voice.forEach((word) => { const chip = document.createElement('span'); chip.textContent = word; voice.append(chip); });
function download(content, type, name) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

document.querySelectorAll('[data-download-mark]').forEach((button) => {
  button.addEventListener('click', () => download(board.mark, 'image/svg+xml', '__PROJECT_SLUG__-mark.svg'));
});
document.querySelectorAll('[data-download-tokens]').forEach((button) => {
  button.addEventListener('click', () => download(JSON.stringify(board.tokens, null, 2), 'application/json', '__PROJECT_SLUG__-tokens.json'));
});
