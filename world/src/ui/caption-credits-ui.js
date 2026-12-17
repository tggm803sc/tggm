import { btn, h } from './dom.js';
import {
  addCaptionToFilm, captionShotOptions, captionTime, exportFilmCredits, exportFilmWebVtt,
  normalizeCredits, resolveCaptionCues,
} from '../film/caption-credits.mjs';
import './caption-credits.css';

export function openCaptionCreditsStudio(film, { commit, download, filename }) {
  if (document.querySelector('.caption-credits-dialog[open]')) return;
  const rows = h('ol', { 'aria-label': 'Authored captions' });
  const credits = h('ol', { 'aria-label': 'Authored credits' });
  const status = h('p', { class: 'muted', role: 'status', 'aria-live': 'polite' });
  const shot = h('select', { class: 'select' });
  const inTime = h('input', { class: 'input', type: 'number', min: 0, step: 0.001, required: true, value: '0' });
  const outTime = h('input', { class: 'input', type: 'number', min: 0.001, step: 0.001, required: true });
  const caption = h('textarea', { class: 'input', rows: 2, maxlength: 220, required: true });
  const role = h('input', { class: 'input', maxlength: 65, required: true });
  const name = h('input', { class: 'input', maxlength: 90, required: true });
  const addCue = h('button', { class: 'btn primary', type: 'submit', text: 'Add caption' });
  const announce = (text) => { status.textContent = text; };
  const field = (label, input) => h('label', { class: 'field' }, h('span', { class: 'field-label', text: label }), input);
  const captionButton = btn('Export WebVTT', () => {
    try {
      download(new Blob([exportFilmWebVtt(film)], { type: 'text/vtt;charset=utf-8' }), filename + '.vtt');
      announce('Caption sidecar saved. The video is unchanged.');
    } catch (error) { announce(error.message); }
  });
  const creditButton = btn('Export credits text', () => {
    try {
      download(new Blob([exportFilmCredits(film)], { type: 'text/plain;charset=utf-8' }), filename + '-credits.txt');
      announce('Credits text saved. The video is unchanged.');
    } catch (error) { announce(error.message); }
  });
  let options = [];
  function syncShotTime() {
    const active = options.find((row) => row.id === shot.value);
    const available = active ? (active.endMs - active.startMs) / 1000 : 0;
    inTime.max = String(available);
    outTime.max = String(available);
    inTime.value = '0';
    outTime.value = available ? String(Math.min(available, 2)) : '';
    addCue.disabled = !active;
  }
  function render() {
    options = captionShotOptions(film);
    if (shot.options.length === 0) {
      for (const item of options) shot.append(new Option(item.name, item.id));
      syncShotTime();
    }
    rows.replaceChildren();
    credits.replaceChildren();
    const cues = Array.isArray(film.captionCues) ? film.captionCues : [];
    const names = Array.isArray(film.creditRows) ? film.creditRows : [];
    cues.forEach((cue, index) => {
      let time = 'Needs retiming';
      try {
        const [solved] = resolveCaptionCues(film, [cue]);
        time = captionTime(solved.startMs) + ' → ' + captionTime(solved.endMs);
      } catch { /* Keep a stale caption visible so that it can be removed. */ }
      const title = options.find((entry) => entry.id === cue?.shotId)?.name || 'Removed shot';
      rows.append(h('li', {},
        h('span', { text: title + ' · ' + time + ' · ' + (cue?.text || '') }),
        btn('Remove caption ' + (index + 1), () => {
          film.captionCues = cues.filter((_, i) => i !== index);
          commit('Remove film caption');
          render();
          announce('Caption removed.');
        })));
    });
    names.forEach((credit, index) => {
      credits.append(h('li', {},
        h('span', { text: (credit?.role || '') + ' — ' + (credit?.name || '') }),
        btn('Remove credit ' + (index + 1), () => {
          film.creditRows = names.filter((_, i) => i !== index);
          commit('Remove film credit');
          render();
          announce('Credit removed.');
        })));
    });
    if (!cues.length) rows.append(h('li', { class: 'muted', text: 'No captions added.' }));
    if (!names.length) credits.append(h('li', { class: 'muted', text: 'No credits added.' }));
    captionButton.disabled = cues.length === 0;
    creditButton.disabled = names.length === 0;
  }
  shot.addEventListener('change', syncShotTime);
  const addCaptionForm = h('form', {
    onsubmit: (event) => {
      event.preventDefault();
      try {
        film.captionCues = addCaptionToFilm(film, {
          shotId: shot.value, inSeconds: inTime.valueAsNumber, outSeconds: outTime.valueAsNumber, text: caption.value,
        });
        commit('Add film caption');
        caption.value = '';
        render();
        announce('Caption added to the edit.');
      } catch (error) { announce(error.message); }
    },
  }, field('Shot for caption', shot), field('Caption starts in shot (seconds)', inTime),
  field('Caption ends in shot (seconds)', outTime), field('Caption text', caption), addCue);
  const addCreditForm = h('form', {
    onsubmit: (event) => {
      event.preventDefault();
      try {
        film.creditRows = normalizeCredits([...(film.creditRows ?? []), { role: role.value, name: name.value }]);
        commit('Add film credit');
        role.value = '';
        name.value = '';
        render();
        announce('Credit added to the edit.');
      } catch (error) { announce(error.message); }
    },
  }, field('Credit role', role), field('Credit name', name), h('button', { type: 'submit', class: 'btn primary', text: 'Add credit' }));
  const dialog = h('dialog', { class: 'caption-credits-dialog', 'aria-label': 'Caption and Credits Studio' },
    h('header', {}, h('h2', { text: 'Caption and Credits Studio' }), btn('Close caption studio', () => dialog.close())),
    h('p', { class: 'muted', text: 'Write captions against shot times and enter approved credits. Export local sidecar files; this does not change a video or claim accessibility review.' }),
    h('section', {}, h('h3', { text: 'Captions' }), addCaptionForm, rows, captionButton),
    h('section', {}, h('h3', { text: 'Credits' }), addCreditForm, credits, creditButton), status);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  render();
  if (!options.length) announce('Add a shot in Film before authoring captions.');
  document.body.append(dialog);
  dialog.showModal();
}
