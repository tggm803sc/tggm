/**
 * TGG World 2027 — the World Map.
 *
 * A full-screen console map, not a web page: one schematic stage, one contextual
 * rail, a layer switcher across three honestly different scales — the playable
 * Midtown district, the Chester→Charlotte corridor, and the continental Atlas.
 *
 * Every pin is drawn from real data: `VENUES` entrances and `DISTRICT_LANDMARKS`
 * footprints for Midtown, `ROUTE` / `travelOptions` for the corridor, `LOCATIONS`
 * and `atlasSummary` for the Atlas. Planned places say PLANNED; nothing here
 * invents a destination or a fast-travel action.
 */
import { h } from '../../ui/dom.js';
import { VENUES } from '../venues.js';
import { DISTRICT_LANDMARKS } from '../data/district.js';
import { CORRIDOR, ROUTE, travelOptions, travelSummary } from '../life/travel.js';
import { LOCATIONS, PLAYABLE, atlasSummary, routeBetween } from '../life/world-atlas.js';
import { SC_PLACES, SC_LINKS, scPlace, scConnections, scVisitAction } from '../life/south-carolina-region.js';
import { readEntry } from '../entry.js';
import './world-map-2027.css';
import { atlasPinLayout } from './atlas-pin-layout.js';
import { COLUMBIA_REVIEW_PLAN } from '../data/columbia-corridor-review.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** createElementNS with the same attribute sugar the HTML helper uses. */
function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'text') el.textContent = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

const money = (value) => `$${Math.max(0, Math.round(Number(value) || 0)).toLocaleString('en-US')}`;
const pad = (value) => String(value).padStart(2, '0');

const LAYERS = [
  { id: 'meridian', no: '01', label: 'Meridian', meta: 'Midtown district' },
  { id: 'corridor', no: '02', label: 'Corridor', meta: 'Chester → Charlotte' },
  { id: 'atlas', no: '03', label: 'Atlas', meta: 'Continental' },
  { id: 'south-carolina', no: '04', label: 'South Carolina', meta: 'Regional expansion' },
];

const KIND_LABEL = {
  club: 'Live venue',
  radio: 'Radio',
  casting: 'Casting',
  vault: 'Members club',
  diner: 'Diner',
  office: 'Office',
  warehouse: 'Warehouse',
  shop: 'Record shop',
  executive: 'Executive',
  festival: 'Festival',
  salon: 'Salon',
  studio: 'Recording studio',
  hall: 'Community hall',
  block: 'Landmark',
  pier: 'Pier',
  crown: 'Arena',
  flats: 'Salt flats',
  venue: 'Venue',
};

/* ---------------------------------------------------------------- Midtown -- */

const MERIDIAN = { xMin: -140, xMax: 140, zMin: -140, zMax: 190 };
const mapX = (x) => 42 + ((x - MERIDIAN.xMin) / (MERIDIAN.xMax - MERIDIAN.xMin)) * 916;
const mapY = (z) => 32 + ((MERIDIAN.zMax - z) / (MERIDIAN.zMax - MERIDIAN.zMin)) * 696;
const pctX = (x) => `${(mapX(x) / 1000) * 100}%`;
const pctY = (z) => `${(mapY(z) / 760) * 100}%`;

const AVENUES = [-124, -40, 0, 40, 124];
const CROSS_STREETS = [-132, -115, -61, -30, -8, 23, 52, 105, 133, 158, 180];

/** Append only real nodes: `Element.append(null)` would print the word "null". */
function mount(el, ...nodes) {
  el.append(...nodes.filter((node) => node != null && node !== false));
}

function meridianArt() {
  const parts = [];
  // The block plate: a dark survey grid, not a street photograph.
  for (let col = 0; col < AVENUES.length - 1; col += 1) {
    for (let row = 0; row < CROSS_STREETS.length - 1; row += 1) {
      const x1 = mapX(AVENUES[col]);
      const x2 = mapX(AVENUES[col + 1]);
      const y1 = mapY(CROSS_STREETS[row + 1]);
      const y2 = mapY(CROSS_STREETS[row]);
      const inset = 6;
      const lit = (col + row) % 3 === 0;
      parts.push(
        svg('rect', {
          x: x1 + inset,
          y: y1 + inset,
          width: Math.max(0, x2 - x1 - inset * 2),
          height: Math.max(0, y2 - y1 - inset * 2),
          rx: 2,
          class: lit ? 'wm-block is-lit' : 'wm-block',
        }),
      );
    }
  }
  // Landmark footprints from the authored district, so the plate matches the city.
  for (const landmark of DISTRICT_LANDMARKS) {
    if (typeof landmark.x !== 'number' || typeof landmark.z !== 'number') continue;
    const w = 46;
    const d = 52;
    parts.push(
      svg('rect', {
        x: mapX(landmark.x - w / 2),
        y: mapY(landmark.z + d / 2),
        width: (w / (MERIDIAN.xMax - MERIDIAN.xMin)) * 916,
        height: (d / (MERIDIAN.zMax - MERIDIAN.zMin)) * 696,
        rx: 3,
        class: 'wm-footprint',
      }),
    );
  }
  // The avenues the entrances actually sit on.
  for (const x of AVENUES) {
    parts.push(svg('line', { x1: mapX(x), y1: 24, x2: mapX(x), y2: 736, class: x === 0 ? 'wm-road is-main' : 'wm-road' }));
  }
  for (const z of CROSS_STREETS) {
    parts.push(svg('line', { x1: 24, y1: mapY(z), x2: 976, y2: mapY(z), class: z === 0 ? 'wm-road is-main' : 'wm-road' }));
  }
  // Studio Row runs out of the grid to 808; draw it as the service spur it is.
  parts.push(
    svg('path', {
      d: `M ${mapX(-124)} ${mapY(-30)} L ${mapX(-124)} ${mapY(-115)}`,
      class: 'wm-spur',
    }),
  );
  return parts;
}

/* --------------------------------------------------------------- corridor -- */

const CORRIDOR_STOPS = ROUTE.map((stop, index) => {
  const t = ROUTE.length === 1 ? 0.5 : index / (ROUTE.length - 1);
  return {
    ...stop,
    left: 7 + t * 86,
    top: 52 + Math.sin((t - 0.1) * Math.PI * 1.8) * 15,
  };
});

function corridorArt() {
  // Stage percentages convert into the 1000×760 viewBox so the SVG and the
  // absolutely positioned pins describe the same road.
  const project = (stop, dy = 0) => `${(stop.left / 100) * 1000},${(stop.top / 100) * 760 + dy}`;
  const points = CORRIDOR_STOPS.map((stop) => project(stop));
  return [
    svg('polyline', { points: CORRIDOR_STOPS.map((stop) => project(stop, 18)).join(' '), class: 'wm-highway is-echo' }),
    svg('polyline', { points: points.join(' '), class: 'wm-highway' }),
    // Interchange rings, one per stop, drawn in stage space.
    ...CORRIDOR_STOPS.map((stop) =>
      svg('circle', {
        cx: (stop.left / 100) * 1000,
        cy: (stop.top / 100) * 760,
        r: stop.kind === 'fuel' ? 15 : 9,
        class: `wm-interchange is-${stop.kind}`,
      }),
    ),
    svg('line', { x1: 20, y1: 690, x2: 980, y2: 690, class: 'wm-scale-rule' }),
  ];
}

/* ------------------------------------------------------------------ atlas -- */

const ATLAS_X = (x) => 30 + (Math.min(12, Math.max(0, x)) / 12) * 940;
const ATLAS_Y = (y) => 34 + ((8.6 - Math.min(8.6, Math.max(0.4, y))) / 8.2) * 690;
const atlasPctX = (x) => `${(ATLAS_X(x) / 1000) * 100}%`;
const atlasPctY = (y) => `${(ATLAS_Y(y) / 760) * 100}%`;

const REGIONS = ['West', 'Midwest', 'South', 'Northeast', 'Territory', 'Europe', 'Africa', 'Asia', 'Oceania', 'Caribbean', 'South America', 'North America'];

function atlasArt() {
  const parts = [
    svg('rect', { x: 0, y: 0, width: 1000, height: 760, class: 'wm-atlas-plate' }),
  ];
  // Latitude / longitude survey lines.
  for (let i = 1; i < 6; i += 1) {
    parts.push(svg('line', { x1: 30, y1: 34 + (i / 6) * 690, x2: 970, y2: 34 + (i / 6) * 690, class: 'wm-graticule' }));
  }
  for (let i = 1; i < 8; i += 1) {
    parts.push(svg('line', { x1: 30 + (i / 8) * 940, y1: 34, x2: 30 + (i / 8) * 940, y2: 724, class: 'wm-graticule' }));
  }
  // Region bands give the atlas a readable shape without inventing coastlines.
  REGIONS.forEach((region, index) => {
    const rows = LOCATIONS.filter((row) => row.region === region);
    if (!rows.length) return;
    const cx = rows.reduce((sum, row) => sum + ATLAS_X(row.x), 0) / rows.length;
    const cy = rows.reduce((sum, row) => sum + ATLAS_Y(row.y), 0) / rows.length;
    parts.push(svg('circle', { cx, cy, r: 120 + (index % 3) * 34, class: 'wm-region-ring' }));
  });
  return parts;
}

/* ------------------------------------------------------------------ mount -- */

export function openWorldMap({ save, onClose, onNavigate, onTravel, onEnterScene, canPlanColumbiaReview = false, initialLayer = 'meridian' } = {}) {
  const entry = save ? readEntry(save) : null;
  const where = entry?.mode === 'campaign' || entry?.stage === 'meridian'
    ? 'meridian'
    : entry?.stage === 'first-apartment' || entry?.stage === 'charlotte'
      ? 'charlotte'
      : entry
        ? 'chester'
        : null;
  const travel = save ? travelSummary(save) : null;
  const atlas = save ? atlasSummary(save) : atlasSummary({});
  const options = save ? travelOptions(save) : [];
  // PLAYABLE holds the two built towns; LOCATIONS holds the states and the
  // wider world. The atlas shows both, without listing Charlotte twice.
  const atlasPlaces = [...LOCATIONS, ...PLAYABLE.filter((row) => !LOCATIONS.some((entryRow) => entryRow.id === row.id))];

  let layer = LAYERS.some((row) => row.id === initialLayer) ? initialLayer : 'meridian';
  let selected = {
    meridian: where === 'meridian' ? null : VENUES[0]?.id || null,
    corridor: 'i77-south',
    atlas: where === 'charlotte' ? 'charlotte' : 'chester',
    'south-carolina': where === 'charlotte' ? 'charlotte' : 'chester',
  };
  let notice = '';
  const previousFocus = typeof document !== 'undefined' ? document.activeElement : null;

  const root = h('div', {
    class: 'tgg-map-root',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': 'World map',
    dataset: { layer },
  });

  const title = h('h1', { class: 'tgg-map-title', text: 'WORLD MAP' });
  const subtitle = h('p', { class: 'tgg-map-sub', text: '' });
  const layerTabs = h('div', { class: 'tgg-map-layers', role: 'tablist', 'aria-label': 'Map layers' });
  const statStrip = h('div', { class: 'tgg-map-stats' });

  const closeButton = h(
    'button',
    { class: 'tgg-map-close', type: 'button', 'aria-label': 'Close world map', onclick: () => close() },
    h('span', { class: 'tgg-map-close-key', text: 'ESC' }),
    h('span', { text: 'CLOSE' }),
  );

  const stage = h('section', { class: 'tgg-map-stage', 'aria-label': 'Map stage' });
  const rail = h('aside', { class: 'tgg-map-rail', 'aria-label': 'Map details' });

  const shell = h(
    'div',
    { class: 'tgg-map-shell' },
    h(
      'header',
      { class: 'tgg-map-top' },
      h(
        'div',
        { class: 'tgg-map-heading' },
        h('span', { class: 'tgg-map-kicker', text: 'TGG WORLD 2027 · NAVIGATION' }),
        title,
        subtitle,
        layerTabs,
      ),
      h('div', { class: 'tgg-map-top-right' }, statStrip, closeButton),
    ),
    h('div', { class: 'tgg-map-main' }, stage, rail),
    h(
      'footer',
      { class: 'tgg-map-foot' },
      h(
        'div',
        { class: 'tgg-map-legend' },
        h('span', { class: 'tgg-map-legend-item' }, h('i', { class: 'dot venue' }), 'Entrance'),
        h('span', { class: 'tgg-map-legend-item' }, h('i', { class: 'dot you' }), 'You'),
        h('span', { class: 'tgg-map-legend-item' }, h('i', { class: 'dot planned' }), 'Planned'),
      ),
      h('div', { class: 'tgg-map-hints' }, h('b', { text: 'CLICK' }), ' select · ', h('b', { text: 'TAB' }), ' cycle · ', h('b', { text: 'ESC' }), ' close'),
      h('span', { class: 'tgg-map-build', text: 'SCHEMATIC · NOT TO SCALE' }),
    ),
  );

  root.append(shell);
  document.body.appendChild(root);

  /* ------------------------------------------------------------- rendering */

  function renderHeader() {
    layerTabs.innerHTML = '';
    for (const row of LAYERS) {
      layerTabs.appendChild(
        h(
          'button',
          {
            class: `tgg-map-layer ${row.id === layer ? 'is-active' : ''}`,
            type: 'button',
            role: 'tab',
            'aria-selected': row.id === layer ? 'true' : 'false',
            dataset: { layer: row.id },
            onclick: () => setLayer(row.id),
          },
          h('span', { class: 'tgg-map-layer-no', text: row.no }),
          h('span', { class: 'tgg-map-layer-copy' }, h('strong', { text: row.label }), h('span', { text: row.meta })),
        ),
      );
    }

    const copy = {
      meridian: `${VENUES.length} entrances · one district · live career`,
      corridor: `I-77 North · ${CORRIDOR.corridorMiles} corridor miles · ${CORRIDOR.realMiles} real miles`,
      atlas: `${atlas.states} states · ${atlas.playablePlaces} playable · ${atlas.discoveredCount} discovered`,
      'south-carolina': 'South Carolina region · existing corridor and planned cities',
    };
    subtitle.textContent = copy[layer];
    root.dataset.layer = layer;

    statStrip.innerHTML = '';
    const day = save?.world?.day ?? 1;
    const cash = save?.profile?.cash ?? 0;
    const vehicle = (save?.world?.garage?.vehicles || []).find((row) => row.id === save?.world?.garage?.activeVehicleId);
    statStrip.append(
      h('span', { class: 'tgg-map-stat' }, h('em', { text: 'DAY' }), h('b', { text: pad(day) })),
      h('span', { class: 'tgg-map-stat' }, h('em', { text: 'CASH' }), h('b', { text: money(cash) })),
      h('span', { class: 'tgg-map-stat' }, h('em', { text: 'RIDE' }), h('b', { text: vehicle?.name || 'On foot' })),
    );
  }

  function renderStage() {
    stage.innerHTML = '';
    const plate = h('div', { class: 'tgg-map-plate' });
    const pins = h('div', { class: 'tgg-map-pins' });

    if (layer === 'meridian') {
      plate.appendChild(
        svg(
          'svg',
          { viewBox: '0 0 1000 760', preserveAspectRatio: 'none', class: 'tgg-map-svg', 'aria-hidden': 'true' },
          ...meridianArt(),
        ),
      );
      VENUES.forEach((venue, index) => {
        if (!venue.entrance) return;
        const isSelected = selected.meridian === venue.id;
        pins.appendChild(
          h(
            'button',
            {
              class: `wm-pin ${isSelected ? 'is-selected' : ''}`,
              type: 'button',
              style: { left: pctX(venue.entrance.x), top: pctY(venue.entrance.z) },
              'aria-pressed': isSelected ? 'true' : 'false',
              'aria-label': `${venue.name}, ${KIND_LABEL[venue.kind] || 'venue'}`,
              title: venue.name,
              onclick: () => select('meridian', venue.id),
            },
            h('span', { class: 'wm-pin-dot' }),
            h('span', { class: 'wm-pin-no', text: pad(index + 1) }),
            h('span', { class: 'wm-pin-label', text: venue.name }),
          ),
        );
      });
      if (where === 'meridian') {
        pins.appendChild(
          h(
            'div',
            { class: 'wm-you', style: { left: pctX(0), top: pctY(0) }, 'aria-label': 'You, Midtown' },
            h('span', { class: 'wm-you-ring' }),
            h('span', { class: 'wm-you-dot' }),
            h('span', { class: 'wm-you-label', text: 'YOU · MIDTOWN' }),
          ),
        );
      }
      mount(
        stage,
        plate,
        pins,
        h('div', { class: 'tgg-map-stage-meta is-top-left' }, h('span', { text: 'SECTOR 04' }), h('b', { text: 'MIDTOWN' })),
        h('div', { class: 'tgg-map-stage-meta is-top-right' }, h('span', { text: 'DOORS' }), h('b', { text: pad(VENUES.length) })),
        where && where !== 'meridian'
          ? h('div', { class: 'tgg-map-stage-note', text: `You are in ${where === 'chester' ? 'Chester' : 'Charlotte'} · open the Corridor layer to travel` })
          : null,
      );
    }

    if (layer === 'corridor') {
      plate.appendChild(
        svg('svg', { viewBox: '0 0 1000 760', preserveAspectRatio: 'none', class: 'tgg-map-svg', 'aria-hidden': 'true' }, ...corridorArt()),
      );
      CORRIDOR_STOPS.forEach((stop) => {
        const isSelected = selected.corridor === stop.id;
        const cls = [
          'wm-stop',
          `is-${stop.kind}`,
          isSelected ? 'is-selected' : '',
          (stop.id === 'leave-chester' && where === 'chester') || (stop.id === 'arrival' && where === 'charlotte') ? 'is-you' : '',
        ].join(' ');
        pins.appendChild(
          h(
            'button',
            {
              class: cls,
              type: 'button',
              style: { left: `${stop.left}%`, top: `${stop.top}%` },
              'aria-pressed': isSelected ? 'true' : 'false',
              'aria-label': `${stop.label}, ${stop.miles} corridor miles`,
              onclick: () => select('corridor', stop.id),
            },
            h('span', { class: 'wm-stop-dot' }),
            h('span', { class: 'wm-stop-copy' }, h('strong', { text: stop.label }), h('span', { text: `${stop.miles} mi · ${stop.exit}` })),
          ),
        );
      });
      mount(
        stage,
        plate,
        pins,
        h('div', { class: 'tgg-map-stage-meta is-top-left' }, h('span', { text: CORRIDOR.highway }), h('b', { text: 'CHESTER → CHARLOTTE' })),
        h('div', { class: 'tgg-map-stage-meta is-top-right' }, h('span', { text: 'REAL' }), h('b', { text: `${CORRIDOR.realMiles} MI` })),
        h('div', { class: 'tgg-map-stage-scale', text: CORRIDOR.scaleNote }),
      );
    }

    if (layer === 'south-carolina') {
      const sx = x => x * 10, sy = y => y * 7.6;
      plate.appendChild(svg('svg', {viewBox:'0 0 1000 760', preserveAspectRatio:'none', class:'tgg-map-svg', 'aria-hidden':'true'},
        svg('rect',{x:0,y:0,width:1000,height:760,class:'wm-atlas-plate'}),
        ...SC_LINKS.map(link=>{const a=scPlace(link.a), b=scPlace(link.b);return svg('line',{x1:sx(a.x),y1:sy(a.y),x2:sx(b.x),y2:sy(b.y),stroke:link.status==='existing'?'#e8c382':'#526173','stroke-width':link.status==='existing'?3:2,'stroke-dasharray':link.status==='existing'?'none':'7 7'});}),
      ));
      for(const row of SC_PLACES) {
        const active=selected['south-carolina']===row.id;
        pins.appendChild(h('button',{class:`wm-state ${row.status==='planned'?'is-planned':'is-playable'} ${active?'is-selected':''}`,type:'button',style:{left:`${row.x}%`,top:`${row.y}%`},'aria-pressed':active?'true':'false','aria-label':`${row.name}, ${row.status}`,title:row.name,onclick:()=>select('south-carolina',row.id)},h('span',{class:'wm-state-dot'}),h('span',{class:'wm-state-label is-destination',text:row.name})));
      }
      mount(stage,plate,pins,h('div',{class:'tgg-map-stage-meta is-top-left'},h('span',{text:'SOUTH CAROLINA'}),h('b',{text:'REGIONAL PLAN'})),h('div',{class:'tgg-map-stage-note',text:'Schematic connections only. Gold: existing corridor; dashed: planned travel. Planned places cannot be entered.'}));
      return;
    }

    if (layer === 'atlas') {
      plate.appendChild(
        svg('svg', { viewBox: '0 0 1000 760', preserveAspectRatio: 'none', class: 'tgg-map-svg', 'aria-hidden': 'true' }, ...atlasArt()),
      );
      const layouts = atlasPinLayout(atlasPlaces);
      atlasPlaces.forEach((row) => {
        if (typeof row.x !== 'number' || typeof row.y !== 'number') return;
        const playable = row.status === 'playable' || PLAYABLE.some((entryRow) => entryRow.id === row.id);
        const isSelected = selected.atlas === row.id;
        const discovered = atlas.discovered.includes(row.id);
        const pin = layouts.get(row.id);
        const shared = pin?.shared;
        const pinClass = shared ? 'is-shared-pin ' + (pin.offset < 0 ? 'is-shared-left' : 'is-shared-right') : '';
        pins.appendChild(
          h(
            'button',
            {
              class: `wm-state ${playable ? 'is-playable' : 'is-planned'} ${isSelected ? 'is-selected' : ''} ${discovered ? 'is-discovered' : ''} ${pinClass}`,
              type: 'button',
              style: { left: shared ? 'calc(' + atlasPctX(row.x) + ' + ' + pin.offset + 'px)' : atlasPctX(row.x), top: atlasPctY(row.y) },
              'data-atlas-pin': row.id,
              'aria-pressed': isSelected ? 'true' : 'false',
              'aria-label': `${row.name}${playable ? ', playable' : ', planned'}`,
              title: row.name,
              onclick: () => select('atlas', row.id),
            },
            h('span', { class: 'wm-state-dot' }),
            playable || isSelected || shared
              ? h('span', { class: `wm-state-label is-${row.kind || 'state'} ${shared ? 'is-shared-label' : ''}`, text: shared && row.abbr ? row.abbr : row.name })
              : null,
          ),
        );
      });
      // Region names are HTML, not SVG text: the plate stretches and would
      // distort glyphs. Only the four US regions get a label — the overseas
      // groups share a compressed corner of the atlas and would collide.
      for (const region of ['West', 'Midwest', 'South', 'Northeast']) {
        const rows = atlasPlaces.filter((row) => row.region === region && typeof row.x === 'number' && typeof row.y === 'number');
        if (!rows.length) continue;
        const cx = rows.reduce((sum, row) => sum + ATLAS_X(row.x), 0) / rows.length;
        const cy = rows.reduce((sum, row) => sum + ATLAS_Y(row.y), 0) / rows.length;
        pins.appendChild(
          h('span', { class: 'wm-region-tag', style: { left: `${cx / 10}%`, top: `${cy / 7.6}%` }, text: region }),
        );
      }
      mount(
        stage,
        plate,
        pins,
        h('div', { class: 'tgg-map-stage-meta is-top-left' }, h('span', { text: 'ATLAS OF PLACES' }), h('b', { text: 'CONTINENTAL' })),
        h('div', { class: 'tgg-map-stage-meta is-top-right' }, h('span', { text: 'PLAYABLE' }), h('b', { text: pad(atlas.playablePlaces) })),
        h('div', { class: 'tgg-map-stage-note', text: 'Planned places are listed, not built. Only Chester and Charlotte have playable streets.' }),
      );
    }

  }

  function railHeader(kicker, heading, blurb) {
    return h(
      'header',
      { class: 'tgg-rail-head' },
      h('span', { class: 'tgg-rail-kicker', text: kicker }),
      h('h2', { class: 'tgg-rail-title', text: heading }),
      blurb ? h('p', { class: 'tgg-rail-blurb', text: blurb }) : null,
    );
  }

  function railActions(...buttons) {
    const list = buttons.filter(Boolean);
    if (!list.length) return null;
    return h('div', { class: 'tgg-rail-actions' }, list);
  }

  function railButton(label, { primary = false, disabled = false, reason = '', onclick = null, key = '' } = {}) {
    return h(
      'button',
      {
        class: `tgg-rail-btn ${primary ? 'is-primary' : ''}`.trim(),
        type: 'button',
        disabled,
        title: reason || label,
        onclick: disabled ? null : onclick,
      },
      h('span', { text: label }),
      key || reason ? h('b', { text: disabled ? reason : key }) : null,
    );
  }

  function dataRow(term, value) {
    return h('div', { class: 'tgg-rail-row' }, h('dt', { text: term }), h('dd', { text: value }));
  }

  function noticeBlock() {
    return notice ? h('p', { class: 'tgg-rail-notice', role: 'status', text: notice }) : null;
  }

  function renderMeridianRail() {
    const venue = VENUES.find((row) => row.id === selected.meridian) || VENUES[0];
    if (!venue) {
      mount(rail, railHeader('MIDTOWN', 'No entrances', 'The district data did not load.'));
      return;
    }
    selected.meridian = venue.id;
    const index = VENUES.indexOf(venue) + 1;
    const nearest = VENUES.filter((row) => row.id !== venue.id && row.entrance)
      .map((row) => ({ ...row, distance: Math.round(Math.hypot(row.entrance.x - venue.entrance.x, row.entrance.z - venue.entrance.z)) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3);
    mount(rail, 
      railHeader(`SELECTED · ${pad(index)} / ${pad(VENUES.length)}`, venue.name, KIND_LABEL[venue.kind] || 'Venue'),
      h(
        'dl',
        { class: 'tgg-rail-data' },
        dataRow('TYPE', KIND_LABEL[venue.kind] || 'Venue'),
        dataRow('ENTRANCE', `${Math.round(venue.entrance.x)} / ${Math.round(venue.entrance.z)}`),
        venue.schedule ? dataRow('HOURS', `${pad(venue.schedule.open)}:00 – ${pad(venue.schedule.close)}:00`) : null,
        dataRow('BLOCK', 'MIDTOWN · MERIDIAN'),
      ),
      h('p', { class: 'tgg-rail-line', text: venue.blurb || 'No brief on file.' }),
      noticeBlock(),
      railActions(
        onNavigate
          ? railButton('SET GPS', {
              primary: true,
              key: 'TRACK',
              onclick: () => {
                const accepted = onNavigate(`venue:${venue.id}`);
                if (!accepted) {
                  notice = 'GPS not set. Resume your career or finish the current objective, then try again.';
                  render();
                }
              },
            })
          : null,
        venue.scene && onEnterScene
          ? railButton('STEP INSIDE', {
              onclick: () => {
                const handled = onEnterScene(venue.scene);
                if (handled !== false) close();
              },
            })
          : null,
        railButton('CLOSE MAP', { key: 'ESC', onclick: () => close() }),
      ),
      h(
        'div',
        { class: 'tgg-rail-near' },
        h('span', { class: 'tgg-rail-label', text: 'NEAREST' }),
        ...nearest.map((row) =>
          h(
            'button',
            { class: 'tgg-rail-near-row', type: 'button', onclick: () => select('meridian', row.id) },
            h('span', { text: row.name }),
            h('b', { text: `${row.distance} m` }),
          ),
        ),
      ),
      h(
        'div',
        { class: 'tgg-rail-index' },
        h('span', { class: 'tgg-rail-label', text: 'ALL ENTRANCES' }),
        ...VENUES.map((row, rowIndex) =>
          h(
            'button',
            {
              class: `tgg-rail-index-row ${row.id === venue.id ? 'is-active' : ''}`,
              type: 'button',
              'aria-pressed': row.id === venue.id ? 'true' : 'false',
              onclick: () => select('meridian', row.id),
            },
            h('span', { class: 'tgg-rail-index-no', text: pad(rowIndex + 1) }),
            h('span', { text: row.name }),
            h('em', { text: KIND_LABEL[row.kind] || 'Venue' }),
          ),
        ),
      ),
    );
  }

  function renderCorridorRail() {
    const stop = CORRIDOR_STOPS.find((row) => row.id === selected.corridor) || CORRIDOR_STOPS[0];
    selected.corridor = stop.id;
    const current = where === 'chester' ? 'Chester' : where === 'charlotte' ? 'Charlotte' : 'Meridian';
    mount(rail, 
      railHeader(`ROUTE · STOP ${pad(CORRIDOR_STOPS.indexOf(stop) + 1)} / ${pad(CORRIDOR_STOPS.length)}`, stop.label, stop.detail),
      h(
        'dl',
        { class: 'tgg-rail-data' },
        dataRow('CORRIDOR MILES', `${stop.miles} mi`),
        dataRow('SPEED', `${stop.mph} mph`),
        dataRow('NEXT', stop.exit),
        dataRow('YOU', current),
      ),
      h('p', { class: 'tgg-rail-line', text: CORRIDOR.scaleNote }),
      noticeBlock(),
      h('span', { class: 'tgg-rail-label', text: 'WAYS TO TRAVEL' }),
      options.length
        ? h(
            'div',
            { class: 'tgg-rail-modes' },
            ...options.map((mode) =>
          h(
            'div',
            { class: `tgg-rail-mode ${mode.enabled ? '' : 'is-locked'}`.trim() },
            h(
              'div',
              { class: 'tgg-rail-mode-copy' },
              h('strong', { text: mode.label }),
              h('span', { text: mode.blurb }),
              h('em', { text: mode.enabled ? `${mode.estimateMinutes} min${mode.cost ? ` · $${mode.cost}` : ''}` : mode.reason }),
            ),
              onTravel
                ? railButton('TRAVEL', {
                    primary: mode.enabled,
                    disabled: !mode.enabled,
                    reason: mode.enabled ? '' : mode.reason,
                    onclick: () => {
                      const handled = onTravel(mode.id);
                      if (handled !== false) close();
                    },
                  })
                : railButton('TRAVEL', { disabled: true, reason: 'Travel is not available from here.' }),
            ),
          ),
        )
        : h('p', { class: 'tgg-rail-line', text: 'No trip can be planned without a saved career.' }),
      railActions(
        where === 'chester' && onEnterScene
          ? railButton('STEP INTO THE HOUSE', {
              key: 'ENTER',
              onclick: () => {
                const handled = onEnterScene('scene-family-home');
                if (handled !== false) close();
              },
            })
          : null,
        where === 'charlotte' && onEnterScene
          ? railButton('STEP INTO 721 EAST', {
              key: 'ENTER',
              onclick: () => {
                const handled = onEnterScene('scene-apartments');
                if (handled !== false) close();
              },
            })
          : null,
        railButton('CLOSE MAP', { key: 'ESC', onclick: () => close() }),
      ),
      h(
        'div',
        { class: 'tgg-rail-index' },
        h('span', { class: 'tgg-rail-label', text: 'STOPS' }),
        ...CORRIDOR_STOPS.map((row, rowIndex) =>
          h(
            'button',
            {
              class: `tgg-rail-index-row ${row.id === stop.id ? 'is-active' : ''}`,
              type: 'button',
              'aria-pressed': row.id === stop.id ? 'true' : 'false',
              onclick: () => select('corridor', row.id),
            },
            h('span', { class: 'tgg-rail-index-no', text: pad(rowIndex + 1) }),
            h('span', { text: row.label }),
            h('em', { text: `${row.miles} mi` }),
          ),
        ),
      ),
      travel?.totalTrips
        ? h('p', { class: 'tgg-rail-foot', text: `${travel.totalTrips} trips taken · ${travel.arrivedCharlotte ? 'Charlotte unlocked' : 'Charlotte not yet reached'}` })
        : h('p', { class: 'tgg-rail-foot', text: 'No trips taken yet.' }),
    );
  }

  function renderAtlasRail() {
    const row = atlasPlaces.find((entryRow) => entryRow.id === selected.atlas) || atlasPlaces[0];
    const playableRow = PLAYABLE.find((entryRow) => entryRow.id === row.id);
    const isPlayable = !!playableRow || row.status === 'playable';
    selected.atlas = row.id;
    const route = routeBetween('SC', row.id);
    mount(rail, 
      railHeader(
      `ATLAS · ${(row.region || 'WORLD').toUpperCase()}`,
      row.name,
      row.capital ? `Capital · ${row.capital}` : row.country || (row.kind === 'hometown' ? 'Home town' : 'Destination'),
    ),
      h(
        'dl',
        { class: 'tgg-rail-data' },
        dataRow('STATUS', isPlayable ? 'PLAYABLE' : 'PLANNED'),
        dataRow('REGION', row.region),
        row.capital ? dataRow('CAPITAL', row.capital) : null,
        route ? dataRow('FROM CHESTER', route.detail) : null,
      ),
      h('p', {
        class: 'tgg-rail-line',
        text: isPlayable
          ? playableRow?.blurb || 'Playable in this build.'
          : 'Planned destination. The atlas lists it; this build has no street or scene there yet.',
      }),
      noticeBlock(),
      railActions(
        row.id === 'SC' ? railButton('OPEN SOUTH CAROLINA REGION',{primary:true,key:'MAP',onclick:()=>setLayer('south-carolina')}) : null,
        isPlayable && onEnterScene && playableRow?.scenes?.[0]
          ? railButton('STEP INSIDE', {
              primary: true,
              key: 'ENTER',
              onclick: () => {
                const handled = onEnterScene(playableRow.scenes[0]);
                if (handled !== false) close();
              },
            })
          : null,
        isPlayable
          ? railButton('OPEN CORRIDOR', {
              key: 'ROUTE',
              onclick: () => setLayer('corridor'),
            })
          : railButton('NOT IN THIS BUILD', {
              disabled: true,
              reason: 'Planned destination: no playable street or scene yet.',
            }),
        railButton('CLOSE MAP', { key: 'ESC', onclick: () => close() }),
      ),
      h(
        'div',
        { class: 'tgg-rail-index' },
        h('span', { class: 'tgg-rail-label', text: `PLACES · ${atlasPlaces.length}` }),
        ...atlasPlaces.map((entryRow) =>
          h(
            'button',
            {
              class: `tgg-rail-index-row ${entryRow.id === row.id ? 'is-active' : ''} ${entryRow.status === 'playable' || PLAYABLE.some((p) => p.id === entryRow.id) ? 'is-playable' : ''}`.trim(),
              type: 'button',
              'aria-pressed': entryRow.id === row.id ? 'true' : 'false',
              'data-atlas-list': entryRow.id,
              onclick: () => select('atlas', entryRow.id),
            },
            h('span', { class: 'tgg-rail-index-no', text: entryRow.abbr || '·' }),
            h('span', { text: entryRow.name }),
            h('em', { text: entryRow.status === 'playable' || PLAYABLE.some((p) => p.id === entryRow.id) ? 'PLAYABLE' : 'PLANNED' }),
          ),
        ),
      ),
      h('p', { class: 'tgg-rail-foot', text: `${atlas.discoveredCount} of ${atlas.totalPlaces} places discovered · ${atlas.playablePlaces} playable` }),
    );
  }

  function renderSouthCarolinaRail() {
    const row=scPlace(selected['south-carolina']) || SC_PLACES[0];
    selected['south-carolina']=row.id;
    const action=scVisitAction(row.id);
    const status=row.status==='playable'?'EXISTING PLAYABLE':row.status==='corridor'?'EXISTING CORRIDOR STOP':'PLANNED';
    mount(rail,railHeader('SOUTH CAROLINA · '+row.region.toUpperCase(),row.name,row.blurb),
      h('dl',{class:'tgg-rail-data'},dataRow('STATUS',status),dataRow('REGION',row.region)),
      h('span',{class:'tgg-rail-label',text:'LANDMARKS / DESTINATIONS'}),
      ...row.landmarks.map(name=>h('p',{class:'tgg-rail-line',text:name})),
      h('span',{class:'tgg-rail-label',text:'REGIONAL CONNECTIONS'}),
      ...scConnections(row.id).map(link=>h('p',{class:'tgg-rail-line',text:`${scPlace(link.a===row.id?link.b:link.a).name} · ${link.road} · ${link.status}`})),
      railActions(action.kind==='corridor'?railButton('OPEN EXISTING CORRIDOR',{primary:true,key:'ROUTE',onclick:()=>setLayer('corridor')}):railButton('NOT IN THIS BUILD',{disabled:true,reason:action.reason}),
        row.id==='columbia' && canPlanColumbiaReview && onNavigate
          ? railButton('PLAN I-77 SOUTH REVIEW ROUTE',{primary:true,key:'GPS',onclick:()=>{
              if (!onNavigate(COLUMBIA_REVIEW_PLAN)) { notice='Review route unavailable. Resume eligible Chester free roam.';render(); }
            }})
          : null,
        railButton('CLOSE MAP',{key:'ESC',onclick:()=>close()})),
      row.id==='columbia' && canPlanColumbiaReview ? h('p',{class:'tgg-rail-line',text:'Review-only GPS plan. Drive through the normal Chester exit. Columbia remains planned; no fast travel or unlock.'}) : null,
      noticeBlock(),
      h('div',{class:'tgg-rail-index'},h('span',{class:'tgg-rail-label',text:'REGIONAL PLACES'}),
        ...SC_PLACES.map((p,i)=>h('button',{class:`tgg-rail-index-row ${p.id===row.id?'is-active':''}`,type:'button','aria-pressed':p.id===row.id?'true':'false',onclick:()=>select('south-carolina',p.id)},h('span',{class:'tgg-rail-index-no',text:pad(i+1)}),h('span',{text:p.name}),h('em',{text:p.status.toUpperCase()})))),
      h('p',{class:'tgg-rail-foot',text:'Regional planning layer only; no new scenes, travel, or save changes.'}));
  }

  function renderRail() {
    rail.innerHTML = '';
    if (layer === 'meridian') renderMeridianRail();
    else if (layer === 'corridor') renderCorridorRail();
    else if (layer === 'south-carolina') renderSouthCarolinaRail();
    else renderAtlasRail();
    // Keep the selected action reachable when the rail has to scroll.
    rail.scrollTop = 0;
  }

  function render() {
    renderHeader();
    renderStage();
    renderRail();
    for (const [id, value] of Object.entries(selected)) {
      if (value) root.setAttribute(`data-selected-${id}`, value);
    }
  }

  function select(nextLayer, id) {
    layer = nextLayer;
    selected[nextLayer] = id;
    notice = '';
    // The stage is rebuilt on selection. Restore focus to the same Atlas control.
    const focus = document.activeElement;
    const focusAttr = focus?.hasAttribute('data-atlas-pin') ? 'data-atlas-pin' : focus?.hasAttribute('data-atlas-list') ? 'data-atlas-list' : null;
    render();
    if (nextLayer === 'atlas' && focusAttr) {
      [...root.querySelectorAll('[' + focusAttr + ']')].find(el => el.getAttribute(focusAttr) === id)?.focus({ preventScroll: true });
    }
  }

  function setLayer(nextLayer) {
    if (!LAYERS.some((row) => row.id === nextLayer)) return;
    layer = nextLayer;
    notice = '';
    render();
    root.querySelector(`.tgg-map-layer[data-layer="${nextLayer}"]`)?.focus?.();
  }

  /* ------------------------------------------------------------- lifecycle */

  const onKeyDown = (event) => {
    if (!root.isConnected) {
      document.removeEventListener('keydown', onKeyDown);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      // The game's own Escape handler would resume the paused world underneath
      // the map; one Escape must close only the surface the player is on.
      event.stopPropagation();
      close();
      return;
    }
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && event.target?.closest?.('.tgg-map-layer')) {
      event.preventDefault();
      const index = LAYERS.findIndex((row) => row.id === layer);
      const next = event.key === 'ArrowRight' ? (index + 1) % LAYERS.length : (index - 1 + LAYERS.length) % LAYERS.length;
      setLayer(LAYERS[next].id);
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...root.querySelectorAll('button:not(:disabled), [href], [tabindex="0"]')].filter(
      (el) => el.offsetParent !== null || el === document.activeElement,
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  document.addEventListener('keydown', onKeyDown);

  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKeyDown);
    root.remove();
    previousFocus?.focus?.();
    onClose?.();
  }

  render();
  requestAnimationFrame(() => {
    root.classList.add('is-ready');
    root.querySelector('.tgg-map-layer.is-active')?.focus?.();
  });

  return { root, close };
}
