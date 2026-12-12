/**
 * TGG World 2027 — Inventory & Properties.
 *
 * A console surface, not a web page: a category rail on the left, the held
 * assets in the middle and the selected item's real state on the right. Every
 * row is read from the save; a category with nothing in it says what is
 * actually missing instead of inventing an item.
 *
 * This module owns presentation only. It never writes the save — the one
 * mutation it can ask for (making a car active) is a callback owned by the
 * caller, exactly like the pause menu's actions.
 */
import { h } from '../../ui/dom.js';
import { apartmentSummary } from '../life/apartments.js';
import { catalogVehicle, readEntry } from '../entry.js';
import { producerSummary } from '../life/producer.js';
import { readChesterGroceries } from '../life/chester-market.js';
import { readRelationships } from '../relationships.js';
import { careerRoster } from '../careers.js';
import './inventory-2027.css';

const money = (value) => `$${Math.max(0, Math.round(Number(value) || 0)).toLocaleString('en-US')}`;
const pct = (value) => `${Math.max(0, Math.min(100, Math.round(Number(value) || 0)))}%`;

const CATEGORIES = [
  { id: 'all', label: 'All assets', hint: 'Everything the career holds' },
  { id: 'garage', label: 'Garage', hint: 'Cars and bikes' },
  { id: 'properties', label: 'Properties', hint: 'Homes and rooms' },
  { id: 'inventory', label: 'Inventory', hint: 'Gear and masters' },
  { id: 'business', label: 'Business', hint: 'Career and standing' },
];

const STAGE_LABEL = {
  'family-home': 'Family home · Chester',
  'first-apartment': 'First apartment · Charlotte',
  'scene-family-home': 'Family home · Chester',
  'scene-neighborhood': 'Chester neighbourhood',
  'scene-apartment': '721 East · Charlotte',
  'scene-corridor': 'I-77 corridor',
  college: 'College dormitory',
  established: 'Established household',
  school: 'Still in school',
};

function vehicleRows(save) {
  const garage = save?.world?.garage;
  const list = Array.isArray(garage?.vehicles) ? garage.vehicles : [];
  const activeId = garage?.activeVehicleId || readEntry(save).vehicleId;
  return list.map((vehicle, index) => {
    const spec = catalogVehicle(vehicle.id) || {};
    return {
      kind: 'garage',
      id: vehicle.id,
      index,
      name: vehicle.name || spec.name || 'Personal car',
      meta: `${spec.klass || 'Vehicle'} · plate ${vehicle.plate || '—'}`,
      status: vehicle.id === activeId ? 'ACTIVE' : 'IN GARAGE',
      active: vehicle.id === activeId,
      condition: Number.isFinite(Number(vehicle.condition)) ? Number(vehicle.condition) : 100,
      fuel: Number.isFinite(Number(vehicle.fuel)) ? Number(vehicle.fuel) : 0,
      plate: vehicle.plate || '—',
      paint: vehicle.paint || null,
      blurb: spec.blurb || '',
      price: spec.price ?? 0,
    };
  });
}

function propertyRows(save) {
  const entry = readEntry(save);
  const apartment = apartmentSummary(save, { day: save?.world?.day || 1 });
  const rows = [];
  const origin = entry.origin || {};
  const homeStage = entry.stage || 'family-home';

  rows.push({
    kind: 'properties',
    id: 'family-home',
    name: `${origin.hometown || 'Chester'} family home`,
    meta: `${origin.neighborhood || 'Downtown Chester'} · ${origin.state || 'South Carolina'}`,
    status: homeStage === 'family-home' ? 'LIVING THERE' : 'LEFT BEHIND',
    lines: [
      ['Address', `${origin.county || 'Chester County'}, ${origin.state || 'South Carolina'}`],
      ['Position', STAGE_LABEL[homeStage] || homeStage],
      ['Type', 'Family property · not yours to sell'],
    ],
    note:
      homeStage === 'family-home'
        ? 'Still the address on your ID. Moving out is a Moving Day objective, not a purchase.'
        : 'Your things are out. The door still opens if you go back.',
  });

  if (apartment.leased) {
    const lease = apartment.lease || {};
    rows.push({
      kind: 'properties',
      id: '721-east',
      name: '721 East Apartments',
      meta: `${apartment.building.address} · Unit ${lease.number || '—'}`,
      status: 'LEASED',
      lines: [
        ['Unit', `${lease.number || '—'} · floor ${lease.floor ?? '—'}`],
        ['Term', `${lease.termMonths || 12} months`],
        ['Rent', `${money(lease.monthly)} · due day ${apartment.rent.nextDueDay ?? '—'}`],
        ['Moved in', `${apartment.movedIn.length}/${apartment.moveInTotal} tasks`],
        ['Studio corner', apartment.studio ? 'Set up' : 'Not set up'],
      ],
      note: apartment.rent.due
        ? `Rent is due now. ${apartment.rent.daysUntilDue <= 0 ? 'The leasing office is waiting.' : ''}`
        : `${apartment.rent.daysUntilDue} days until rent is due.`,
    });
  } else {
    rows.push({
      kind: 'properties',
      id: '721-east',
      name: '721 East Apartments',
      meta: `${apartment.building.address} · Charlotte, NC`,
      status: 'NOT LEASED',
      lines: [
        ['Available units', String(apartment.availableUnits)],
        ['Cheapest', `${money(780)} · Unit 1A`],
        ['Move-in', 'Not started'],
      ],
      note: 'No lease is signed. The leasing office can sign one from Life & World → Apartment.',
    });
  }

  const releases = Array.isArray(save?.releases) ? save.releases : [];
  rows.push({
    kind: 'properties',
    id: 'studio-808',
    name: 'Studio 808',
    meta: 'Room One · Meridian · by the hour',
    status: releases.length ? 'WORKED THERE' : 'NO SESSION BOOKED',
    lines: [
      ['Access', 'Booked room, not owned'],
      ['Masters cut', String(releases.length)],
      ['Last master', releases.length ? releases[releases.length - 1].title || 'Untitled' : '—'],
    ],
    note: 'The room is rented by the session. Book it from the studio door in Meridian or the phone.',
  });

  return rows;
}

function inventoryRows(save) {
  const rows = readChesterGroceries(save).map(item => ({
    kind: 'inventory',
    id: item.id,
    name: item.name,
    meta: 'Chester Market · ' + item.count + ' held',
    status: 'GROCERIES',
    lines: [['Quantity', String(item.count)], ['Fullness', '+' + item.fullness]],
    note: 'Choose Eat at the Chester Market counter.',
  }));
  let producer = null;
  try {
    producer = producerSummary(save);
  } catch {
    producer = null;
  }
  (producer?.gearRows || [])
    .filter((row) => row.owned)
    .forEach((row) => {
      rows.push({
        kind: 'inventory',
        id: `gear-${row.id}`,
        name: row.name,
        meta: `${row.slot} · quality ${row.quality}`,
        status: row.price ? 'BOUGHT' : 'STARTING KIT',
        lines: [
          ['Slot', row.slot],
          ['Quality', `${row.quality}/3`],
          ['Paid', row.price ? money(row.price) : 'Included'],
        ],
        note: row.blurb || '',
      });
    });

  const releases = Array.isArray(save?.releases) ? save.releases : [];
  releases.forEach((release, index) => {
    rows.push({
      kind: 'inventory',
      id: `master-${release.id || index}`,
      name: release.title || 'Untitled master',
      meta: `${release.bpm || '—'} BPM · ${release.genre || 'session'}`,
      status: 'MASTER',
      lines: [
        ['BPM', String(release.bpm || '—')],
        ['Day cut', String(release.day ?? '—')],
        ['Royalties', money(release.royalties || 0)],
      ],
      note: 'A finished master in the catalogue. It earns on release day, not in the drawer.',
    });
  });

  return rows;
}

function businessRows(save) {
  const rows = [];
  let roster = [];
  try {
    roster = careerRoster(save);
  } catch {
    roster = [];
  }
  const active = roster.find((row) => row.active);
  if (active) {
    rows.push({
      kind: 'business',
      id: 'career',
      name: active.label,
      meta: `${active.venue?.name || 'No home venue'} · ${active.rank?.name || 'Unranked'}`,
      status: 'CURRENT TRACK',
      lines: [
        ['Rank', active.rank?.name || '—'],
        ['Career XP', String(active.xp)],
        ['Gigs', String(active.gigs)],
        ['Next', active.nextRank ? `${active.nextRank.name} at ${active.nextRank.xp} XP` : 'Top of the ladder'],
      ],
      note: active.detail || '',
    });
  }

  const relationships = readRelationships(save);
  const known = Object.values(relationships).filter((row) => (row.shows || 0) + (row.misses || 0) > 0);
  if (known.length) {
    rows.push({
      kind: 'business',
      id: 'standing',
      name: 'Room standing',
      meta: `${known.length} host${known.length === 1 ? '' : 's'} remember you`,
      status: 'RELATIONSHIPS',
      lines: known
        .slice(0, 4)
        .map((row) => [row.name || row.npcId || 'Host', `${row.shows || 0} played · ${row.misses || 0} missed`]),
      note: 'A host who remembers you pays a better rate and holds a better slot.',
    });
  }

  if (!rows.length) {
    rows.push({
      kind: 'business',
      id: 'none',
      name: 'No business yet',
      meta: 'Start a career to open this column',
      status: 'EMPTY',
      lines: [],
      note: 'Business holdings appear once a career track is being worked.',
    });
  }
  return rows;
}

function buildModel(save) {
  const garage = vehicleRows(save);
  const properties = propertyRows(save);
  const inventory = inventoryRows(save);
  const business = businessRows(save);
  const all = [
    ...garage.map((row) => ({ ...row, group: 'GARAGE' })),
    ...properties.map((row) => ({ ...row, group: 'PROPERTY' })),
    ...inventory.map((row) => ({ ...row, group: 'INVENTORY' })),
    ...business.map((row) => ({ ...row, group: 'BUSINESS' })),
  ];
  return {
    all,
    garage,
    properties,
    inventory,
    business,
    counts: {
      all: all.length,
      garage: garage.length,
      properties: properties.length,
      inventory: inventory.length,
      business: business.length,
    },
  };
}

export function openInventory({ save, category: initialCategory = 'all', onClose, onSelectVehicle, onOpenMap } = {}) {
  const model = buildModel(save);
  // Properties and Garage open their own tab; an unknown category falls back
  // to the complete list instead of rendering an empty console.
  let category = Object.hasOwn(model, initialCategory) ? initialCategory : 'all';
  let cursor = 0;
  let notice = null;

  const root = h('div', { class: 'tgg-inv-root', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Inventory and properties' });
  const railHost = h('nav', { class: 'tgg-inv-rail', 'aria-label': 'Asset categories' });
  const listHost = h('div', { class: 'tgg-inv-list', role: 'listbox', 'aria-label': 'Assets' });
  const detailHost = h('aside', { class: 'tgg-inv-detail', 'aria-live': 'polite' });
  const countHost = h('span', { class: 'tgg-inv-count' });
  const noticeHost = h('p', { class: 'tgg-inv-notice', hidden: true });

  const header = h(
    'header',
    { class: 'tgg-inv-top' },
    h(
      'div',
      { class: 'tgg-inv-titleblock' },
      h('span', { class: 'tgg-kicker', text: 'Career assets' }),
      h('h1', { class: 'tgg-inv-title' }, 'INVENTORY', h('span', { text: '& PROPERTIES' })),
      h('p', { class: 'tgg-inv-lede', text: 'Everything this life holds, read from the live save.' }),
    ),
    h(
      'div',
      { class: 'tgg-inv-meta' },
      h('span', {}, h('em', { text: 'CASH' }), h('b', { text: money(save?.profile?.cash) })),
      h('span', {}, h('em', { text: 'LEVEL' }), h('b', { text: `LV ${save?.progress?.level || 1}` })),
      h('span', {}, h('em', { text: 'DAY' }), h('b', { text: String(save?.world?.day || 1) })),
      h('button', {
        class: 'tgg-inv-close',
        type: 'button',
        'aria-label': 'Close inventory',
        onclick: () => close(),
        text: 'ESC',
      }),
    ),
  );

  const shell = h(
    'div',
    { class: 'tgg-inv-shell' },
    header,
    h('div', { class: 'tgg-inv-grid' }, railHost, h('section', { class: 'tgg-inv-main' }, h('div', { class: 'tgg-inv-listhead' }, h('span', { text: 'ITEM' }), countHost), noticeHost, listHost), detailHost),
    h(
      'footer',
      { class: 'tgg-inv-foot' },
      h('span', {}, h('b', { text: '↑ ↓' }), ' move · ', h('b', { text: 'ENTER' }), ' select · ', h('b', { text: 'ESC' }), ' close'),
      h('span', { text: 'Read-only · nothing here changes the save' }),
    ),
  );
  root.appendChild(shell);
  document.body.appendChild(root);

  const close = () => {
    document.removeEventListener('keydown', onKey);
    root.classList.add('is-closing');
    remove();
    onClose?.();
  };

  let removed = false;
  function remove() {
    if (removed) return;
    removed = true;
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (motion) root.remove();
    else setTimeout(() => root.remove(), 180);
  }

  const rowsFor = (id) => (id === 'all' ? model.all : model[id] || []);

  function selectCategory(id) {
    category = id;
    cursor = 0;
    notice = null;
    render();
  }

  function currentRow() {
    const rows = rowsFor(category);
    return rows[Math.min(cursor, Math.max(0, rows.length - 1))] || null;
  }

  function renderRail() {
    railHost.innerHTML = '';
    CATEGORIES.forEach((entry, index) => {
      const count = model.counts[entry.id] ?? 0;
      railHost.appendChild(
        h(
          'button',
          {
            class: `tgg-inv-cat ${entry.id === category ? 'is-active' : ''}`,
            type: 'button',
            'aria-current': entry.id === category ? 'true' : null,
            onclick: () => selectCategory(entry.id),
          },
          h('span', { class: 'tgg-inv-cat-index', text: String(index + 1).padStart(2, '0') }),
          h('span', { class: 'tgg-inv-cat-copy' }, h('strong', { text: entry.label }), h('em', { text: entry.hint })),
          h('span', { class: 'tgg-inv-cat-count', text: String(count) }),
        ),
      );
    });
  }

  function renderList() {
    const rows = rowsFor(category);
    listHost.innerHTML = '';
    countHost.textContent = `${rows.length} ${rows.length === 1 ? 'item' : 'items'}`;
    if (!rows.length) {
      listHost.appendChild(
        h(
          'div',
          { class: 'tgg-inv-empty' },
          h('strong', { text: 'Nothing in this column yet' }),
          h('p', { text: emptyLine(category) }),
        ),
      );
      return;
    }
    rows.forEach((row, index) => {
      const selected = index === Math.min(cursor, rows.length - 1);
      listHost.appendChild(
        h(
          'button',
          {
            class: `tgg-inv-row ${selected ? 'is-selected' : ''} ${row.kind === 'garage' && row.active ? 'is-active' : ''}`,
            type: 'button',
            role: 'option',
            'aria-selected': selected ? 'true' : 'false',
            onclick: () => {
              cursor = index;
              render();
            },
            ondblclick: () => activate(row),
          },
          h('span', { class: 'tgg-inv-row-index', text: String(index + 1).padStart(2, '0') }),
          h(
            'span',
            { class: 'tgg-inv-row-copy' },
            h('strong', { text: row.name }),
            h('span', { class: 'tgg-inv-row-meta', text: row.meta }),
            category === 'all' && row.group ? h('em', { class: 'tgg-inv-row-group', text: row.group }) : null,
          ),
          h('span', { class: `tgg-inv-row-status ${row.status === 'ACTIVE' || row.status === 'LEASED' ? 'is-live' : ''}`, text: row.status }),
        ),
      );
    });
  }

  function emptyLine(id) {
    if (id === 'garage') return 'No car is stored. A new life starts with one; the showroom adds more.';
    if (id === 'properties') return 'No property is attached to this career.';
    if (id === 'inventory') return 'No gear or masters are recorded in this save yet.';
    if (id === 'business') return 'No career track is being worked yet.';
    return 'Start a life to fill this screen.';
  }

  function renderDetail() {
    const row = currentRow();
    detailHost.innerHTML = '';
    if (!row) {
      detailHost.appendChild(
        h('div', { class: 'tgg-inv-detail-empty' }, h('span', { class: 'tgg-kicker', text: 'No selection' }), h('p', { text: 'Pick a row to read its state.' })),
      );
      return;
    }
    const actions = [];
    if (row.kind === 'garage') {
      actions.push(
        h('button', {
          class: 'tgg-inv-action is-primary',
          type: 'button',
          disabled: row.active || !onSelectVehicle,
          text: row.active ? 'This is your active ride' : onSelectVehicle ? 'Make active' : 'Selection is read-only',
          onclick: () => {
            if (row.active || !onSelectVehicle) return;
            onSelectVehicle(row.id);
            notice = `${row.name} is now the active ride.`;
            noticeHost.hidden = false;
            noticeHost.textContent = notice;
          },
        }),
      );
    }
    if ((row.kind === 'properties' || row.kind === 'garage') && onOpenMap) {
      actions.push(
        h('button', {
          class: 'tgg-inv-action',
          type: 'button',
          text: 'Show on map',
          onclick: () => {
            close();
            onOpenMap();
          },
        }),
      );
    }

    detailHost.append(
      ...[
      h('span', { class: 'tgg-inv-detail-kicker', text: row.kind.toUpperCase() }),
      h('h2', { class: 'tgg-inv-detail-title', text: row.name }),
      h('p', { class: 'tgg-inv-detail-status', text: row.status }),
      row.kind === 'garage'
        ? h(
            'div',
            { class: 'tgg-inv-gauges' },
            gauge('CONDITION', row.condition, `${Math.round(row.condition)}%`),
            gauge('FUEL', row.fuel, `${Math.round(row.fuel)}%`),
          )
        : null,
      h(
        'dl',
        { class: 'tgg-inv-facts' },
        (row.lines || []).map(([label, value]) => h('div', {}, h('dt', { text: label }), h('dd', { text: value }))),
      ),
      row.blurb ? h('p', { class: 'tgg-inv-blurb', text: row.blurb }) : null,
      row.note ? h('p', { class: 'tgg-inv-note', text: row.note }) : null,
      actions.length ? h('div', { class: 'tgg-inv-actions' }, actions) : null,
      ].filter(Boolean),
    );
  }

  function gauge(label, value, text) {
    return h(
      'div',
      { class: 'tgg-inv-gauge' },
      h('span', { class: 'tgg-inv-gauge-label' }, h('em', { text: label }), h('b', { text })),
      h('span', { class: 'tgg-inv-gauge-track' }, h('span', { class: 'tgg-inv-gauge-fill', style: { width: pct(value) } })),
    );
  }

  function render() {
    renderRail();
    renderList();
    renderDetail();
  }

  function activate(row) {
    if (!row) return;
    if (row.kind === 'garage' && !row.active && onSelectVehicle) {
      onSelectVehicle(row.id);
      render();
    }
  }

  function move(delta) {
    const rows = rowsFor(category);
    if (!rows.length) return;
    cursor = (cursor + delta + rows.length) % rows.length;
    render();
    const active = listHost.querySelector('.tgg-inv-row.is-selected');
    active?.scrollIntoView?.({ block: 'nearest' });
    active?.focus?.({ preventScroll: true });
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
      return;
    }
    if (event.key === 'Enter') {
      const row = currentRow();
      if (row) {
        event.preventDefault();
        activate(row);
      }
    }
  }
  document.addEventListener('keydown', onKey);

  render();
  requestAnimationFrame(() => listHost.querySelector('.tgg-inv-row.is-selected')?.focus?.({ preventScroll: true }));

  return { root, close, get category() { return category; } };
}
