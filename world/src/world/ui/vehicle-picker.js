/**
 * Vehicle Collection.
 *
 * The first thing a new life does after the character creator is choose what it
 * drives. The cargo van is one row on this list, not the car everybody gets.
 * A class already in the garage is free to select; one that is not is bought at
 * its catalogue price, and a class with no body yet says so.
 */
import { h } from '../../ui/dom.js';
import { VEHICLE_CATALOG } from '../entry.js';

const money = (value) => `$${Math.max(0, Math.round(value || 0)).toLocaleString('en-US')}`;

export function mountVehiclePicker(root, { save, mode = 'change', onSelect, onCancel }) {
  const garage = Array.isArray(save?.world?.garage?.vehicles) ? save.world.garage.vehicles : [];
  const owned = new Set(garage.map((vehicle) => vehicle.id));
  const activeId = save?.world?.garage?.activeVehicleId || garage[0]?.id || null;
  const cash = Math.max(0, Number(save?.profile?.cash) || 0);

  const screen = h('div', { class: 'w-screen w-menu w-vehicles' });
  const header = h(
    'header',
    { class: 'w-menu-top' },
    h(
      'div',
      { class: 'w-brand' },
      h('span', { class: 'w-brand-mark', text: 'TGG' }),
      h('span', { class: 'w-brand-text' }, 'VEHICLE COLLECTION'),
    ),
    h(
      'div',
      { class: 'w-menu-top-actions' },
      h('span', { class: 'w-chip', text: `CASH ${money(cash)}` }),
      h('button', { class: 'w-btn ghost', type: 'button', text: 'Back', onclick: onCancel }),
    ),
  );

  const hero = h(
    'section',
    { class: 'w-hero' },
    h('span', { class: 'w-kicker', text: mode === 'create' ? 'CHOOSE YOUR FIRST RIDE' : 'CHANGE VEHICLES' }),
    h('h1', { class: 'w-title', text: mode === 'create' ? 'Pick a car' : 'Your cars' }),
    h('p', {
      class: 'w-hero-logline',
      text: mode === 'create'
        ? 'This is the car that will be parked outside when you wake up. The van is a freight vehicle; it is not your first car.'
        : 'Switching cars costs nothing you already own. Buying a new one spends the price shown.',
    }),
  );

  const grid = h('div', { class: 'w-menu-grid' });
  VEHICLE_CATALOG.forEach((vehicle) => {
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
    grid.appendChild(
      h(
        'button',
        {
          class: `w-menu-entry ${activeId === vehicle.id ? 'primary' : ''} ${disabled ? 'is-disabled' : ''}`.trim(),
          type: 'button',
          disabled,
          onclick: disabled ? null : () => onSelect(vehicle.id),
        },
        h('span', { class: 'w-menu-entry-label', text: vehicle.name }),
        h('span', { class: 'w-menu-entry-sub', text: vehicle.blurb }),
        h('span', { class: 'w-menu-entry-sub', text: `${vehicle.klass} · ${isOwned ? 'in your garage' : `${money(price)} · you have ${money(cash)}`}` }),
        h('span', { class: 'w-menu-entry-tag', text: tag }),
      ),
    );
  });

  const footer = h(
    'footer',
    { class: 'w-menu-footer' },
    h('span', { text: `${VEHICLE_CATALOG.filter((vehicle) => vehicle.available !== false).length} drivable classes · ${garage.length || 1} in the garage` }),
    h('span', { text: 'Every class has its own dimensions, seats, collision box and handling.' }),
  );

  screen.append(header, h('main', { class: 'w-menu-main' }, hero, grid), footer);
  root.appendChild(screen);
}
