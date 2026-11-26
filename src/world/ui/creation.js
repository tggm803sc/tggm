/**
 * Career creation: identity and appearance, background, career, confirmation.
 */
import { h } from '../../ui/dom.js';
import { APPEARANCE, BACKGROUND_OPTIONS, CAREER_OPTIONS, createPlayerProfile, defaultAvatarConfig, levelForXp, validateAvatarConfig } from '../avatar-config.js';
import { AVATAR_OUTFITS } from '../game/character-catalog.js';
import { avatarSvg } from './avatar-preview.js';
import { openAvatarStudio } from './avatar-studio.js';

const STEPS = [
  { id: 'look', label: 'Appearance' },
  { id: 'background', label: 'Background' },
  { id: 'career', label: 'Career' },
  { id: 'confirm', label: 'Profile' },
];

const fmtMoney = (value) => `$${Math.max(0, Math.round(value || 0)).toLocaleString('en-US')}`;

function group(title, options, activeId, onPick, renderLabel = (option) => option.label) {
  return h(
    'div',
    { class: 'w-create-group' },
    h('span', { class: 'w-label', text: title }),
    h(
      'div',
      { class: 'w-option-row' },
      options.map((option) =>
        h('button', {
          type: 'button',
          class: `w-option ${option.id === activeId ? 'active' : ''}`,
          onclick: () => onPick(option.id),
        },
          option.color ? h('span', { class: 'w-swatch', style: { background: option.color } }) : null,
          h('span', { text: renderLabel(option) }),
        ),
      ),
    ),
  );
}

export function mountCreation(root, { onCancel, onCreate }) {
  const state = {
    step: 0,
    avatar: defaultAvatarConfig({ name: '' }),
    backgroundId: null,
    careerId: null,
    error: '',
  };
  const screen = h('div', { class: 'w-screen w-creation' });
  root.appendChild(screen);

  function playerPreview() {
    return h('div', { class: 'w-create-preview-card' }, h('div', { class: 'w-create-preview', html: avatarSvg(state.avatar) }));
  }

  function updatePreview() {
    const host = screen.querySelector('.w-create-preview');
    if (host) host.innerHTML = avatarSvg(state.avatar);
  }

  function render() {
    screen.innerHTML = '';
    const step = STEPS[state.step];
    const header = h(
      'header',
      { class: 'w-create-head' },
      h('button', { class: 'w-btn ghost', type: 'button', text: '← Back to menu', onclick: onCancel }),
      h(
        'div',
        { class: 'w-steps' },
        STEPS.map((entry, index) =>
          h(
            'span',
            { class: `w-step ${index === state.step ? 'active' : ''} ${index < state.step ? 'done' : ''}` },
            h('i', { text: index < state.step ? '✓' : String(index + 1) }),
            h('span', { text: entry.label }),
          ),
        ),
      ),
      h('span', { class: 'w-create-step-label', text: `STEP ${state.step + 1} / ${STEPS.length}` }),
    );

    const body = h('div', { class: 'w-create-body' });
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
        h('span', { class: 'w-kicker', text: 'CREATE AVATAR' }),
        h('h2', { class: 'w-create-title', text: 'Who got off the plane?' }),
        h('p', { class: 'w-create-copy', text: 'Meridian remembers faces. Build yours from parameters — the same ones rebuild you in the game at any quality profile.' }),
        h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: 'Name' }), nameInput),
        group('Body', APPEARANCE.bodyTypes, state.avatar.bodyType, (id) => {
          state.avatar.bodyType = id;
          render();
        }),
        group('Skin', APPEARANCE.skinTones, state.avatar.skin, (id) => {
          state.avatar.skin = id;
          render();
        }),
        group('Hair', APPEARANCE.hairStyles, state.avatar.hair, (id) => {
          state.avatar.hair = id;
          render();
        }),
        group('Hair colour', APPEARANCE.hairColors, state.avatar.hairColor, (id) => {
          state.avatar.hairColor = id;
          render();
        }),
        group('Wardrobe', APPEARANCE.outfits, state.avatar.outfit, (id) => {
          state.avatar.outfit = id;
          state.avatar.accent = APPEARANCE.outfits.find((outfit) => outfit.id === id)?.accent || state.avatar.accent;
          render();
        }),
        group('Accessory', APPEARANCE.accessories, state.avatar.accessory, (id) => {
          state.avatar.accessory = id;
          render();
        }),
        h(
          'div',
          { class: 'w-two-col' },
          h(
            'label',
            { class: 'w-field' },
            h('span', { class: 'w-label', text: 'Height' }),
            h('input', {
              class: 'w-range',
              type: 'range',
              min: '0.88',
              max: '1.12',
              step: '0.01',
              value: String(state.avatar.heightScale),
              oninput: (event) => {
                state.avatar.heightScale = Number(event.target.value);
                updatePreview();
              },
            }),
          ),
          h(
            'label',
            { class: 'w-field' },
            h('span', { class: 'w-label', text: 'Build' }),
            h('input', {
              class: 'w-range',
              type: 'range',
              min: '0.88',
              max: '1.12',
              step: '0.01',
              value: String(state.avatar.buildScale),
              oninput: (event) => {
                state.avatar.buildScale = Number(event.target.value);
                updatePreview();
              },
            }),
          ),
        ),
        h(
          'div',
          { class: 'w-create-extra' },
          h('button', {
            class: 'w-btn primary',
            type: 'button',
            text: 'Open 3D avatar creator',
            onclick: () =>
              openAvatarStudio({
                avatar: state.avatar,
                // The studio edits the authored outfit, body and name; the
                // creation flow keeps the palette choices it already owns.
                onSave: (next) => {
                  state.avatar = { ...state.avatar, ...next };
                  render();
                },
              }),
          }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: 'Randomise look',
            onclick: () => {
              const pick = (list) => list[Math.floor(Math.random() * list.length)].id;
              state.avatar.bodyType = pick(APPEARANCE.bodyTypes);
              state.avatar.skin = pick(APPEARANCE.skinTones);
              state.avatar.hair = pick(APPEARANCE.hairStyles);
              state.avatar.hairColor = pick(APPEARANCE.hairColors);
              state.avatar.outfit = pick(APPEARANCE.outfits);
              state.avatar.accessory = pick(APPEARANCE.accessories);
              state.avatar.castOutfit = AVATAR_OUTFITS[Math.floor(Math.random() * AVATAR_OUTFITS.length)].id;
              const outfit = APPEARANCE.outfits.find((entry) => entry.id === state.avatar.outfit);
              state.avatar.accent = outfit?.accent || state.avatar.accent;
              state.avatar.name = state.avatar.name || '';
              render();
            },
          }),
        ),
      );
    }

    if (step.id === 'background') {
      form.append(
        h('span', { class: 'w-kicker', text: 'CHOOSE BACKGROUND' }),
        h('h2', { class: 'w-create-title', text: 'Where are you from?' }),
        h('p', { class: 'w-create-copy', text: 'Background changes your starting money, energy and the doors that open on day one.' }),
        h(
          'div',
          { class: 'w-choice-grid' },
          BACKGROUND_OPTIONS.map((background) =>
            h(
              'button',
              {
                type: 'button',
                class: `w-card-choice ${state.backgroundId === background.id ? 'active' : ''}`,
                onclick: () => {
                  state.backgroundId = background.id;
                  render();
                },
              },
              h('span', { class: 'w-card-kicker', text: background.district.replace('-', ' ').toUpperCase() }),
              h('strong', { text: background.label }),
              h('p', { text: background.blurb }),
              h('span', { class: 'w-card-bonus', text: background.bonus }),
            ),
          ),
        ),
      );
    }

    if (step.id === 'career') {
      form.append(
        h('span', { class: 'w-kicker', text: 'CHOOSE CAREER' }),
        h('h2', { class: 'w-create-title', text: 'How do you make a living?' }),
        h('p', { class: 'w-create-copy', text: 'Everything is playable later; the career decides what Meridian lets you do first.' }),
        h(
          'div',
          { class: 'w-choice-grid careers' },
          CAREER_OPTIONS.map((career) =>
            h(
              'button',
              {
                type: 'button',
                class: `w-card-choice ${state.careerId === career.id ? 'active' : ''}`,
                onclick: () => {
                  state.careerId = career.id;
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
            ),
          ),
        ),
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
          h('p', { class: 'w-fineprint', text: 'Saves to this device. The opening mission starts at Meridian International, gate 9.' }),
        );
      }
    }

    if (state.error) body.appendChild(h('div', { class: 'w-error', text: state.error }));
    body.append(form, playerPreview());
    if (step.id === 'confirm') {
      const preview = body.querySelector('.w-create-preview');
      if (preview) preview.innerHTML = avatarSvg(state.avatar);
    }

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
          onclick: () => next(),
        }),
      ),
    );
    screen.append(header, body, footer);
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
      const result = createPlayerProfile({ avatar: state.avatar, backgroundId: state.backgroundId, careerId: state.careerId });
      if (!result.ok) {
        state.error = result.errors?.join(' ') || 'Could not create the profile.';
        render();
        return;
      }
      onCreate(result.profile);
      return;
    }
    state.error = '';
    state.step += 1;
    render();
  }

  render();
}
