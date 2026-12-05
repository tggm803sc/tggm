/**
 * Revisit Consent — a persistent privacy control, independent of any AI
 * provider, network request or account. Opening it never implies consent.
 */
import { h, clear, iconBtn } from './dom.js';
import { focusFirst, trapFocus } from './focus.js';
import {
  CONSENT_CATEGORIES,
  CONSENT_POLICY_EFFECTIVE,
  CONSENT_POLICY_VERSION,
  acceptAllConsent,
  consentStatus,
  loadConsent,
  rejectOptionalConsent,
  saveConsent,
  withdrawUnrecordedLegacyAnalytics,
} from '../integrations/revisit-consent.js';

let overlay = null;
let keyHandler = null;
let previousFocus = null;

function formatDate(value) {
  if (!value) return 'Not saved yet';
  try {
    return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return 'Saved';
  }
}

function closePanel() {
  if (!overlay) return;
  const el = overlay;
  overlay = null;
  if (keyHandler) {
    document.removeEventListener('keydown', keyHandler);
    keyHandler = null;
  }
  el.classList.remove('in');
  el.setAttribute('aria-hidden', 'true');
  setTimeout(() => el.remove(), 180);
  document.getElementById('revisit-consent-button')?.classList.remove('open');
  if (previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true });
  previousFocus = null;
}

function categoryRow(category, draft, changed) {
  const id = `consent-${category.id}`;
  const input = h('input', {
    id,
    type: 'checkbox',
    class: 'consent-check',
    checked: draft[category.id] === true,
    disabled: category.required,
    'data-consent-category': category.id,
    onchange: (event) => {
      draft[category.id] = event.target.checked;
      changed();
      const status = overlay?.querySelector(`[data-consent-state="${category.id}"]`);
      if (status) status.textContent = event.target.checked ? 'On' : 'Off';
    },
  });
  return h(
    'div',
    { class: `consent-category ${category.required ? 'required' : 'optional'}`, 'data-category': category.id },
    h(
      'div',
      { class: 'consent-category-head' },
      h('label', { class: 'consent-label', for: id }, input, h('span', { text: category.label })),
      h('span', {
        class: `consent-state ${draft[category.id] ? 'on' : 'off'}`,
        'data-consent-state': category.id,
        text: category.required ? 'Always on' : draft[category.id] ? 'On' : 'Off',
      }),
    ),
    h('p', { class: 'consent-summary', text: category.summary }),
    h('p', { class: 'consent-details', text: category.details }),
  );
}

export function openRevisitConsent({ source = 'TGG Creative Universe' } = {}) {
  if (typeof document === 'undefined') return null;
  if (overlay) return overlay;

  const current = loadConsent();
  const draft = { ...current.categories };
  let savedRecord = current;
  const changed = () => {
    const dirty = CONSENT_CATEGORIES.some((category) => Boolean(draft[category.id]) !== Boolean(savedRecord.categories?.[category.id]));
    const note = overlay?.querySelector('[data-consent-dirty]');
    if (note) note.textContent = dirty ? 'Unsaved changes' : 'Choices saved';
    return dirty;
  };

  const statusLine = h('p', {
    class: 'consent-status-line',
    'data-consent-dirty': '',
    text: current.decided ? `Last saved ${formatDate(current.updatedAt)}` : 'No choice saved. Optional categories are off.',
  });
  const savedAt = h('p', {
    class: 'muted tiny',
    text: current.decided
      ? `Policy ${CONSENT_POLICY_VERSION} · saved ${formatDate(current.updatedAt)}`
      : `Policy ${CONSENT_POLICY_VERSION} · effective ${CONSENT_POLICY_EFFECTIVE}`,
  });

  const action = (result, { close = false } = {}) => {
    if (!result.ok) {
      statusLine.textContent = result.message || 'The choice could not be saved.';
      statusLine.classList.add('error-text');
      return;
    }
    savedRecord = result.record;
    statusLine.classList.remove('error-text');
    statusLine.textContent = `Saved ${formatDate(result.record.updatedAt)}. Optional processing follows these choices.`;
    savedAt.textContent = `Policy ${CONSENT_POLICY_VERSION} · saved ${formatDate(result.record.updatedAt)}`;
    if (close) setTimeout(closePanel, 240);
  };

  const accept = h('button', {
    type: 'button',
    class: 'btn primary consent-action',
    text: 'Accept all',
    onclick: () => action(acceptAllConsent({ store: undefined, source }), { close: true }),
  });
  const reject = h('button', {
    type: 'button',
    class: 'btn consent-action',
    text: 'Reject optional',
    onclick: () => action(rejectOptionalConsent({ store: undefined, source }), { close: true }),
  });
  const customize = h('button', {
    type: 'button',
    class: 'btn ghost consent-action',
    text: 'Customize preferences',
    onclick: () => {
      const first = overlay?.querySelector('input[data-consent-category="analytics"]');
      overlay?.querySelector('.consent-categories')?.classList.add('customizing');
      first?.focus?.({ preventScroll: false });
      const note = overlay?.querySelector('[data-consent-customizing]');
      if (note) note.hidden = false;
    },
  });
  const save = h('button', {
    type: 'button',
    class: 'btn primary consent-action',
    text: 'Save my choices',
    onclick: () => action(saveConsent(draft, { store: undefined, source, action: 'customize' })),
  });
  const closeBtn = h('button', {
    type: 'button',
    class: 'btn ghost consent-action',
    text: 'Close',
    onclick: closePanel,
  });

  const panel = h(
    'div',
    {
      class: 'consent-panel',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'consent-title',
      'aria-describedby': 'consent-intro',
      tabindex: '-1',
    },
    h(
      'div',
      { class: 'consent-head' },
      h('div', {}, h('span', { class: 'consent-kicker', text: 'TGG PRIVACY' }), h('h2', { id: 'consent-title', text: 'Privacy preferences' })),
      iconBtn('✕', 'Close privacy preferences', closePanel),
    ),
    h(
      'div',
      { class: 'consent-body' },
      h('p', {
        id: 'consent-intro',
        class: 'consent-intro',
        text: 'Choose what optional processing you allow. Strictly necessary storage stays on where the studio needs it. Reject optional is always as easy as Accept all, and you can reopen this panel at any time.',
      }),
      h('div', { class: 'consent-policy-row' }, savedAt, h('span', { class: 'chip', text: `policy ${CONSENT_POLICY_VERSION}` })),
      h(
        'div',
        { class: 'consent-categories', role: 'group', 'aria-label': 'Consent categories' },
        CONSENT_CATEGORIES.map((category) => categoryRow(category, draft, changed)),
      ),
      h('p', {
        class: 'consent-customizing muted tiny',
        'data-consent-customizing': '',
        hidden: true,
        text: 'Customize each optional purpose below, then choose Save my choices.',
      }),
      h('p', {
        class: 'consent-ai-note',
        text: 'AI processing: local models and the TGG Local Director never send your content to an external provider. Enabling AI processing does not authorise charges or a paid provider; those remain separately disabled unless an administrator enables them.',
      }),
      statusLine,
    ),
    h('div', { class: 'consent-actions' }, accept, reject, customize, save, closeBtn),
  );

  overlay = h('div', { class: 'consent-backdrop', 'aria-hidden': 'false' }, panel);
  previousFocus = document.activeElement;
  overlay.addEventListener('pointerdown', (event) => {
    if (event.target === overlay) closePanel();
  });
  keyHandler = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePanel();
      return;
    }
    if (event.key === 'Tab') trapFocus(event, panel);
  };
  document.addEventListener('keydown', keyHandler);
  document.body.appendChild(overlay);
  requestAnimationFrame(() => {
    if (!overlay) return;
    overlay.classList.add('in');
    focusFirst(panel);
    document.getElementById('revisit-consent-button')?.classList.add('open');
  });
  return overlay;
}

export function installRevisitConsent(target = typeof document !== 'undefined' ? document.body : null) {
  if (!target) return { ok: false, message: 'No document body is available.' };
  withdrawUnrecordedLegacyAnalytics();
  let dock = document.getElementById('revisit-consent-dock');
  if (!dock) {
    const status = consentStatus();
    const button = h(
      'button',
      {
        id: 'revisit-consent-button',
        type: 'button',
        class: 'privacy-btn',
        'aria-haspopup': 'dialog',
        'aria-label': 'Revisit Consent — open privacy preferences',
        title: status.decided ? 'Review or change your privacy choices' : 'Choose optional privacy preferences',
        onclick: () => openRevisitConsent({ source: 'TGG Creative Universe' }),
      },
      h('span', { class: 'privacy-lock', 'aria-hidden': 'true', text: '◈' }),
      h('span', { text: 'Revisit Consent' }),
      h('span', { class: `privacy-dot ${status.decided ? 'saved' : ''}`, 'aria-hidden': 'true' }),
    );
    dock = h('div', { id: 'revisit-consent-dock', class: 'privacy-dock' }, button);
    target.appendChild(dock);
  }
  return { ok: true, dock, button: document.getElementById('revisit-consent-button') };
}

export { closePanel as closeRevisitConsent };
