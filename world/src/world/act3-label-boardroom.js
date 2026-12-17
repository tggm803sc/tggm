import { h } from '../ui/dom.js';
import {
  ACT3_ADVANCE_CHOICES, ACT3_CONTROL_OPTIONS, ACT3_DISTRIBUTOR, ACT3_INDEPENDENT,
  ACT3_LABEL_ROUNDS, ACT3_MAJOR_CHANNEL, ACT3_ROYALTY_CHOICES,
  act3CreativeControl, act3MajorMasterError, readAct3Label,
} from './act3-label.js';
import { readMusic } from './releases.js';

const attr = (value) => ({ 'data-act3-focus': value });
const credit = (amount) => `$${Number(amount).toLocaleString('en-US')}`;
const action = (text, onclick, props = {}) => h('button', { type: 'button', text, onclick, ...props });

function optionPicker(label, id, value, values) {
  const picker = h('select', { 'aria-label': label, 'data-act3-field': id },
    values.map(({ id: option, text }) => h('option', { value: option, text })));
  picker.value = String(value);
  return { picker, row: h('label', {}, h('span', { text: label }), picker) };
}

function contract(terms) {
  return h('dl', { class: 'w-atlas-terms' },
    h('div', {}, h('dt', { text: 'Your royalties' }), h('dd', { text: `${terms.royaltyPct}%` })),
    h('div', {}, h('dt', { text: 'Creative control' }), h('dd', { text: act3CreativeControl(terms.creativeControl)?.label || 'Unavailable' })),
    h('div', {}, h('dt', { text: 'In-game advance' }), h('dd', { text: credit(terms.advance) })),
  );
}

/** The existing scene/phone anchor supplies a save. The modal is a deal
 * table, not a separate profile, renderer, payment screen or game server. */
export function mountAct3LabelBoardroom({
  root = document.body, save, onAction, onRelease, onClose,
} = {}) {
  let current = save;
  let closed = false;
  let pending = false;
  let confirming = null;
  let chosenTrackId = null;
  const before = document.activeElement;
  const content = h('div', { class: 'w-atlas-content' });
  const feedback = h('p', { class: 'w-atlas-feedback', role: 'status', 'aria-live': 'polite' });
  const exit = action('Leave boardroom', close, { class: 'w-atlas-exit' });
  const dialog = h('dialog', {
    class: 'w-atlas-boardroom', 'aria-label': 'Label distribution boardroom', 'data-act3-boardroom': '',
  },
  h('header', {},
    h('div', {}, h('small', { text: 'ACT III / DISTRIBUTION' }), h('h2', { text: 'Executive Boardroom' })),
    exit,
  ),
  h('div', { class: 'w-atlas-room', 'aria-hidden': 'true' },
    h('span', { class: 'w-atlas-glass' }), h('span', { class: 'w-atlas-city' }),
    h('span', { class: 'w-atlas-table' }),
    h('span', { class: 'w-atlas-mark', text: 'ATLAS HOUSE / BOARDROOM 03' }),
  ),
  content, feedback);

  function close() {
    if (closed) return;
    closed = true;
    if (dialog.open) dialog.close();
    dialog.remove();
    if (before?.isConnected) before.focus?.({ preventScroll: true });
    onClose?.();
  }

  async function apply(handler, payload, refocus) {
    if (pending || closed) return;
    pending = true;
    dialog.setAttribute('aria-busy', 'true');
    try {
      const result = await handler?.(payload);
      if (closed) return;
      if (result?.save) current = result.save;
      if (result?.ok) {
        confirming = null;
        render(refocus);
      }
      feedback.textContent = result?.message || result?.reason || result?.line || 'Could not update the deal sheet.';
    } catch {
      if (!closed) feedback.textContent = 'The boardroom could not save that move. Check the offer and try again.';
    } finally {
      pending = false;
      dialog.removeAttribute('aria-busy');
    }
  }

  function beginConfirm(path) {
    confirming = path;
    feedback.textContent = '';
    render('confirm');
  }

  function render(focusId) {
    const state = readAct3Label(current);
    dialog.dataset.labelStatus = state.status;
    dialog.dataset.round = String(state.round);
    if (state.status === 'unavailable') {
      content.replaceChildren(h('p', { text: 'The signed terms could not be verified. No new advances or releases are available here.' }));
      return;
    }
    if (state.deal) {
      const major = state.status === 'major';
      const releaseChannel = major ? ACT3_MAJOR_CHANNEL : 'independent';
      const tracks = readMusic(current).tracks.filter(track => track.status === 'unreleased').reverse();
      const selected = tracks.find(track => track.id === chosenTrackId) || tracks[0];
      const track = !selected ? null : optionPicker('Master to release', 'master', selected.id,
        tracks.map((row) => ({ id: row.id, text: `${row.title} · ${row.percent || 0}%` })));
      track?.picker.addEventListener('change', () => { chosenTrackId = track.picker.value; render('master'); });
      track?.picker.setAttribute('data-act3-focus', 'master');
      const error = major && selected ? act3MajorMasterError(state.deal, selected) : '';
      content.replaceChildren(
        h('h3', { text: major ? ACT3_DISTRIBUTOR : ACT3_INDEPENDENT }),
        contract(state.deal),
        h('p', { class: 'w-atlas-note', text: major
          ? `Advance remaining: ${credit(state.remaining)}. Only future Atlas House royalties go toward returning this advance. You keep your masters.`
          : 'You decide what comes out and when. All independent royalties stay with your career; prior releases keep their original terms.' }),
        h('fieldset', {}, h('legend', { text: 'Release desk' }),
          !track ? h('p', { text: 'No unreleased masters in the folder. Finish another track at Studio 808.' }) :
            [track.row, error ? h('p', { class: 'w-atlas-note', text: error }) : null,
              action('Release selected master', () => apply(onRelease, { trackId: selected.id, channel: releaseChannel }, 'master'),
                { disabled: Boolean(error), ...attr('release') })]),
      );
    } else if (confirming) {
      const indie = confirming === 'independent';
      content.replaceChildren(
        h('h3', { text: indie ? `Confirm ${ACT3_INDEPENDENT}` : 'Confirm Major Partnership' }),
        contract(indie ? { royaltyPct: 100, advance: 0, creativeControl: 'artist-final-cut' } : state.offer),
        h('p', { class: 'w-atlas-note', text: indie
          ? 'This career stays independent with full creative control and no advance. Prior releases are unchanged.'
          : 'The advance lands in your in-game wallet now. Only your royalties from future Atlas House releases repay it. Prior releases are unchanged. You keep your masters.' }),
        h('div', { class: 'w-atlas-actions' },
          action(indie ? 'Confirm Independent' : 'Sign Major Partnership',
            () => apply(onAction, { action: indie ? 'choose-independent' : 'sign-major', offerId: state.offer.id }, 'master'),
            { class: 'w-atlas-primary', ...attr('confirm') }),
          action('Back to terms', () => { confirming = null; render('independent'); }),
        ),
      );
    } else {
      const royalty = optionPicker('Artist royalty', 'royalty', state.offer.royaltyPct,
        ACT3_ROYALTY_CHOICES.map((value) => ({ id: value, text: `${value}% artist / ${100 - value}% Atlas House` })));
      const control = optionPicker('Creative control', 'creative', state.offer.creativeControl,
        ACT3_CONTROL_OPTIONS.map((row) => ({ id: row.id, text: row.label })));
      const advance = optionPicker('In-game advance', 'advance', state.offer.advance,
        ACT3_ADVANCE_CHOICES.map((value) => ({ id: value, text: credit(value) })));
      const mayCounter = state.ready && state.round < ACT3_LABEL_ROUNDS;
      content.replaceChildren(
        h('h3', { text: 'Nadia Vance · Atlas House Distribution' }),
        h('p', { class: 'w-atlas-note', text: state.ready ? state.reaction :
          'Bring one finished master scored 60% or better and the executive will talk numbers. You can choose independence now.' }),
        h('div', { class: 'w-atlas-offer' },
          h('h4', { text: state.round ? 'Current executive offer' : 'Opening executive offer' }),
          contract(state.offer),
          h('p', { class: 'w-atlas-note', text: `Rounds left: ${ACT3_LABEL_ROUNDS - state.round}. Major distribution extends reach; an advance is paid back only from major royalties.` }),
          h('p', { class: 'w-atlas-note', text: 'Artist final cut has no review minimum; shared approval needs 70%, and label approval needs 82% on a master.' }),
        ),
        mayCounter ? h('fieldset', { class: 'w-atlas-counter' },
          h('legend', { text: 'Make a counteroffer' }), royalty.row, control.row, advance.row,
          action('Send counteroffer', () => apply(onAction, {
            action: 'counter', offerId: state.offer.id,
            royaltyPct: Number(royalty.picker.value), creativeControl: control.picker.value, advance: Number(advance.picker.value),
          }, 'counter'), attr('counter'))) : null,
        h('div', { class: 'w-atlas-actions' },
          action('Accept Major Partnership', () => beginConfirm('major'), { disabled: !state.ready, ...attr('major') }),
          action('Choose 100% Independent', () => beginConfirm('independent'), { ...attr('independent') }),
        ),
      );
    }
    if (focusId) {
      (content.querySelector(`[data-act3-focus="${focusId}"]:not(:disabled)`) ||
        content.querySelector('button:not(:disabled)') || exit).focus();
    }
  }

  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  dialog.addEventListener('close', close);
  root.append(dialog);
  render();
  dialog.showModal();
  exit.focus();
  return { close };
}
