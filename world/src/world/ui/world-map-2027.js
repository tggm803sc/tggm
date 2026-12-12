/**
 * TGG 2027 Interface — world map.
 *
 * Renders the Department 6 Living City district graph: Chester, Midtown, East
 * Lofts, Harborline, with travel routes between them. The player can see
 * travel times by mode (walk, drive, transit) and which districts are
 * connected. Pure DOM + canvas rendering, no three.js dependency.
 *
 * Integrates with district-connect.js (Dept 6) for routes and district data.
 */
import { DISTRICTS, DISTRICT_ROUTES, findRoute, connectedDistricts } from '../game/district-connect.js';

/** District positions on the 2D map canvas. */
const MAP_POSITIONS = Object.freeze({
  chester: { x: 180, y: 220, label: 'Chester' },
  midtown: { x: 380, y: 140, label: 'Midtown' },
  'east-lofts': { x: 420, y: 260, label: 'East Lofts' },
  harborline: { x: 560, y: 340, label: 'Harborline' },
});

export function createWorldMap({ container, onTravel, currentDistrict = 'chester' } = {}) {
  const el = document.createElement('div');
  el.style.position = 'relative';
  el.style.width = '100%';
  el.style.height = '100%';
  el.style.background = '#0b0e14';
  el.style.color = '#e8e8ea';
  el.style.fontFamily = 'system-ui, sans-serif';
  el.style.overflow = 'hidden';

  const canvas = document.createElement('canvas');
  canvas.width = 700;
  canvas.height = 400;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  el.appendChild(canvas);

  const info = document.createElement('div');
  info.style.position = 'absolute';
  info.style.bottom = '1rem';
  info.style.left = '1rem';
  info.style.right = '1rem';
  info.style.background = 'rgba(0,0,0,0.7)';
  info.style.padding = '0.75rem';
  info.style.borderRadius = '0.5rem';
  info.style.fontSize = '0.85rem';
  info.style.border = '1px solid #374151';
  el.appendChild(info);

  if (container) container.appendChild(el);
  else document.body.appendChild(el);

  const ctx = canvas.getContext('2d');

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw routes.
    for (const route of DISTRICT_ROUTES) {
      const a = MAP_POSITIONS[route.from];
      const b = MAP_POSITIONS[route.to];
      if (!a || !b) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Draw districts.
    for (const [id, district] of Object.entries(DISTRICTS)) {
      const pos = MAP_POSITIONS[id];
      if (!pos) continue;

      const active = id === currentDistrict;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 14, 0, Math.PI * 2);
      ctx.fillStyle = active ? '#7cf6c9' : '#1f2937';
      ctx.fill();
      ctx.strokeStyle = active ? '#7cf6c9' : '#6b7280';
      ctx.lineWidth = active ? 3 : 1;
      ctx.stroke();

      ctx.fillStyle = active ? '#000000' : '#9ca3af';
      ctx.font = active ? 'bold 12px sans-serif' : '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pos.label, pos.x, pos.y - 22);

      ctx.fillStyle = active ? '#7cf6c9' : '#6b7280';
      ctx.font = '10px sans-serif';
      ctx.fillText(district.kind, pos.x, pos.y + 22);
    }
  }

  draw();

  return {
    setActiveDistrict(id) {
      currentDistrict = id;
      draw();
      return this;
    },
    getActiveDistrict() {
      return currentDistrict;
    },
    routeInfo(from, to) {
      return findRoute(from, to);
    },
    connected(id) {
      return connectedDistricts(id);
    },
    refresh() {
      draw();
      return this;
    },
    destroy() {
      el.remove?.();
    },
    element() {
      return el;
    },
  };
}
