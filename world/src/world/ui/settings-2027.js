/**
 * TGG World 2027 — Settings & Accessibility.
 *
 * A console system panel, not a preferences page: one rail of sections, one
 * column of large rows and a live miniature of the HUD that answers every
 * change immediately. The panel never owns the save; it reports each change to
 * `onChange(key, value)` and lets the caller persist it through the ordinary
 * save writer.
 */
import { h } from '../../ui/dom.js';
import { DISPLAY_PROFILES, effectiveDisplayProfile } from '../display.js';
import { SKY_PREVIEWS, skyPreview } from '../world-clock.js';
import './settings-2027.css';

const SECTIONS = [
  {
    id: 'display',
    index: '01',
    label: 'Display',
    kicker: 'The frame',
    title: 'DISPLAY',
    blurb: 'How much screen the world gets, and how large the interface sits on it.',
  },
  {
    id: 'audio',
    index: '02',
    label: 'Audio',
    kicker: 'The room',
    title: 'AUDIO',
    blurb: 'One mix, cue-led. The city keeps its own level under the score.',
  },
  {
    id: 'accessibility',
    index: '03',
    label: 'Accessibility',
    kicker: 'The player',
    title: 'ACCESSIBILITY',
    blurb: 'Text, motion and subtitles. Nothing here changes the game rules.',
  },
  {
    id: 'controls',
    index: '04',
    label: 'Controls',
    kicker: 'The hands',
    title: 'CONTROLS',
    blurb: 'Look speed, road rules and the keys this build actually listens for.',
  },
  {
    id: 'data',
    index: '05',
    label: 'Data',
    kicker: 'The career',
    title: 'DATA',
    blurb: 'This device, this slot, and the moment you last wrote it.',
  },
];

const DISPLAY_CHOICES = [
  { id: 'auto', label: 'Auto', note: 'Match this screen' },
  { id: 'tv', label: 'TV', note: 'Big screen, larger UI' },
  { id: 'desktop', label: 'Desktop', note: 'Wide, native scale' },
  { id: 'mobile', label: 'Mobile', note: 'Touch layout' },
  { id: 'performance', label: 'Performance', note: 'Leaner draw' },
];

const CONTROL_KEYS = [
  { keys: 'W A S D', line: 'Walk / drive' },
  { keys: 'Shift', line: 'Sprint' },
  { keys: 'E', line: 'Interact, confirm a prompt' },
  { keys: 'C', line: 'Cycle the vehicle camera' },
  { keys: 'P', line: 'Phone' },
  { keys: 'M', line: 'World map' },
  { keys: 'Esc', line: 'Pause, back' },
];

const fmtMoney = (value) => `$${Math.max(0, Math.round(Number(value) || 0)).toLocaleString('en-US')}`;

function readSettings(save) {
  return { ...(save?.settings || {}) };
}

function formatDate(value) {
  if (!value) return 'Not written yet';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not written yet';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** 0 is the saved "auto" convention; anything above it is a real 0.8–1.5 scale. */
function scaleToSlider(value) {
  const n = Number(value) || 0;
  if (n < 0.8) return 0;
  return Math.round(((n - 0.8) / 0.7) * 100);
}

function sliderToScale(value) {
  const n = Number(value) || 0;
  if (n <= 0) return 0;
  return Math.round((0.8 + (n / 100) * 0.7) * 100) / 100;
}

export function openSettings({ save = null, onChange, onClose } = {}) {
  const settings = readSettings(save);
  const baseName = save?.profile?.name || null;
  let section = 'display';
  let destroyed = false;
  let returnFocus = typeof document !== 'undefined' ? document.activeElement : null;

  const root = h('div', {
    class: 'tgg-settings-root',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': 'Settings and accessibility',
  });

  const brand = h(
    'div',
    { class: 'tgg-set-brand' },
    h('span', { class: 'tgg-set-mark', text: 'TGG' }),
    h(
      'div',
      { class: 'tgg-set-brand-copy' },
      h('strong', { text: 'TGG WORLD' }),
      h('em', { text: '2027 · SYSTEM' }),
    ),
  );

  const slot = h('span', {
    class: 'tgg-set-slot',
    text: baseName ? `${baseName} · Slot 01` : 'No career loaded',
  });

  const closeBtn = h('button', {
    class: 'tgg-set-close',
    type: 'button',
    'aria-label': 'Close settings',
    text: 'CLOSE ✕',
    onclick: () => close(),
  });

  const top = h(
    'header',
    { class: 'tgg-set-top' },
    brand,
    h('span', { class: 'tgg-set-top-rule', 'aria-hidden': 'true' }),
    h('span', { class: 'tgg-set-kicker', text: 'SYSTEM SETTINGS' }),
    h('span', { class: 'tgg-set-top-spacer' }),
    slot,
    closeBtn,
  );

  /* --------------------------------------------------------------- rail --- */

  const railButtons = new Map();
  const rail = h(
    'nav',
    { class: 'tgg-set-rail', role: 'tablist', 'aria-label': 'Settings sections', 'aria-orientation': 'vertical' },
    ...SECTIONS.map((entry) => {
      const button = h(
        'button',
        {
          class: 'tgg-set-rail-item',
          type: 'button',
          role: 'tab',
          id: `tgg-set-tab-${entry.id}`,
          'aria-selected': 'false',
          'aria-controls': 'tgg-set-panel',
          dataset: { section: entry.id },
          onclick: () => select(entry.id),
        },
        h('span', { class: 'tgg-set-rail-index', text: entry.index }),
        h('span', { class: 'tgg-set-rail-copy' }, h('strong', { text: entry.label }), h('em', { text: entry.kicker })),
        h('span', { class: 'tgg-set-rail-go', 'aria-hidden': 'true', text: '›' }),
      );
      button.addEventListener('keydown', (event) => {
        if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const ids = SECTIONS.map((item) => item.id);
        const index = ids.indexOf(section);
        let next = index;
        if (event.key === 'ArrowUp') next = index === 0 ? ids.length - 1 : index - 1;
        if (event.key === 'ArrowDown') next = index === ids.length - 1 ? 0 : index + 1;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = ids.length - 1;
        select(ids[next]);
        railButtons.get(ids[next])?.focus?.();
      });
      railButtons.set(entry.id, button);
      return button;
    }),
  );

  /* -------------------------------------------------------------- panel --- */

  const panelHead = h('div', { class: 'tgg-set-panel-head' });
  const panelRows = h('div', { class: 'tgg-set-rows' });
  const panel = h(
    'main',
    { class: 'tgg-set-panel', id: 'tgg-set-panel', role: 'tabpanel', 'aria-labelledby': 'tgg-set-tab-display' },
    panelHead,
    panelRows,
  );

  const preview = h('aside', { class: 'tgg-set-preview', 'aria-label': 'Live interface preview' });

  const body = h('div', { class: 'tgg-set-body' }, rail, panel, preview);

  const ledger = h('span', {
    class: 'tgg-set-ledger',
    text: 'Changes apply immediately and are written with the career.',
  });
  const saveBtn = h('button', {
    class: 'tgg-set-action primary',
    type: 'button',
    text: 'Save now',
    onclick: () => {
      emit('__save', true);
      saveBtn.textContent = 'Saved ✓';
      saveBtn.classList.add('is-done');
      setTimeout(() => {
        if (destroyed) return;
        saveBtn.textContent = 'Save now';
        saveBtn.classList.remove('is-done');
      }, 1400);
    },
  });
  const foot = h(
    'footer',
    { class: 'tgg-set-foot' },
    ledger,
    h(
      'div',
      { class: 'tgg-set-foot-actions' },
      h('span', { class: 'tgg-set-hint' }, h('b', { text: 'ESC' }), ' back'),
      saveBtn,
      h('button', { class: 'tgg-set-action', type: 'button', text: 'Back to game', onclick: () => close() }),
    ),
  );

  root.append(
    h('div', { class: 'tgg-set-ground', 'aria-hidden': 'true' }),
    h('div', { class: 'tgg-set-glow', 'aria-hidden': 'true' }),
    top,
    body,
    foot,
  );
  document.body.appendChild(root);
  document.body.classList.add('tgg-settings-open');

  /* ------------------------------------------------------------- helpers --- */

  function emit(key, value) {
    if (key === '__save') {
      onChange?.('__save', true);
      return;
    }
    settings[key] = value;
    onChange?.(key, value);
    refreshPreview();
  }

  function currentBool(key, fallback = true) {
    return settings[key] === undefined ? fallback : !!settings[key];
  }

  function toggleRow({ id, label, note, value, fallback = true }) {
    const on = value === undefined ? currentBool(id, fallback) : !!value;
    const knob = h('span', { class: 'tgg-set-switch-track' }, h('i'));
    const button = h(
      'button',
      {
        class: `tgg-set-switch ${on ? 'is-on' : ''}`,
        type: 'button',
        role: 'switch',
        'aria-checked': on ? 'true' : 'false',
        'aria-label': label,
        dataset: { setting: id },
        onclick: () => {
          const next = button.getAttribute('aria-checked') !== 'true';
          button.setAttribute('aria-checked', next ? 'true' : 'false');
          button.classList.toggle('is-on', next);
          emit(id, next);
        },
      },
      h('span', { class: 'tgg-set-switch-label', text: on ? 'ON' : 'OFF' }),
      knob,
    );
    return h(
      'div',
      { class: 'tgg-set-row' },
      h(
        'div',
        { class: 'tgg-set-row-copy' },
        h('span', { class: 'tgg-set-row-label', text: label }),
        note ? h('span', { class: 'tgg-set-row-note', text: note }) : null,
      ),
      h('div', { class: 'tgg-set-control' }, button),
    );
  }

  function segmentedRow({ id, label, note, choices, value }) {
    const group = h('div', { class: 'tgg-set-seg', role: 'radiogroup', 'aria-label': label });
    const buttons = choices.map((choice) => {
      const active = choice.id === value;
      const button = h(
        'button',
        {
          class: `tgg-set-seg-item ${active ? 'is-on' : ''}`,
          type: 'button',
          role: 'radio',
          'aria-checked': active ? 'true' : 'false',
          title: choice.note || '',
          dataset: { value: choice.id },
          onclick: () => {
            pick(choice.id);
          },
        },
        h('strong', { text: choice.label }),
        h('em', { text: choice.note || '' }),
      );
      button.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        const index = choices.findIndex((entry) => entry.id === value);
        const next = event.key === 'ArrowRight' ? (index + 1) % choices.length : (index - 1 + choices.length) % choices.length;
        pick(choices[next].id);
        group.querySelectorAll('.tgg-set-seg-item')[next]?.focus?.();
      });
      return button;
    });
    function pick(next) {
      value = next;
      buttons.forEach((button) => {
        const active = button.dataset.value === next;
        button.classList.toggle('is-on', active);
        button.setAttribute('aria-checked', active ? 'true' : 'false');
      });
      emit(id, next);
    }
    group.append(...buttons);
    return h(
      'div',
      { class: 'tgg-set-row is-stacked' },
      h(
        'div',
        { class: 'tgg-set-row-copy' },
        h('span', { class: 'tgg-set-row-label', text: label }),
        note ? h('span', { class: 'tgg-set-row-note', text: note }) : null,
      ),
      h('div', { class: 'tgg-set-control wide' }, group),
    );
  }

  function meterRow({ label, note, value, max = 10, readout }) {
    const cells = [];
    for (let i = 0; i < max; i += 1) {
      cells.push(h('i', { class: i < value ? 'is-on' : '' }));
    }
    return h(
      'div',
      { class: 'tgg-set-row' },
      h(
        'div',
        { class: 'tgg-set-row-copy' },
        h('span', { class: 'tgg-set-row-label', text: label }),
        note ? h('span', { class: 'tgg-set-row-note', text: note }) : null,
      ),
      h('div', { class: 'tgg-set-control' }, h('span', { class: 'tgg-set-readout', text: readout }), h('span', { class: 'tgg-set-meter' }, ...cells)),
    );
  }

  function sliderRow({ id, label, note, min, max, step, value, format, toSetting }) {
    const output = h('output', { class: 'tgg-set-slider-value', text: format(value) });
    const input = h('input', {
      class: 'tgg-set-range',
      type: 'range',
      min,
      max,
      step,
      value,
      'aria-label': label,
      dataset: { setting: id },
      oninput: (event) => {
        const raw = Number(event.target.value);
        output.textContent = format(raw);
        // The slider works in whole units so keyboard steps stay predictable;
        // the save receives the real value the game reads.
        emit(id, toSetting ? toSetting(raw) : raw);
      },
    });
    return h(
      'div',
      { class: 'tgg-set-row' },
      h(
        'div',
        { class: 'tgg-set-row-copy' },
        h('span', { class: 'tgg-set-row-label', text: label }),
        note ? h('span', { class: 'tgg-set-row-note', text: note }) : null,
      ),
      h('div', { class: 'tgg-set-control wide' }, output, input),
    );
  }

  function infoRow({ label, value, note }) {
    return h(
      'div',
      { class: 'tgg-set-row is-info' },
      h(
        'div',
        { class: 'tgg-set-row-copy' },
        h('span', { class: 'tgg-set-row-label', text: label }),
        note ? h('span', { class: 'tgg-set-row-note', text: note }) : null,
      ),
      h('div', { class: 'tgg-set-control' }, h('span', { class: 'tgg-set-readout strong', text: value })),
    );
  }

  function groupLabel(text) {
    return h('div', { class: 'tgg-set-group' }, h('span', { text }), h('i'));
  }

  /* -------------------------------------------------------------- render --- */

  function renderPanel() {
    const entry = SECTIONS.find((item) => item.id === section) || SECTIONS[0];
    panelHead.innerHTML = '';
    panelHead.append(
      h('span', { class: 'tgg-set-panel-kicker', text: entry.kicker }),
      h('h1', { class: 'tgg-set-panel-title', text: entry.title }),
      h('p', { class: 'tgg-set-panel-blurb', text: entry.blurb }),
    );
    panelRows.innerHTML = '';
    for (const button of railButtons.values()) {
      const active = button.dataset.section === section;
      button.classList.toggle('is-on', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    panel.setAttribute('aria-labelledby', `tgg-set-tab-${entry.id}`);

    if (section === 'display') {
      panelRows.append(
        groupLabel('PRESENTATION'),
        segmentedRow({
          id: 'displayProfile',
          label: 'Display profile',
          note: 'Auto reads this screen. Explicit choices win at every resize.',
          choices: DISPLAY_CHOICES.map((choice) => ({ id: choice.id, label: choice.label, note: choice.note })),
          value: settings.displayProfile && DISPLAY_PROFILES[settings.displayProfile] ? settings.displayProfile : 'auto',
        }),
        sliderRow({
          id: 'uiScale',
          label: 'Interface scale',
          note: '0 is automatic. Above that, the HUD and panels scale 80–150%.',
          min: 0,
          max: 100,
          step: 1,
          value: scaleToSlider(settings.uiScale),
          format: (value) => (value <= 0 ? 'AUTO' : `${Math.round(sliderToScale(value) * 100)}%`),
          toSetting: sliderToScale,
        }),
        toggleRow({
          id: 'weatherFx',
          label: 'Weather effects',
          note: 'Rain, haze and lightning over the district.',
          value: currentBool('weatherFx'),
        }),
        toggleRow({
          id: 'cameraShake',
          label: 'Camera shake',
          note: 'Impacts and engine vibration move the camera.',
          value: currentBool('cameraShake'),
        }),
        groupLabel('TIME OF DAY'),
        segmentedRow({
          id: 'skyPreview',
          label: 'Sky preview',
          note: 'Live follows the city clock. Other choices preview lighting without changing career time or schedules.',
          choices: SKY_PREVIEWS,
          value: skyPreview(settings.skyPreview).id,
        }),
        groupLabel('DESKTOP LIGHTING'),
        toggleRow({ id:'realisticLighting',label:'Realistic lighting',
          note:'Opt in to local wet-surface reflections on supported desktop GPUs; Mobile Low stays unchanged.',
          value:currentBool('realisticLighting',false) }),
        toggleRow({ id:'nextgenBloom',label:'Subtle bloom',
          note:'Gentle spill from stage lights, Studio 808 neon and headlights on High and Ultra.',
          value:currentBool('nextgenBloom',true) }),
        toggleRow({ id:'nextgenDepth',label:'Cinematic depth of field',
          note:'Softens the background on supported cinematic views. Off on Mobile Low and with Reduced motion.',
          value:currentBool('nextgenDepth',false) }),
        groupLabel('CURRENT OUTPUT'),
        infoRow({
          label: 'Resolved for this screen',
          value: labelFor(settings.displayProfile),
          note: 'Auto resolves from the viewport and pointer type when the world mounts.',
        }),
      );
    } else if (section === 'audio') {
      panelRows.append(
        groupLabel('MIX'),
        toggleRow({ id: 'sound', label: 'Master sound', note: 'Cues, engine, ambience and the score.', value: currentBool('sound') }),
        meterRow({
          label: 'Audio buses',
          note: 'This build mixes one bus; the meter is the live output ceiling.',
          value: currentBool('sound') ? 7 : 0,
          readout: currentBool('sound') ? 'ACTIVE' : 'MUTED',
        }),
        groupLabel('WHEN THE CITY SPEAKS'),
        infoRow({ label: 'Dialogue', value: 'Subtitles only', note: 'Voiced lines are not in this build; subtitles carry them.' }),
        infoRow({ label: 'Spatial hinting', value: 'Stereo pan', note: 'Traffic and pedestrians pan with the camera.' }),
      );
    } else if (section === 'accessibility') {
      panelRows.append(
        groupLabel('READING THE SCREEN'),
        toggleRow({ id: 'largeText', label: 'Large text', note: 'Enlarges body copy in menus, the phone and overlays.', value: currentBool('largeText') }),
        toggleRow({ id: 'subtitles', label: 'Subtitles', note: 'Speaker and line for every spoken beat.', value: currentBool('subtitles') }),
        groupLabel('MOTION'),
        toggleRow({
          id: 'reducedMotion',
          label: 'Reduced motion',
          note: 'Stops the menu flyover, camera drift and transition wipes.',
          value: currentBool('reducedMotion'),
        }),
        infoRow({
          label: 'Focus visibility',
          value: 'Gold bracket',
          note: 'Game-native focus rings are always on and follow the keyboard and controller.',
        }),
        groupLabel('TEXT AT 150%'),
        h('p', {
          class: 'tgg-set-sample',
          text: 'The city waits. Your career, your cars and this exact moment are held where you left them.',
        }),
      );
    } else if (section === 'controls') {
      panelRows.append(
        groupLabel('CAMERA'),
        sliderRow({
          id: 'lookSensitivity',
          label: 'Look sensitivity',
          note: 'Camera and on-foot turn speed. 1.0 is the tuned default.',
          min: 40,
          max: 200,
          step: 5,
          value: Math.round((Number(settings.lookSensitivity) || 1) * 100),
          format: (value) => `${(Number(value) / 100).toFixed(2)}×`,
          toSetting: (value) => Math.round((Number(value) / 100) * 100) / 100,
        }),
        groupLabel('DRIVING'),
        toggleRow({
          id: 'trafficLaws',
          label: 'Traffic laws',
          note: 'Red lights and lane discipline matter while you drive.',
          value: currentBool('trafficLaws'),
        }),
        groupLabel('KEYS THIS BUILD LISTENS FOR'),
        h(
          'ul',
          { class: 'tgg-set-keys' },
          ...CONTROL_KEYS.map((row) =>
            h('li', {}, h('b', { text: row.keys }), h('span', { text: row.line })),
          ),
        ),
      );
    } else {
      const summary = save?.profile || {};
      const progress = save?.progress || {};
      panelRows.append(
        groupLabel('CAREER SLOT'),
        infoRow({ label: 'Player', value: summary.name || 'No career', note: summary.careerLabel || 'Start a life to write a slot' }),
        infoRow({ label: 'Level', value: `LV ${progress.level || 1}`, note: summary.rank || 'Unranked' }),
        infoRow({
          label: 'Missions cleared',
          value: String((progress.missionsCompleted || []).length),
          note: 'First clears only; replays do not add to this count.',
        }),
        infoRow({ label: 'Cash', value: fmtMoney(summary.cash), note: 'Held in the active slot.' }),
        groupLabel('THIS DEVICE'),
        infoRow({ label: 'Last write', value: formatDate(save?.modified), note: 'Local browser storage, slot 1.' }),
        infoRow({ label: 'Build', value: '2027.1', note: 'TGG World · Meridian slice' }),
        h('p', {
          class: 'tgg-set-note',
          text: 'Saves are local to this browser. There is one slot; starting a new life replaces it after you confirm.',
        }),
      );
    }
  }

  function labelFor(profile) {
    const id = profile && DISPLAY_PROFILES[profile] ? profile : 'auto';
    const resolved = effectiveDisplayProfile(id);
    const chosen = DISPLAY_PROFILES[id]?.label || 'Auto';
    return id === 'auto' ? `Auto → ${resolved}` : chosen;
  }

  /* ------------------------------------------------------------- preview --- */

  function refreshPreview() {
    const large = currentBool('largeText', false);
    const calm = currentBool('reducedMotion', false);
    const scale = Number(settings.uiScale) > 0 ? Number(settings.uiScale) : 1;
    preview.style.setProperty('--set-preview-scale', String(Math.min(1.45, Math.max(0.85, scale))));
    preview.classList.toggle('is-large-text', large);
    preview.classList.toggle('is-calm', calm);
    const name = save?.profile?.name || 'Newcomer';
    const cash = fmtMoney(save?.profile?.cash);
    const mission = save?.progress?.missionsCompleted?.length ? 'Meridian after dark' : 'Moving Day';
    const body = preview.querySelector('.tgg-set-preview-body');
    if (!body) return;
    body.innerHTML = '';
    body.append(
      h(
        'div',
        { class: 'tgg-set-prev-objective' },
        h('span', { class: 'tgg-set-prev-kicker', text: 'OBJECTIVE' }),
        h('strong', { text: mission }),
        h('span', { class: 'tgg-set-prev-line', text: 'Read Imani’s note, then step outside.' }),
      ),
      h(
        'div',
        { class: 'tgg-set-prev-stat' },
        h('span', { class: 'tgg-set-prev-kicker', text: 'CASH' }),
        h('strong', { text: cash }),
        h('em', { text: name }),
      ),
      h(
        'div',
        { class: 'tgg-set-prev-map' },
        h('span', { class: 'tgg-set-prev-kicker', text: 'MERIDIAN' }),
        h('i', { class: 'tgg-set-prev-road road-a' }),
        h('i', { class: 'tgg-set-prev-road road-b' }),
        h('i', { class: 'tgg-set-prev-road road-c' }),
        h('b', { class: 'tgg-set-prev-pin' }),
      ),
      h(
        'div',
        { class: 'tgg-set-prev-prompt' },
        h('b', { text: 'E' }),
        h('span', { text: 'Get out of bed' }),
      ),
    );
  }

  function renderPreview() {
    preview.innerHTML = '';
    preview.append(
      h(
        'div',
        { class: 'tgg-set-preview-head' },
        h('span', { class: 'tgg-set-prev-kicker', text: 'LIVE PREVIEW' }),
        h('span', { class: 'tgg-set-preview-live' }, h('i'), 'RUNNING'),
      ),
      h(
        'div',
        { class: 'tgg-set-preview-frame' },
        h('span', { class: 'tgg-set-prev-scan', 'aria-hidden': 'true' }),
        h('div', { class: 'tgg-set-preview-body' }),
      ),
      h('p', {
        class: 'tgg-set-preview-foot',
        text: 'A live miniature of the in-game HUD. Scale, large text and motion settings apply here first.',
      }),
    );
    refreshPreview();
  }

  function select(id) {
    section = id;
    renderPanel();
    textAndMotion();
  }

  function textAndMotion() {
    root.classList.toggle('is-large-text', currentBool('largeText', false));
    root.classList.toggle('is-calm', currentBool('reducedMotion', false));
  }

  /* -------------------------------------------------------------- events --- */

  function close() {
    if (destroyed) return;
    destroyed = true;
    document.removeEventListener('keydown', onKey, true);
    document.body.classList.remove('tgg-settings-open');
    root.remove();
    returnFocus?.focus?.();
    onClose?.();
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...root.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex="0"]')].filter(
      (el) => el.getClientRects().length > 0,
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
  }

  document.addEventListener('keydown', onKey, true);

  renderPanel();
  renderPreview();
  textAndMotion();
  requestAnimationFrame(() => closeBtn.focus?.());

  return {
    root,
    close,
    get section() {
      return section;
    },
  };
}
