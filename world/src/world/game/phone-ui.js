import { renderProceduralStoryPanel } from './procedural-story-panel.js';
import { renderLegacyCampaignPanel } from './legacy-campaign-panel.js';
/**
 * TGG World — phone UI.
 *
 * Renders the ten phone sections from the data the session hands over. Every
 * button calls back into the session (`act` / `nav`), so nothing here is a
 * mock: messages are sent, calls are logged, jobs are tracked, the van is
 * retrieved and settings are written to the save.
 */

import releaseIndex from '../story/dark-days-release-index.json' with { type: 'json' };
import { mountDarkDaysLocalAudio } from './dark-days-local-audio.js';
import { PHONE_HUB_APPS, phoneHubIcon } from './phone-hub.js';
import { renderCrewChemistry } from './crew-chemistry-panel.js';
import { CREW_HANGOUT_CONTACTS } from '../crew-hangouts.js';
import { renderBatchBConvoy } from './batch-b-convoy-panel.js';
import { renderMogulPanel } from './mogul-panel.js';
import { renderStorefrontPanel } from './storefront-panel.js';
import { PAINTS, TOURING_TUNE, isTouringTuned, GARAGE_RIMS } from '../garage.js';
import { renderProDyno } from './pro-dyno-panel.js';
import { GARAGE_CAP } from '../dealership.js';
import { DISPLAY_PROFILES } from '../display.js';
import { localBookingDistance } from '../booking-compare.js';
import '../ui/phone-2027.css';
import '../ui/world-tour.css';
import { TOUR_HUBS, TOUR_FLIGHTS, TOUR_SOUNDCHECKS } from '../world-tour.js';
import crownArt from '../assets/bookings/the-crown.jpg';
import neonArt from '../assets/bookings/neon-room.jpg';
import meridianArt from '../assets/bookings/meridian-festival.jpg';
import vaultArt from '../assets/bookings/the-vault.jpg';

const ICONS = {
  contacts: '☰',
  messages: '✉',
  map: '◎',
  ride: '⇄',
  missions: '▣',
  convoy: '◇',
  tours: '✈',
  jobs: '⌂',
  bookings: '✦',
  records: '♪',
  cityCalls: '◈',
  profile: '◍',
  mogul: '♫',
  culture: '✺',
  storefronts: '▤',
  garage: '⛭',
  settings: '⚙',
  alerts: '!',
};

export const PHONE_TABS = [
  { id: 'contacts', label: 'Contacts' },
  { id: 'messages', label: 'Messages' },
  { id: 'map', label: 'Map' },
  { id: 'ride', label: 'TGG RIDE' },
  { id: 'missions', label: 'Missions' },
  { id: 'convoy', label: 'Convoy' },
  { id: 'tours', label: 'Tours' },
  { id: 'jobs', label: 'Jobs' },
  { id: 'bookings', label: 'Bookings' },
  { id: 'records', label: 'Records' },
  { id: 'cityCalls', label: 'City Calls' },
  { id: 'mogul', label: 'Label' },
  { id: 'culture', label: 'Culture' },
  { id: 'storefronts', label: 'Storefronts' },
  { id: 'profile', label: 'Profile' },
  { id: 'garage', label: 'Garage' },
  { id: 'settings', label: 'Settings' },
  { id: 'alerts', label: 'Alerts' },
];

/**
 * The launcher, in the order the OS lays it out.
 *
 * `tone` is the tile's light, `group` is the launcher page heading. The dock is
 * declared separately below: it is the four apps a player reaches for without
 * looking, not the first four of the grid.
 */
export const PHONE_HOME_APPS = [
  { id: 'messages', label: 'Messages', icon: '✉', tone: 'gold', group: 'People' },
  { id: 'culture', label: 'Culture', icon: '✺', tone: 'violet', group: 'People' },
  { id: 'contacts', label: 'Contacts', icon: '☰', tone: 'mint', group: 'People' },
  { id: 'alerts', label: 'Alerts', icon: '!', tone: 'pink', group: 'People' },
  { id: 'map', label: 'Map', icon: '◎', tone: 'blue', group: 'World' },
  { id: 'ride', label: 'RIDE', icon: '⇄', tone: 'mint', group: 'World' },
  { id: 'missions', label: 'Missions', icon: '▣', tone: 'gold', group: 'World' },
  { id: 'convoy', label: 'Convoy', icon: '◇', tone: 'pink', group: 'World' },
  { id: 'tours', label: 'Tours', icon: '✈', tone: 'blue', group: 'World' },
  { id: 'jobs', label: 'Jobs', icon: '⌂', tone: 'gold', group: 'Work' },
  { id: 'bookings', label: 'Bookings', icon: '✦', tone: 'violet', group: 'Work' },
  { id: 'records', label: 'Records', icon: '♪', tone: 'violet', group: 'Work' },
  { id: 'cityCalls', label: 'City Calls', icon: '◈', tone: 'gold', group: 'Work' },
  { id: 'mogul', label: 'Label', icon: '♫', tone: 'gold', group: 'Work' },
  { id: 'storefronts', label: 'Storefronts', icon: '▤', tone: 'mint', group: 'Work' },
  { id: 'profile', label: 'Profile', icon: '◍', tone: 'blue', group: 'Life' },
  { id: 'garage', label: 'Garage', icon: '⛭', tone: 'mint', group: 'Life' },
  { id: 'settings', label: 'Settings', icon: '⚙', tone: 'muted', group: 'Life' },
];

/** The four apps pinned to the bottom dock. */
export const PHONE_DOCK_APPS = ['messages', 'map', 'jobs', 'profile'];

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key === 'html') node.innerHTML = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  });
  children.flat().forEach((child) => {
    if (child == null || child === false) return;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  });
  return node;
}

function money(value) {
  return `$${Math.round(Number(value) || 0).toLocaleString('en-US')}`;
}

function clockLabel(hour) {
  const raw = ((Number(hour) || 0) % 24 + 24) % 24;
  const hh = Math.floor(raw);
  const minutes = Math.floor((raw - hh) * 60);
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const display = hh % 12 === 0 ? 12 : hh % 12;
  return `${display}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

function shortTime(at) {
  if (!at) return '';
  const date = new Date(at);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/**
 * Build the phone body.
 * @param {{section:string, data:object, act:Function, nav:Function, state:object}} options
 */
export function renderPhoneBody({ section, data, act, nav, state }) {
  const body = h('div', { class: 'w-phone-content w-phone-app' });
  if (!data?.profile) {
    body.appendChild(h('p', { class: 'w-fineprint', text: 'No career loaded.' }));
    return body;
  }
  const detail = state?.detail || null;

  /*
   * The shell is built by the HUD, not here, so the home state is published on
   * it after this body lands in the document. `is-home` hides the app rail and
   * lets the launcher own the whole screen; every other app keeps the rail as a
   * bottom dock. A frame, not a timer: the append happens in the caller.
   */
  const publishShellState = () => {
    const shell = typeof document !== 'undefined' ? document.querySelector('.w-phone .w-phone-shell') : null;
    if (!shell) return;
    shell.classList.toggle('is-home', section === 'home');
    shell.dataset.app = section || 'home';
  };
  // The shell already exists when a screen is rendered (the HUD mounts the
  // phone once), so publish synchronously to avoid a one-frame dock flash, then
  // once more after the frame in case this ran before the body was appended.
  publishShellState();
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(publishShellState);
  else setTimeout(publishShellState, 0);

  if (section === 'home') {
    body.appendChild(renderHome({ data, act, nav, state }));
    return body;
  }

  // A compact OS nav row above every app, so any screen is one tap from home.
  body.appendChild(appHeader(section, act));

  if (section === 'messages') {
    if (detail?.threadId) body.appendChild(renderThread({ data, threadId: detail.threadId, act, state }));
    else body.appendChild(renderInbox({ data, act, state }));
  } else if (section === 'contacts') {
    if (detail?.contactId) body.appendChild(renderContactDetail({ data, contactId: detail.contactId, act, nav }));
    else body.appendChild(renderContacts({ data, act, state }));
  } else if (section === 'map') {
    body.appendChild(renderMap({ data, nav, state }));
  } else if (section === 'ride') {
    body.appendChild(renderRide({ data, act, nav }));
  } else if (section === 'tours') {
    body.appendChild(renderTours({ data, act, state }));
  } else if (section === 'convoy') {
    body.appendChild(renderBatchBConvoy({ view:data.batchBConvoy, onComplete:(receipt) => act('batchBConvoy', {receipt}) }));
  } else if (section === 'missions') {
    body.appendChild(renderMissions({ data, act }));
  } else if (section === 'jobs') {
    body.appendChild(renderJobs({ data, act, nav }));
  } else if (section === 'bookings') {
    body.appendChild(renderBookings({ data, act, nav }));
  } else if (section === 'records') {
    body.appendChild(renderRecords({ data, act }));
  } else if (section === 'mogul') {
    body.appendChild(renderMogulPanel({ data, act, nav }));
  } else if (section === 'culture') {
    body.appendChild(renderCultureApp(act));
  } else if (section === 'cityCalls') {
    body.appendChild(renderProceduralStoryPanel({view:data.cityCalls,act}));
  } else if (section === 'storefronts') {
    body.appendChild(renderStorefrontPanel({ data, act }));
  } else if (section === 'profile') {
    body.appendChild(renderProfile({ data, act }));
  } else if (section === 'garage') {
    body.appendChild(renderGarage({ data, act, nav, state }));
  } else if (section === 'settings') {
    body.appendChild(renderSettings({ data, act }));
  } else if (section === 'alerts') {
    body.appendChild(renderAlerts({ data, act }));
  } else {
    body.appendChild(renderInbox({ data, act, state }));
  }
  return body;
}

function sectionHead(title, sub) {
  return h('div', { class: 'w-phone-heading' }, h('h3', { text: title }), sub ? h('p', { class: 'w-phone-sub', text: sub }) : null);
}

function renderCultureApp(act) {
  const wrap = h('section', { class: 'w-phone-section', 'aria-label': 'TGG Culture' },
    sectionHead('Culture', 'Shoot a take, see what fans are posting, or tune in across the Carolinas.'));
  const tiles = [
    ['director', 'Film Director', 'Frame your current location with a dolly or crane. Light, record and export your take.', 'Open Film Director'],
    ['gram', 'TGG Gram', 'Watch fictional fan clips, tap a hype reaction, and replay the takes you share.', 'Open TGG Gram'],
    ['world-radio', 'World Radio', 'Four original stations on the car, home and courtside speakers.', 'Open World Radio'],
    ['stream', 'TGG Stream', 'See the city trending chart, recent milestones and local reactions.', 'Open TGG Stream'],
    ['radio', 'TGG Live Radio', 'Tune Chester and Charlotte. Look for the cypher markers in free roam to battle in person.', 'Open TGG Live Radio'],
  ];
  for (const [app, title, description, label] of tiles) {
    wrap.append(h('article', { class: 'w-home-now' },
      h('strong', { class: 'w-home-now-title', text: title }),
      h('p', { class: 'w-home-now-sub', text: description }),
      h('button', { type: 'button', class: 'w-home-now-btn', text: label, onclick: () =>
        app === 'world-radio' ? act('worldRadio') : act('act2Culture', { app }) })));
  }
  return wrap;
}


function renderTours({ data, act, state }) {
  const wrap = h('section', { class: 'w-phone-section w-tour-app', 'aria-label':'TGG World Tours' });
  const view = data.tour;
  wrap.append(sectionHead('World Tours', 'Charlotte Douglas · CLT'));
  if (!view) { wrap.append(emptyNote('Tours are unavailable in this session.')); return wrap; }
  wrap.append(h('div', { class:'w-tour-banner' },
    h('span',{class:'w-tour-tag',text:'OFFLINE ITINERARY'}),
    h('strong',{text:view.status}),
    h('small',{text:'Fictional flights and venue bookings · no external services or payments'})
  ));
  const submit = (operation, payload={}) => act('worldTour', {operation,...payload});
  const button = (text, action, attrs={}) => h('button',{
    class:'w-btn primary', type:'button', disabled:!view.available, onclick:action,...attrs,text
  });
  if (view.tour) {
    const rows = [
      ['Itinerary', `CLT ⇄ ${view.destination.code} · ${view.destination.city}`],
      ['Flight', `${view.flight.label} · ${view.minutes} fictional flight minutes each way`],
      ['Venue', view.destination.venue],
      ['Soundcheck', view.soundcheck?.label || 'Schedule after venue check-in'],
      ['Tours completed', view.tour.completedCount],
      ...(view.stadium?.receipt ? [['Stadium show', `${view.stadium.receipt.hype}% crowd hype · ${view.stadium.receipt.hits}/${view.stadium.receipt.cues} cues`]] : []),
    ];
    wrap.append(h('dl',{ class:'w-tour-receipt', 'aria-label':'Tour itinerary' },
      ...rows.flatMap(([label,value])=>[h('dt',{text:label}),h('dd',{text:value})])));
  }
  if (!view.tour || view.tour.stage==='complete') {
    // Keep a draft choice while the phone repaints for the World clock, not in the save.
    const draft = state.tourDraft || (state.tourDraft={});
    const destination = h('select',{id:'w-tour-destination',onchange:e=>{draft.hub=e.currentTarget.value;}},...TOUR_HUBS.map(row=>
      h('option',{ value:row.id, selected:draft.hub===row.id, text:`${row.city} (${row.code})` })));
    const service = h('select',{id:'w-tour-flight',onchange:e=>{draft.flight=e.currentTarget.value;}},...TOUR_FLIGHTS.map(row=>
      h('option',{ value:row.id, selected:draft.flight===row.id, text:row.label })));
    wrap.append(h('div',{ class:'w-tour-fields' },
      h('label',{for:'w-tour-destination',text:'Tour destination'}),destination,
      h('label',{for:'w-tour-flight',text:'Flight type'}),service,
      button('Reserve round trip',()=>submit('book',{hub:destination.value,flight:service.value}))));
  } else if (view.ride) {
    wrap.append(button(view.ride,()=>submit('ride-clt')));
  } else if (view.resume) {
    wrap.append(button('Resume your tour',()=>submit('resume')));
  } else if (view.scheduling) {
    wrap.append(h('p',{text:'Choose a local call time at the venue.'}),
      ...TOUR_SOUNDCHECKS.map(slot=>button(`Schedule soundcheck · ${slot.label}`,()=>submit('schedule',{slot:slot.id}))));
  } else if (view.step) {
    wrap.append(h('p',{class:'w-phone-sub',text:`Close the phone and follow the amber floor marker to ${view.step.text}.`}));
  }
  if (view.stadium?.eligible) {
    wrap.append(h('div',{class:'w-tour-fields','aria-label':'Stadium stage director'},
      h('strong',{text:'Stadium Stage Director'}),
      h('p',{class:'w-phone-sub',text:view.stadium.receipt ? 'Your show is recorded. You can review the receipt at the stage.' :
        'After soundcheck, run an optional solo show. Save your lighting and simulated effects, then hit the crowd cues.'}),
      view.stadium.available
        ? button('Open Stage Director',()=>act('stadiumDirector'),{'data-testid':'stadium-open'})
        : h('p',{class:'w-phone-sub',text:'Walk to the stage to open Stage Director.'})));
  }
  if (!view.available) wrap.append(emptyNote('Travel actions are available on foot between active missions.'));
  return wrap;
}

function emptyNote(text) {
  return h('p', { class: 'w-phone-empty', text });
}

// ------------------------------------------------------------ home screen ---

const APP_BY_ID = new Map(PHONE_HOME_APPS.map((app) => [app.id, app]));

function greetingFor(hour) {
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function badgeFor(id, data) {
  const unread = data.unread || {};
  if (id === 'messages') return unread.messages || 0;
  if (id === 'alerts') return unread.alerts || 0;
  if (id === 'jobs') {
    const board = data.opportunities;
    return (board?.active?.length || 0) + (board?.open?.length || 0);
  }
  if (id === 'missions') return data.missions?.active ? 1 : data.missions?.nextStory ? 1 : 0;
  return 0;
}

/** One launcher tile. The tile is the whole target; the label is not a link. */
function appTile(id, data, act, { dock = false } = {}) {
  const app = APP_BY_ID.get(id);
  if (!app) return null;
  const badge = badgeFor(id, data);
  return h(
    'button',
    {
      class: `w-home-app tone-${app.tone}${dock ? ' is-dock' : ''}`,
      type: 'button',
      'aria-label': badge ? `${app.label}, ${badge} waiting` : app.label,
      dataset: { app: id },
      onclick: () => act('openApp', { id }),
    },
    h('span', { class: 'w-home-app-icon', 'aria-hidden': 'true', text: app.icon }),
    h('span', { class: 'w-home-app-label', text: app.label }),
    badge ? h('span', { class: 'w-home-app-badge', text: badge > 9 ? '9+' : String(badge) }) : null,
  );
}

function homeNow({ data, act, nav }) {
  const active = data.missions?.active;
  const next = data.missions?.nextStory;
  const heading = data.map?.nav;
  const body = h('div', { class: 'w-home-now' });
  if (heading) {
    body.append(
      h('span', { class: 'w-home-now-kicker', text: 'NAVIGATING' }),
      h('strong', { class: 'w-home-now-title', text: heading.label }),
      h(
        'div',
        { class: 'w-home-now-actions' },
        h('button', { class: 'w-home-now-btn', type: 'button', text: 'Open map', onclick: () => act('openApp', { id: 'map' }) }),
        h('button', { class: 'w-home-now-btn ghost', type: 'button', text: 'Clear', onclick: () => nav?.('clear') }),
      ),
    );
    return body;
  }
  if (active) {
    const step = (active.steps || [])[active.stepIndex];
    body.append(
      h('span', { class: 'w-home-now-kicker', text: 'IN PROGRESS' }),
      h('strong', { class: 'w-home-now-title', text: active.title }),
      h('span', { class: 'w-home-now-sub', text: step?.label || active.detail || 'Mission running' }),
      h(
        'div',
        { class: 'w-home-now-actions' },
        h('button', { class: 'w-home-now-btn', type: 'button', text: 'Objectives', onclick: () => act('openApp', { id: 'missions' }) }),
      ),
    );
    return body;
  }
  if (next) {
    body.append(
      h('span', { class: 'w-home-now-kicker', text: 'NEXT CHAPTER' }),
      h('strong', { class: 'w-home-now-title', text: next.title }),
      h(
        'div',
        { class: 'w-home-now-actions' },
        h('button', { class: 'w-home-now-btn', type: 'button', text: 'Continue story', onclick: () => act('continueStory') }),
      ),
    );
    return body;
  }
  body.append(
    h('span', { class: 'w-home-now-kicker', text: 'FREE ROAM' }),
    h('strong', { class: 'w-home-now-title', text: 'Meridian is open' }),
    h('span', { class: 'w-home-now-sub', text: 'Jobs, rooms and errands are all on the board.' }),
    h(
      'div',
      { class: 'w-home-now-actions' },
      h('button', { class: 'w-home-now-btn', type: 'button', text: 'Find work', onclick: () => act('openApp', { id: 'jobs' }) }),
    ),
  );
  return body;
}

function renderPhoneHub(act, note) {
  return h('section', { class: 'w-hub', 'aria-label': 'Quick apps' },
    h('div', { class: 'w-hub-heading' },
      h('strong', { text: 'Quick apps' }),
      h('span', { text: 'TGG WORLD' })),
    h('div', { class: 'w-hub-grid' }, PHONE_HUB_APPS.map(app =>
      h('button', { class: `w-hub-app tone-${app.tone}`, type:'button',
        dataset: { hubApp: app.id }, onclick: () => act(app.action, app.payload) },
        h('span', { class:'w-hub-icon', 'aria-hidden':'true' }, phoneHubIcon(app.icon)),
        h('span', { class:'w-hub-label', text: app.label })))),
    note ? h('p', { class:'w-phone-sub', role:'status', text: note }) : null);
}

/**
 * The phone's home screen.
 *
 * A launcher, not a dashboard: the player's day and money in one compact hero,
 * the live objective, then the apps. Every action leaves through the same
 * `openApp` / `continueStory` payload the rest of the phone already speaks.
 */
function renderHome({ data, act, nav, state }) {
  const profile = data.profile || {};
  const hour = Number(data.hour) || 0;
  const day = Number(data.day) || 1;
  const unread = data.unread || {};
  const wrap = h('div', { class: 'w-home' });

  wrap.appendChild(
    h(
      'div',
      { class: 'w-home-statusline' },
      h('span', { class: 'w-home-os', text: 'TGG SMARTPHONE OS 27' }),
      h('span', { class: 'w-home-daytime', text: `NIGHT ${day} · ${clockLabel(hour)}` }),
    ),
  );

  wrap.append(renderPhoneHub(act, state?.hubNote));

  wrap.appendChild(
    h(
      'div',
      { class: 'w-home-hero' },
      h(
        'div',
        { class: 'w-home-hello-row' },
        h('span', { class: 'w-home-hello', text: `${greetingFor(hour)}, ${String(profile.name || 'Newcomer').split(' ')[0]}` }),
        h('span', { class: 'w-home-rank', text: `${profile.career || 'Freelance'} · LV ${profile.level || 1}` }),
      ),
      h('strong', { class: 'w-home-cash', text: money(profile.cash) }),
      h(
        'div',
        { class: 'w-home-meters' },
        h('span', {}, h('em', { text: 'REP' }), h('b', { text: String(profile.reputation || 0) })),
        h('span', {}, h('em', { text: 'RANK' }), h('b', { text: profile.rank || 'Unknown' })),
        h('span', {}, h('em', { text: 'WAITING' }), h('b', { text: String(unread.total || 0) })),
      ),
      h(
        'div',
        { class: 'w-home-progress' },
        h('span', { style: `width:${Math.max(0, Math.min(100, Math.round(profile.next || 0)))}%` }),
      ),
    ),
  );

  wrap.appendChild(homeNow({ data, act, nav }));
  if (data.ride?.airportHustleReady || data.ride?.driver?.active?.request?.airportHustle) {
    wrap.append(h('div', { class:'w-home-now' },
      h('span', { class:'w-home-now-kicker', text:'MERIDIAN INTERNATIONAL' }),
      h('strong', { class:'w-home-now-title', text:'VIP Airport Hustle' }),
      h('button', { type:'button', class:'w-home-now-btn', text:'Open airport dispatch',
        onclick:()=>act('openApp',{id:'ride'}) })));
  }
  const firstGig = data.jobs?.firstGig;
  if (firstGig && firstGig.state !== 'complete' && !data.missions?.active) {
    wrap.append(h('div', { class: 'w-home-now' },
      h('span', { class: 'w-home-now-kicker', text: 'FIRST CAREER GIG' }),
      h('strong', { class: 'w-home-now-title', text: firstGig.title }),
      h('span', { class: 'w-home-now-sub', text: firstGig.venueName }),
      h('button', { class: 'w-home-now-btn', type: 'button', text: 'Gig details', onclick: () => act('openApp', { id: 'jobs' }) }),
    ));
  }

  const groups = ['People', 'World', 'Work', 'Life'];
  groups.forEach((group) => {
    const apps = PHONE_HOME_APPS.filter((app) => app.group === group);
    if (!apps.length) return;
    const grid = h(
      'div',
      { class: 'w-home-grid', role: 'group', 'aria-label': `${group} apps` },
      apps.map((app) => appTile(app.id, data, act)),
    );
    wrap.append(h('span', { class: 'w-home-group', text: group }), grid);
  });

  wrap.appendChild(
    h(
      'div',
      { class: 'w-home-dock', role: 'group', 'aria-label': 'Dock' },
      PHONE_DOCK_APPS.map((id) => appTile(id, data, act, { dock: true })),
    ),
  );
  wrap.appendChild(h('span', { class: 'w-home-homebar', 'aria-hidden': 'true' }));
  return wrap;
}

/** A compact back-to-home bar, shared by every app screen. */
function appHeader(section, act) {
  const tab = PHONE_TABS.find((entry) => entry.id === section);
  return h(
    'div',
    { class: 'w-phone-appbar' },
    h(
      'button',
      { class: 'w-phone-appback', type: 'button', 'aria-label': 'Back to phone home', onclick: () => act('openApp', { id: 'home' }) },
      h('span', { class: 'w-phone-appback-glyph', 'aria-hidden': 'true', text: '‹' }),
      h('span', { text: 'Home' }),
    ),
    h('span', { class: 'w-phone-appbar-title', text: tab?.label || 'TGG OS' }),
    h('span', { class: 'w-phone-appbar-icon', 'aria-hidden': 'true', text: ICONS[section] || '·' }),
  );
}

// ------------------------------------------------------------- messages ---

function renderInbox({ data, act, state }) {
  const wrap = h('div', {});
  wrap.append(sectionHead('Messages', `${data.phone.threads.length} threads · ${data.unread.messages} unread`));
  const threads = [...data.phone.threads].sort((a, b) => (b.messages.at(-1)?.at || 0) - (a.messages.at(-1)?.at || 0));
  if (!threads.length) wrap.appendChild(emptyNote('No conversations yet. Open Contacts to start one.'));
  const list = h('div', { class: 'w-phone-threads' });
  threads.forEach((thread) => {
    const contact = data.contacts.find((entry) => entry.id === thread.contactId);
    const last = thread.messages.at(-1);
    list.appendChild(
      h(
        'button',
        {
          class: `w-thread ${thread.unread ? 'unread' : ''}`,
          type: 'button',
          onclick: () => act('openThread', { contactId: thread.contactId }),
        },
        h('span', { class: 'w-avatar', text: initials(contact?.name) }),
        h(
          'span',
          { class: 'w-thread-main' },
          h('span', { class: 'w-thread-top' }, h('strong', { text: contact?.name || 'Contact' }), h('em', { text: shortTime(last?.at) })),
          h('span', { class: 'w-thread-last', text: last ? `${last.from === 'me' ? 'You: ' : ''}${last.text}` : 'No messages' }),
        ),
        thread.unread ? h('span', { class: 'w-dot', 'aria-label': `${thread.unread} unread` }) : null,
      ),
    );
  });
  wrap.appendChild(list);
  if (state?.hint) wrap.appendChild(h('p', { class: 'w-phone-empty', text: state.hint }));
  return wrap;
}

function renderThread({ data, threadId, act, state }) {
  const contact = data.contacts.find((entry) => entry.id === threadId);
  const thread = data.phone.threads.find((entry) => entry.contactId === threadId);
  const wrap = h('div', { class: 'w-phone-thread-view' });
  wrap.append(
    h(
      'div',
      { class: 'w-thread-head' },
      h('button', { class: 'w-icon-btn', type: 'button', text: '‹', 'aria-label': 'Back to messages', onclick: () => act('closeThread') }),
      h('div', {}, h('strong', { text: contact?.name || 'Contact' }), h('span', { class: 'w-phone-sub', text: contact?.number || '' })),
      h('button', { class: 'w-icon-btn', type: 'button', text: '☎', 'aria-label': `Call ${contact?.name || 'contact'}`, onclick: () => act('call', { contactId: threadId }) }),
    ),
  );
  const log = h('div', { class: 'w-msg-log' });
  (thread?.messages || []).forEach((message) => {
    log.appendChild(
      h(
        'div',
        { class: `w-msg ${message.from === 'me' ? 'me' : 'them'}` },
        h('span', { class: 'w-msg-text', text: message.text }),
        h('span', { class: 'w-msg-time', text: shortTime(message.at) }),
      ),
    );
  });
  if (!thread?.messages?.length) log.appendChild(emptyNote('Say something. They are waiting.'));
  wrap.appendChild(log);
  const replies = data.quickReplies?.[threadId] || [];
  if (replies.length) {
    wrap.appendChild(
      h(
        'div',
        { class: 'w-quick-replies' },
        replies.map((text) =>
          h('button', {
            class: 'w-chip',
            type: 'button',
            text,
            onclick: () => act('send', { contactId: threadId, text }),
          }),
        ),
      ),
    );
  }
  const input = h('input', {
    class: 'w-input',
    type: 'text',
    maxlength: '180',
    placeholder: `Text ${contact?.name?.split(' ')[0] || 'them'}…`,
    value: state?.draft || '',
    oninput: (event) => act('draft', { text: event.target.value }),
    onkeydown: (event) => {
      if (event.key === 'Enter') {
        const text = event.target.value.trim();
        if (text) act('send', { contactId: threadId, text });
      }
      event.stopPropagation();
    },
  });
  wrap.appendChild(
    h(
      'form',
      {
        class: 'w-msg-compose',
        onsubmit: (event) => {
          event.preventDefault();
          const text = input.value.trim();
          if (text) act('send', { contactId: threadId, text });
        },
      },
      input,
      h('button', { class: 'w-btn primary', type: 'submit', text: 'Send' }),
    ),
  );
  return wrap;
}

function initials(name = '') {
  return name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase() || '??';
}

// ------------------------------------------------------------- contacts ---

function renderContacts({ data, act }) {
  const wrap = h('div', {});
  wrap.append(sectionHead('Contacts', `${data.contacts.length} people in Meridian`));
  const list = h('div', { class: 'w-contact-list' });
  data.contacts.forEach((contact) => {
    const unread = data.phone.threads.find((thread) => thread.contactId === contact.id)?.unread || 0;
    const relationship = contact.relationship;
    list.appendChild(
      h(
        'button',
        { class: 'w-contact', type: 'button', onclick: () => act('openContact', { contactId: contact.id }) },
        h('span', { class: 'w-avatar', text: initials(contact.name) }),
        h(
          'span',
          { class: 'w-contact-main' },
          h('strong', { text: contact.name }),
          h('span', { text: contact.role }),
          relationship
            ? h('span', {
                class: `w-contact-standing level-${relationship.levelIndex}`,
                text: `${relationship.standing} · ${relationship.shows} played${relationship.misses ? ` · ${relationship.misses} missed` : ''}`,
              })
            : null,
        ),
        unread ? h('span', { class: 'w-dot' }) : h('span', { class: 'w-contact-number', text: contact.number }),
      ),
    );
  });
  wrap.appendChild(list);
  return wrap;
}

const RELATIONSHIP_KIND_LABELS = {
  played: 'Played',
  missed: 'Missed',
  passed: 'Passed',
  due: 'Due tonight',
  talked: 'Talked',
};

function relPill(text) {
  return h('span', { class: 'w-rel-pill', text });
}

/** The host standing card: level, score, next unlock, greeting and history. */
function relationshipBlock(relationship) {
  if (!relationship) return null;
  const counts = relationship.counts || {};
  const next = relationship.next;
  return h(
    'div',
    { class: `w-rel-card level-${relationship.levelIndex || 0}` },
    h(
      'div',
      { class: 'w-rel-head' },
      h('span', {}, h('strong', { text: relationship.standing }), h('em', { text: `${relationship.score} trust` })),
      h('span', { class: 'w-phone-sub', text: `${relationship.shows} played · ${relationship.misses} missed` }),
    ),
    h('div', { class: 'w-career-bar w-rel-bar' }, h('span', { style: `width:${relationship.percent}%` })),
    h('span', {
      class: 'w-phone-sub',
      text: next
        ? `${next.remaining} more night${next.remaining === 1 ? '' : 's'} to ${next.label} · ${next.unlock}`
        : 'Top standing · encore offers are open',
    }),
    h(
      'div',
      { class: 'w-rel-counts' },
      relPill(`${counts.played || 0} jobs done`),
      relPill(`${counts.missed || 0} missed`),
      counts.due ? relPill(`${counts.due} due tonight`) : null,
      counts.conversations ? relPill(`${counts.conversations} texts`) : null,
    ),
    relationship.greeting
      ? h('p', { class: 'w-rel-greeting', text: `“${relationship.greeting.line}”` })
      : null,
    relationship.events?.length
      ? h(
          'div',
          { class: 'w-rel-history' },
          h('span', { class: 'w-phone-sub w-career-side-head', text: 'History' }),
          h(
            'ul',
            { class: 'w-phone-list' },
            relationship.events.map((event) =>
              h(
                'li',
                { class: `rel-${event.kind}` },
                h('span', { text: `${RELATIONSHIP_KIND_LABELS[event.kind] || 'Note'} · ${event.title}` }),
                h('strong', { text: event.night ? `night ${event.night}` : event.source || '' }),
              ),
            ),
          ),
        )
      : h('p', { class: 'w-phone-sub', text: 'No history yet. Work a room and this host will remember it.' }),
  );
}

function crewHangoutCard({data,contactId,act}) {
  const view=data.crewHangout;
  if(!view || !Object.hasOwn(CREW_HANGOUT_CONTACTS,contactId))return null;
  const plan=view.current;
  const card=h('section',{class:'w-contact-card','aria-label':'Crew hangouts'},
    h('div',{},h('h4',{text:'Crew hangouts'}),
      h('p',{class:'w-phone-sub',text:plan ? (view.options[plan.kind]?.title||'Meetup')+' · '+(plan.stage==='riding'?'Riding together':'Booked')
        : !view.free ? 'Available in free roam.' : view.connected===contactId ? 'Pick a meetup.' : 'Call this contact to plan a meetup.'})));
  if(plan?.contactId===contactId) {
    card.append(h('button',{class:'w-btn',type:'button',text:'Route to meetup',onclick:()=>act('routeCrewHangout')}),
      h('button',{class:'w-btn',type:'button',text:'Cancel meetup',onclick:()=>act('cancelCrewHangout')}));
  } else if(!plan&&view.free&&view.connected===contactId) {
    const row=h('div',{class:'w-phone-actions'});
    Object.entries(view.options).forEach(([kind,option])=>row.append(h('button',{class:'w-btn',type:'button',
      text:option.label,onclick:()=>act('planCrewHangout',{kind,contactId})})));
    card.append(row);
  }
  return card;
}

function renderContactDetail({ data, contactId, act, nav }) {
  const contact = data.contacts.find((entry) => entry.id === contactId);
  if (!contact) return emptyNote('Contact not found.');
  const wrap = h('div', { class: 'w-contact-detail' });
  wrap.append(
    h(
      'div',
      { class: 'w-thread-head' },
      h('button', { class: 'w-icon-btn', type: 'button', text: '‹', 'aria-label': 'Back to contacts', onclick: () => act('closeContact') }),
      h('div', {}, h('strong', { text: contact.name }), h('span', { class: 'w-phone-sub', text: contact.role })),
    ),
    h('div', { class: 'w-contact-card' }, h('span', { class: 'w-avatar big', text: initials(contact.name) }), h('span', { class: 'w-contact-number', text: contact.number })),
    relationshipBlock(contact.relationship),
    h('p', { class: 'w-contact-bio', text: contact.bio || contact.hint || 'No notes yet.' }),
    h(
      'div',
      { class: 'w-phone-actions' },
      contact.id!=='dante-story' ? h('button', { class: 'w-btn primary', type: 'button', text: 'Message', onclick: () => act('openThread', { contactId: contact.id }) }) : null,
      h('button', { class: 'w-btn', type: 'button', text: 'Call', onclick: () => act('call', { contactId: contact.id }) }),
      contact.venueId
        ? h('button', { class: 'w-btn', type: 'button', text: 'Navigate', onclick: () => nav(`venue:${contact.venueId}`) })
        : null,
    ),
  );
  const crew=crewHangoutCard({data,contactId,act});
  if(crew)wrap.append(crew);
  const chemistry=renderCrewChemistry(data.crewHangout?.chemistry?.[contactId],contactId,act);
  if(chemistry)wrap.append(chemistry);
  const thread = data.phone.threads.find((entry) => entry.contactId === contact.id);
  if (thread?.messages?.length) {
    wrap.append(
      h('h4', { text: 'Last exchange' }),
      h(
        'ul',
        { class: 'w-phone-list' },
        thread.messages.slice(-3).map((message) =>
          h('li', {}, h('span', { text: `${message.from === 'me' ? 'You' : contact.name.split(' ')[0]}: ${message.text}` })),
        ),
      ),
    );
  }
  const calls = data.phone.calls.filter((call) => call.contactId === contact.id);
  if (calls.length) {
    wrap.append(
      h('h4', { text: 'Call log' }),
      h('ul', { class: 'w-phone-list' }, calls.slice(-3).map((call) => h('li', {}, h('span', { text: call.line }), h('strong', { text: shortTime(call.at) })))),
    );
  }
  return wrap;
}

// ------------------------------------------------------------------ map ---

function renderMap({ data, nav, state }) {
  const wrap = h('div', {});
  wrap.append(sectionHead('Map', `${data.map.label || 'World'} · day ${data.day} · ${clockLabel(data.hour)}`));
  const bounds = data.map.bounds;
  const width = 260;
  const height = 190;
  const scaleX = (x) => ((x - bounds.minX) / Math.max(1, bounds.maxX - bounds.minX)) * (width - 16) + 8;
  const scaleY = (z) => ((z - bounds.minZ) / Math.max(1, bounds.maxZ - bounds.minZ)) * (height - 16) + 8;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('class', 'w-phone-map');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${data.map.label || 'World'} map with local waypoints and your position`);
  for (const [rects, fill] of [[data.map.buildings || [], '#303844'], [data.map.roads || [], '#525a65']]) {
    for (const r of rects) {
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', scaleX(r.x-r.w/2));
      rect.setAttribute('y', scaleY(r.z-r.d/2));
      rect.setAttribute('width', Math.max(1, scaleX(r.x+r.w/2)-scaleX(r.x-r.w/2)));
      rect.setAttribute('height', Math.max(1, scaleY(r.z+r.d/2)-scaleY(r.z-r.d/2)));
      rect.setAttribute('fill', fill);
      svg.appendChild(rect);
    }
  }
  // The drive route the guidance is counting down, drawn in this scene's own
  // metres: the same polyline the HUD minimap uses, plus the destination point.
  const route = data.map.journey?.route || [];
  if (route.length > 1) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    line.setAttribute('points', route.map((point) => `${scaleX(point.x)},${scaleY(point.z)}`).join(' '));
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', '#7cf6c9');
    line.setAttribute('stroke-width', '2.5');
    line.setAttribute('stroke-linejoin', 'round');
    line.setAttribute('opacity', '0.9');
    svg.appendChild(line);
  }
  data.map.points.forEach((point) => {
    if (point.kind === 'player') return;
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', scaleX(point.x));
    circle.setAttribute('cy', scaleY(point.z));
    circle.setAttribute('r', point.kind === 'objective' ? 5 : 4);
    circle.setAttribute('fill', point.kind === 'objective' ? '#f0a35e' : point.kind === 'van' ? '#8fb6ff' : point.kind === 'nav' ? '#7cf6c9' : '#ff5f8f');
    circle.setAttribute('opacity', point.open === false ? '0.45' : '1');
    svg.appendChild(circle);
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    title.textContent = point.label;
    circle.appendChild(title);
  });
  const me = data.map.points.find((point) => point.kind === 'player');
  if (me) {
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', scaleX(me.x));
    dot.setAttribute('cy', scaleY(me.z));
    dot.setAttribute('r', 6);
    dot.setAttribute('fill', '#f4f7fb');
    dot.setAttribute('stroke', '#0b0e14');
    dot.setAttribute('stroke-width', '2');
    svg.appendChild(dot);
  }
  wrap.appendChild(svg);
  if (data.map.nav) {
    wrap.appendChild(
      h('div', { class: 'w-phone-nav-active' }, h('span', { text: `Navigating · ${data.map.nav.label}${data.map.musicDirections ? ' · ' + data.map.musicDirections : ''}` }), h('button', { class: 'w-btn', type: 'button', text: 'Clear', onclick: () => nav('clear') })),
    );
  }
  // Destinations are journeys, not markers: picking one swaps the gates the
  // drive passes through and rebuilds the route, so the drive home is a tap.
  const journey = data.map.journey;
  if (journey) {
    const rows = h('div', { class: 'w-phone-nav-list' });
    (journey.options || []).forEach((option) => {
      const detail = option.active
        ? journey.arrived
          ? `Arrived · ${journey.label}`
          : [journey.instruction || 'Route ready', journey.remaining ? `${journey.remaining} remaining` : null]
              .filter(Boolean)
              .join(' · ')
        : option.here
          ? 'You are here'
          : 'Plan the drive from here';
      rows.appendChild(
        h(
          'div',
          { class: `w-nav-row w-destination-row${option.active ? ' is-active' : ''}` },
          h('span', {}, h('strong', { text: option.label }), h('span', { class: 'w-phone-sub', text: detail })),
          option.active
            ? h('em', { class: 'w-destination-state', text: journey.arrived ? 'Arrived' : 'Live route' })
            : option.here
              ? h('em', { class: 'w-destination-state', text: 'Here' })
              : h('button', {
                  class: 'w-btn primary',
                  type: 'button',
                  text: 'Drive',
                  onclick: () => nav(`journey:${option.id}`),
                }),
        ),
      );
    });
    if (journey.destination === 'chester' && !journey.arrived && !data.map.nav) {
      rows.append(h('button', { class: 'w-btn', type: 'button', text: 'Clear route', onclick: () => nav('clear') }));
    }
    wrap.append(h('h4', { text: 'Drive to' }), rows);
  }
  if (data.map.uptown?.length) {
    const clubs=h('section',{class:'w-phone-nav-list','aria-label':'Uptown Charlotte club residencies'},
      h('h4',{text:'Uptown Charlotte · After dark'}));
    for(const room of data.map.uptown) {
      const state={ready:room.resident?'Resident slot open':'Audition available',closed:'Doors closed',
        played:'Tonight’s set recorded','need-releases':'Bring two released singles'}[room.status]||'Live residency';
      clubs.append(h('div',{class:'w-nav-row'},
        h('span',{},h('strong',{text:room.name}),
          h('span',{class:'w-phone-sub',text:`${room.promoter} · ${room.hours} · ${state}${room.vip?' · VIP':''}`})),
        h('button',{class:'w-btn',type:'button',text:'Route', 'aria-label':`Route to ${room.name}`,
          onclick:()=>nav('venue:'+room.id)})));
    }
    wrap.append(clubs);
  }
  const list = h('div', { class: 'w-phone-nav-list' });
  data.map.points
    .filter((point) => ['venue', 'objective', 'van', 'location', 'opportunity'].includes(point.kind))
    .forEach((point) => {
      list.appendChild(
        h(
          'div',
          { class: 'w-nav-row' },
          h('span', {}, h('strong', { text: point.label }), h('span', { class: 'w-phone-sub', text: point.detail || point.kind })),
          h('button', { class: 'w-btn', type: 'button', text: 'Go', onclick: () => nav(point.id) }),
        ),
      );
    });
  wrap.append(h('h4', { text: 'Waypoints' }), list);
  if (state?.message) wrap.appendChild(h('p', { class: 'w-phone-empty', text: state.message }));
  return wrap;
}

// ------------------------------------------------------------- missions ---

function renderCustomMusic(data, act) {
  const entries = data.customMusic;
  if (!entries?.length) return null;
  return h('section', { class: 'w-phone-card', 'aria-label': 'Song rollouts' },
    h('h4', { text: 'Song rollouts' }),
    h('p', { class: 'w-phone-sub', text: 'Finish all five stages to earn $400 and 8 REP. Releases and payouts are in-game only.' }),
    entries.map(track => h('div', { class: 'w-mission-row ' + (track.active ? 'active' : '') },
      h('span', {}, h('strong', { text: track.title }),
        h('span', { class: 'w-phone-sub', text: track.completed ? '5/5 · Live set complete' :
          (track.stage + 1) + '/5 · ' + track.step + ' · ' + track.venue }),
        track.released ? h('span', { class: 'w-phone-sub', text: 'On 98.7 Charlotte Heat & TGG Stream in this career' }) : null),
      track.completed ? null : h('button', { class: 'w-btn', type: 'button',
        text: track.active ? 'Route to next step' : (track.stage ? 'Resume rollout' : 'Track rollout'),
        onclick: () => act('customMusicTrack', { id: track.id }),
      }),
    )),
  );
}

function darkDaysIndex(){
  const index=h('details',{class:'w-phone-card'},
    h('summary',{text:'The Dark Days · Release library'}),
    h('p',{class:'w-phone-sub',text:'Suggested uses for 21 verified release titles. Album/EP metadata is not a playable track list.'}),
    ...releaseIndex.groups.map(group=>h('section',{},h('h4',{text:group.name}),
      h('ul',{class:'w-phone-list'},...group.releases.map(title=>h('li',{text:title}))))));
  index.append(mountDarkDaysLocalAudio(index.ownerDocument));
  return index;
}
function darkDaysCard(board,act){
  if(!board)return null;
  return h('section',{class:'w-phone-card','aria-label':'The Dark Days'},
    h('h4',{text:'The Dark Days · '+board.completed+'/6 complete'}),
    board.scene?h('p',{class:'w-phone-sub',text:board.scene.label}):null,
    board.scene?h('button',{class:'w-btn',type:'button',text:'Route current Dark Days objective',onclick:()=>act('darkDays',{kind:'route'})}):null,
    ...board.rows.map(row=>h('div',{class:'w-mission-row'},
      h('strong',{text:row.title}),
      h('span',{class:'w-phone-sub',text:row.receipt?.branch?.gig??{
        active:'Tracked',available:'Verse → Hook → Consequence',locked:'Finish the prior song first',complete:'Saved',
      }[row.state]}),
      row.state==='available'?h('button',{class:'w-btn',type:'button',text:'Track '+row.title,
        onclick:()=>act('darkDays',{kind:'track',id:row.id})}):null,
      row.receipt?.bonusKind&&!row.receipt.followUp?h('button',{class:'w-btn',type:'button',text:'Start '+row.receipt.branch.gig,
        onclick:()=>act('darkDays',{kind:'gig',id:row.id})}):null)));
}

function nextAlbumsCard(board,act){
  if(!board)return null;
  const rows=board.rows??[];
  return h('section',{class:'w-phone-card','aria-label':'Dark Spirits and Superstar Status'},
    h('h4',{text:board.title+' · '+board.completed+'/'+(board.total??rows.length)}),
    !board.unlocked?h('p',{class:'w-phone-sub',text:'Finish all six Dark Days missions to unlock the next chapter.'}):null,
    board.scene?h('p',{class:'w-phone-sub',text:board.scene.line??board.scene.label}):null,
    board.scene?h('button',{class:'w-btn',type:'button',text:'Route to next album objective',
      onclick:()=>act('nextAlbums',{kind:'route'})}):null,
    ...rows.map(row=>h('div',{class:'w-mission-row'},
      h('strong',{text:row.title}),
      h('span',{class:'w-phone-sub',text:row.receipt?.effect?.label??({
        active:'Tracked',available:'Verse → Hook → Consequence',locked:'Complete the previous song',complete:'Saved',
      }[row.state]??'')}),
      row.state==='available'?h('button',{class:'w-btn',type:'button',text:'Track '+row.title,
        onclick:()=>act('nextAlbums',{kind:'track',id:row.id})}):null)));
}

function chesterCareerRouteCard(view,act){
  if(!view)return null;
  const done=view.completed>=view.total;
  const target=view.current?.site?.label;
  const reason=!view.unlocked?'Collect your opening gear, then find the kit outside the family porch.':
    !view.isChester?'A local Chester job. Return by the normal roads before choosing a stop.':
    target?`Next · ${target}`:done?'Town set complete. Studio 808, Meridian Diner and Motors Yard are out-of-town trips.':'Set-up kit ready.';
  return h('section',{class:'w-phone-card','aria-label':'Chester Local Set'},
    h('h4',{text:`Chester Local Set · ${view.completed}/${view.total}`}),
    h('p',{class:'w-phone-sub',text:reason}),
    ...view.rows.map(row=>h('div',{class:'w-mission-row'},
      h('strong',{text:row.title}),h('span',{class:'w-phone-sub',text:row.state==='complete'?'Saved':row.state==='next'?row.label:'Later stop'}))),
    view.trailComplete?h('p',{class:'w-phone-sub',text:'Chester State Park trail walked · saved'}):null,
    view.unlocked&&(!done||target||!view.isChester&&!view.trailComplete)
      ?h('button',{class:'w-btn',type:'button',text:view.isChester?'Pin Chester stop':'Route back to Chester',
        onclick:()=>act('routeChesterCareer')}):null);
}

function renderMissions({ data, act }) {
  const wrap = h('div', {});
  const active = data.missions.active;
  wrap.append(sectionHead('Missions', `${data.missions.completed} completed`));
  const tracker = renderLegacyCampaignPanel({ view: data.legacyCampaign, active: Boolean(active), act });
  if (tracker) wrap.append(tracker);
  const music = renderCustomMusic(data, act);
  if (music) wrap.append(music);
  if(data.darkDays)wrap.append(darkDaysCard(data.darkDays,act),darkDaysIndex());
  if(data.nextAlbums)wrap.append(nextAlbumsCard(data.nextAlbums,act));
  if(data.chesterCareerRoute)wrap.append(chesterCareerRouteCard(data.chesterCareerRoute,act));
  if (data.missions.nextStory && !active) {
    wrap.append(h('div', { class: 'w-phone-card' },
      h('h4', { text: 'YOUR NEXT CHAPTER' }),
      h('strong', { text: data.missions.nextStory.title }),
      h('button', { class: 'w-btn primary', type: 'button', text: 'Continue Story', onclick: () => act('continueStory') }),
    ));
  }
  if (active) {
    const objectives = h(
      'ul',
      { class: 'w-phone-list' },
      (active.steps || []).map((step, index) =>
        h(
          'li',
          { class: index < active.stepIndex ? 'done' : index === active.stepIndex ? 'active' : '' },
          h('span', { text: step.label }),
          h('strong', { text: index < active.stepIndex ? 'Done' : index === active.stepIndex ? 'Now' : 'Locked' }),
        ),
      ),
    );
    wrap.append(
      h('div', { class: 'w-phone-card' }, h('h4', { text: 'Active · in progress' }), h('strong', { text: active.title }), h('p', { class: 'w-phone-sub', text: active.detail }), objectives),
    );
  } else {
    wrap.appendChild(h('div', { class: 'w-phone-card' }, h('strong', { text: 'Free roam' }), h('p', { class: 'w-phone-sub', text: 'No mission running. Continue your story here or explore the world.' })));
  }
  const list = h('div', { class: 'w-phone-list missions' });
  data.missions.catalogue.forEach((mission) => {
    list.appendChild(
      h(
        'div',
        { class: `w-mission-row ${mission.state}` },
        h('span', {}, h('strong', { text: mission.title }), h('span', { class: 'w-phone-sub', text: mission.detail })),
        h(
          'span',
          { class: 'w-job-actions' },
          h('em', { text: mission.rewards ? money(mission.rewards.cash || 0) : '—' }),
          mission.state === 'production' || mission.state === 'locked' || mission.career
            ? null
            : h('button', {
                class: 'w-btn',
                type: 'button',
                text: mission.state === 'done' ? 'Replay' : 'Play',
                onclick: () => act('startMission', { missionId: mission.id }),
              }),
        ),
      ),
    );
  });
  wrap.append(h('h4', { text: 'Mission history' }), list);
  return wrap;
}

// ----------------------------------------------------------------- jobs ---

function renderJobs({ data, act, nav }) {
  const wrap = h('div', {});
  wrap.append(sectionHead('Jobs', `Day ${data.day} · ${clockLabel(data.hour)}`));
  if(data.darkDays)wrap.append(darkDaysCard(data.darkDays,act));
  if(data.nextAlbums)wrap.append(nextAlbumsCard(data.nextAlbums,act));
  const firstGig = data.jobs?.firstGig;
  if (firstGig) {
    const complete = firstGig.state === 'complete';
    const hours = Number.isFinite(firstGig.opens) && Number.isFinite(firstGig.closes)
      ? ' · ' + clockLabel(firstGig.opens) + '–' + clockLabel(firstGig.closes) : '';
    const status = { open: 'Open now', closed: 'Closed now', retry: 'Try again tomorrow', complete: 'First gig complete' }[firstGig.state];
    wrap.append(h('div', { class: 'w-phone-card', 'aria-label': 'First career gig' },
      h('h4', { text: complete ? 'First gig complete' : 'Your first career gig' }),
      h('strong', { text: firstGig.title }),
      h('p', { class: 'w-phone-sub', text: [firstGig.role, firstGig.venueName, firstGig.host].filter(Boolean).join(' · ') }),
      h('p', { class: 'w-phone-sub', text: complete ? firstGig.receipt : firstGig.brief }),
      h('p', { class: 'w-phone-sub', text: status + (complete ? '' : hours) }),
      complete ? null : h('button', { class: 'w-btn primary', type: 'button', text: 'Route to ' + firstGig.venueName, onclick: () => nav(firstGig.navigation) }),
    ));
  }

  // The district board: work you go and find, next to the rooms that invite
  // you. Accepting here and walking in at the door are the same job.
  const board = data.opportunities;
  if (board) {
    wrap.appendChild(h('h4', { text: 'Opportunity board' }));
    board.active.forEach((job) => {
      wrap.appendChild(
        h(
          'div',
          { class: 'w-job-row available' },
          h(
            'span',
            {},
            h('strong', { text: `LIVE · ${job.title}` }),
            h('span', { class: 'w-phone-sub', text: `${job.venueName} · ${money(job.pay)} on completion · due tonight` }),
          ),
          h(
            'span',
            { class: 'w-job-actions' },
            h('em', { text: 'Accepted' }),
            h('button', { class: 'w-btn', type: 'button', text: 'Go', onclick: () => nav(`venue:${job.venueId}`) }),
          ),
        ),
      );
    });
    board.open.forEach((job) => {
      wrap.appendChild(
        h(
          'div',
          { class: 'w-job-row stacked' },
          h(
            'span',
            {},
            h('strong', { text: job.title }),
            h('span', {
              class: 'w-phone-sub',
              text: `${job.venueName} · ${job.hostName}${job.hostStanding ? ` (${job.hostStanding})` : ''} · ${money(job.pay)} · +${job.reputation} rep · ${job.hoursLabel}`,
            }),
            job.relationshipBonus
              ? h('span', { class: 'w-phone-sub w-career-leverage', text: `Preferred rate · +${Math.round(job.relationshipBonus * 100)}% from standing` })
              : null,
            h('span', { class: 'w-phone-sub', text: job.brief }),
          ),
          h(
            'span',
            { class: 'w-job-actions' },
            h('button', { class: 'w-btn primary', type: 'button', text: 'Accept', onclick: () => act('acceptOpportunity', { id: job.id }) }),
            h('button', { class: 'w-btn', type: 'button', text: 'Pass', onclick: () => act('declineOpportunity', { id: job.id }) }),
            h('button', { class: 'w-btn', type: 'button', text: 'Go', onclick: () => nav(`venue:${job.venueId}`) }),
          ),
        ),
      );
    });
    if (!board.open.length && !board.active.length) {
      wrap.appendChild(h('p', { class: 'w-phone-sub', text: 'Nothing posted tonight. Hosts post again when the night turns.' }));
    }
    if (board.history.length) {
      wrap.appendChild(h('h4', { text: 'Around the district' }));
      wrap.appendChild(
        h(
          'div',
          { class: 'w-phone-list jobs' },
          board.history.map((entry) =>
            h(
              'div',
              { class: `w-job-row ${entry.status === 'completed' ? 'done' : 'closed'}` },
              h(
                'span',
                {},
                h('strong', { text: entry.title }),
                h('span', { class: 'w-phone-sub', text: `${entry.venueName} · night ${entry.night} · ${entry.statusLabel}` }),
              ),
              h('span', { class: 'w-job-actions' }, h('em', { text: entry.status === 'completed' ? money(entry.pay) : entry.statusLabel })),
            ),
          ),
        ),
      );
    }
  }

  wrap.appendChild(h('h4', { text: 'Shifts in Midtown' }));
  const list = h('div', { class: 'w-phone-list jobs' });
  data.jobs.shifts.forEach((job) => {
    const disabled = job.state !== 'available';
    list.appendChild(
      h(
        'div',
        { class: `w-job-row ${job.state}` },
        h('span', {}, h('strong', { text: job.title }), h('span', { class: 'w-phone-sub', text: `${job.detail} · ${money(job.pay)} · +${job.reputation} rep` })),
        h(
          'span',
          { class: 'w-job-actions' },
          h('em', { text: job.state === 'done' ? 'Done today' : job.state === 'closed' ? 'Closed' : 'Open' }),
          job.venueId ? h('button', { class: 'w-btn', type: 'button', text: 'Go', onclick: () => nav(`venue:${job.venueId}`) }) : null,
        ),
      ),
    );
  });
  wrap.append(list);
  wrap.appendChild(h('h4', { text: 'Career work' }));
  const identity = identityHead(data.profile?.identity, { bar: false });
  if (identity) wrap.appendChild(identity);
  const career = data.jobs.career;
  if (career?.track && career.work) {
    const work = career.work;
    const next = work.nextRank;
    wrap.appendChild(
      h(
        'div',
        { class: `w-career-card ${work.available ? 'available' : ''}` },
        h(
          'span',
          { class: 'w-career-head' },
          h('strong', { text: `${career.label} · ${work.rank?.name || 'Unranked'}` }),
          h('em', {
            text: work.available
              ? `Working · ${money(work.pay)}`
              : work.workedToday
                ? 'Done for today'
                : work.reason || 'Closed',
          }),
        ),
        h('div', { class: 'w-career-bar' }, h('span', { style: `width:${work.percent}%` })),
        h('span', {
          class: 'w-phone-sub',
          text: next
            ? `${work.xp} career XP · ${next.name} at ${next.xp} · ${next.perk}`
            : `${work.xp} career XP · top rank, nothing left to prove here`,
        }),
        work.leverage?.length
          ? h('span', {
              class: 'w-phone-sub w-career-leverage',
              text: work.leverage
                .map((entry) => `${entry.label} ${entry.pay > 0 ? '+' : ''}${Math.round(entry.pay * 100)}%`)
                .join(' · '),
            })
          : null,
        work.blocked
          ? h('span', {
              class: 'w-phone-sub w-career-blocked',
              text: `Next rank needs ${work.blocked.requires.label} · ${work.blocked.requires.hint}`,
            })
          : null,
        career.side?.length
          ? h(
              'div',
              { class: 'w-career-side' },
              h('span', { class: 'w-phone-sub w-career-side-head', text: 'Unlocked in another room' }),
              career.side.map((offer) =>
                h(
                  'div',
                  { class: `w-job-row ${offer.available ? 'available' : offer.workedToday ? 'done' : 'closed'}` },
                  h(
                    'span',
                    {},
                    h('strong', { text: `${offer.venue?.name || 'Midtown'} · ${offer.work}` }),
                    h('span', { class: 'w-phone-sub', text: `${money(offer.pay)} · +${offer.xp} career XP` }),
                  ),
                  h(
                    'span',
                    { class: 'w-job-actions' },
                    h('em', { text: offer.available ? 'Open now' : offer.reason || 'Closed' }),
                    offer.venue
                      ? h('button', {
                          class: 'w-btn',
                          type: 'button',
                          text: 'Go',
                          onclick: () => nav(`venue:${offer.venue.id}`),
                        })
                      : null,
                  ),
                ),
              ),
            )
          : null,
        h('span', {
          class: 'w-phone-sub',
          text: `${career.track.work} at ${work.venue?.name || 'Midtown'} · ${career.track.detail}`,
        }),
        work.venue
          ? h('button', {
              class: 'w-btn',
              type: 'button',
              text: 'Go',
              onclick: () => nav(`venue:${work.venue.id}`),
            })
          : null,
      ),
    );
  }
  const crossover = data.jobs.crossover;
  if (crossover?.rows.length) {
    const stateLabel = (status) => status === 'complete' ? 'Complete' : status === 'ready' ? 'Story eligible' : 'Locked';
    const finale = crossover.finale;
    wrap.appendChild(
      h('section', { class: 'w-phone-card', 'aria-label': 'Career Crossover Board' },
        h('div', { class: 'w-vehicle-head' },
          h('strong', { text: 'Career Crossover Board' }),
          h('span', { class: 'w-plate', text: `${crossover.completed}/${crossover.rows.length} complete` })),
        h('p', { class: 'w-phone-sub', text: 'Seven career stories feed into one Meridian Festival finale. This board does not change your active career.' }),
        h('div', { class: 'w-phone-list jobs' },
          crossover.rows.map((row) => h('div', {
            class: `w-job-row ${row.status === 'ready' ? 'available' : row.status === 'complete' ? 'done' : 'closed'}`,
            'data-career-chapter': row.id,
          },
            h('span', {},
              h('strong', { text: `${row.career} · ${row.title}` }),
              h('span', { class: 'w-phone-sub', text: `${row.venue} · ${row.active ? 'Current' : row.started ? 'Banked' : 'Not started'} · ${row.xp}/${row.requiredXp} career XP` }),
              row.reason ? h('span', { class: 'w-phone-sub', text: row.reason }) : null),
            h('em', { text: stateLabel(row.status) })))),
        finale ? h('div', { class: 'w-job-row', 'data-career-finale': '' },
          h('span', {}, h('strong', { text: `Finale · ${finale.title}` }),
            h('span', { class: 'w-phone-sub', text: finale.reason || 'Shared across all careers.' })),
          h('em', { text: stateLabel(finale.status) })) : null,
        h('button', { class: 'w-btn', type: 'button', text: 'Open Missions', onclick: () => act('openApp', { id: 'missions' }) }),
      ),
    );
  }
  const roster = (data.jobs.roster || []).filter((entry) => entry.id);
  if (roster.length) {
    wrap.appendChild(h('h4', { text: 'Change career' }));
    wrap.appendChild(
      h('p', {
        class: 'w-phone-sub',
        text: 'Each track keeps its own rank and career XP. Cash, reputation, global XP, bookings, contacts and standing carry over.',
      }),
    );
    const tracks = h('div', { class: 'w-phone-list jobs' });
    roster.forEach((entry) => {
      tracks.appendChild(
        h(
          'div',
          { class: `w-job-row ${entry.active ? 'available' : 'done'}` },
          h(
            'span',
            {},
            h('strong', { text: entry.active ? `${entry.label} · current` : entry.label }),
            h('span', {
              class: 'w-phone-sub',
              text: `${entry.started ? entry.rank?.name || 'Unranked' : 'Not started'} · ${entry.xp} career XP · ${entry.venue?.name || 'Midtown'}`,
            }),
          ),
          h(
            'span',
            { class: 'w-job-actions' },
            h('em', { text: entry.active ? 'Current' : entry.started ? 'In progress' : 'New' }),
            entry.active
              ? null
              : h('button', {
                  class: 'w-btn',
                  type: 'button',
                  text: 'Switch',
                  onclick: () => act('switchCareer', { careerId: entry.id }),
                }),
          ),
        ),
      );
    });
    wrap.append(tracks);
  }
  const loop = data.jobs.loop;
  if (loop?.careerId) {
    const milestonesRow = h(
      'div',
      { class: 'w-loop-milestones' },
      loop.milestones.map((item) =>
        h(
          'span',
          { class: `w-loop-milestone ${item.claimed ? 'claimed' : item.unlocked ? 'ready' : ''}`, title: item.unlock },
          h('strong', { text: item.title }),
          h('em', { text: item.claimed ? 'Claimed' : `${item.at}/${loop.total} gigs` }),
        ),
      ),
    );
    wrap.appendChild(h('h4', { text: 'Career progression' }));
    wrap.appendChild(
      h(
        'div',
        { class: 'w-career-loop' },
        h(
          'div',
          { class: 'w-loop-head' },
          h('strong', { text: loop.objective }),
          h('em', { text: `${loop.completedCount}/${loop.total} gigs` }),
        ),
        h('p', { class: 'w-phone-sub', text: loop.intro }),
        h('div', { class: 'w-career-bar' }, h('span', { style: `width:${Math.round((loop.completedCount / loop.total) * 100)}%` })),
        h('div', { class: 'w-loop-gigs' }, loop.activities.map((gig) =>
          h(
            'div',
            { class: `w-loop-gig ${gig.status}` },
            h(
              'span',
              {},
              h('strong', { text: gig.title }),
              h('span', { class: 'w-phone-sub', text: `${gig.venue?.name || 'Midtown'} · ${gig.npc?.name || 'venue host'} · ${money(gig.bonusCash)} + ${gig.careerXp} career XP · +${gig.reputation} rep` }),
              gig.completed ? h('span', { class: 'w-phone-sub', text: `Success · ${gig.success}` }) : null,
              !gig.completed && !gig.unlocked ? h('span', { class: 'w-phone-sub', text: gig.reason }) : null,
              gig.completed || gig.unlocked ? h('span', { class: 'w-phone-sub', text: `Fail: ${gig.failure}` }) : null,
            ),
            h(
              'span',
              { class: 'w-job-actions' },
              h('em', { text: gig.status === 'available' ? 'Open now' : gig.status === 'complete' ? 'Complete' : gig.reason }),
              gig.venue && gig.unlocked && !gig.completed
                ? h('button', { class: 'w-btn', type: 'button', text: 'Go', onclick: () => nav(`venue:${gig.venue.id}`) })
                : null,
            ),
          ),
        )),
        loop.lastOutcome
          ? h('span', { class: `w-phone-sub ${loop.lastOutcome.kind === 'failure' ? 'w-career-blocked' : 'w-career-leverage'}`, text: `${loop.lastOutcome.kind === 'failure' ? 'Last attempt failed' : 'Last gig succeeded'} · ${loop.lastOutcome.line}` })
          : null,
        h('span', { class: 'w-phone-sub w-career-side-head', text: 'Milestones and unlocks' }),
        milestonesRow,
        h('span', {
          class: `w-phone-sub ${loop.festivalReady ? 'w-career-leverage' : 'w-career-blocked'}`,
          text: loop.festivalReady
            ? `Festival room earned · ${loop.festivalUnlockXp} career XP`
            : `Festival room locked · ${loop.festivalMissingXp} more career XP`,
        }),
        loop.unlocks.length ? h('span', { class: 'w-phone-sub', text: `Unlocked: ${loop.unlocks.at(-1)}` }) : null,
      ),
    );
  }
  wrap.appendChild(h('p', { class: 'w-phone-empty', text: 'Shifts and career work pay once per in-game day. Walk to the work station inside the venue and press E.' }));
  return wrap;
}

// ------------------------------------------------------------ bookings ---

const BOOKING_ART = {
  'the-crown': crownArt,
  'neon-room': neonArt,
  'meridian-festival': meridianArt,
  'the-vault': vaultArt,
};

const BOOKING_TONES = {
  'the-crown': 'gold',
  'neon-room': 'violet',
  'meridian-festival': 'field',
  'the-vault': 'violet',
};

function bookingTone(venueId) {
  return `tone-${BOOKING_TONES[venueId] || 'gold'}`;
}

function bookingPill(text) {
  return h('span', { class: 'w-booking-pill', text });
}

function contractRow(label, value) {
  return h('div', { class: 'w-contract-row' }, h('span', { text: label }), h('strong', { text: value }));
}

function bookingHero(group, offer) {
  const art = BOOKING_ART[offer.venueId];
  return h(
    'div',
    { class: 'w-booking-art' },
    art ? h('img', { class: 'w-booking-art-img', src: art, alt: `${group.venueName} stage`, loading: 'lazy' }) : null,
    h('div', { class: 'w-booking-art-scrim' }),
    h(
      'div',
      { class: 'w-booking-art-top' },
      h('span', { class: 'w-booking-venue', text: group.venueName }),
      h('span', { class: `w-booking-badge ${offer.status}`, text: offer.statusLabel }),
    ),
    h(
      'div',
      { class: 'w-booking-art-caption' },
      h('span', { class: 'w-booking-role', text: offer.role }),
      h('strong', { class: 'w-booking-title', text: offer.title }),
    ),
  );
}

function bookingOfferCard({ group, offer, board, act, nav }) {
  const followers = Number(offer.following) || 0;
  const room = Number(offer.audience || 0).toLocaleString('en-US');
  const payout = followers
    ? `${offer.payoutLabel} · +${followers.toLocaleString('en-US')} followers`
    : offer.payoutLabel;
  return h(
    'div',
    { class: `w-booking-card ${bookingTone(offer.venueId)} ${offer.status}` },
    bookingHero(group, offer),
    h(
      'div',
      { class: 'w-booking-body' },
      h('span', { class: 'w-booking-quote', text: `${offer.npcName} · “${offer.npcLine}”` }),
      group.relationship && group.relationship.shows + group.relationship.misses > 0
        ? h('span', {
            class: 'w-booking-relation',
            text: `${group.relationship.name} · ${group.relationship.standing} · ${group.relationship.shows} night${group.relationship.shows === 1 ? '' : 's'} played`,
          })
        : null,
      h(
        'div',
        { class: 'w-contract' },
        contractRow('Night', `${offer.day} · ${offer.windowLabel.replace(' · one booking a night', '')}`),
        contractRow('Room', `${room} expected`),
        offer.promoterName
          ? contractRow('Promoter', `${offer.promoterName}${offer.guarantee ? ` · $${offer.guarantee} guarantee` : ''}`)
          : null,
        contractRow('Payout', payout),
        offer.minSongs
          ? contractRow(
              'Set',
              `${offer.minSongs}${offer.maxSongs && offer.maxSongs !== offer.minSongs ? `–${offer.maxSongs}` : ''} released songs${
                offer.scoreToClear ? ` · score ${offer.scoreToClear}+` : ''
              }`,
            )
          : null,
      ),
      offer.conditions ? h('span', { class: 'w-booking-requires', text: offer.conditions }) : null,
      h('span', { class: 'w-booking-requires', text: `Requires ${offer.requirement}` }),
      h(
        'div',
        { class: 'w-phone-actions' },
        offer.status === 'received'
          ? h('button', {
              class: 'w-btn primary',
              type: 'button',
              text: offer.canAccept ? 'Accept booking' : board.playedToday ? 'Played tonight' : 'One room this time',
              disabled: !offer.canAccept,
              onclick: () => act('acceptBooking', { id: offer.id }),
            })
          : null,
        offer.canPass
          ? h('button', {
              class: 'w-btn',
              type: 'button',
              text: 'Pass',
              onclick: () => act('declineBooking', { id: offer.id }),
            })
          : null,
        offer.canGo
          ? h('button', {
              class: 'w-btn primary',
              type: 'button',
              text: 'Go to venue',
              onclick: () => nav(`venue:${offer.venueId}`),
            })
          : null,
      ),
      offer.status === 'failed'
        ? h('span', { class: 'w-booking-note w-career-blocked', text: `Missed · ${offer.failLine}` })
        : null,
      offer.status === 'declined'
        ? h('span', { class: 'w-booking-note', text: 'Passed. The room will offer another night.' })
        : null,
    ),
  );
}

function bookingLockedRow({ group }) {
  return h(
    'div',
    { class: 'w-room-locked' },
    h('strong', { text: group.venueName }),
    h('span', { text: group.reason || 'No offer today.' }),
    group.relationship && group.relationship.shows > 0
      ? h('span', {
          class: 'w-booking-relation',
          text: `${group.relationship.name} · ${group.relationship.standing} · ${group.relationship.shows} night${group.relationship.shows === 1 ? '' : 's'} played`,
        })
      : null,
  );
}

function studioRoomCard(entry) {
  // One card for the room bought at the Studio 808 desk: the same record the
  // desk reads, so the phone never invents a second booking.
  return h(
    'div',
    { class: 'w-report' },
    h('span', { class: 'w-report-kicker', text: `Studio 808 · night ${entry.day}` }),
    h('span', { class: 'w-report-head' }, h('strong', { text: entry.title }), h('span', { text: entry.statusLabel })),
    h('span', { class: 'w-report-stats', text: entry.detail }),
    h(
      'div',
      { class: 'w-booking-pills' },
      bookingPill(entry.payoutLabel),
      entry.qualityLabel ? bookingPill(entry.qualityLabel) : bookingPill('Rate paid on the take'),
    ),
    h('span', { class: 'w-phone-sub', text: entry.line }),
  );
}

function bookingReportCard(report) {
  return h(
    'div',
    { class: 'w-report' },
    h('span', { class: 'w-report-kicker', text: `Show report · night ${report.day}` }),
    h(
      'span',
      { class: 'w-report-head' },
      h('strong', { text: report.venueName }),
      h('span', { text: report.role }),
    ),
    h('span', {
      class: 'w-report-stats',
      text: (report.changes || []).map((change) => `${change.label} ${change.value}`).join(' · '),
    }),
    (report.opened || []).length
      ? h(
          'div',
          { class: 'w-report-opened' },
          h('span', { class: 'w-report-kicker', text: 'Opened' }),
          report.opened.map((room) =>
            h('span', { class: 'w-report-open', text: `${room.venueName} — ${room.line}` }),
          ),
        )
      : null,
  );
}

function bookingCompare(rows,map) {
  if(!rows?.length)return null;
  const section=h('details',{class:'w-booking-card','aria-label':'Compare tonight',open:true},
    h('summary',{class:'w-booking-section',text:'Compare tonight'}),
    h('p',{class:'w-phone-sub',text:'Read only. Use the booking cards below or Studio 808 desk to commit.'}));
  for(const row of rows){
    const distance=localBookingDistance(row.venueId,map);
    section.appendChild(h('article',{class:'w-booking-body','aria-label':row.venueName+' comparison'},
      h('strong',{text:row.venueName+' · '+row.title}),
      h('span',{class:'w-phone-sub',text:row.status+' · '+(row.open?'Open now':'Closed now')}),
      h('div',{class:'w-contract'},
        contractRow('Hours',row.hours),
        row.capacity==null?null:contractRow('Room cap',row.capacity.toLocaleString('en-US')),
        row.audience==null?null:contractRow('Expected crowd',row.audience.toLocaleString('en-US')),
        contractRow('Travel',distance==null?'Distance unavailable on this map':distance.toLocaleString('en-US')+' m straight line'),
        row.setup?contractRow('Setup',row.setup):null,
        row.payout?contractRow('Payout terms',row.payout):null,
        row.guarantee==null?null:contractRow('Listed guarantee',money(row.guarantee)))));
  }
  return section;
}

function renderBookings({ data, act, nav }) {
  // `data.liveCircuit` is the promoter standing attached by the session.
  const board = data.bookings;
  const wrap = h('div', { class: 'w-bookings' });
  if (!board) {
    wrap.append(sectionHead('Bookings', 'Career offers and commitments'));
    wrap.appendChild(emptyNote('The board has not refreshed yet. Open the phone again in a moment.'));
    return wrap;
  }
  const summary = board.summary || {};
  const groups = board.groups || [];
  const offers = groups.filter((group) => group.state === 'offer' && group.offer);
  const locked = groups.filter((group) => group.state !== 'offer' || !group.offer);
  const booked = offers.find((group) => group.offer.status === 'accepted');

  wrap.append(sectionHead('Bookings', `${summary.rank || 'Career'} · night ${board.day}`));
  wrap.appendChild(
    h(
      'div',
      { class: 'w-booking-pills' },
      bookingPill(`${summary.reputation ?? 0} reputation`),
      bookingPill(`${summary.played ?? 0} played`),
      bookingPill(`${summary.missed ?? 0} missed`),
    ),
  );
  if (board.reliability) {
    wrap.appendChild(h('p', { class: 'w-phone-sub w-career-blocked', text: board.reliability }));
  }
  const compare=bookingCompare(board.compare,data.map);
  if(compare)wrap.appendChild(compare);
  const circuit = data.liveCircuit;
  if (circuit?.venues?.length) {
    wrap.appendChild(h('h4', { class: 'w-booking-section', text: 'Live circuit' }));
    const circuitList = h('div', { class: 'w-phone-list bookings' });
    circuit.venues.forEach((room) => {
      circuitList.appendChild(
        h(
          'div',
          { class: 'w-job-row' },
          h(
            'span',
            {},
            h('strong', { text: room.venueName }),
            h('span', {
              class: 'w-phone-sub',
              text: `${room.promoterName || 'Promoter'} · ${room.shows} played · ${room.misses} missed · confidence ${room.trust}/5${
                room.booked ? ` · booked night ${room.booked.day}` : ''
              }`,
            }),
          ),
          h('em', { text: room.booked ? 'Booked' : 'Open' }),
        ),
      );
    });
    wrap.appendChild(circuitList);
  }
  const scenes = circuit?.scenes || [];
  if (scenes.length) {
    wrap.appendChild(h('h4', { class: 'w-booking-section', text: 'Scenes' }));
    const sceneList = h('div', { class: 'w-phone-list bookings' });
    scenes.forEach((scene) => {
      sceneList.appendChild(
        h(
          'div',
          { class: 'w-job-row' },
          h(
            'span',
            {},
            h('strong', { text: `${scene.venueName} · ${scene.tag}` }),
            h('span', {
              class: 'w-phone-sub',
              text: `${scene.reputation}/100 scene · recognition ${scene.recognition}/5 · ${scene.nights} nights · ${scene.best} best`,
            }),
            h('span', { class: 'w-phone-sub', text: scene.expects }),
          ),
          h('em', { text: scene.lastScore == null ? 'New' : `Last ${scene.lastScore}` }),
        ),
      );
    });
    wrap.appendChild(sceneList);
  }

  const support = circuit?.support;
  if (support) {
    wrap.appendChild(h('h4', { class: 'w-booking-section', text: 'Support slots' }));
    if (support.accepted) {
      wrap.appendChild(
        h('p', {
          class: 'w-phone-sub w-career-leverage',
          text: `Opening for ${support.accepted.artistName} at ${support.accepted.venueName} tonight · $${support.accepted.guarantee} guarantee.`,
        }),
      );
    } else if (!support.offers?.length) {
      wrap.appendChild(emptyNote('No headliner is asking yet. Play a room well and the scene opens a slot.'));
    }
    (support.offers || [])
      .filter((offer) => offer.status === 'received')
      .forEach((offer) => {
        wrap.appendChild(
          h(
            'div',
            { class: `w-booking-card ${bookingTone(offer.venueId)}` },
            h(
              'div',
              { class: 'w-booking-body' },
              h('strong', { text: `${offer.slot} · ${offer.artistName}` }),
            h('span', {
              class: 'w-phone-sub',
              text: `${offer.venueName} · ${offer.promoterName} · night ${offer.night} · ${offer.genre}`,
            }),
            h('span', {
              class: 'w-phone-sub',
              text: `$${offer.guarantee} guarantee · needs ${offer.threshold}+ from a room that came for someone else`,
            }),
              h('p', { class: 'w-booking-requires', text: offer.conditions }),
              h('p', { class: 'w-booking-requires', text: offer.requirementsLine }),
              h(
                'div',
                { class: 'w-phone-actions' },
                h('button', {
                  class: 'w-btn primary',
                  type: 'button',
                  text: 'Take the slot',
                  onclick: () => act('acceptSupport', { id: offer.id }),
                }),
                h('button', {
                  class: 'w-btn',
                  type: 'button',
                  text: 'Pass',
                  onclick: () => act('declineSupport', { id: offer.id }),
                }),
              ),
            ),
          ),
        );
      });
    if (support.gates?.length) {
      const gates = h('div', { class: 'w-phone-list bookings' });
      support.gates.forEach((gate) => {
        gates.appendChild(
          h(
            'div',
            { class: 'w-job-row' },
            h(
              'span',
              {},
              h('strong', { text: gate.artistName }),
              h('span', { class: 'w-phone-sub', text: `${gate.venueName} · ${gate.genre}` }),
              h('span', { class: 'w-phone-sub', text: gate.line }),
            ),
            h('em', { text: 'Closed' }),
          ),
        );
      });
      wrap.appendChild(gates);
    }
    (support.history || []).slice(0, 3).forEach((entry) => {
      wrap.appendChild(
        h('p', {
          class: 'w-phone-sub',
          text: `${entry.status === 'completed' ? 'Played' : entry.status === 'failed' ? 'Missed the bar' : 'Missed'} · ${entry.artistName} · night ${entry.night}`,
        }),
      );
    });
  }

  if (board.playedToday) {
    wrap.appendChild(h('p', { class: 'w-phone-sub', text: 'Tonight is played. The next board opens at 06:00.' }));
  } else if (booked) {
    wrap.appendChild(h('p', { class: 'w-phone-sub w-career-leverage', text: `Booked at ${booked.venueName}. Walk in before the night ends.` }));
  }

  if (board.studio) {
    wrap.appendChild(h('h4', { class: 'w-booking-section', text: 'Your room' }));
    wrap.appendChild(studioRoomCard(board.studio));
  }

  if (board.lastReport) wrap.appendChild(bookingReportCard(board.lastReport));

  wrap.appendChild(h('h4', { class: 'w-booking-section', text: 'On the board' }));
  if (!offers.length) wrap.appendChild(emptyNote('No rooms on the board tonight. The next board opens at 06:00.'));
  offers.forEach((group) => wrap.appendChild(bookingOfferCard({ group, offer: group.offer, board, act, nav })));

  if (locked.length) {
    wrap.appendChild(h('h4', { class: 'w-booking-section', text: 'Closed rooms' }));
    locked.forEach((group) => wrap.appendChild(bookingLockedRow({ group })));
  }

  wrap.appendChild(h('h4', { class: 'w-booking-section', text: 'Career record' }));
  if (!board.history?.length) {
    wrap.appendChild(emptyNote('No closed bookings yet. Accept a room, play it, and the board remembers.'));
  } else {
    const list = h('div', { class: 'w-phone-list bookings' });
    board.history.forEach((entry) => {
      const followers = Number(entry.report?.followers) || 0;
      list.appendChild(
        h(
          'div',
          { class: `w-job-row ${entry.status}` },
          h(
            'span',
            {},
            h('strong', { text: entry.title || entry.venueName }),
            h('span', {
              class: 'w-phone-sub',
              text: `${entry.venueName} · night ${entry.day}${followers ? ` · +${followers.toLocaleString('en-US')} followers` : ''}`,
            }),
          ),
          h('em', { text: entry.statusLabel }),
        ),
      );
    });
    wrap.appendChild(list);
  }
  wrap.appendChild(
    h('p', { class: 'w-phone-empty', text: 'One room a night. Accept an offer, walk to the activity ring, and the venue pays through its own table.' }),
  );
  return wrap;
}

// -------------------------------------------------------------- records ---

function renderRecords({ data, act }) {
  const board = data.records;
  const wrap = h('div', { class: 'w-records' });
  const studioBtn = h(
    'div',
    { class: 'w-phone-actions w-records-studio' },
    h('button', { class: 'w-btn primary', type: 'button', text: 'Open the studio console', onclick: () => act?.('studioConsole') }),
  );
  if (!board) {
    wrap.append(sectionHead('Records', 'Masters, releases and settled royalties'), studioBtn);
    wrap.appendChild(emptyNote('The folder has not been read yet. Open the phone again in a moment.'));
    return wrap;
  }
  const totals = board.totals || {};
  wrap.append(sectionHead('Records', 'Masters, releases and settled royalties'), studioBtn);
  wrap.appendChild(
    h(
      'div',
      { class: 'w-booking-pills' },
      bookingPill(`${totals.masters || 0} masters`),
      bookingPill(`${totals.released || 0} released`),
      bookingPill(`${money(totals.gross)} earned`),
      bookingPill(`${money(totals.royalties)} paid`),
    ),
  );
  if (board.followUp?.status === 'offer') {
    wrap.appendChild(
      h('p', {
        class: 'w-phone-sub w-career-leverage',
        text: `Northside follow-up · ${board.followUp.rate}% on the next master · one covered room`,
      }),
    );
  }
  if (!board.tracks.length) {
    wrap.appendChild(emptyNote('No masters yet. Cut a take in Studio 808 and it lands here.'));
    return wrap;
  }
  const list = h('div', { class: 'w-phone-list bookings' });
  board.tracks.forEach((track) => {
    list.appendChild(
      h(
        'div',
        { class: `w-job-row ${track.status}` },
        h(
          'span',
          {},
          h('strong', { text: track.title }),
          h('span', {
            class: 'w-phone-sub',
            text: `${track.gradeLabel} · ${track.percent}% · ${track.beatLabel} · ${track.mixLabel}`,
          }),
          h('span', {
            class: 'w-phone-sub',
            text: `Master: ${track.masterLabel} · recorded night ${track.recordedDay} · ${track.statusLabel}${track.rate ? ` · ${track.rate}%` : ''}`,
          }),
          track.promoLabel ? h('span', { class: 'w-phone-sub', text: track.promoLabel }) : null,
          track.audience
            ? h('span', { class: 'w-phone-sub', text: `Audience · ${track.audience.toLocaleString('en-US')} reached` })
            : null,
          h('span', { class: 'w-phone-sub', text: track.royaltyLabel }),
          ...(track.streamLabel?[h('span',{class:'w-phone-sub',text:track.streamLabel})]:[]),
          ...(track.inspirationLabel?[h('span',{class:'w-phone-sub',text:track.inspirationLabel})]:[]),
        ),
        h('em', { text: track.status === 'released' ? money(track.royalties) : '—' }),
      ),
    );
  });
  wrap.appendChild(list);
  wrap.appendChild(
    h('p', {
      class: 'w-phone-empty',
      text: 'Only released masters earn. The ledger settles each release once a night, at midnight; an unreleased master stays in the folder and pays nothing.',
    }),
  );
  return wrap;
}

// -------------------------------------------------------------- profile ---

/**
 * Who the player is, joined to the work they do: the saved look as a colour
 * swatch, the career track and rank, the room it runs out of, and the progress
 * to the next rank. `identity` comes from `careerIdentity()` in the save layer.
 */
function identityHead(identity, { bar = true } = {}) {
  if (!identity) return null;
  const look = identity.look || {};
  return h(
    'div',
    { class: 'w-identity-head' },
    h(
      'span',
      {
        class: 'w-identity-swatch',
        title: `${look.hairStyle || 'Hair'} · ${look.outfitLabel || 'Outfit'}`,
      },
      h('i', { style: `background:${look.skin || '#c98f68'}` }),
      h('i', { style: `background:${look.hair || '#2a1c16'}` }),
      h('i', { style: `background:${look.outfit || '#bdb6a8'}` }),
    ),
    h(
      'div',
      { class: 'w-identity-copy' },
      h('strong', { text: `${identity.name} · ${identity.track}` }),
      h('span', {
        class: 'w-phone-sub',
        text: `${identity.rank} · ${identity.venue || identity.district}${identity.nextRank ? ` · ${identity.percent}% to ${identity.nextRank}` : ''}`,
      }),
      bar ? h('div', { class: 'w-career-bar' }, h('span', { style: `width:${identity.percent}%` })) : null,
    ),
  );
}

function renderLifetimeMastery(record,act){
  if(!record)return null;
  return h('section',{class:'w-phone-card','aria-label':'Skills and Lifetime Aspirations'},
    h('h4',{text:'Skills & Lifetime Aspirations'}),
    h('p',{class:'w-phone-sub',text:'Earn ranks from finished gameplay. Ranks and awards stay with this career.'}),
    h('ul',{class:'w-phone-list'},...record.skills.map(skill=>h('li',{},
      h('span',{},h('strong',{text:skill.label}),h('span',{class:'w-phone-sub',text:skill.practice+' '+skill.perk+'.'})),
      h('em',{text:'Rank '+skill.level+'/'+skill.max})))),
    ...record.aspirations.map(choice=>h('details',{class:'w-phone-card',open:choice.selected},
      h('summary',{text:choice.label+' · '+choice.earned+'/'+choice.total}),
      h('ol',{class:'w-phone-list'},...choice.steps.map(step=>h('li',{},
        h('span',{text:step.label+' · '+step.requirement}),h('strong',{text:step.earned?'Earned':'Not yet'})))),
      choice.earned===choice.total?h('p',{class:'w-phone-sub',text:'Career badge earned: '+choice.badge}):null,
      !choice.selected?h('button',{class:'w-btn',type:'button',text:'Pursue '+choice.label,
        onclick:()=>act('lifetimeAspiration',{id:choice.id})}):h('p',{class:'w-phone-sub',text:'Current aspiration'}),
    )));
}

function renderProfile({ data, act }) {
  const profile = data.profile;
  const avatar = profile.avatar || {};
  const wrap = h('div', {});
  wrap.append(
    h(
      'div',
      { class: 'w-profile-head' },
      h('span', {
        class: 'w-avatar big',
        style: `background:${avatar.accentColor || '#f0a35e'};color:#0b0e14`,
        text: initials(profile.name),
      }),
      h('div', {}, h('h3', { text: profile.name }), h('p', { class: 'w-phone-sub', text: `${profile.career} · ${profile.district}` })),
    ),
    identityHead(profile.identity),
    renderLifetimeMastery(data.lifetimeMastery,act),
    h(
      'div',
      { class: 'w-phone-stats' },
      phoneStat('Cash', money(profile.cash)),
      phoneStat('Reputation', profile.reputation),
      phoneStat('Level', profile.level),
      phoneStat('XP', profile.xp),
    ),
    h(
      'div',
      { class: 'w-phone-progress' },
      h('span', { style: `width:${Math.round(profile.next || 0)}%` }),
    ),
    h('p', { class: 'w-phone-sub', text: `${profile.rank} · ${Math.round(profile.next || 0)}% to next level` }),
    h('h4', { text: 'Background' }),
    h('p', { class: 'w-contact-bio', text: profile.background || 'Came to Meridian with a van, a loop and a name nobody knew yet.' }),
    h('h4', { text: 'Skills' }),
    h(
      'ul',
      { class: 'w-phone-list' },
      Object.entries(profile.skills || {}).map(([skill, value]) => h('li', {}, h('span', { text: skill }), h('strong', { text: `${value}` }))),
    ),
    h(
      'div',
      { class: 'w-phone-stats spaced' },
      phoneStat('Missions', profile.completed),
      phoneStat('Releases', profile.releases),
    ),
    h(
      'div',
      { class: 'w-phone-actions' },
      h('button', { class: 'w-btn primary', type: 'button', text: 'Change look', onclick: () => act('openAvatarStudio') }),
      // Delivered assets are world content, not career state: the library is a
      // normal phone app, not a debug-only surface.
      h('button', { class: 'w-btn', type: 'button', text: 'World assets', onclick: () => act('openAssetLibrary') }),
      h('button', { class: 'w-btn', type: 'button', text: 'Save career', onclick: () => act('save') }),
    ),
  );
  const music = renderCustomMusic(data, act);
  if (music) wrap.append(music);
  return wrap;
}

function phoneStat(label, value) {
  return h('div', { class: 'w-phone-stat' }, h('span', { text: label }), h('strong', { text: String(value) }));
}

// -------------------------------------------------------------- garage ---

function garageTunePanel(vehicle, cash, act) {
  const installed = isTouringTuned(vehicle);
  return h('details', { class: 'w-phone-card' },
    h('summary', { text: installed ? 'Touring ECU · installed' : 'Preview Touring ECU' }),
    h('p', { class: 'w-phone-sub', text: vehicle.id === 'sports-coupe' ? '20% less fuel per 100 m. In-game top speed only increases on the I-77 North mainline.' : 'Fuel use: stock 1.5% → tuned 1.2% per 100 m (20% less before gauge rounding). Top speed and handling stay unchanged.' }),
    h('p', { class: 'w-phone-sub', text: installed ? (vehicle.id === 'sports-coupe' ? 'In-game high-speed tuning on the I-77 North mainline.' : 'Saved on this vehicle.') : `One-time installation · ${money(TOURING_TUNE.cost)}` }),
    installed ? null : h('button', {
      class: 'w-btn', type: 'button',
      text: `Install Touring ECU · ${money(TOURING_TUNE.cost)}`,
      disabled: cash < TOURING_TUNE.cost,
      onclick: () => act('installGarageTune', { id: vehicle.id, tune: TOURING_TUNE.id }),
    }),
  );
}

function renderGarage({ data, act, nav, state }) {
  const wrap = h('div', {});
  wrap.append(sectionHead('Garage', 'Owned vehicles, storage and valet'));
  const valet=data.garageValet || {};
  const sites=valet.sites || [], stored=valet.stored || {};
  const siteLabel=id=>sites.find(site=>site.id===id)?.label ?? 'Garage';
  const here=valet.nearest ? siteLabel(valet.nearest) : null;
  const receipt=valet.lastReceipt;
  const byId=new Map(data.garage.map(vehicle=>[vehicle.id,vehicle]));
  const status=valet.restriction || (here
    ? valet.current ? `At ${here}. Store your checked-out car before calling another. Park in the gold bay and step out.`
      : `At ${here}. Call any car in your collection to the gold bay.`
    : 'Walk to a marked pickup bay to store or call a car. Browse the collection from anywhere.');
  const storagePanel=h('div',{class:'w-phone-card'},
    h('strong',{text:'My garages'}),
    h('p',{class:'w-phone-sub',text:status}),
    state?.garageNote ? h('p',{class:'w-phone-sub',role:'alert',text:state.garageNote}) : null,
    receipt ? h('p',{class:'w-phone-sub',role:'status','data-valet-receipt':'',text:
      `${byId.get(receipt.vehicleId)?.name || 'Vehicle'} ${receipt.kind==='store'?'stored':'ready'} · ${siteLabel(receipt.siteId)}${receipt.from && receipt.from!==receipt.siteId?' · from '+siteLabel(receipt.from):''}`}) : null,
  );
  const options=[h('option',{value:'all',text:'All owned vehicles'}),
    ...sites.map(site=>h('option',{value:site.id,text:`${site.label} (${Object.values(stored).filter(id=>id===site.id).length})`}))];
  const cards=[];
  const empty=h('p',{class:'w-phone-sub',hidden:true,text:'No vehicles stored at this location.'});
  const filter=h('select',{'aria-label':'Browse garage location',class:'w-btn',onchange:event=>{
    const next=event.target.value;
    let shown=0;
    for(const {id,card} of cards) {
      card.hidden=next!=='all' && stored[id]!==next;
      if(!card.hidden) shown++;
    }
    empty.hidden=shown>0;
  }},...options);
  storagePanel.append(filter);
  const siteList=h('details',{},h('summary',{text:'Pickup locations'}));
  for(const site of sites) siteList.append(h('div',{class:'w-phone-card'},
    h('strong',{text:site.label}),
    h('p',{class:'w-phone-sub',text:site.locked || (site.id===valet.nearest?'Pickup bay nearby':'Marked pickup bay')}),
    h('button',{type:'button',class:'w-btn',text:`Route to ${site.label}`,disabled:!!site.locked,
      onclick:()=>act('garageValet',{kind:'route',siteId:site.id})}),
  ));
  storagePanel.append(siteList);
  wrap.append(storagePanel,empty);
  if(data.proDyno?.races?.length)wrap.append(h('section',{class:'w-phone-card','aria-label':'Chester race starts'},
    h('strong',{text:'Chester race starts'}),
    h('p',{class:'w-phone-sub',text:'Drive to the marked start. Stop and interact to race; no teleport.'}),
    ...data.proDyno.races.map(({id,label})=>h('button',{type:'button',class:'w-btn',text:'Route to '+label,
      onclick:()=>act('chesterRaceRoute',{id})})),
  ));
  wrap.append(h('div', { class: 'w-phone-card' },
    h('strong', { text: 'Exit 78 · Closed-course time trial' }),
    h('p', { class: 'w-phone-sub', text: 'Three checkpoints. Compare stock and tuned loaners. No career stakes.' }),
    h('button', { type: 'button', class: 'w-btn', text: 'Open Exit 78 time trial', onclick: () => act('exit78Trial', {}) }),
  ));
  data.garage.forEach((vehicle) => {
    const isCurrent=valet.current===vehicle.id;
    const card=h(
        'div',
        { class: 'w-phone-card vehicle', 'data-garage-vehicle':vehicle.id },
        h('div', { class: 'w-vehicle-head' }, h('strong', { text: vehicle.name }), h('span', { class: 'w-plate', text: vehicle.plate })),
        h('p',{class:'w-phone-sub',text:stored[vehicle.id] ? 'Stored · '+siteLabel(stored[vehicle.id])
          : isCurrent ? 'Checked out' : 'In your collection · ready to call'}),
        h(
          'div',
          { class: 'w-phone-stats' },
          phoneStat('Condition', `${vehicle.condition}%`),
          phoneStat('Fuel', `${vehicle.fuel}%`),
        ),
        h(
          'div',
          { class: 'w-paint-row', role: 'group', 'aria-label': `${vehicle.name} paint` },
          PAINTS.map((paint) =>
            h('button', {
              class: `w-paint ${vehicle.paint === paint.hex ? 'active' : ''}`,
              type: 'button',
              title: paint.label,
              'aria-label': `Paint ${paint.label}`,
              style: `background:${paint.hex}`,
              onclick: () => act('paintVehicle', { id: vehicle.id, paint: paint.id }),
            }),
          ),
        ),
        garageTunePanel(vehicle, data.profile?.cash || 0, act),
        data.proDyno?.races?.length ? renderProDyno(vehicle,{...data.proDyno,note:state?.proDynoNote?.id===vehicle.id?state.proDynoNote.line:''},
          fitment=>act('proFitment',{id:vehicle.id,fitment})) : null,
        h('details', { class:'w-phone-card' },
          h('summary', { text:'TGG auto service · Alloy rims' }),
          h('p', { class:'w-phone-sub', text:'Cosmetic finishes only. Owned finishes can be re-equipped for free.' }),
          ...GARAGE_RIMS.map(rim => {
            const cost = vehicle.ownedRims?.includes?.(rim.id) ? 0 : rim.cost;
            const active = vehicle.rim === rim.id;
            return h('button',{ class:'w-btn',type:'button',
              text:rim.label+(active?' · Installed':cost?' · '+money(cost):' · Equip'),
              disabled:active || (data.profile?.cash || 0)<cost,
              onclick:()=>act('installGarageRim',{id:vehicle.id,rim:rim.id}),
            });
          }),
        ),
        h(
          'div',
          { class: 'w-phone-actions' },
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: vehicle.repairCost ? `Repair · ${money(vehicle.repairCost)}` : 'Repair · none needed',
            disabled: !vehicle.repairCost || (data.profile?.cash || 0) < vehicle.repairCost,
            onclick: () => act('repairVehicle', { id: vehicle.id }),
          }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: vehicle.refuelCost ? `Refuel · ${money(vehicle.refuelCost)}` : 'Tank full',
            disabled: !vehicle.refuelCost || (data.profile?.cash || 0) < vehicle.refuelCost,
            onclick: () => act('refuelVehicle', { id: vehicle.id }),
          }),
          isCurrent ? h('button',{class:'w-btn primary',type:'button',text:here ? `Store at ${here}` : 'Store at a pickup bay',
            disabled:!valet.parked || !!valet.restriction,
            onclick:()=>act('garageValet',{kind:'store',id:vehicle.id,siteId:valet.nearest})})
            : h('button',{class:'w-btn primary',type:'button',text:here ? `Call to ${here}` : 'Call at a pickup bay',
              disabled:!valet.canSummon,
              onclick:()=>act('garageValet',{kind:'summon',id:vehicle.id,siteId:valet.nearest})}),
          valet.live===vehicle.id ? h('button',{class:'w-btn',type:'button',text:'Find checked-out car',onclick:()=>nav('van')})
            : stored[vehicle.id] ? h('button',{class:'w-btn',type:'button',text:'Route to storage',
              disabled:!!sites.find(site=>site.id===stored[vehicle.id])?.locked,
              onclick:()=>act('garageValet',{kind:'route',siteId:stored[vehicle.id]})}) : null,
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: isCurrent ? 'Store before selling' : vehicle.salePrice ? `Sell · +${money(vehicle.salePrice)}` : 'Sell · last vehicle',
            disabled: isCurrent || !vehicle.salePrice,
            onclick: () => act('sellVehicle', { id: vehicle.id }),
          }),
        ),
    );
    cards.push({id:vehicle.id,card});
    wrap.append(card);
  });
  wrap.appendChild(
    h('p', { class: 'w-phone-empty', text: 'Valet is free. Only one car can be checked out. Stored cars stay in your collection and can be called to another unlocked pickup bay.' }),
  );

  // ---------------------------------------------------------- dealership ---
  const stock = (data.garageStock || []).filter((entry) => !entry.owned);
  if (stock.length) {
    wrap.appendChild(
      sectionHead(
        'Dealership',
        `${data.garage.length} of ${GARAGE_CAP} bays used`,
      ),
    );
    const cash = data.profile?.cash || 0;
    stock.forEach((entry) => {
      wrap.appendChild(
        h(
          'div',
          { class: 'w-phone-card vehicle' },
          h(
            'div',
            { class: 'w-vehicle-head' },
            h('strong', { text: entry.name }),
            h('span', { class: 'w-plate', text: money(entry.price) }),
          ),
          h(
            'div',
            { class: 'w-phone-stats' },
            phoneStat('Class', entry.bodyStyle),
            phoneStat('Seats', String(entry.seats)),
          ),
          h(
            'div',
            { class: 'w-phone-actions' },
            h('button', {
              class: 'w-btn primary',
              type: 'button',
              text: cash >= entry.price ? `Buy · ${money(entry.price)}` : `Need ${money(entry.price - cash)} more`,
              disabled: cash < entry.price || data.garage.length >= GARAGE_CAP,
              onclick: () => act('buyVehicle', { id: entry.id }),
            }),
          ),
        ),
      );
    });
    wrap.appendChild(
      h('p', { class: 'w-phone-empty', text: 'One of each model. Buying adds the car to the garage; walk to it and retrieve it like any other.' }),
    );
  }
  return wrap;
}

// ------------------------------------------------------------ TGG RIDE ---

/**
 * The transportation app.
 *
 * Three jobs in one section: work as a driver, book a car as a passenger, and
 * run the business. Every button is a real save action — nothing here is a
 * mock, so a fare accepted here is paid by driving to the two addresses.
 */
function renderRide({ data, act, nav }) {
  const app = data.ride;
  const wrap = h('div', {});
  if (!app) {
    wrap.appendChild(emptyNote('The transportation app is not loaded.'));
    return wrap;
  }
  const career = app.career;
  const driver = app.driver;
  wrap.append(sectionHead('TGG RIDE', `${career.rankName} · level ${career.level} · ${career.ratingLabel}`));
  wrap.appendChild(h('section',{class:'w-phone-card','aria-label':'Passenger mode'},
    h('strong',{text:'Passenger mode · Book a ride'}),
    h('p',{class:'w-phone-sub',text:app.cabinStatus?'Your ride is active':app.cabinAvailability||
      (app.trips.length?'Walk to the pinned curb. Pay only when you step out.':'No clear curb route here. Move closer to a paved local street.')}),
    ['dispatch','waiting'].includes(app.cabinStatus)?h('button',{class:'w-btn',type:'button',
      text:'Cancel pickup · no charge',onclick:()=>act('rideshareCancel',{})}):null,
    app.trips.map(trip=>h('div',{class:'w-phone-card'},
      h('strong',{text:trip.label}),
      h('p',{class:'w-phone-sub',text:trip.metres+' m · local curb drop-off'}),
      h('div',{class:'w-phone-actions'},
        ...[['sedan','Sedan'],['suv','XL SUV']].map(([kind,label])=>h('button',{class:'w-btn',type:'button',
          text:label+' · '+money(trip[kind]),onclick:()=>act('rideshareSummon',{id:trip.id,label:trip.label,kind})})))))));
  wrap.appendChild(h('strong',{text:'Driver mode · Meridian NPC fares & ratings'}));
  wrap.appendChild(
    h(
      'div',
      { class: 'w-phone-stats' },
      phoneStat('Rides', career.rides),
      phoneStat('Earned', money(career.earnings)),
      phoneStat('Cancelled', career.cancelled),
    ),
  );
  wrap.appendChild(
    h(
      'div',
      { class: 'w-phone-actions' },
      h('button', {
        class: `w-btn ${driver.online ? '' : 'primary'}`,
        type: 'button',
        text: driver.online ? 'Go offline' : 'Go online',
        onclick: () => act('rideOnline', { online: !driver.online }),
      }),
      h('button', { class: 'w-btn', type: 'button', text: 'Refresh requests', onclick: () => act('rideRefresh', {}) }),
    ),
  );

  if (!driver.active) {
    wrap.appendChild(h('div', { class:'w-phone-card' },
      h('strong', { text:'VIP Airport Hustle' }),
      h('p', { class:'w-phone-sub', text:'Meridian International · pick up a VIP and drive them to ground transport. Time and safe driving affect the fare rating.' }),
      h('button', { type:'button', class:'w-btn primary', text:'Start Airport Hustle',
        disabled:!app.airportHustleReady, onclick:()=>act('airportHustleStart',{}) })));
  }

  // ------------------------------------------------------------- live fare
  if (driver.active) {
    const request = driver.active.request;
    const pickingUp = driver.active.phase === 'pickup';
    wrap.appendChild(
      h(
        'div',
        { class: 'w-phone-card' },
        h(
          'div',
          { class: 'w-vehicle-head' },
          h('strong', { text: pickingUp ? 'Collect passenger' : 'Passenger aboard' }),
          h('span', { class: 'w-plate', text: money(request.fare) }),
        ),
        h('p', { class: 'w-phone-sub', text: `${request.passengerLabel} · “${request.line}”` }),
        h(
          'div',
          { class: 'w-phone-stats' },
          phoneStat('Collect at', request.fromName),
          phoneStat('Take to', request.toName),
          phoneStat('Trip', `${request.minutes} min`),
        ),
        h(
          'div',
          { class: 'w-phone-actions' },
          h('button', {
            class: 'w-btn primary',
            type: 'button',
            text: pickingUp ? 'Route to pick-up' : 'Route to destination',
            onclick: () => nav(`${request.airportHustle ? 'airport-hustle' : 'venue'}:${pickingUp ? request.fromId : request.toId}`),
          }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: 'Cancel ride',
            onclick: () => act('rideCancel', {}),
          }),
        ),
      ),
    );
  } else if (driver.online) {
    // Accept resolves against the persisted board created by Go online /
    // Refresh. The live demand preview uses a different seed and is not an offer.
    const requests = app.offers;
    if (!requests.length) wrap.appendChild(emptyNote('No requests at this hour. Refresh in a few minutes.'));
    requests.forEach((request) => {
      wrap.appendChild(
        h(
          'div',
          { class: 'w-phone-card' },
          h(
            'div',
            { class: 'w-vehicle-head' },
            h('strong', { text: request.passengerLabel }),
            h('span', { class: 'w-plate', text: money(request.fare) }),
          ),
          h('p', { class: 'w-phone-sub', text: `“${request.line}”` }),
          h(
            'div',
            { class: 'w-phone-stats' },
            phoneStat('From', request.fromName),
            phoneStat('To', request.toName),
            phoneStat('Trip', `${request.minutes} min · ×${request.surge}`),
          ),
          h(
            'div',
            { class: 'w-phone-actions' },
            h('button', {
              class: 'w-btn primary',
              type: 'button',
              text: 'Accept ride',
              onclick: () => act('rideAccept', { id: request.id }),
            }),
          ),
        ),
      );
    });
  } else {
    wrap.appendChild(emptyNote('You are offline. Go online to receive requests, or book a car below.'));
  }

  // ------------------------------------------------------------ City Rush
  const rush = app.rush;
  wrap.appendChild(
    h(
      'div',
      { class: 'w-phone-card' },
      h(
        'div',
        { class: 'w-vehicle-head' },
        h('strong', { text: 'TGG CITY RUSH' }),
        h('span', { class: 'w-plate', text: rush.bestGrade }),
      ),
      h('p', {
        class: 'w-phone-sub',
        text: `Arcade mode · best ${Math.round(rush.best).toLocaleString('en-US')} pts · streak ${rush.bestStreak}`,
      }),
      rush.active
        ? h(
            'div',
            { class: 'w-phone-stats' },
            phoneStat('Score', Math.round(rush.active.score).toLocaleString('en-US')),
            phoneStat('Fares', `${rush.active.fares}/${rush.active.target}`),
            phoneStat('Clock', `${Math.round(rush.active.remaining)}s`),
          )
        : null,
      h(
        'div',
        { class: 'w-phone-actions' },
        rush.active
          ? h('button', { class: 'w-btn', type: 'button', text: 'End run', onclick: () => act('rushEnd', {}) })
          : h('button', { class: 'w-btn primary', type: 'button', text: 'Start City Rush', onclick: () => act('rushStart', {}) }),
      ),
    ),
  );

  // -------------------------------------------------------------- business
  const empire = app.empire;
  wrap.appendChild(
    h(
      'div',
      { class: 'w-phone-card' },
      h(
        'div',
        { class: 'w-vehicle-head' },
        h('strong', { text: empire.founded ? empire.companyName : 'Transportation business' }),
        h('span', { class: 'w-plate', text: empire.founded ? `rep ${empire.reputation}` : 'unregistered' }),
      ),
      h('p', {
        class: 'w-phone-sub',
        text: empire.founded
          ? `${empire.fleet.length} vehicles · ${empire.drivers.length} drivers · day net ${money(empire.daily.net)}`
          : 'Register for $2,500, buy cars, hire drivers and take contracts.',
      }),
      !empire.founded && empire.canFound
        ? h(
            'div',
            { class: 'w-phone-actions' },
            h('button', {
              class: 'w-btn primary',
              type: 'button',
              text: 'Register company · $2,500',
              onclick: () => act('empireFound', {}),
            }),
          )
        : null,
      app.showroom
        .filter((row) => row.unlocked)
        .slice(0, 3)
        .map((row) =>
          h(
            'div',
            { class: 'w-phone-actions' },
            h('button', {
              class: 'w-btn',
              type: 'button',
              text: `Buy ${row.name} · ${row.price ? money(row.price) : 'free'}`,
              disabled: empire.founded ? false : row.price > 0,
              onclick: () => act('empireBuy', { classId: row.id }),
            }),
          ),
        ),
      h(
        'div',
        { class: 'w-phone-actions' },
        empire.canHire
          ? h('button', { class: 'w-btn', type: 'button', text: 'Hire driver · $900', onclick: () => act('empireHire', {}) })
          : null,
        empire.founded
          ? h('button', { class: 'w-btn', type: 'button', text: 'Assign free driver', onclick: () => act('empireAssign', {}) })
          : null,
        empire.founded
          ? h('button', { class: 'w-btn', type: 'button', text: 'Settle the day', onclick: () => act('empirePayroll', {}) })
          : null,
      ),
      empire.fleet.slice(0, 2).map((vehicle) =>
        h(
          'div',
          { class: 'w-phone-actions' },
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: `Service ${vehicle.name} · ${vehicle.condition}%`,
            onclick: () => act('empireService', { id: vehicle.id }),
          }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: `Fuel · ${vehicle.charge}%`,
            onclick: () => act('empireCharge', { id: vehicle.id }),
          }),
        ),
      ),
      app.contracts
        .filter((contract) => contract.available || contract.active)
        .slice(0, 3)
        .map((contract) =>
          h(
            'div',
            { class: 'w-phone-actions' },
            h('button', {
              class: 'w-btn',
              type: 'button',
              text: contract.active ? `Deliver · ${contract.title}` : `Sign · ${contract.title} · ${money(contract.pay)}`,
              onclick: () => act(contract.active ? 'empireDeliver' : 'empireContract', { id: contract.id }),
            }),
          ),
        ),
    ),
  );

  // --------------------------------------------------------------- history
  const history = driver.history || [];
  if (history.length) {
    const list = h('div', { class: 'w-phone-threads' });
    history.slice(0, 4).forEach((row) => {
      list.appendChild(
        h(
          'div',
          { class: 'w-phone-card' },
          h(
            'div',
            { class: 'w-vehicle-head' },
            h('strong', { text: row.kind === 'passenger' ? `Booked · ${row.toName}` : row.toName || row.reason || 'Fare' }),
            h('span', { class: 'w-plate', text: money(row.total || 0) }),
          ),
          h('p', {
            class: 'w-phone-sub',
            text:
              row.kind === 'passenger'
                ? `${row.fromName} → ${row.toName} · ${row.className}`
                : row.kind === 'cancel'
                  ? `${row.reason} · no fare paid`
                  : `${row.fromName} → ${row.toName} · ${row.stars || 0}★ · ${row.satisfaction || 0}%`,
          }),
        ),
      );
    });
    wrap.appendChild(list);
  }
  return wrap;
}

// ------------------------------------------------------------ settings ---

function renderSettings({ data, act }) {
  const settings = data.settings || {};
  const wrap = h('div', {});
  wrap.append(sectionHead('Settings', 'Audio, graphics, controls and access'));
  const row = (label, control) => h('div', { class: 'w-setting-row' }, h('span', { text: label }), control);
  const toggle = (checked, onchange, label) =>
    h('button', {
      class: `w-switch ${checked ? 'on' : ''}`,
      type: 'button',
      role: 'switch',
      'aria-checked': checked ? 'true' : 'false',
      'aria-label': label,
      onclick: (event) => {
        const next = !event.currentTarget.classList.contains('on');
        event.currentTarget.classList.toggle('on', next);
        event.currentTarget.setAttribute('aria-checked', next ? 'true' : 'false');
        onchange(next);
      },
    }, h('span', {}));
  wrap.append(
    h('h4', { text: 'Audio' }),
    row('Sound', toggle(settings.sound !== false, (value) => act('setting', { key: 'sound', value }))),
    row('Subtitles', toggle(settings.subtitles !== false, (value) => act('setting', { key: 'subtitles', value }))),
    h('h4', { text: 'Graphics' }),
    row('Realistic lighting (desktop preview)', toggle(settings.realisticLighting === true,
      (value) => act('setting', { key:'realisticLighting', value }), 'Realistic lighting (desktop preview)')),
    row('Subtle bloom (desktop)', toggle(settings.nextgenBloom !== false,
      (value) => act('setting', { key:'nextgenBloom', value }), 'Subtle bloom (desktop)')),
    row('Cinematic depth of field (desktop)', toggle(settings.nextgenDepth === true,
      (value) => act('setting', { key:'nextgenDepth', value }), 'Cinematic depth of field (desktop)')),
    row(
      'Display',
      h(
        'select',
        { class: 'w-select', onchange: (event) => act('setting', { key: 'displayProfile', value: event.target.value }) },
        Object.values(DISPLAY_PROFILES).map((profile) =>
          h('option', { value: profile.id, selected: (settings.displayProfile || 'auto') === profile.id }, profile.label),
        ),
      ),
    ),
    row(
      'UI scale',
      h(
        'select',
        { class: 'w-select', onchange: (event) => act('setting', { key: 'uiScale', value: Number(event.target.value) }) },
        h('option', { value: '0', selected: !settings.uiScale }, 'Auto'),
        h('option', { value: '0.9', selected: settings.uiScale === 0.9 }, '90%'),
        h('option', { value: '1', selected: settings.uiScale === 1 }, '100%'),
        h('option', { value: '1.15', selected: settings.uiScale === 1.15 }, '115%'),
        h('option', { value: '1.3', selected: settings.uiScale === 1.3 }, '130%'),
      ),
    ),
    row(
      'Render profile',
      h(
        'select',
        { class: 'w-select', onchange: (event) => act('setting', { key: 'profile', value: event.target.value }) },
        h('option', { value: 'auto', selected: !settings.profile || settings.profile === 'auto' }, 'Auto (this device)'),
        h('option', { value: 'mobile-low', selected: settings.profile === 'mobile-low' }, 'Mobile · Performance'),
        h('option', { value: 'mobile-balanced', selected: settings.profile === 'mobile-balanced' }, 'Mobile · Balanced'),
        h('option', { value: 'pc-high', selected: settings.profile === 'pc-high' }, 'PC · High'),
        h('option', { value: 'pc-ultra', selected: settings.profile === 'pc-ultra' }, 'PC · Ultra'),
      ),
    ),
    row(
      'Time of day',
      h(
        'select',
        { class: 'w-select', onchange: (event) => act('setting', { key: 'timeOfDay', value: event.target.value }) },
        h('option', { value: 'night', selected: (settings.timeOfDay || 'night') === 'night' }, 'Night'),
        h('option', { value: 'dusk', selected: settings.timeOfDay === 'dusk' }, 'Dusk'),
        h('option', { value: 'day', selected: settings.timeOfDay === 'day' }, 'Day'),
      ),
    ),
    row('Weather effects', toggle(settings.weatherFx !== false, (value) => act('setting', { key: 'weatherFx', value }))),
    h('h4', { text: 'Controls' }),
    row('Look sensitivity', h('input', {
      class: 'w-range',
      type: 'range',
      min: '0.5',
      max: '2',
      step: '0.1',
      value: String(settings.lookSensitivity ?? 1),
      oninput: (event) => act('setting', { key: 'lookSensitivity', value: Number(event.target.value) }),
    })),
    row('Touch controls', toggle(settings.touchControls !== false, (value) => act('setting', { key: 'touchControls', value }))),
    h('h4', { text: 'Accessibility' }),
    row('Reduced motion', toggle(!!settings.reducedMotion, (value) => act('setting', { key: 'reducedMotion', value }))),
    row('Large text', toggle(!!settings.largeText, (value) => act('setting', { key: 'largeText', value }))),
    h('h4', { text: 'Rules' }),
    row('Traffic fines', toggle(settings.trafficLaws !== false, (value) => act('setting', { key: 'trafficLaws', value }))),
    h('button', { class: 'w-btn primary', type: 'button', text: 'Save settings', onclick: () => act('saveSettings') }),
  );
  return wrap;
}

// --------------------------------------------------------------- alerts ---

function renderAlerts({ data, act }) {
  const wrap = h('div', {});
  const unread = data.phone.alerts.filter((alert) => !alert.read).length;
  wrap.append(sectionHead('Alerts', unread ? `${unread} unread` : 'All caught up'));
  if (!data.phone.alerts.length) wrap.appendChild(emptyNote('Nothing yet. Mission updates and messages land here.'));
  const list = h('div', { class: 'w-alert-list' });
  [...data.phone.alerts].reverse().forEach((alert) => {
    list.appendChild(
      h(
        'button',
        {
          class: `w-alert ${alert.read ? '' : 'unread'}`,
          type: 'button',
          onclick: () => act('openAlert', { id: alert.id }),
        },
        h('span', { class: `w-alert-kind ${alert.kind}` }),
        h('span', { class: 'w-alert-main' }, h('strong', { text: alert.title }), h('span', { text: alert.body })),
        h('em', { text: shortTime(alert.at) }),
      ),
    );
  });
  wrap.append(list);
  wrap.append(
    h(
      'div',
      { class: 'w-phone-actions' },
      h('button', { class: 'w-btn', type: 'button', text: 'Mark all read', onclick: () => act('readAlerts') }),
      h('button', { class: 'w-btn', type: 'button', text: 'Clear', onclick: () => act('clearAlerts') }),
    ),
  );
  return wrap;
}

export { ICONS, clockLabel, money, initials };
