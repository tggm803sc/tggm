/**
 * Life & World.
 *
 * One overlay for the ordinary-life systems built in this batch: the apartment
 * at 721 East, the Chester–Charlotte corridor, the World Atlas, education, the
 * bedroom producer career, city activities and the shared adventure shelf.
 *
 * It is a view over the same save the world uses. Every button calls a life
 * module and hands the returned save to `onSave`, which persists it through the
 * ordinary save writer. Nothing here owns state.
 */
import {
  BUILDING,
  LEASE_TERMS,
  NEIGHBORS,
  MOVE_IN,
  apartmentSummary,
  leaseQuote,
  listUnits,
  meetNeighbor,
  moveInStep,
  payRent,
  setupStudio,
  signLease,
  tourUnit,
} from '../life/apartments.js';
import {
  CORRIDOR,
  advanceLeg,
  completeTrip,
  createTrip,
  returnToChester,
  travelOptions,
  travelSummary,
  tripStatus,
} from '../life/travel.js';
import {
  atlasSummary,
  setDestination,
  setHometown,
  routeBetween,
  locationById,
} from '../life/world-atlas.js';
import {
  STAGES,
  attendTerm,
  educationSummary,
  enroll,
  graduate,
  joinActivity,
  skipToAdult,
} from '../life/education.js';
import {
  BEAT_STYLES,
  buyGear,
  collaborate,
  makeBeat,
  performLocal,
  producerSummary,
  recordTake,
  releaseTake,
} from '../life/producer.js';
import { citySummary, doActivity } from '../life/city-activities.js';
import { dailySchedule } from '../life/daily-scheduler.js';
import { entertainmentShelf, enterModule } from '../entertainment/index.js';
import { neighbourhoodSummary } from '../life/neighborhood.js';
import { readEntry } from '../entry.js';
import { openUtilityAccount, payUtilityBill, utilityStatus } from '../life/apartment-utilities.js';

const h = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key === 'html') el.innerHTML = value;
    else if (key === 'style') Object.assign(el.style, value);
    else if (key === 'disabled') el.disabled = Boolean(value);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else el.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
};

const money = (value) => `$${Math.max(0, Math.round(Number(value) || 0)).toLocaleString('en-US')}`;

const STYLE_ID = 'tgg-life-style';
const CSS = `
.w-life-root{position:fixed;inset:0;z-index:115;background:#0b0d0c;color:#ece7dc;overflow:auto;-webkit-overflow-scrolling:touch}
.w-life-shell{max-width:1120px;margin:0 auto;padding:16px 16px 48px}
.w-life-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px}
.w-life-kicker{font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#c8a55a}
.w-life-title{font-size:25px;line-height:1.1;margin:3px 0 0;font-weight:600}
.w-life-sub{font-size:12px;color:#97a196;margin:4px 0 0;line-height:1.5}
.w-life-close{border:1px solid #3a423a;background:#141a15;color:#cfd6cb;border-radius:10px;padding:8px 14px;font-size:13px;cursor:pointer;white-space:nowrap}
.w-life-tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid #232b23;padding-bottom:8px;margin-bottom:12px;position:sticky;top:0;background:#0b0d0c;z-index:2;padding-top:4px}
.w-life-tab{border:1px solid #2c352c;background:#111612;color:#b9c2b5;border-radius:99px;padding:7px 13px;font-size:12px;cursor:pointer}
.w-life-tab.on{background:#c8a55a;border-color:#c8a55a;color:#161208;font-weight:700}
.w-life-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px}
.w-life-card{border:1px solid #26302a;background:linear-gradient(165deg,#121814,#0d120f);border-radius:14px;padding:13px}
.w-life-card h3{margin:0 0 4px;font-size:15px;font-weight:600}
.w-life-card p{margin:4px 0;font-size:12px;color:#9aa79a;line-height:1.55}
.w-life-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}
.w-life-btn{border:1px solid #3a443a;background:#182019;color:#ece7dc;border-radius:9px;padding:7px 11px;font-size:12px;cursor:pointer}
.w-life-btn.primary{background:#c8a55a;border-color:#c8a55a;color:#141008;font-weight:600}
.w-life-btn.ghost{background:transparent}
.w-life-btn[disabled]{opacity:.42;cursor:not-allowed}
.w-life-btn.danger{border-color:#7a4040;color:#f0c7c7}
.w-life-pill{display:inline-block;font-size:10px;letter-spacing:.12em;text-transform:uppercase;border-radius:99px;padding:3px 8px;border:1px solid #334033;color:#a9b6a5}
.w-life-pill.playable{border-color:#4f7c5a;color:#9ee0a8}
.w-life-pill.planned{border-color:#5a5040;color:#c9b58a}
.w-life-pill.done{border-color:#c8a55a;color:#f0dcae}
.w-life-list{margin:6px 0 0;padding-left:16px;font-size:12px;color:#9aa79a;line-height:1.7}
.w-life-check{display:flex;align-items:center;gap:8px;font-size:12px;color:#b9c4b6;padding:4px 0;border-bottom:1px solid #1c241d}
.w-life-check.done{color:#8fbc96}
.w-life-check b{font-weight:600}
.w-life-toast{border:1px solid #4f6a4f;background:#142016;color:#d7e6cf;border-radius:10px;padding:8px 12px;font-size:12px;margin-bottom:10px;line-height:1.5}
.w-life-error{border-color:#7a4040;background:#201414;color:#f0c7c7}
.w-life-map{position:relative;width:100%;padding-top:54%;border:1px solid #26302a;border-radius:14px;background:radial-gradient(120% 100% at 50% 30%,#16211b,#0b100d);overflow:hidden}
.w-life-pin{position:absolute;transform:translate(-50%,-50%);border:1px solid #334033;background:#111a13;color:#b8c5b4;font-size:9px;border-radius:6px;padding:2px 4px;cursor:pointer;line-height:1.1}
.w-life-pin.playable{border-color:#c8a55a;color:#f4e6c4;background:#221c0d;font-weight:700}
.w-life-pin.selected{box-shadow:0 0 0 2px #c8a55a}
.w-life-pin:hover{z-index:3}
.w-life-detail{border:1px solid #334033;border-radius:12px;padding:11px;margin-top:10px;background:#0f1511;font-size:12px;color:#b6c2b2;line-height:1.6}
.w-life-route{display:flex;gap:4px;align-items:stretch;margin-top:10px;flex-wrap:wrap}
.w-life-leg{flex:1 1 84px;border:1px solid #2b352c;border-radius:8px;padding:6px;font-size:10px;color:#94a191;background:#0e1310;min-width:76px}
.w-life-leg.on{border-color:#c8a55a;color:#f2e2b8;background:#1d180a}
.w-life-leg.done{border-color:#44604a;color:#9bc4a0}
.w-life-beat{display:grid;grid-template-columns:38px repeat(16,1fr);gap:2px;margin-top:8px}
.w-life-step{height:14px;border-radius:3px;background:#1a221b}
.w-life-step.on{background:#c8a55a}
.w-life-lane{font-size:9px;color:#7f8c7e;align-self:center;letter-spacing:.08em}
.w-life-price{font-variant-numeric:tabular-nums;color:#e8d9ae}
.w-life-big{font-size:20px;font-weight:700;color:#f2e6c8}
`;

function injectStyle(doc) {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

export function openLifeHub({ save, readCurrentSave, readClock, onSave, onClose, onEnterScene, onOpenAtlas, onPlayWild3D, initialTab = 'home' } = {}) {
  injectStyle(document);
  let state = save;
  let tab = initialTab;
  let notice = null;
  let error = false;
  let rentSelection = null;
  let utilityQuote = null;
  let selectedUnit = '2b';
  let selectedLocation = 'SC';
  let trip = null;
  let beatStyle = 'boom-bap';

  const root = h('div', { class: 'w-life-root', role: 'dialog', 'aria-label': 'Life and World' });
  const shell = h('div', { class: 'w-life-shell' });
  root.appendChild(shell);
  document.body.appendChild(root);

  const close = () => {
    document.removeEventListener('keydown', onKey);
    root.remove();
    onClose?.();
  };

  function apply(result, fallbackError = null) {
    if (!result) return;
    if (result.ok === false) {
      notice = result.reason || fallbackError || 'That did not work.';
      error = true;
      render();
      return;
    }
    if (result.save) state = result.save;
    notice = result.line || fallbackError || null;
    error = false;
    onSave?.(state);
    render();
  }

  const entry = () => readEntry(state);

  function routeTabs() {
    const tabs = [
      ['home', 'Apartment'],
      ['travel', 'Travel'],
      ['atlas', 'World Atlas'],
      ['school', 'Education'],
      ['career', 'Producer'],
      ['city', 'City'],
      ['adventures', 'Adventures'],
    ];
    return h(
      'div',
      { class: 'w-life-tabs', role: 'tablist' },
      tabs.map(([id, label]) =>
        h('button', {
          class: `w-life-tab ${tab === id ? 'on' : ''}`,
          type: 'button',
          role: 'tab',
          'aria-selected': tab === id ? 'true' : 'false',
          text: label,
          onclick: () => {
            tab = id;
            rentSelection = null;
            notice = null;
            render();
          },
        }),
      ),
    );
  }

  // ------------------------------------------------------------ apartment ---
  function utilitiesCard() {
    const status = utilityStatus(state);
    const cash = Number(state?.profile?.cash) || 0;
    const quote = utilityQuote;
    return h('section', { class: 'w-life-card', 'aria-label': 'Apartment utilities' },
      h('h3', { text: 'Electricity & water' }),
      h('p', { text: `${money(status.rates.electricity)} electricity + ${money(status.rates.water)} water every 30 game days. Separate from rent and coin laundry.` }),
      !status.eligible ? h('p', { text: 'Collect your apartment keys to set up utilities.' }) :
        !status.active ? h('button', {
          class: 'w-life-btn', type: 'button', text: 'Set up utilities · $0 today',
          onclick: () => apply(openUtilityAccount(state)),
        }) : h('div', {},
          h('p', { class: 'w-life-price', text: status.periods
            ? `${money(status.balance)} due · ${status.periods} ${status.periods === 1 ? 'bill' : 'bills'} · oldest day ${status.nextDueDay}`
            : `No balance due · next bill day ${status.nextDueDay}` }),
          status.periods > 0 && (quote
            ? h('div', { role: 'group', 'aria-label': 'Confirm utility payment' },
                h('p', { role: 'status', text: `Pay ${money(quote.amount)} from cash? Cash left: ${money(cash - quote.amount)}.` }),
                h('button', { class: 'w-life-btn primary', type: 'button', text: 'Confirm utility payment',
                  onclick: () => { utilityQuote = null; apply(payUtilityBill(state, quote)); } }),
                h('button', { class: 'w-life-btn ghost', type: 'button', text: 'Cancel',
                  onclick: () => { utilityQuote = null; render(); } }))
            : h('button', { class: 'w-life-btn', type: 'button', text: 'Review utility payment', disabled: cash < status.balance,
                onclick: () => { utilityQuote = { amount: status.balance, dueDay: status.nextDueDay }; render(); } })),
          status.periods > 0 && cash < status.balance ? h('p', { text: `You need ${money(status.balance - cash)} more to pay the utility balance.` }) : null,
          status.receipts.length ? h('details', {},
            h('summary', { text: 'Utility receipts' }),
            h('ul', {}, status.receipts.slice(0, 6).map(({ amount, paidDay, firstDueDay, lastDueDay }) => h('li', {
              text: `${money(amount)} · paid day ${paidDay} · due ${firstDueDay === lastDueDay ? `day ${firstDueDay}` : `days ${firstDueDay} to ${lastDueDay}`}`,
            })))) : null));
  }

  function dailyScheduleCard() {
    const plan = dailySchedule(readCurrentSave?.() || state, readClock?.());
    return h('section', { class:'w-life-card', 'aria-label':'Daily Life Scheduler' },
      h('h3', { text:'Today’s plan' }),
      h('p', { text:plan.clock + ' · game time' }),
      h('p', { text:'A read-only look at your sessions and home routine. Play them in the world.' }),
      plan.rows.length
        ? h('ul', { class:'w-life-list' }, plan.rows.map(row => h('li', { 'data-routine':row.id, 'data-phase':row.phase },
            h('b', { text:row.label + ' · ' + row.status }), h('div', { text:row.detail }))))
        : h('p', { text:'No room booking or resident routine yet.' }),
      h('button', { type:'button', class:'w-life-btn ghost', text:'Refresh plan', onclick:render }));
  }

  function homeView() {
    const summary = apartmentSummary(state, { day: state?.world?.day || 1 });
    const cash = Number(state?.profile?.cash) || 0;
    const cards = [dailyScheduleCard()];

    if (summary.leased) {
      const unit = summary.lease;
      cards.push(
        h(
          'div',
          { class: 'w-life-card' },
          h('h3', { text: `Unit ${unit.number} · ${BUILDING.name}` }),
          h('p', { text: `${unit.termMonths}-month lease · ${money(unit.monthly)} a month · floor ${unit.floor}` }),
          h('p', { class: 'w-life-price', text: summary.rent.due
            ? `${money(summary.rent.balanceDue)} due across ${summary.rent.periodsDue} ${summary.rent.periodsDue === 1 ? 'installment' : 'installments'} · oldest day ${summary.rent.nextDueDay}`
            : `No rent due · next installment on day ${summary.rent.nextDueDay}` }),
          h('p', { text: `Available cash: ${money(cash)}` }),
          summary.rent.due ? h('div', { class: 'w-life-row' },
            h('button', {
              class: 'w-life-btn primary', type: 'button',
              text: `Review ${money(summary.rent.monthly)} payment`,
              disabled: cash < summary.rent.monthly,
              onclick: () => {
                rentSelection = { all: false, day: summary.rent.currentDay, dueDay: summary.rent.nextDueDay, amount: summary.rent.monthly };
                render();
              },
            }),
            summary.rent.periodsDue > 1 && h('button', {
              class: 'w-life-btn', type: 'button',
              text: `Review full balance · ${money(summary.rent.balanceDue)}`,
              disabled: cash < summary.rent.balanceDue,
              onclick: () => {
                rentSelection = { all: true, day: summary.rent.currentDay, dueDay: summary.rent.nextDueDay, amount: summary.rent.balanceDue };
                render();
              },
            }),
          ) : null,
          summary.rent.due && cash < summary.rent.monthly
            ? h('p', { role: 'status', text: `You need ${money(summary.rent.monthly - cash)} more for the oldest installment.` }) : null,
          rentSelection ? h('div', { class: 'w-life-card', role: 'group', 'aria-label': 'Confirm rent payment' },
            h('p', { role: 'status', text: `Pay ${money(rentSelection.amount)} to 721 East for ${rentSelection.all ? 'all due installments' : `the installment due day ${rentSelection.dueDay}`}? Cash left: ${money(cash - rentSelection.amount)}.` }),
            h('div', { class: 'w-life-row' },
              h('button', {
                class: 'w-life-btn primary', type: 'button', text: 'Confirm payment',
                onclick: () => {
                  const confirmed = rentSelection;
                  rentSelection = null;
                  if (!confirmed) return;
                  apply(payRent(state, { day: confirmed.day, all: confirmed.all, expectedDueDay: confirmed.dueDay }));
                },
              }),
              h('button', {
                class: 'w-life-btn', type: 'button', text: 'Cancel',
                onclick: () => { rentSelection = null; render(); },
              }),
            ),
          ) : null,
          summary.rent.receipts.length ? h('details', {},
            h('summary', { text: 'Recent rent receipts' }),
            h('ul', {}, summary.rent.receipts.slice(0, 6).map(receipt => h('li', {
              text: `${money(receipt.amount)} · paid day ${receipt.paidDay} · due ${receipt.periods > 1 ? `days ${receipt.firstDueDay} to ${receipt.lastDueDay}` : `day ${receipt.firstDueDay}`}`,
            }))),
          ) : null,
          h('div', { class: 'w-life-row' }, h('button', {
            class: 'w-life-btn', type: 'button', text: 'Walk into 721 East',
            onclick: () => onEnterScene?.('scene-apartments'),
          })),
          h('p', { text: 'Bedroom, kitchen, bathroom, hallway, stairs, courtyard, parking, laundry and roof.' }),
        ),
      );
      cards.push(utilitiesCard());
      // Move-in checklist.
      cards.push(
        h(
          'div',
          { class: 'w-life-card' },
          h('h3', { text: 'Moving in' }),
          ...summary.rows.map((row) =>
            h(
              'div',
              { class: `w-life-check ${row.done ? 'done' : ''}` },
              h('span', { text: row.done ? '✓' : '○' }),
              h('b', { text: row.label }),
              h('span', {
                style: { marginLeft: 'auto', color: '#7f8c7e' },
                text: !row.done && row.id === 'keys'
                  ? 'Pick up your keys at the leasing office. No need to sign again or pay.'
                  : row.hint,
              }),
              !row.done && row.id !== 'lease' && row.id !== 'keys'
                ? h('button', {
                    class: 'w-life-btn ghost',
                    type: 'button',
                    text: 'Do it',
                    onclick: () => apply(moveInStep(state, row.id)),
                  })
                : null,
            ),
          ),
          h(
            'div',
            { class: 'w-life-row' },
            h('button', {
              class: 'w-life-btn primary',
              type: 'button',
              text: summary.studio ? 'Studio is live' : 'Set up the recording corner',
              disabled: summary.studio || !summary.movedIn.includes('boxes'),
              onclick: () => apply(setupStudio(state)),
            }),
            h('button', {
              class: 'w-life-btn',
              type: 'button',
              text: 'Open Producer',
              onclick: () => {
                tab = 'career';
                render();
              },
            }),
          ),
        ),
      );
      // Neighbours.
      cards.push(
        h(
          'div',
          { class: 'w-life-card' },
          h('h3', { text: `Neighbours · met ${summary.met.length}/${NEIGHBORS.length}` }),
          ...NEIGHBORS.map((person) =>
            h(
              'div',
              { class: 'w-life-check' },
              h('b', { text: `${person.name} · ${person.unit}` }),
              h('span', { style: { color: '#7f8c7e', flex: '1 1 120px' }, text: person.role }),
              h('button', {
                class: 'w-life-btn ghost',
                type: 'button',
                text: summary.met.includes(person.id) ? 'Talk' : 'Meet',
                onclick: () => apply(meetNeighbor(state, person.id)),
              }),
            ),
          ),
          h('p', { text: 'Darius produces two doors down, Tasha sings, Marcus keeps the building standing, Nia draws, Mr. Henderson has been here longest.' }),
        ),
      );
    } else {
      const units = listUnits({ includeOccupied: false });
      const quote = leaseQuote(selectedUnit);
      cards.push(
        h(
          'div',
          { class: 'w-life-card' },
          h('h3', { text: BUILDING.name }),
          h('p', { text: `${BUILDING.address} · ${BUILDING.city}, ${BUILDING.state}` }),
          h('p', { text: BUILDING.blurb }),
          h('p', { text: `Amenities: ${BUILDING.amenities.join(' · ')}` }),
          h('p', { class: 'w-life-price', text: `Cash on hand · ${money(cash)}` }),
          h(
            'div',
            { class: 'w-life-row' },
            h('button', {
              class: 'w-life-btn primary',
              type: 'button',
              text: 'Walk into 721 East',
              onclick: () => onEnterScene?.('scene-apartments'),
            }),
            h('button', { class: 'w-life-btn', type: 'button', text: 'Plan the trip', onclick: () => { tab = 'travel'; render(); } }),
          ),
        ),
      );
      cards.push(
        h(
          'div',
          { class: 'w-life-card' },
          h('h3', { text: 'Available units' }),
          ...units.map((unit) =>
            h(
              'div',
              { class: 'w-life-check' },
              h('b', { text: `${unit.number} · ${unit.beds} bed / ${unit.baths} bath` }),
              h('span', { style: { color: '#7f8c7e' }, text: `${money(unit.rent)}/mo · ${unit.view}` }),
              h('button', {
                class: `w-life-btn ghost ${selectedUnit === unit.id ? 'primary' : ''}`,
                type: 'button',
                text: selectedUnit === unit.id ? 'Selected' : 'Tour',
                onclick: () => {
                  selectedUnit = unit.id;
                  notice = `${tourUnit(unit.id)?.blurb || ''}`;
                  error = false;
                  render();
                },
              }),
            ),
          ),
          quote.ok
            ? h(
                'div',
                { style: { marginTop: '10px' } },
                h('p', { text: `${quote.unit.number} · ${money(quote.monthly)}/mo · ${money(quote.deposit)} deposit` }),
                ...LEASE_TERMS.map((term) =>
                  h('button', {
                    class: 'w-life-btn primary',
                    type: 'button',
                    style: { marginRight: '6px', marginTop: '4px' },
                    text: `Sign ${term.label} · ${money(quote.unit.rent + term.surcharge + quote.unit.deposit)}`,
                    disabled: cash < quote.unit.rent + term.surcharge + quote.unit.deposit,
                    onclick: () => apply(signLease(state, { unitId: selectedUnit, termMonths: term.months, day: state?.world?.day || 1 })),
                  }),
                ),
                // The building's own move-in programme, offered where the player
                // leases instead of only at the leasing office inside the scene.
                // It waives the deposit and the first month on a first Charlotte
                // lease; nothing is paid to the player and no balance is invented.
                h(
                  'div',
                  { class: 'w-life-firstkey' },
                  h('span', { class: 'w-life-firstkey-tag', text: 'First Key' }),
                  h('p', {
                    text: 'First Charlotte lease: the building waives the deposit and the first month. Sign 2B for $0 at signing, rent due thirty days later.',
                  }),
                  h('button', {
                    class: 'w-life-btn primary',
                    type: 'button',
                    text: 'Sign 2B under First Key · $0 at signing',
                    onclick: () => apply(signLease(state, { unitId: '2b', termMonths: 12, day: state?.world?.day || 1, firstKey: true })),
                  }),
                  h('p', {
                    class: 'w-life-firstkey-note',
                    text: 'No cash yet? Shifts at The Vault, street missions and the Jobs app on your phone all pay before the first rent day.',
                  }),
                ),
              )
            : h('p', { text: quote.reason }),
        ),
      );
    }

    cards.push(
      h(
        'div',
        { class: 'w-life-card' },
        h('h3', { text: 'Chester, around the house' }),
        h('p', { text: neighbourhoodSummary().blurb }),
        h('p', { text: `${neighbourhoodSummary().houses} houses · ${neighbourhoodSummary().stores} shops · ${neighbourhoodSummary().activities} local activities · ${neighbourhoodSummary().scaleNote}` }),
        h(
          'div',
          { class: 'w-life-row' },
          h('button', { class: 'w-life-btn', type: 'button', text: 'Step outside into the neighbourhood', onclick: () => onEnterScene?.('scene-neighborhood') }),
          h('button', { class: 'w-life-btn ghost', type: 'button', text: 'Back into the house', onclick: () => onEnterScene?.('scene-family-home') }),
        ),
      ),
    );
    return h('div', { class: 'w-life-grid' }, cards);
  }

  // --------------------------------------------------------------- travel ---
  function travelView() {
    const summary = travelSummary(state);
    const status = tripStatus(trip);
    const options = summary.options;

    const route = h(
      'div',
      { class: 'w-life-route' },
      ...summary.route.map((leg, index) =>
        h('div', {
          class: `w-life-leg ${status ? (index < status.legIndex ? 'done' : index === status.legIndex ? 'on' : '') : ''}`,
          text: `${leg.label} · ${leg.miles} mi`,
        }),
      ),
    );

    return h(
      'div',
      { class: 'w-life-grid' },
      h(
        'div',
        { class: 'w-life-card', style: { gridColumn: '1 / -1' } },
        h('h3', { text: `${CORRIDOR.from.label} → ${CORRIDOR.to.label}` }),
        h('p', { text: `${CORRIDOR.realMiles} real miles · ${CORRIDOR.scaleNote}` }),
        route,
        h('p', { text: `Visits: ${summary.visits.join(', ')} · Trips: ${summary.totalTrips}` }),
      ),
      h(
        'div',
        { class: 'w-life-card' },
        h('h3', { text: 'How are you travelling?' }),
        ...options.map((option) =>
          h(
            'div',
            { style: { borderTop: '1px solid #1c241d', paddingTop: '8px', marginTop: '8px' } },
            h('b', { text: option.label }),
            h('p', { text: option.blurb }),
            h('p', {
              class: 'w-life-price',
              text: option.enabled
                ? `${option.cost ? `${money(option.cost)} fare · ` : ''}~${option.estimateMinutes} min${option.fuel != null ? ` · ${option.fuel}% fuel` : ''}`
                : option.reason,
            }),
            h('button', {
              class: 'w-life-btn primary',
              type: 'button',
              text: 'Start',
              disabled: !option.enabled || Boolean(status && !status.arrived),
              onclick: () => {
                const created = createTrip(state, { mode: option.id });
                if (!created.ok) return apply(created);
                trip = created.trip;
                notice = `Trip started · ${option.label}`;
                error = false;
                render();
              },
            }),
            option.id === 'drive' && option.enabled && !status
              ? h('button', {
                  class: 'w-life-btn ghost',
                  type: 'button',
                  text: 'Drive the corridor yourself',
                  onclick: () => onEnterScene?.('scene-corridor'),
                })
              : null,
          ),
        ),
      ),
      h(
        'div',
        { class: 'w-life-card' },
        h('h3', { text: status ? 'On the road' : 'Waiting to leave' }),
        status
          ? h(
              'div',
              {},
              h('p', { class: 'w-life-big', text: `${status.milesDone}/${status.corridorMiles} corridor miles` }),
              h('p', { text: `Next: ${status.leg?.label || 'arrival'} · ${status.minutes} minutes elapsed${status.fuelStops ? ` · ${status.fuelStops} fuel stop` : ''}` }),
              h('div', {
                style: { height: '8px', background: '#1b2330', borderRadius: '99px', overflow: 'hidden', margin: '8px 0' },
              }, h('i', { style: { display: 'block', height: '100%', width: `${Math.round((status.progress || 0) * 100)}%`, background: 'linear-gradient(90deg,#7fb8a4,#c8a55a)' } })),
              ...status.events.slice(-4).map((event) => h('p', { text: event.text })),
              status.arrived
                ? h(
                    'div',
                    { class: 'w-life-row' },
                    h('button', {
                      class: 'w-life-btn primary',
                      type: 'button',
                      text: 'Arrive at 721 East',
                      onclick: () => {
                        const done = completeTrip(state, trip);
                        trip = null;
                        apply(done);
                        if (done.ok) onEnterScene?.('scene-apartments');
                      },
                    }),
                  )
                : h(
                    'div',
                    { class: 'w-life-row' },
                    h('button', {
                      class: 'w-life-btn primary',
                      type: 'button',
                      text: status.leg?.kind === 'fuel' && status.mode === 'drive' ? 'Stop for fuel' : 'Continue',
                      onclick: () => {
                        const result = advanceLeg(trip, {
                          stop: status.leg?.kind === 'fuel' && status.mode === 'drive' ? true : null,
                        });
                        trip = result.trip;
                        notice = result.events?.[0]?.text || null;
                        error = false;
                        render();
                      },
                    }),
                    status.leg?.kind === 'fuel' && status.mode === 'drive'
                      ? h('button', {
                          class: 'w-life-btn ghost',
                          type: 'button',
                          text: 'Push on',
                          onclick: () => {
                            const result = advanceLeg(trip, { stop: false });
                            trip = result.trip;
                            notice = result.events?.[0]?.text || null;
                            error = false;
                            render();
                          },
                        })
                      : null,
                    h('button', {
                      class: 'w-life-btn ghost',
                      type: 'button',
                      text: 'Finish the route',
                      onclick: () => {
                        let current = trip;
                        let guard = 0;
                        while (!current.arrived && guard < 20) {
                          guard += 1;
                          const st = tripStatus(current);
                          const step = advanceLeg(current, {
                            stop: st.leg?.kind === 'fuel' && current.mode === 'drive' ? true : null,
                          });
                          current = step.trip;
                          if (step.needsFuelStop) current = advanceLeg(current, { stop: true }).trip;
                        }
                        trip = current;
                        notice = 'Route complete · press Arrive';
                        render();
                      },
                    }),
                  ),
            )
          : h('p', { text: 'Pick a way to travel. The drive can stop at Rock Hill; the bus and the fast route do not.' }),
      ),
      h(
        'div',
        { class: 'w-life-card' },
        h('h3', { text: 'Where you are' }),
        h('p', { text: `Life stage · ${state?.world?.life?.stage || entry().stage || 'family-home'}` }),
        h('p', { text: `Home · ${entry().origin.hometown}, ${entry().origin.state}` }),
        h(
          'div',
          { class: 'w-life-row' },
          h('button', {
            class: 'w-life-btn ghost',
            type: 'button',
            text: 'Return to Chester',
            onclick: () => apply(returnToChester(state)),
          }),
        ),
      ),
    );
  }

  // ---------------------------------------------------------------- atlas ---
  function atlasView() {
    const atlas = atlasSummary(state);
    const location = locationById(selectedLocation) || atlas.hometown;
    const route = routeBetween(atlas.hometown?.id || 'SC', location?.id || 'SC');
    const us = atlas.rows.filter((row) => row.kind === 'state' || row.kind === 'district');
    const territories = atlas.rows.filter((row) => row.kind === 'territory');
    const international = atlas.rows.filter((row) => row.kind !== 'state' && row.kind !== 'district' && row.kind !== 'territory');
    return h(
      'div',
      { class: 'w-life-grid' },
      h(
        'div',
        { class: 'w-life-card', style: { gridColumn: '1 / -1' } },
        h('h3', { text: `World Atlas · ${atlas.totalPlaces} places` }),
        h('p', { text: `${atlas.states} states · ${atlas.dc} district · ${atlas.territories} territories · ${atlas.international} international · ${atlas.playablePlaces} playable` }),
        h(
          'div',
          { class: 'w-life-map', role: 'img', 'aria-label': 'Schematic United States map' },
          ...us.map((row) =>
            h('button', {
              class: `w-life-pin ${row.status === 'playable' ? 'playable' : ''} ${selectedLocation === row.id ? 'selected' : ''}`,
              type: 'button',
              title: `${row.name} · ${row.status}`,
              style: { left: `${(row.x / 12) * 100}%`, top: `${100 - (row.y / 7.6) * 100}%` },
              text: row.abbr,
              onclick: () => {
                selectedLocation = row.id;
                notice = `${row.name} · ${row.status === 'playable' ? 'playable' : 'planned'}`;
                error = false;
                render();
              },
            }),
          ),

        ),
        h('p', { text: 'Gold pins are playable. Every other pin is on the atlas and planned; selecting one records it without pretending it is built.' }),
        h('div', { class: 'w-life-detail' },
          h('b', { text: `${location?.name || '—'}${location?.capital ? ` · capital ${location.capital}` : ''}` }),
          h('p', { text: location?.status === 'playable' ? 'Playable in this build.' : 'Planned. No geometry yet.' }),
          route ? h('p', { text: `${route.label} · ${route.detail}` }) : null,
          h(
            'div',
            { class: 'w-life-row' },
            h('button', {
              class: 'w-life-btn',
              type: 'button',
              text: 'Set as hometown',
              onclick: () => apply(setHometown(state, location.id)),
            }),
            h('button', {
              class: 'w-life-btn ghost',
              type: 'button',
              text: 'Set as destination',
              onclick: () => apply(setDestination(state, location.id)),
            }),
            h('button', {
              class: 'w-life-btn ghost',
              type: 'button',
              text: 'Plan the corridor',
              onclick: () => { tab = 'travel'; render(); },
            }),
          ),
        ),
      ),
      h(
        'div',
        { class: 'w-life-card' },
        h('h3', { text: 'Territories' }),
        ...territories.map((row) =>
          h('div', { class: 'w-life-check' },
            h('b', { text: row.name }),
            h('span', { class: 'w-life-pill planned', text: 'PLANNED' }),
            h('button', { class: 'w-life-btn ghost', type: 'button', text: 'Select', onclick: () => { selectedLocation = row.id; render(); } }),
          ),
        ),
      ),
      h(
        'div',
        { class: 'w-life-card' },
        h('h3', { text: 'International' }),
        ...international.map((row) =>
          h('div', { class: 'w-life-check' },
            h('b', { text: `${row.name}, ${row.country}` }),
            h('span', { class: 'w-life-pill planned', text: 'PLANNED' }),
            h('button', { class: 'w-life-btn ghost', type: 'button', text: 'Select', onclick: () => { selectedLocation = row.id; render(); } }),
          ),
        ),
      ),
      h(
        'div',
        { class: 'w-life-card' },
        h('h3', { text: 'Your atlas' }),
        h('p', { text: `Hometown · ${atlas.hometown?.name || '—'}` }),
        h('p', { text: `Destination · ${atlas.destination?.name || '—'}` }),
        h('p', { text: `${atlas.discoveredCount} places discovered` }),
      ),
    );
  }

  // ------------------------------------------------------------ education ---
  function educationView() {
    const education = educationSummary(state);
    return h(
      'div',
      { class: 'w-life-grid' },
      h(
        'div',
        { class: 'w-life-card', style: { gridColumn: '1 / -1' } },
        h('h3', { text: education.stage && education.stage.id !== 'adult' ? `${education.school?.name || education.stage.label}` : 'Education' }),
        h('p', {
          text: education.stage && education.stage.id !== 'adult'
            ? `Term ${education.term}/${education.stage.terms} · GPA ${Number(education.gpa || 0).toFixed(1)} · ${education.credits}/${education.stage.creditsToGraduate} credits`
            : education.skipped
              ? 'You skipped school and started as an adult. Every stage remains available if you change your mind.'
              : 'Choose a starting stage, or skip childhood and begin adult life.',
        }),
        education.school
          ? h('p', { text: `Timetable: ${education.schedule.map((row) => `${row.time} ${row.subject}`).join(' · ')}` })
          : null,
        h(
          'div',
          { class: 'w-life-row' },
          education.stage && education.stage.id !== 'adult'
            ? h('button', { class: 'w-life-btn primary', type: 'button', text: 'Attend next term', onclick: () => apply(attendTerm(state, { focus: education.stage.courses[0]?.id })) })
            : null,
          education.stage && education.stage.id !== 'adult'
            ? h('button', { class: 'w-life-btn', type: 'button', text: 'Graduate', onclick: () => apply(graduate(state)) })
            : null,
          h('button', { class: 'w-life-btn ghost', type: 'button', text: 'Skip childhood · start adult life', onclick: () => apply(skipToAdult(state)) }),
        ),
        h('p', { text: `Graduated: ${education.graduated.length ? education.graduated.join(', ') : 'none yet'}` }),
      ),
      ...STAGES.map((stage) => {
        const eligible = education.eligible.find((row) => row.id === stage.id);
        return h(
          'div',
          { class: 'w-life-card' },
          h('h3', { text: `${stage.label} · ages ${stage.ages}` }),
          h('p', { text: stage.blurb }),
          h('p', { text: stage.careerNote }),
          h(
            'div',
            { class: 'w-life-row' },
            h('span', { class: `w-life-pill ${education.graduated.includes(stage.id) ? 'done' : ''}`, text: education.graduated.includes(stage.id) ? 'GRADUATED' : stage.id === 'adult' ? 'DIRECT START' : `${stage.terms} TERMS` }),
            h('button', {
              class: 'w-life-btn',
              type: 'button',
              text: stage.id === 'adult' ? 'Start adult life' : 'Enrol',
              disabled: !eligible?.ok,
              title: eligible?.reason || '',
              onclick: () => apply(enroll(state, { stageId: stage.id })),
            }),
          ),
          stage.activities.length
            ? h(
                'div',
                { class: 'w-life-row' },
                ...stage.activities.map((id) =>
                  h('button', {
                    class: 'w-life-btn ghost',
                    type: 'button',
                    text: id.replace(/-/g, ' '),
                    onclick: () => apply(joinActivity(state, id)),
                  }),
                ),
              )
            : null,
        );
      }),
    );
  }

  // -------------------------------------------------------------- career ---
  function careerView() {
    const producer = producerSummary(state);
    const beat = producer.lastBeat ? producer.beats.find((row) => row.id === producer.lastBeat) : producer.beats[producer.beats.length - 1];
    const apartment = apartmentSummary(state);
    return h(
      'div',
      { class: 'w-life-grid' },
      h(
        'div',
        { class: 'w-life-card', style: { gridColumn: '1 / -1' } },
        h('h3', { text: `Producer · ${producer.rank.label}` }),
        h('p', { text: `${producer.xp} XP · ${producer.takes.length} takes · ${producer.releases.length} releases · ${producer.sessions} sessions · gear quality ${producer.quality}` }),
        h('div', { style: { height: '8px', background: '#1b2330', borderRadius: '99px', overflow: 'hidden', margin: '6px 0' } },
          h('i', { style: { display: 'block', height: '100%', width: `${Math.round((producer.rank.progress || 0) * 100)}%`, background: 'linear-gradient(90deg,#7fb8a4,#c8a55a)' } })),
        h('p', { text: producer.rank.next ? `${producer.rank.toNext} XP to ${producer.rank.next.label}` : 'Top of this career ladder.' }),
        h('p', { text: apartment.studio ? 'Recording corner in 2B is set up.' : 'Set the recording corner up in the apartment to record at home.' }),
        h(
          'div',
          { class: 'w-life-row' },
          h('button', { class: 'w-life-btn', type: 'button', text: 'Open the apartment', onclick: () => { tab = 'home'; render(); } }),
          h('button', { class: 'w-life-btn ghost', type: 'button', text: 'Sound Studio in the city', onclick: () => onEnterScene?.('scene-studio') }),
        ),
      ),
      h(
        'div',
        { class: 'w-life-card' },
        h('h3', { text: 'Make a beat' }),
        h(
          'div',
          { class: 'w-life-row' },
          ...BEAT_STYLES.map((style) =>
            h('button', {
              class: `w-life-btn ghost ${beatStyle === style.id ? 'primary' : ''}`,
              type: 'button',
              text: style.label,
              onclick: () => { beatStyle = style.id; render(); },
            }),
          ),
        ),
        h('p', { text: BEAT_STYLES.find((row) => row.id === beatStyle)?.blurb }),
        beat
          ? h('div', {},
              h('div', { class: 'w-life-beat' },
                ...['kick', 'snare', 'hat', 'keys'].flatMap((lane) => [
                  h('span', { class: 'w-life-lane', text: lane }),
                  ...(beat.pattern[lane] || []).slice(0, 16).map((on) => h('span', { class: `w-life-step ${on ? 'on' : ''}` })),
                ]),
              ),
              h('p', { text: `${beat.title} · ${beat.bpm} BPM · ${beat.key} · quality ${beat.quality}` }),
            )
          : h('p', { text: 'No beat yet. One button, sixteen steps, four lanes.' }),
        h(
          'div',
          { class: 'w-life-row' },
          h('button', { class: 'w-life-btn primary', type: 'button', text: 'Make a beat', onclick: () => apply(makeBeat(state, { styleId: beatStyle })) }),
          h('button', {
            class: 'w-life-btn',
            type: 'button',
            text: 'Record a take',
            disabled: !producer.beats.length,
            onclick: () => apply(recordTake(state, { beatId: producer.lastBeat })),
          }),
          h('button', {
            class: 'w-life-btn',
            type: 'button',
            text: 'Release the last take',
            disabled: !producer.takes.length,
            onclick: () => apply(releaseTake(state, { takeId: producer.takes[producer.takes.length - 1]?.id })),
          }),
          h('button', {
            class: 'w-life-btn ghost',
            type: 'button',
            text: 'Play a local set',
            disabled: !producer.takes.length,
            onclick: () => apply(performLocal(state, { venueId: 'blue-hour' })),
          }),
        ),
      ),
      h(
        'div',
        { class: 'w-life-card' },
        h('h3', { text: 'Collaborate' }),
        h('p', { text: 'Neighbours you have met will get on a session. Tasha sings, Darius produces, Nia draws covers.' }),
        ...NEIGHBORS.map((person) =>
          h('div', { class: 'w-life-check' },
            h('b', { text: person.name }),
            h('span', { class: `w-life-pill ${producer.collabs.includes(person.id) ? 'done' : ''}`, text: producer.collabs.includes(person.id) ? 'ON A SESSION' : 'AVAILABLE' }),
            h('button', {
              class: 'w-life-btn ghost',
              type: 'button',
              text: 'Ask',
              disabled: !apartment.met.includes(person.id),
              onclick: () => apply(collaborate(state, { neighborId: person.id })),
            }),
          ),
        ),
        h('div', { class: 'w-life-row' },
          ...producer.collabPeople.map((person) =>
            h('button', {
              class: 'w-life-btn',
              type: 'button',
              text: `Record with ${person.name.split(' ')[0]}`,
              onclick: () => apply(recordTake(state, { beatId: producer.lastBeat, collaboratorId: person.id })),
            }),
          ),
        ),
      ),
      h(
        'div',
        { class: 'w-life-card' },
        h('h3', { text: 'Gear' }),
        ...producer.gearRows.map((row) =>
          h('div', { class: 'w-life-check' },
            h('b', { text: row.name }),
            h('span', { style: { color: '#7f8c7e', flex: '1 1 100px' }, text: row.blurb }),
            row.owned
              ? h('span', { class: 'w-life-pill done', text: 'OWNED' })
              : h('button', { class: 'w-life-btn ghost', type: 'button', text: money(row.price), onclick: () => apply(buyGear(state, row.id)) }),
          ),
        ),
      ),
      producer.bestTake
        ? h('div', { class: 'w-life-card', style: { gridColumn: '1 / -1' } },
            h('h3', { text: 'Latest takes' }),
            ...producer.takes.slice(-5).reverse().map((take) =>
              h('div', { class: 'w-life-check' },
                h('b', { text: take.title }),
                h('span', { style: { color: '#7f8c7e' }, text: `${take.score}/100${take.collaboratorId ? ` · with ${take.collaboratorId}` : ''}` }),
                take.id === producer.bestTake.id ? h('span', { class: 'w-life-pill done', text: 'BEST' }) : null,
              ),
            ),
          )
        : null,
    );
  }

  // ---------------------------------------------------------------- city ---
  function cityView() {
    const hour = Number(state?.world?.hour ?? 12);
    const day = Number(state?.world?.day ?? 1);
    const city = citySummary(state, { hour, day });
    return h(
      'div',
      { class: 'w-life-grid' },
      h(
        'div',
        { class: 'w-life-card', style: { gridColumn: '1 / -1' } },
        h('h3', { text: `City · day ${day}, ${String(hour).padStart(2, '0')}:00` }),
        h('p', { text: `${city.openNow}/${city.total} activities open now` }),
        h('p', { text: 'Current mood: ' + city.moodlet }),
        h('div', { class: 'w-life-row', role: 'group', 'aria-label': 'Active moodlets' },
          ...city.activeMoodlets.map(row => h('span', { class: 'w-life-pill playable', title: row.source, text: row.label + ' · ' + row.remainingMinutes + ' min' })),
        ),
        city.studioMoodletBonus ? h('p', { text: 'Active moodlets: up to +' + city.studioMoodletBonus + ' studio XP. Moodlets never block a story step.' }) : null,
        h('div', { class: 'w-life-grid', 'aria-label': 'Character needs' },
          ...Object.entries(city.stats).map(([key, value]) =>
            h('div', { style: { minWidth: '0' } },
              h('label', { for: 'life-need-' + key, text: (key === 'hunger' ? 'Fullness' : key[0].toUpperCase() + key.slice(1)) + ' · ' + Math.round(value) + '/100' }),
              h('meter', { id: 'life-need-' + key, min: 0, max: 100, value: value, optimum: key === 'stress' ? 0 : 100,
                low: 30, high: 70, style: { width: '100%', display: 'block', height: '16px' } }),
            ),
          ),
        ),
        h('p', { text: 'Sit and relax to restore energy and comfort. Meals restore fullness. Needs change during active free roam, not while the game is paused.' }),
        h('p', { class: 'w-life-price', text: `Cash ${money(state?.profile?.cash)} · Reputation ${Math.round(state?.profile?.reputation || 0)}` }),
        h('div', { class: 'w-life-row' },
          h('button', { class: 'w-life-btn', type: 'button', text: 'Step into the city', onclick: () => onEnterScene?.('scene-district') }),
          h('button', { class: 'w-life-btn ghost', type: 'button', text: 'Walk the Chester block', onclick: () => onEnterScene?.('scene-neighborhood') }),
        ),
      ),
      ...city.rows.map((row) =>
        h(
          'div',
          { class: 'w-life-card' },
          h('h3', { text: row.label }),
          h('p', { text: `${row.venue} · ${row.detail}` }),
          h('p', { text: `${row.minutes} min · ${row.kind === 'work' ? '+' + money(row.effects.cash) + ' pay' : row.cost ? money(row.cost) : 'free'} · ${row.open ? 'open' : 'closed'}` }),
          row.reason ? h('p', { text: row.reason }) : null,
          h(
            'div',
            { class: 'w-life-row' },
            h('span', { class: `w-life-pill ${row.enabled ? 'playable' : 'planned'}`, text: row.kind.toUpperCase() }),
            h('button', {
              class: 'w-life-btn primary',
              type: 'button',
              text: row.kind === 'work' ? 'Work shift' : 'Do it',
              disabled: !row.enabled,
              title: row.reason || '',
              onclick: () => apply(doActivity(state, row.id, { hour, day })),
            }),
          ),
        ),
      ),
    );
  }

  // ---------------------------------------------------------- adventures ---
  function adventuresView() {
    const shelf = entertainmentShelf(state);
    return h(
      'div',
      { class: 'w-life-grid' },
      h(
        'div',
        { class: 'w-life-card', style: { gridColumn: '1 / -1' } },
        h('h3', { text: 'Adventures' }),
        h('p', { text: 'Games inside the world. Each one owns its own save slice and returns you here. None of them touches your career.' }),
        h('p', { text: shelf.activeId ? `Active · ${shelf.activeId}` : 'No module open.' }),
      ),
      ...shelf.modules.map((module) =>
        h(
          'div',
          { class: 'w-life-card' },
          h('h3', { text: module.title }),
          h('p', { text: module.subtitle }),
          h('p', { text: module.openHint }),
          h(
            'div',
            { class: 'w-life-row' },
            h('span', { class: `w-life-pill ${module.status === 'playable' ? 'playable' : 'planned'}`, text: module.status.toUpperCase() }),
            module.id === 'mystic-realms'
              ? h('button', {
                  class: 'w-life-btn primary',
                  type: 'button',
                  text: 'Open the Atlas',
                  onclick: () => {
                    const opened = enterModule(state, 'mystic-realms');
                    if (opened.ok && opened.save) {
                      state = opened.save;
                      onSave?.(state);
                    }
                    onOpenAtlas?.();
                  },
                })
              : module.status === 'playable'
                ? h('button', {
                    class: 'w-life-btn',
                    type: 'button',
                    text: 'Open',
                    onclick: () => {
                      const opened = enterModule(state, module.id, { scene: module.id === 'meridian-studio' ? 'scene-studio' : 'scene-family-home' });
                      if (opened.ok && opened.save) {
                        state = opened.save;
                        onSave?.(state);
                      }
                      if (module.id === 'meridian-studio') onEnterScene?.('scene-studio');
                    },
                  })
                : h('button', { class: 'w-life-btn ghost', type: 'button', text: 'Registered', disabled: true }),
          ),
          module.id === 'mystic-realms'
            ? h('div', { class: 'w-life-row' },
                h('button', {
                  class: 'w-life-btn',
                  type: 'button',
                  text: 'Walk into Wild Kingdom in 3D',
                  onclick: () => onPlayWild3D?.(),
                }),
              )
            : null,
          module.summary?.seals != null
            ? h('p', { text: `${module.summary.seals}/${module.summary.totalSeals} Realm Seals · ${module.summary.runs} expeditions` })
            : null,
        ),
      ),
    );
  }

  function render() {
    const body =
      tab === 'travel' ? travelView()
        : tab === 'atlas' ? atlasView()
          : tab === 'school' ? educationView()
            : tab === 'career' ? careerView()
              : tab === 'city' ? cityView()
                : tab === 'adventures' ? adventuresView()
                  : homeView();

    // `replaceChildren(null)` would paint the word "null"; build the list and
    // drop the absent rows before mounting.
    const rows = [
      h(
        'div',
        { class: 'w-life-top' },
        h(
          'div',
          {},
          h('span', { class: 'w-life-kicker', text: 'TGG WORLD 2027 · ONE WORLD, ONE LIFE' }),
          h('h1', { class: 'w-life-title', text: 'Life & World' }),
          h('p', { class: 'w-life-sub', text: `${state?.profile?.name || 'New life'} · ${money(state?.profile?.cash)} · ${entry().stage || 'family-home'} · ${entry().origin.hometown}, ${entry().origin.state}` }),
        ),
        h('button', { class: 'w-life-close', type: 'button', text: 'Close', onclick: close }),
      ),
      routeTabs(),
      notice ? h('div', { class: `w-life-toast ${error ? 'w-life-error' : ''}`, text: notice }) : null,
      body,
    ].filter(Boolean);
    shell.replaceChildren(...rows);
    shell.scrollTop = 0;
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }
  document.addEventListener('keydown', onKey, { once: false });
  root.dataset.lifeHub = '1';

  render();
  return {
    root,
    close,
    get save() {
      return state;
    },
  };
}
