/**
 * Vehicle Collection — the 2027 showroom.
 *
 * The catalogue stays the source of truth for price, class and ownership, and
 * the purchase rules are unchanged: a class in the garage is free to switch to,
 * one that is not is bought at its listed price, and a class with no body says
 * so. What changed is the presentation: a full-screen 3D turntable instead of a
 * list of cards.
 */
import { h } from '../../ui/dom.js';
import { VEHICLE_CATALOG } from '../entry.js';
import { vehicleConfig } from '../game/vehicle-config.js';
import { createShowroomPreview } from './showroom-preview.js';
import { createVehicleStanceLab } from './vehicle-stance-lab.js';
import { createHoverGate } from './hover-freshness.js';
import './showroom-2027.css';

const money = (value) => `$${Math.max(0, Math.round(value || 0)).toLocaleString('en-US')}`;

const PAINTS = [
  { id: 'factory', label: 'Factory', hex: null },
  { id: 'obsidian', label: 'Obsidian', hex: '#101319' },
  { id: 'platinum', label: 'Platinum', hex: '#e6e2d6' },
  { id: 'gold', label: 'Legacy Gold', hex: '#c99b45' },
  { id: 'electric', label: 'Electric Blue', hex: '#3f63c8' },
  { id: 'oxblood', label: 'Oxblood', hex: '#6d1f26' },
];

const moneyOrIncluded = (vehicle, owned, price) => {
  if (owned) return 'In the garage';
  if (vehicle.fleet) return 'Fleet vehicle';
  return money(price);
};

function statBars(config) {
  const tuning = config?.tuning || {};
  const speed = Number(tuning.maxSpeed);
  const accel = Number(tuning.acceleration);
  const grip = Number(tuning.grip);
  return {
    speedKmh: Number.isFinite(speed) ? Math.round(speed * 3.6) : null,
    pull: Number.isFinite(accel) ? Math.max(8, Math.min(100, Math.round((accel / 20) * 100))) : null,
    grip: Number.isFinite(grip) ? Math.max(8, Math.min(100, Math.round(((grip - 0.82) / 0.24) * 100))) : null,
    gripLabel: Number.isFinite(grip) ? grip.toFixed(2) : '—',
    // Vehicle configs publish seats either as a count or as a list of seat
    // anchors; the showroom wants the number, not "[object Object]".
    seats: Array.isArray(config?.seats)
      ? config.seats.length
      : Number.isFinite(Number(config?.seats)) && config?.seats !== null
        ? Number(config.seats)
        : config?.seats && typeof config.seats === 'object'
          ? Object.keys(config.seats).length
          : null,
  };
}

export function mountVehiclePicker(root, { save, mode = 'change', onSelect, onCancel }) {
  const garage = Array.isArray(save?.world?.garage?.vehicles) ? save.world.garage.vehicles : [];
  const owned = new Set(garage.map((vehicle) => vehicle.id));
  const activeId = save?.world?.garage?.activeVehicleId || garage[0]?.id || null;
  const cash = Math.max(0, Number(save?.profile?.cash) || 0);
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

  const screen = h('div', { class: 'w-screen w-showroom' });
  const canvasHost = h('div', { class: 'sr-canvas-host', 'aria-hidden': 'true' });
  const preview = createShowroomPreview(canvasHost, { reducedMotion });

  const moneyChip = h('span', { class: 'sr-cash' }, h('em', { text: 'CASH' }), h('b', { text: money(cash) }));
  const back = h('button', { class: 'sr-back', type: 'button', text: 'Back', onclick: onCancel });

  const stanceButton = h('button', {
    class: 'sr-inspect-button sr-stance-trigger', type: 'button', text: 'Stance Lab',
    'aria-controls': 'sr-stance-panel', 'aria-expanded': 'false',
    onclick: () => stance.panel.hidden ? showStance() : hideStance(),
  });
  const stance = createVehicleStanceLab({ paints: PAINTS, onPaint: applyPaint, onClose: hideStance });
  function showStance() {
    screen.classList.add('has-stance-lab');
    stanceButton.setAttribute('aria-expanded', 'true');
    stance.open();
  }
  function hideStance() {
    screen.classList.remove('has-stance-lab');
    stanceButton.setAttribute('aria-expanded', 'false');
    stance.hide();
    stanceButton.focus();
  }
  stance.panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    hideStance();
  });

  const header = h(
    'header',
    { class: 'sr-top' },
    h(
      'div',
      { class: 'sr-brand' },
      h('span', { class: 'sr-mark', text: 'TGG' }),
      h('span', { class: 'sr-brand-rule', 'aria-hidden': 'true' }),
      h('span', { class: 'sr-brand-name' }, 'VEHICLE STUDIO'),
      h('span', { class: 'sr-brand-year', text: '2027' }),
    ),
    h('div', { class: 'sr-top-right' }, moneyChip, stanceButton, back),
  );

  const specClass = h('b', { text: '—' });
  const specPrice = h('b', { text: '—' });
  const specStatus = h('b', { text: '—' });
  const specSpeed = h('b', { text: '—' });
  const specSeats = h('b', { text: '—' });
  const pullBar = h('i', { style: { width: '12%' } });
  const gripBar = h('i', { style: { width: '12%' } });
  const gripValue = h('span', { class: 'sr-meter-value', text: '—' });
  const specName = h('p', { class: 'sr-spec-name', text: '' });
  const specBlurb = h('p', { class: 'sr-spec-blurb', text: '' });

  const copy = h(
    'section',
    { class: 'sr-copy' },
    h('span', { class: 'tgg-kicker', text: mode === 'create' ? 'Choose your first ride' : 'Your collection' }),
    h('h1', { class: 'sr-title', text: mode === 'create' ? 'Pick a car' : 'Your Cars' }),
    h('p', {
      class: 'sr-tagline',
      text: mode === 'create'
        ? 'This is what is parked outside when you wake up.'
        : 'Switch to anything you own. Buying spends the price shown.',
    }),
    h(
      'div',
      { class: 'sr-spec', 'aria-live': 'polite' },
      specName,
      specBlurb,
      h(
        'div',
        { class: 'sr-spec-grid' },
        h('span', { class: 'sr-spec-cell' }, h('em', { text: 'Class' }), specClass),
        h('span', { class: 'sr-spec-cell' }, h('em', { text: 'Price' }), specPrice),
        h('span', { class: 'sr-spec-cell' }, h('em', { text: 'Status' }), specStatus),
        h('span', { class: 'sr-spec-cell' }, h('em', { text: 'Top speed' }), specSpeed),
        h('span', { class: 'sr-spec-cell' }, h('em', { text: 'Seats' }), specSeats),
      ),
      h(
        'div',
        { class: 'sr-meters' },
        h('div', { class: 'sr-meter' }, h('em', { text: 'Pull' }), h('span', { class: 'sr-meter-track' }, pullBar)),
        h('div', { class: 'sr-meter' }, h('em', { text: 'Grip' }), h('span', { class: 'sr-meter-track' }, gripBar), gripValue),
      ),
    ),
    h(
      'div',
      { class: 'sr-paints', role: 'group', 'aria-label': 'Paint preview' },
      h('span', { class: 'sr-paints-label', text: 'PAINT' }),
      PAINTS.map((paint) =>
        h('button', {
          class: `sr-paint ${paint.id === 'factory' ? 'is-active' : ''}`,
          type: 'button',
          title: paint.label,
          'aria-label': `Paint: ${paint.label}`,
          'aria-pressed': paint.id === 'factory' ? 'true' : 'false',
          dataset: { paint: paint.id },
          style: { background: paint.hex || 'linear-gradient(135deg, #c99b45, #ece8dd 55%, #5f8bff)' },
          onclick: () => applyPaint(paint.id),
        }),
      ),
    ),
    h('p', { class: 'sr-hint', text: 'Drag to orbit · pinch to zoom · use ‹ › to browse without buying' }),
  );

  const rail = h('div', { class: 'sr-rail' });
  const railCount = h('span', { class: 'sr-rail-count', text: '' });
  // Explicit browse controls never call onSelect (and therefore never spend
  // money). Touch users can inspect even unaffordable vehicles without hover.
  let inspection = true;
  const lightButton = h('button', {
    class: 'sr-inspect-button', type: 'button', text: 'Studio light',
    'aria-label': 'Toggle inspection lighting', 'aria-pressed': 'true',
    onclick: () => {
      inspection = !inspection;
      preview.setInspection(inspection);
      lightButton.setAttribute('aria-pressed', String(inspection));
      lightButton.textContent = inspection ? 'Studio light' : 'Night light';
    },
  });
  const browse = h('div', { class: 'sr-inspect-controls', role: 'group', 'aria-label': 'Browse vehicles without purchasing' },
    h('button', { class: 'sr-inspect-button', type: 'button', text: '‹', 'aria-label': 'Preview previous vehicle', onclick: () => previewVehicle((state.index + catalog.length - 1) % catalog.length) }),
    railCount,
    h('button', { class: 'sr-inspect-button', type: 'button', text: '›', 'aria-label': 'Preview next vehicle', onclick: () => previewVehicle((state.index + 1) % catalog.length) }),
    lightButton,
  );
  const dock = h(
    'footer',
    { class: 'sr-dock' },
    h(
      'div',
      { class: 'sr-rail-head' },
      h('span', { class: 'tgg-kicker', text: 'The collection' }),
      browse,
    ),
    rail,
  );

  const buttons = [];
  const catalog = VEHICLE_CATALOG;
  const state = { index: 0, paint: 'factory' };
  // Selecting a car scrolls the rail, which slides other cards under a resting
  // cursor and fires mouseenter on them. Those synthetic enters used to steal
  // the selection, so the panel, the active card and the stage ended up
  // describing three different vehicles. Hover now only counts when the pointer
  // really moved first.
  const hover = createHoverGate();
  rail.addEventListener('pointermove', () => hover.notePointerMove(performance.now()), { passive: true });
  const pointerIsFresh = () => hover.accepts(performance.now());

  catalog.forEach((vehicle, index) => {
    const isOwned = owned.has(vehicle.id) || vehicle.included;
    const available = vehicle.available !== false;
    const price = isOwned ? 0 : Math.max(0, Number(vehicle.price) || 0);
    const affordable = price <= cash;
    const disabled = !available || (!isOwned && !affordable);
    const tag = !available
      ? 'IN PRODUCTION'
      : isOwned
        ? activeId === vehicle.id
          ? 'CURRENT'
          : 'OWNED'
        : money(price);
    const button = h(
      'button',
      {
        class: `w-menu-entry sr-car ${disabled ? 'is-disabled' : ''}`.trim(),
        type: 'button',
        disabled,
        'aria-label': `${vehicle.name}, ${vehicle.klass}${isOwned ? ', in your garage' : `, ${money(price)}`}`,
        onclick: disabled ? null : () => commit(index),
        onmouseenter: () => { if (pointerIsFresh()) previewVehicle(index); },
        onpointerenter: () => { if (pointerIsFresh()) previewVehicle(index); },
        onfocus: () => previewVehicle(index),
      },
      h('span', { class: 'sr-car-index', text: String(index + 1).padStart(2, '0') }),
      h('span', { class: 'sr-car-body' },
        h('span', { class: 'w-menu-entry-label sr-car-name', text: vehicle.name }),
        h('span', { class: 'w-menu-entry-sub sr-car-class', text: vehicle.klass }),
      ),
      h('span', { class: 'w-menu-entry-tag sr-car-tag', text: tag }),
    );
    buttons.push(button);
    rail.appendChild(button);
  });

  function statsFor(vehicle) {
    const config = vehicleConfig(vehicle.id);
    return { config, stats: statBars(config) };
  }

  function paintFor(vehicle) {
    const base = vehicleConfig(vehicle.id)?.paint || '#e6e2d6';
    const chosen = PAINTS.find((paint) => paint.id === state.paint)?.hex;
    return chosen || base;
  }

  function renderSpecs(index) {
    const vehicle = catalog[index];
    if (!vehicle) return;
    const isOwned = owned.has(vehicle.id) || vehicle.included;
    const price = isOwned ? 0 : Math.max(0, Number(vehicle.price) || 0);
    const { config, stats } = statsFor(vehicle);
    specName.textContent = vehicle.name;
    specBlurb.textContent = vehicle.blurb || '';
    specClass.textContent = vehicle.klass || '—';
    specPrice.textContent = moneyOrIncluded(vehicle, isOwned, price);
    specStatus.textContent = vehicle.available === false
      ? 'In production'
      : activeId === vehicle.id
        ? 'Current vehicle'
        : isOwned
          ? 'In your garage'
          : numericCash(price) <= numericCash(cash)
            ? 'Available to buy'
            : `Need ${money(price - cash)} more`;
    specSpeed.textContent = stats.speedKmh ? `${stats.speedKmh} km/h` : '—';
    specSeats.textContent = stats.seats ? `${stats.seats} seats` : '—';
    pullBar.style.width = `${stats.pull ?? 10}%`;
    gripBar.style.width = `${stats.grip ?? 10}%`;
    gripValue.textContent = stats.grip ? `${stats.grip}/100` : '—';
    specPrice.dataset.owned = isOwned ? 'true' : 'false';
  }

  function numericCash(value) {
    return Math.max(0, Number(value) || 0);
  }

  function updateSelection() {
    buttons.forEach((button, index) => {
      const vehicle = catalog[index];
      const isOwned = owned.has(vehicle.id) || vehicle.included;
      const price = isOwned ? 0 : Math.max(0, Number(vehicle.price) || 0);
      const disabled = vehicle.available === false || (!isOwned && price > cash);
      button.classList.toggle('is-active', index === state.index);
      button.classList.toggle('is-disabled', disabled);
      button.setAttribute('aria-current', index === state.index ? 'true' : 'false');
    });
    railCount.textContent = `${state.index + 1} / ${catalog.length}`;
    const button = buttons[state.index];
    button?.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
  }

  function previewVehicle(index, { scroll = true } = {}) {
    if (!catalog[index]) return;
    state.index = index;
    // Hovering the stage host would otherwise leave a stale "hovering" gate open
    // across screens; a fresh mount starts closed.
    if (!pointerIsFresh()) hover.reset();
    if (preview.id !== catalog[index].id) preview.show(catalog[index].id);
    paintAndSyncStance(catalog[index]);
    renderSpecs(index);
    updateSelection();
    if (scroll) {
      buttons[index]?.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
    }
  }

  function commit(index) {
    const vehicle = catalog[index];
    if (!vehicle) return;
    previewVehicle(index);
    onSelect?.(vehicle.id);
  }

  function applyPaint(paintId) {
    state.paint = paintId;
    screen.querySelectorAll('.sr-paint').forEach((button) => {
      const active = button.dataset.paint === paintId;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    paintAndSyncStance(catalog[state.index]);
  }

  function paintAndSyncStance(vehicle) {
    const color = paintFor(vehicle);
    preview.setPaint(color);
    stance.setVehicle({id:vehicle.id, name:vehicle.name, paintId:state.paint, color});
  }

  // Observation hook: the selector, the panel and the stage are three surfaces
  // driven by one selection, and this is how that claim is checked from outside.
  window.__SHOWROOM__ = {
    get selectedId() { return catalog[state.index]?.id ?? null; },
    get stageId() { return preview.id; },
    get panelId() { return catalog.find((vehicle) => vehicle.name === specName.textContent)?.id ?? null; },
    get coherent() { return this.selectedId === this.stageId && this.selectedId === this.panelId; },
    select: (id) => {
      const index = catalog.findIndex((vehicle) => vehicle.id === id);
      if (index >= 0) previewVehicle(index, { scroll: false });
      return catalog[state.index]?.id ?? null;
    },
  };

  const initial = Math.max(0, catalog.findIndex((vehicle) => vehicle.id === activeId));
  screen.append(canvasHost, h('div', { class: 'sr-vignette', 'aria-hidden': 'true' }), header, copy, stance.panel, dock);
  root.appendChild(screen);
  previewVehicle(initial, { scroll: false });

  return { screen, preview };
}
