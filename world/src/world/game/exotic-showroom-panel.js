import { DRIFT_TUNES, WRAP_FINISHES, exoticDealerView } from '../exotic-dealer.js';
import { createShowroomPreview } from '../ui/showroom-preview.js';

function el(tag, text, className) {
  const item = document.createElement(tag);
  if (text != null) item.textContent = text;
  if (className) item.className = className;
  return item;
}
function button(label, onclick, className = '') {
  const item = el('button', label, className);
  item.type = 'button';
  item.addEventListener('click', onclick);
  return item;
}
function field(label, control) {
  const wrap = el('label', null, 'exotics-field');
  wrap.append(el('span', label), control);
  return wrap;
}
function select(items, value) {
  const control = el('select');
  for (const item of items) {
    const option = el('option', item.label);
    option.value = item.id;
    control.append(option);
  }
  if (value) control.value = value;
  return control;
}
const money = amount => '$' + Number(amount).toLocaleString('en-US');
const MARK = { won: 'Title received', lost: 'Title released', tied: 'No transfer' };

export function mountExoticShowroom({ root, readSave, onAction, onClose = () => {} }) {
  const dialog = el('dialog', null, 'exotics-panel');
  dialog.setAttribute('aria-label', 'Uptown Exotics & Wrap Studio');
  const head = el('header', null, 'exotics-head');
  const mark = el('div', null, 'exotics-mark');
  mark.append(el('p', 'TGG WORLD  /  UPTOWN CHARLOTTE', 'exotics-kicker'), el('h2', 'Uptown Exotics & Wrap Studio'));
  const closeButton = button('Close showroom', close, 'exotics-close');
  head.append(mark, closeButton);
  const tabs = el('nav', null, 'exotics-nav');
  tabs.setAttribute('aria-label', 'Showroom sections');
  const body = el('div', null, 'exotics-body');
  const status = el('p', '', 'exotics-status');
  status.setAttribute('role', 'status');
  const previewHost = el('div', null, 'exotics-preview');
  previewHost.hidden = true;
  const cash = el('p', '', 'exotics-cash');
  dialog.append(head, tabs, cash, status, previewHost, body);
  root.append(dialog);

  let tab = 'stock';
  let activeCar = null;
  let preview;
  let closed = false;
  const tabButtons = new Map();
  for (const [id, label] of [['stock','Hypercars'], ['studio','Wrap Studio'], ['titles','Pink slips']]) {
    const item = button(label, () => {
      clearPreview();
      tab = id;
      status.textContent = '';
      render();
    });
    tabButtons.set(id, item);
    tabs.append(item);
  }

  function clearPreview() {
    preview?.dispose();
    preview = null;
    previewHost.replaceChildren();
    previewHost.hidden = true;
  }
  function showPreview(id, paint, finish) {
    previewHost.hidden = false;
    preview ||= createShowroomPreview(previewHost, { reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches });
    if (preview.id !== id) preview.show(id);
    preview.setWrap(paint, finish);
    if (!previewHost.querySelector('canvas')) {
      previewHost.hidden = true;
      status.textContent = '3D preview is unavailable; the showroom and wrap service still work.';
    }
  }
  function wrapReview(quote, title, action, confirmLabel, { available = true } = {}) {
    const yes = button(confirmLabel, () => settle(action), 'exotics-confirm');
    yes.disabled = !available;
    quote.replaceChildren(el('p', title), yes, button('Cancel quote', () => quote.replaceChildren()));
  }
  function settle(payload) {
    const result = onAction({ ...payload, confirmed: true });
    status.textContent = result?.ok ? result.line || 'Career record updated.' : result?.reason || 'This service could not be saved.';
    if (result?.ok) {
      if (payload.kind === 'buy') activeCar = payload.id;
      render();
    }
  }

  function renderStock(view) {
    for (const item of view.stock) {
      const card = el('article', null, 'exotics-card exotics-stock-card');
      card.dataset.stock = item.id;
      const details = el('div');
      const chip = el('i', null, 'exotics-swatch');
      chip.style.backgroundColor = item.paint;
      details.append(el('p', 'UPTOWN EXCLUSIVE', 'exotics-kicker'), el('h3', item.name),
        el('p', `${item.speedKmh} km/h · ${item.seats} seats · ${item.owned ? 'Title in your garage' : money(item.price)}`));
      const actions = el('div', null, 'exotics-actions');
      actions.append(button(`Preview · ${item.name}`, () => showPreview(item.id, item.paint)));
      const quote = el('div', null, 'exotics-quote');
      if (!item.owned) {
        actions.append(button(`Review purchase · ${item.name}`, () => wrapReview(
          quote, `Buy ${item.name} for ${money(item.price)} in career cash? It remains parked until retrieved.`,
          { kind: 'buy', id: item.id }, 'Confirm purchase', { available:view.cash >= item.price },
        )));
      }
      card.append(chip, details, actions, quote);
      body.append(card);
    }
  }

  function renderStudio(view) {
    if (!view.cars.length) {
      body.append(el('p','Buy a showroom hypercar or bring a Midnight Ladder prize title to use the studio. No changes were made.'));
      return;
    }
    const first = view.cars.find(car => car.id === activeCar) || view.cars[0];
    activeCar = first.id;
    const owned = select(view.cars.map(car => ({ id: car.id, label: car.name })), activeCar);
    owned.addEventListener('change', () => {
      clearPreview();
      activeCar = owned.value;
      render();
    });
    body.append(field('Owned vehicle', owned));
    const card = el('section', null, 'exotics-card');
    const finish = select(WRAP_FINISHES.map(item => ({ ...item, label: `${item.label} · ${money(item.price)}` })), first.finish || 'metallic');
    const paint = el('input');
    paint.type = 'color';
    paint.value = first.paint;
    const wrapQuote = el('div', null, 'exotics-quote');
    const previewDraft = () => {
      wrapQuote.replaceChildren();
      if (preview) showPreview(first.id, paint.value, finish.value);
    };
    finish.addEventListener('change', previewDraft);
    paint.addEventListener('input', previewDraft);
    const wrapActions = el('div', null, 'exotics-actions');
    wrapActions.append(button('Preview current wrap', () => showPreview(first.id, paint.value, finish.value)));
    wrapActions.append(button('Review wrap', () => {
      const spec = WRAP_FINISHES.find(item => item.id === finish.value);
      const color = paint.value;
      wrapReview(wrapQuote, `${spec.label} · ${color.toUpperCase()} · ${money(spec.price)} in career cash.`,
        { kind:'wrap', id:first.id, wrap:{ finish:spec.id, color } }, 'Confirm wrap', { available:view.cash >= spec.price });
    }));
    card.append(el('h3', 'Custom finish'), el('p', first.finish ? `Installed: ${first.finish} ${first.paint.toUpperCase()}` : 'Currently on factory paint.'),
      field('Wrap finish', finish), field('Paint colour', paint), wrapActions, wrapQuote);
    body.append(card);

    const tuneCard = el('section', null, 'exotics-card');
    const priceFor = config => first.driftUnlocked.includes(config.id) || first.drift === config.id ? 0 : config.price;
    const tune = select(DRIFT_TUNES.map(item => ({ ...item, label: `${item.label} · ${priceFor(item) ? money(priceFor(item)) : 'included'}` })), first.drift);
    const tuneQuote = el('div', null, 'exotics-quote');
    tune.addEventListener('change', () => tuneQuote.replaceChildren());
    tuneCard.append(el('h3','Drift alignment'),
      el('p','Adjust steering limit and handbrake rotation for the fictional closed course. Paid presets stay unlocked for this title.'),
      field('Drift setup', tune), button('Review tune', () => {
        const spec = DRIFT_TUNES.find(item => item.id === tune.value);
        const quote = priceFor(spec);
        wrapReview(tuneQuote,`${spec.label} · ${quote ? money(quote) : 'no charge'}.`,
          { kind:'tune',id:first.id,tune:spec.id },'Confirm tune',{ available:view.cash >= quote });
      }), tuneQuote);
    body.append(tuneCard);
    if (preview) showPreview(first.id, first.paint, first.finish);
  }

  function renderTitles({ titles }) {
    const held = el('section', null, 'exotics-card');
    held.append(el('h3','Titles in storage'));
    const ownership = el('ul');
    for (const item of titles.held) ownership.append(el('li', `${item.title} · ${item.plate} · ${item.source}`));
    held.append(titles.held.length ? ownership : el('p', 'No showroom or Midnight Ladder title is currently stored.'));
    const archive = el('section', null, 'exotics-card');
    archive.append(el('h3','Pink-slip history'), el('p','Read-only Midnight Ladder receipts. Ownership changes only after a verified race result.'));
    const list = el('ul');
    for (const item of titles.recent) list.append(el('li', `${MARK[item.outcome]} · ${item.title} · vs. ${item.rival}`));
    archive.append(titles.recent.length ? list : el('p','No settled car stakes on this career.'));
    body.append(held, archive);
  }

  function render() {
    const view = exoticDealerView(readSave());
    cash.textContent = 'Career cash  ·  ' + money(view.cash);
    for (const [id, item] of tabButtons) item.setAttribute('aria-pressed', String(id === tab));
    body.replaceChildren();
    if (tab === 'stock') renderStock(view);
    if (tab === 'studio') renderStudio(view);
    if (tab === 'titles') renderTitles(view);
  }

  function close() {
    if (closed) return;
    closed = true;
    clearPreview();
    dialog.remove();
    onClose();
  }

  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  render();
  dialog.showModal();
  closeButton.focus();
  return { close };
}
