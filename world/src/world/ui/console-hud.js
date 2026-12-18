import { h } from '../../ui/dom.js';
import { needMood, readNeeds } from '../life/needs.js';

const SVG = 'http://www.w3.org/2000/svg';

// Five readable line icons, drawn locally so an icon font or emoji rendering
// cannot change their shape on a television.
const icons = [
  ['hunger', 'Hunger', 'M8 4v6m-3-6v4a3 3 0 0 0 6 0V4M8 11v9M17 4c-2 2-3 4-3 7h4m0-7v16'],
  ['energy', 'Energy', 'm13 3-7 10h5l-1 8 8-11h-6l1-7Z'],
  ['hygiene', 'Hygiene', 'M5 13V7a3 3 0 0 1 6 0m-2 3a4 4 0 0 1 8 0H9Zm1 3v1m3-1v2m3-2v1m-6 3v1m3 0v1m3-2v1'],
  ['social', 'Social', 'M20 11a7 7 0 0 1-7 7H8l-4 2v-5a7 7 0 0 1 6-11h3a7 7 0 0 1 7 7Zm-11 0h.01m3-.01h.01m3 0h.01'],
  ['inspiration', 'Inspiration', 'M10 16V6l9-2v10m-9 2a3 2.5 0 1 1-3-2.5 3 2.5 0 0 1 3 2.5Zm9-2a3 2.5 0 1 1-3-2.5 3 2.5 0 0 1 3 2.5Z'],
];

function svgNode(tag, props) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(props)) node.setAttribute(name, String(value));
  return node;
}

export function needRingValue(value) {
  const percent = Number.isFinite(value) ? Math.round(Math.min(100, Math.max(0, value))) : 0;
  return { percent, offset: 100 - percent, level: percent < 20 ? 'critical' : percent < 45 ? 'low' : 'steady' };
}

export function createNeedsHud() {
  const list = h('div', { class: 'w-needs-list' });
  const mood = h('span', { class: 'w-needs-mood w-needs-readable' });
  const element = h('div', { class: 'w-needs', role: 'group', 'aria-label': 'Needs and mood', hidden: true }, mood, list);
  const rings = icons.map(([id, label, path]) => {
    const circle = svgNode('svg', { viewBox: '0 0 36 36', 'aria-hidden': 'true', focusable: 'false' });
    const ring = { cx: 18, cy: 18, r: 15.5, pathLength: 100, fill: 'none', 'stroke-width': 2 };
    const progress = svgNode('circle', { ...ring, class: 'w-needs-fill', 'stroke-dasharray': 100, 'stroke-dashoffset': 100,
      transform: 'rotate(-90 18 18)' });
    circle.append(svgNode('circle', { ...ring, class: 'w-needs-track' }), progress,
      svgNode('path', { d: path, transform: 'translate(7 7) scale(.92)', class: 'w-needs-icon' }));
    // Keep the native meter name/value and tree position for screen readers
    // and pre-existing gameplay instrumentation; SVG is presentation only.
    const meter = h('meter', { min: 0, max: 100, value: 0, 'aria-label': label, class: 'w-needs-readable' });
    const row = h('div', { class: 'w-needs-row', 'data-need': id }, circle, meter);
    list.append(row);
    return { id, label, row, meter, progress, lastPercent: null };
  });

  function update(save) {
    element.hidden = !save;
    if (!save) return;
    const needs = readNeeds(save);
    const moodName = needMood(needs);
    if (mood.textContent !== moodName) mood.textContent = moodName;
    for (const ring of rings) {
      const { id, label, row, meter, progress } = ring;
      const { percent, offset, level } = needRingValue(needs[id]);
      if (ring.lastPercent === percent) continue;
      ring.lastPercent = percent;
      meter.value = percent;
      meter.setAttribute('aria-valuetext', `${percent}%`);
      row.title = `${label}: ${percent}%`;
      row.dataset.level = level;
      progress.setAttribute('stroke-dashoffset', offset);
    }
  }
  return { element, update };
}

/** A touch-capable layout alone doesn't make a small desktop window a phone.
 * Suppressing the physical touch pads is also an input policy, not just CSS. */
export function showWorldTouchHud({ requested, finePointer, wideViewport, television, controller }) {
  return Boolean(requested && !finePointer && !wideViewport && !television && !controller);
}
