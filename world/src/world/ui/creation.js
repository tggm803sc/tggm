/**
 * Career creation: identity and appearance, background, career, confirmation.
 */
import './creation-2027.css';
import { h } from '../../ui/dom.js';
import { APPEARANCE, BACKGROUND_OPTIONS, CAREER_OPTIONS, createPlayerProfile, defaultAvatarConfig, levelForXp, validateAvatarConfig } from '../avatar-config.js';
import { createCreationPreview } from './creation-preview.js';
import { openAvatarStudio } from './avatar-studio.js';

const STEPS = [
  { id: 'look', label: 'Appearance' },
  { id: 'background', label: 'Background' },
  { id: 'origin', label: 'Origin' },
  { id: 'career', label: 'Career' },
  { id: 'confirm', label: 'Profile' },
];

/**
 * Where a life begins.
 *
 * The signature origin is Chester, South Carolina: leaving your parents' home
 * and driving to Charlotte. Meridian is here too, but it is a place you choose
 * rather than the room every career wakes up in.
 */
const ORIGIN_DEFAULTS = {
  country: 'United States',
  state: 'South Carolina',
  county: 'Chester County',
  hometown: 'Chester',
  neighborhood: 'Downtown Chester',
  destination: 'Charlotte',
  destinationState: 'North Carolina',
  background: 'leaving-home',
};

const ORIGINS = [
  {
    id: 'chester-sc',
    kicker: 'CHESTER, SOUTH CAROLINA',
    label: 'Leaving parents’ home',
    blurb: 'A bedroom, a borrowed desk and a bag by the door. Charlotte is a two-hour drive up I-77.',
    bonus: 'Family home start · first chapter is Moving Day',
    stage: 'family-home',
    origin: { ...ORIGIN_DEFAULTS },
  },
  {
    id: 'charlotte-nc',
    kicker: 'CHARLOTTE, NORTH CAROLINA',
    label: 'First apartment',
    blurb: 'You already moved. The keys are yours and the room is empty.',
    bonus: 'First apartment start · no mission attached',
    stage: 'first-apartment',
    origin: {
      ...ORIGIN_DEFAULTS,
      state: 'North Carolina',
      county: 'Mecklenburg County',
      hometown: 'Charlotte',
      neighborhood: 'NoDa',
      background: 'first-apartment',
    },
  },
  {
    id: 'meridian',
    kicker: 'MERIDIAN',
    label: 'Welcome to Meridian',
    blurb: 'The original city and its story, entered on purpose instead of by default.',
    bonus: 'Original campaign · Deadline at Gate 9 is on the board',
    stage: 'meridian',
    origin: {
      ...ORIGIN_DEFAULTS,
      state: 'North Carolina',
      county: 'Meridian County',
      hometown: 'Meridian',
      neighborhood: 'Runway',
      background: 'meridian',
    },
  },
];

const fmtMoney = (value) => `$${Math.max(0, Math.round(value || 0)).toLocaleString('en-US')}`;

/**
 * Steps whose Continue is gated on choosing a card.
 *
 * Both used to leave Continue looking enabled and silently doing nothing when
 * nothing was picked, which is a dead end for a first-time player.
 */
const CHOICE_STEPS = new Set(['background', 'origin', 'career']);

function chosenIdFor(stepId, state) {
  if (stepId === 'background') return state.backgroundId;
  if (stepId === 'origin') return state.originId;
  if (stepId === 'career') return state.careerId;
  return null;
}

/** Arrow-key travel between the cards of a choice grid. */
function wireChoiceKeys(grid) {
  grid.addEventListener('keydown', (event) => {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const cards = [...grid.querySelectorAll('.w-card-choice')];
    const index = cards.indexOf(document.activeElement);
    if (index < 0 || !cards.length) return;
    event.preventDefault();
    let target = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') target = (index + 1) % cards.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') target = (index - 1 + cards.length) % cards.length;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = cards.length - 1;
    cards[target].focus();
  });
}

const STARTING_LOOKS = [
  { id: 'casual', label: 'Bomber jacket · textured model', config: { identityId: 'casual-man-cc0', bodySource: 'licensed' } },
  { id: 'woman', label: 'Woman · customizable', config: { castOutfit: 'female-punk', bodyType: 'curvy', hair: 'curls', face: 'heart' } },
  { id: 'man', label: 'Man · customizable', config: { castOutfit: 'male-hoodie', bodyType: 'athletic', hair: 'fade', face: 'angular' } },
  { id: 'silver', label: 'Silver-haired woman', config: { castOutfit: 'female-suit', bodyType: 'lean', hair: 'lob', hairColor: 'silver', face: 'long' } },
  { id: 'silver-man', label: 'Silver-haired man', config: { castOutfit: 'male-suit', bodyType: 'broad', hair: 'side-part', hairColor: 'silver', face: 'square', facialHair: 'short-beard' } },
];

function group(title, options, activeId, onPick) {
  return h('label', { class: 'w-field' },
    h('span', { class: 'w-label', text: title }),
    h('select', { class: 'w-input', 'aria-label': title, onchange: (event) => onPick(event.target.value) },
      options.map((option) => h('option', {
        value: option.id, text: option.label, selected: option.id === activeId,
      })),
    ),
  );
}

export function mountCreation(root, { onCancel, onCreate }) {
  const state = {
    step: 0,
    // A fresh life must be able to press Continue without first solving an
    // invisible validation rule: the name field starts with a usable value.
    avatar: defaultAvatarConfig({ name: 'Jordan' }),
    backgroundId: null,
    // The signature origin is preselected; every part of it can be changed.
    originId: ORIGINS[0].id,
    careerId: null,
    error: '',
    /** Card to re-focus after the re-render that follows a selection. */
    focusChoice: null,
  };
  const screen = h('div', { class: 'w-screen w-creation w-create-2027' });
  root.appendChild(screen);
  // A live region outside the re-rendered screen. Every selection rebuilds the
  // screen's innerHTML, so an aria-live node inside it would be replaced rather
  // than updated and would never announce.
  const announce = h('p', { class: 'w-sr-only', role: 'status', 'aria-live': 'polite' });
  root.appendChild(announce);

  const previewHost = h('div', { class: 'w-create-preview' });
  const previewStatus = h('p', { class: 'w-fineprint', role: 'status' });
  const preview = createCreationPreview(previewHost, (message) => { previewStatus.textContent = message; });
  const fullFrame = h('button', { type: 'button', class: 'w-stage-control', text: 'Full body', 'aria-pressed': 'true' });
  const faceFrame = h('button', { type: 'button', class: 'w-stage-control', text: 'Close-up', 'aria-pressed': 'false' });
  function frame(close) {
    fullFrame.setAttribute('aria-pressed', String(!close));
    faceFrame.setAttribute('aria-pressed', String(close));
    preview.frame(close);
  }
  fullFrame.addEventListener('click', () => frame(false));
  faceFrame.addEventListener('click', () => frame(true));
  const previewCard = h('section', { class: 'w-create-preview-card', 'aria-label': 'Character stage' },
    previewHost,
    h('div', { class: 'w-stage-top' },
      h('span', { class: 'w-stage-label', text: 'LIVE 3D' }),
      h('div', { class: 'w-stage-control-group', role: 'group', 'aria-label': 'Camera framing' }, fullFrame, faceFrame),
    ),
    h('div', { class: 'w-stage-bottom' },
      previewStatus,
      h('div', { class: 'w-stage-control-group', role: 'group', 'aria-label': 'Rotate character' },
        h('button', { type: 'button', class: 'w-stage-control', text: 'Turn left', onclick: () => preview.turn(-Math.PI / 4) }),
        h('button', { type: 'button', class: 'w-stage-control', text: 'Turn right', onclick: () => preview.turn(Math.PI / 4) }),
      ),
    ),
  );
  let previewFrame = 0;
  let startingLook = 'casual';
  let activeControls = 'shape';

  function updatePreview() {
    cancelAnimationFrame(previewFrame);
    previewFrame = requestAnimationFrame(() => preview.update({ ...state.avatar }));
  }

  function disposePreview() {
    cancelAnimationFrame(previewFrame);
    preview.dispose();
  }

  function editLook(key, value) {
    state.avatar[key] = value;
    updatePreview();
  }

  function applyStartingLook(id) {
    const preset = STARTING_LOOKS.find((look) => look.id === id);
    if (!preset) return;
    startingLook = id;
    state.avatar = defaultAvatarConfig({
      name: state.avatar.name,
      identityId: 'studio-2026',
      bodySource: 'procedural',
      ...preset.config,
    });
    render();
    updatePreview();
  }

  function render() {
    screen.innerHTML = '';
    const step = STEPS[state.step];
    const gated = CHOICE_STEPS.has(step.id);
    const chosenId = chosenIdFor(step.id, state);
    const blocked = gated && !chosenId;
    const hintId = `w-choice-hint-${step.id}`;
    const focusAfter = state.focusChoice;
    state.focusChoice = null;
    // The five steps are a rail on the studio wall, not a row of pills in a
    // website header: the player reads progress at a glance without a browser
    // chrome wrapping the screen.
    const stepsEl = h(
      'nav',
      { class: 'w-steps', 'aria-label': 'Character creation steps' },
      STEPS.map((entry, index) =>
        h(
          'span',
          { class: `w-step ${index === state.step ? 'active' : ''} ${index < state.step ? 'done' : ''}`, 'aria-current': index === state.step ? 'step' : undefined },
          h('i', { text: index < state.step ? '✓' : String(index + 1).padStart(2, '0') }),
          h('span', { text: entry.label }),
        ),
      ),
    );

    const header = h(
      'header',
      { class: 'w-create-head' },
      h('button', { class: 'w-btn ghost w-create-back', type: 'button', text: 'Back to menu', onclick: () => { disposePreview(); onCancel(); } }),
      h(
        'div',
        { class: 'w-create-brand' },
        h('span', { class: 'w-create-monogram', text: 'TGG' }),
        h(
          'div',
          { class: 'w-create-brand-copy' },
          h('strong', { text: 'CHARACTER STUDIO' }),
          h('span', { text: 'TGG WORLD 2027 · MERIDIAN' }),
        ),
      ),
      h(
        'div',
        { class: 'w-create-meta' },
        h('span', { class: 'w-create-meta-label', text: 'STEP' }),
        h('span', { class: 'w-create-step-label', text: `${String(state.step + 1).padStart(2, '0')} / ${String(STEPS.length).padStart(2, '0')}` }),
      ),
    );

    const body = h('main', { class: 'w-create-body' });
    const form = h('div', { class: 'w-create-form' });

    if (step.id === 'look') {
      const nameInput = h('input', {
        class: 'w-input large',
        type: 'text',
        value: state.avatar.name,
        maxlength: '24',
        placeholder: 'Your name in Meridian',
        'aria-label': 'Character name',
        oninput: (event) => {
          state.avatar.name = event.target.value;
        },
      });
      form.append(
        h('h2', { class: 'w-create-title', text: 'Create your avatar' }),
        h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: 'Name' }), nameInput),
        group('Starting look', startingLook ? STARTING_LOOKS : [{ id: 'edited', label: 'Edited in Avatar Studio' }, ...STARTING_LOOKS], startingLook || 'edited', applyStartingLook),
      );
      if (state.avatar.bodySource === 'procedural') {
        const slider = (label, key) => h('label', { class: 'w-field' },
          h('span', { class: 'w-label', text: label }),
          h('input', { class: 'w-range', type: 'range', min: '0.88', max: '1.12', step: '0.01',
            value: state.avatar[key], oninput: (event) => editLook(key, Number(event.target.value)) }),
        );
        const controls = [
          ['shape', 'Body', [
            group('Build preset', APPEARANCE.bodyTypes, state.avatar.bodyType, (id) => editLook('bodyType', id)),
            group('Skin tone', APPEARANCE.skinTones, state.avatar.skin, (id) => editLook('skin', id)),
            slider('Height', 'heightScale'), slider('Build', 'buildScale'),
          ]],
          ['hair', 'Hair', [
            group('Hair style', APPEARANCE.hairStyles, state.avatar.hair, (id) => editLook('hair', id)),
            group('Hair color', APPEARANCE.hairColors, state.avatar.hairColor, (id) => editLook('hairColor', id)),
          ]],
          ['wardrobe', 'Wardrobe', [
            group('Outfit', APPEARANCE.outfits, state.avatar.outfit, (id) => {
              state.avatar.accent = APPEARANCE.outfits.find((outfit) => outfit.id === id)?.accent || state.avatar.accent;
              editLook('outfit', id);
            }),
            group('Accessory', APPEARANCE.accessories, state.avatar.accessory, (id) => editLook('accessory', id)),
          ]],
        ];
        const selectCategory = (id) => {
          activeControls = id;
          form.querySelectorAll('[data-look-panel]').forEach((panel) => { panel.hidden = panel.dataset.lookPanel !== id; });
          form.querySelectorAll('[data-look-control]').forEach((button) => {
            button.setAttribute('aria-pressed', String(button.dataset.lookControl === id));
          });
        };
        form.append(
          h('div', { class: 'w-look-nav', role: 'group', 'aria-label': 'Appearance controls' },
            controls.map(([id, label]) => h('button', {
              type: 'button', class: 'w-look-tab', text: label,
              'aria-pressed': String(activeControls === id), dataset: { lookControl: id },
              onclick: () => selectCategory(id),
            })),
          ),
          ...controls.map(([id, , fields]) => h('div', {
            class: 'w-look-fields', hidden: activeControls !== id, dataset: { lookPanel: id },
          }, fields)),
        );
      }
      form.append(
        h(
          'div',
          { class: 'w-create-extra' },
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: 'Advanced editor',
            onclick: () =>
              openAvatarStudio({
                avatar: state.avatar,
                // The studio edits the authored outfit, body and name; the
                // creation flow keeps the palette choices it already owns.
                onSave: (next) => {
                  state.avatar = { ...state.avatar, ...next };
                  startingLook = state.avatar.identityId === 'casual-man-cc0' ? 'casual' : null;
                  render();
                  updatePreview();
                },
              }),
          }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: 'Randomise look',
            onclick: () => {
              const pick = (list) => list[Math.floor(Math.random() * list.length)].id;
              const editable = STARTING_LOOKS.filter((look) => look.id !== 'casual');
              const preset = editable[Math.floor(Math.random() * editable.length)];
              startingLook = preset.id;
              state.avatar = defaultAvatarConfig({
                name: state.avatar.name,
                identityId: 'studio-2026',
                bodySource: 'procedural',
                ...preset.config,
                skin: pick(APPEARANCE.skinTones),
                hair: pick(APPEARANCE.hairStyles),
                outfit: pick(APPEARANCE.outfits),
                accessory: pick(APPEARANCE.accessories),
              });
              state.avatar.accent = APPEARANCE.outfits.find((outfit) => outfit.id === state.avatar.outfit)?.accent || state.avatar.accent;
              render();
              updatePreview();
            },
          }),
        ),
      );
    }

    if (step.id === 'background') {
      const grid = h(
        'div',
        { class: 'w-choice-grid', role: 'group', 'aria-label': 'Background options' },
        BACKGROUND_OPTIONS.map((background) => {
          const selected = state.backgroundId === background.id;
          return h(
            'button',
            {
              type: 'button',
              class: `w-card-choice ${selected ? 'active' : ''}`,
              'aria-pressed': selected ? 'true' : 'false',
              dataset: { choice: background.id },
              onclick: () => {
                state.backgroundId = background.id;
                state.focusChoice = background.id;
                announce.textContent = `${background.label} selected.`;
                render();
              },
            },
            h('span', { class: 'w-card-kicker', text: background.district.replace('-', ' ').toUpperCase() }),
            h('strong', { text: background.label }),
            h('p', { text: background.blurb }),
            h('span', { class: 'w-card-bonus', text: background.bonus }),
            h('span', { class: 'w-card-check', 'aria-hidden': 'true', text: selected ? '✓' : '' }),
          );
        }),
      );
      wireChoiceKeys(grid);
      form.append(
        h('span', { class: 'w-kicker', text: 'CHOOSE BACKGROUND' }),
        h('h2', { class: 'w-create-title', text: 'Where are you from?' }),
        h('p', { class: 'w-create-copy', text: 'Background changes your starting money, energy and the doors that open on day one.' }),
        h('p', {
          class: `w-choice-hint ${chosenId ? 'done' : ''}`,
          id: hintId,
          text: chosenId ? 'Selection saved. Continue when you are ready.' : 'Choose one card to continue.',
        }),
        grid,
      );
    }

    if (step.id === 'origin') {
      const originGrid = h(
        'div',
        { class: 'w-choice-grid', role: 'group', 'aria-label': 'Origin options' },
        ORIGINS.map((origin) => {
          const selected = state.originId === origin.id;
          return h(
            'button',
            {
              type: 'button',
              class: `w-card-choice ${selected ? 'active' : ''}`,
              'aria-pressed': selected ? 'true' : 'false',
              dataset: { choice: origin.id },
              onclick: () => {
                state.originId = origin.id;
                state.focusChoice = origin.id;
                announce.textContent = `${origin.label} selected.`;
                render();
              },
            },
            h('span', { class: 'w-card-kicker', text: origin.kicker }),
            h('strong', { text: origin.label }),
            h('p', { text: origin.blurb }),
            h('span', { class: 'w-card-bonus', text: origin.bonus }),
            h('span', { class: 'w-card-check', 'aria-hidden': 'true', text: selected ? '✓' : '' }),
          );
        }),
      );
      wireChoiceKeys(originGrid);
      form.append(
        h('span', { class: 'w-kicker', text: 'CHOOSE WHERE IT STARTS' }),
        h('h2', { class: 'w-create-title', text: 'Where does this life begin?' }),
        h('p', {
          class: 'w-create-copy',
          text: 'Chester, South Carolina is the signature start: your parents’ home, Moving Day, and a car you choose yourself.',
        }),
        h('p', {
          class: `w-choice-hint ${chosenId ? 'done' : ''}`,
          id: hintId,
          text: chosenId ? 'Selection saved. Continue when you are ready.' : 'Choose one card to continue.',
        }),
        originGrid,
      );
    }

    if (step.id === 'career') {
      const careerGrid = h(
        'div',
        { class: 'w-choice-grid careers', role: 'group', 'aria-label': 'Career options' },
        CAREER_OPTIONS.map((career) => {
          const selected = state.careerId === career.id;
          return h(
            'button',
            {
              type: 'button',
              class: `w-card-choice ${selected ? 'active' : ''}`,
              'aria-pressed': selected ? 'true' : 'false',
              dataset: { choice: career.id },
              onclick: () => {
                state.careerId = career.id;
                state.focusChoice = career.id;
                announce.textContent = `${career.label} selected.`;
                render();
              },
            },
              h('div', { class: 'w-career-head' }, h('strong', { text: career.label }), h('span', { class: 'w-career-cash', text: fmtMoney(career.startingCash) })),
              h('p', { text: career.description }),
              h(
                'div',
                { class: 'w-skill-row' },
                Object.entries(career.startingSkills).map(([skill, value]) =>
                  h('span', { class: 'w-skill' }, h('em', { text: skill }), h('i', { style: { width: `${value * 22}%` } })),
                ),
              ),
              h('span', { class: 'w-card-bonus', text: career.strength }),
              h('span', { class: 'w-card-check', 'aria-hidden': 'true', text: selected ? '✓' : '' }),
            );
        }),
      );
      wireChoiceKeys(careerGrid);
      form.append(
        h('span', { class: 'w-kicker', text: 'CHOOSE CAREER' }),
        h('h2', { class: 'w-create-title', text: 'How do you make a living?' }),
        h('p', { class: 'w-create-copy', text: 'Everything is playable later; the career decides what Meridian lets you do first.' }),
        h('p', {
          class: `w-choice-hint ${chosenId ? 'done' : ''}`,
          id: hintId,
          text: chosenId ? 'Selection saved. Continue when you are ready.' : 'Choose one career to continue.',
        }),
        careerGrid,
      );
    }

    if (step.id === 'confirm') {
      const result = createPlayerProfile({
        avatar: state.avatar,
        backgroundId: state.backgroundId,
        careerId: state.careerId,
      });
      if (!result.ok) {
        state.error = result.errors?.join(' ') || 'Something is missing.';
      } else {
        state.error = '';
        const profile = result.profile;
        const level = levelForXp(profile.xp);
        form.append(
          h('span', { class: 'w-kicker', text: 'PLAYER PROFILE' }),
          h('h2', { class: 'w-create-title', text: profile.name }),
          h('p', { class: 'w-create-copy', text: `${result.career.label} · ${result.background.label} · ${result.background.district.replace('-', ' ')}` }),
          h(
            'div',
            { class: 'w-profile-grid' },
            profileStat('Cash', fmtMoney(profile.cash)),
            profileStat('Energy', `${profile.energy}%`),
            profileStat('Reputation', profile.reputation),
            profileStat('Level', `${level.level} · ${level.title}`),
            profileStat('Contacts', profile.contacts),
            profileStat('Career', profile.careerLabel),
          ),
          h('h3', { class: 'w-create-sub', text: 'Starting skills' }),
          h(
            'div',
            { class: 'w-skill-list' },
            Object.entries(profile.skills).map(([skill, value]) =>
              h('div', { class: 'w-skill-line' }, h('span', { text: skill }), h('div', { class: 'w-skill-bar' }, h('i', { style: { width: `${Math.min(100, value * 22)}%` } })), h('strong', { text: String(value) })),
            ),
          ),
          h('p', { class: 'w-fineprint', text: 'Saves to this device. You start the life you chose; the Meridian campaign is a later, deliberate choice.' }),
        );
      }
    }

    if (state.error) form.prepend(h('div', { class: 'w-error', role: 'alert', text: state.error }));
    // The live 3D figure is the screen; the controls are a slim rail beside it.
    const stage = h('section', { class: 'w-create-stage', 'aria-label': 'Character studio stage' }, previewCard);
    const rail = h(
      'aside',
      { class: 'w-create-rail', 'aria-label': 'Character options' },
      h(
        'div',
        { class: 'w-create-rail-head' },
        h('span', { class: 'w-create-rail-kicker', text: `${step.label} · ${String(state.step + 1).padStart(2, '0')}` }),
        stepsEl,
      ),
      form,
    );
    body.append(stage, rail);

    const nextLabel = state.step === STEPS.length - 1 ? 'Start career' : 'Continue';
    const footer = h(
      'footer',
      { class: 'w-create-foot' },
      h('span', { class: 'w-fineprint', text: state.step === 0 ? 'Appearance is saved with your career.' : 'You can change graphics and motion settings in the phone.' }),
      h(
        'div',
        { class: 'w-create-actions' },
        state.step > 0 ? h('button', { class: 'w-btn', type: 'button', text: 'Back', onclick: () => { state.step -= 1; render(); } }) : null,
        h('button', {
          class: 'w-btn primary',
          type: 'button',
          text: nextLabel,
          disabled: blocked,
          'aria-disabled': blocked ? 'true' : 'false',
          'aria-describedby': gated ? hintId : undefined,
          title: blocked ? 'Choose one card to continue' : undefined,
          onclick: () => next(),
        }),
      ),
    );
    screen.append(header, body, footer);
    screen.dataset.step = step.id;

    // The whole screen is rebuilt on every selection, so focus has to be put
    // back explicitly. Without this a keyboard player is dropped to the
    // document body after each pick.
    const focusTarget = focusAfter
      ? screen.querySelector(`[data-choice="${focusAfter}"]`)
      : gated
        ? screen.querySelector('.w-card-choice')
        : null;
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  }

  function profileStat(label, value) {
    return h('div', { class: 'w-profile-stat' }, h('span', { text: label }), h('strong', { text: String(value) }));
  }

  function next() {
    const step = STEPS[state.step];
    if (step.id === 'look') {
      const check = validateAvatarConfig(state.avatar);
      if (!check.ok) {
        state.error = check.errors[0];
        render();
        return;
      }
    }
    if (step.id === 'background' && !state.backgroundId) {
      state.error = 'Choose a background to continue.';
      render();
      return;
    }
    if (step.id === 'career' && !state.careerId) {
      state.error = 'Choose a career to continue.';
      render();
      return;
    }
    if (step.id === 'confirm') {
      const picked = ORIGINS.find((origin) => origin.id === state.originId) || ORIGINS[0];
      const result = createPlayerProfile({ avatar: state.avatar, backgroundId: state.backgroundId, careerId: state.careerId });
      if (!result.ok) {
        state.error = result.errors?.join(' ') || 'Could not create the profile.';
        render();
        return;
      }
      // The origin travels with the profile so the save starts where the
      // player said it does — not at an airport gate.
      disposePreview();
      onCreate({ ...result.profile, origin: picked.origin, startStage: picked.stage });
      return;
    }
    state.error = '';
    state.step += 1;
    render();
  }

  render();
  updatePreview();
}
