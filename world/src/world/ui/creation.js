/**
 * Career creation: identity and appearance, background, career, confirmation.
 */
import './creation-2027.css';
import './creation-controls.css';
import './local-face-panel.css';
import { mountLocalFacePanel } from './local-face-panel.js';
import { BODY_SCULPT_CONTROLS, resolveBodySculpt } from '../avatar/body-sculpt.js';
import { DRIP_CATALOG, DRIP_LABELS, normalizeDrip } from '../avatar/drip.js';
import { h } from '../../ui/dom.js';
import { APPEARANCE, BACKGROUND_OPTIONS, CAREER_OPTIONS, createPlayerProfile, defaultAvatarConfig, levelForXp, validateAvatarConfig, FACE_RIG_DEFAULTS, resolveFaceRig } from '../avatar-config.js';
import { AVATAR_FRAMES } from './avatar-viewport.js';
import { createCreationPreview } from './creation-preview.js';
import { CREATION_LIGHTING_OPTIONS } from './creation-lighting.js';
import { CREATION_STYLE_PRESETS, creationStyleFor, withCreationColourway, withCreationStyle } from './creation-style.js';
import { openAvatarStudio } from './avatar-studio.js';
import { selectPlayableAvatar } from '../game/identity-library.js';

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
  const framing = AVATAR_FRAMES.map((item,index) => h('button', {
    type:'button',class:'w-stage-control',text:item.label,'aria-pressed':String(index === 0),
    onclick:() => { frame=item.id; updateFrame(); },
  }));
  let frame = 'full';
  const lightingControl = group('Lighting Preview', CREATION_LIGHTING_OPTIONS, 'sunlight', (id) => preview.setLighting(id));
  lightingControl.classList.add('w-stage-lighting');
  function syncLightingControl() { lightingControl.hidden = frame === 'face' || state.step !== 0; }
  function updateFrame() {
    syncLightingControl();
    framing.forEach((button,index) => button.setAttribute('aria-pressed',String(AVATAR_FRAMES[index].id === frame)));
    preview.frame(frame);
  }
  screen.addEventListener('tgg-avatar-orbit',({detail}) => {
    if (state.step !== 0) return;
    preview.orbit(detail.x,detail.y);
    preview.zoom(detail.zoom);
  });
  const previewCard = h('section', { class: 'w-create-preview-card', 'aria-label': 'Character stage' },
    previewHost,
    h('div', { class: 'w-stage-top' },
      h('span', { class: 'w-stage-label', text: 'LIVE 3D' }),
      h('div', { class: 'w-stage-control-group', role: 'group', 'aria-label': 'Camera framing' }, ...framing),
    ),
    lightingControl,
    h('div', { class: 'w-stage-bottom' },
      h('span',{class:'w-create-orbit-hint',text:'Right Stick orbit · LT / RT zoom · drag or scroll'}),
      previewStatus,
      h('div', { class: 'w-stage-control-group', role: 'group', 'aria-label': 'Rotate character' },
        h('button', { type: 'button', class: 'w-stage-control', text: 'Turn left', onclick: () => preview.turn(-Math.PI / 4) }),
        h('button', { type: 'button', class: 'w-stage-control', text: 'Turn right', onclick: () => preview.turn(Math.PI / 4) }),
        h('button', { type:'button',class:'w-stage-control',text:'Zoom in',onclick:()=>preview.zoom(-.14) }),
        h('button', { type:'button',class:'w-stage-control',text:'Zoom out',onclick:()=>preview.zoom(.14) }),
      ),
    ),
  );
  let previewFrame = 0;
  let facePanel = null;
  let faceDraft = null;
  const faceAppearance = ({ faceRig, skin, hair, hairColor, facialHair }) => ({ faceRig, skin, hair, hairColor, facialHair });
  function closeFacePanel() {
    facePanel?.dispose();
    facePanel = null;
    if (faceDraft) {
      faceDraft = null;
      updatePreview();
    }
  }
  function updatePreview() {
    cancelAnimationFrame(previewFrame);
    previewFrame = requestAnimationFrame(() => {
      const look={ ...state.avatar, ...(faceDraft ? faceAppearance(faceDraft) : {}) };
      const sculptedFace=!!faceDraft||look.drip?.inkFit==='ink-tank'||
        Object.entries(resolveFaceRig(look)).some(([id,value])=>value!==FACE_RIG_DEFAULTS[id]);
      preview.update(look,{sculptedFace});
    });
  }

  function disposePreview() {
    closeFacePanel();
    cancelAnimationFrame(previewFrame);
    preview.dispose();
  }

  function render() {
    closeFacePanel();
    screen.innerHTML = '';
    const step = STEPS[state.step];
    syncLightingControl();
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
      const colourway = group('Outfit colourway', APPEARANCE.outfits, state.avatar.outfit, (id) => {
        state.avatar = withCreationColourway(state.avatar, id);
        styleSelect.value = creationStyleFor(state.avatar.outfit);
        updatePreview();
      });
      const stylePresets = group('Style Presets', [
        ...CREATION_STYLE_PRESETS, { id: 'custom', label: 'Custom colourway' },
      ], creationStyleFor(state.avatar.outfit), (id) => {
        state.avatar = withCreationStyle(state.avatar, id);
        colourway.querySelector('select').value = state.avatar.outfit;
        styleSelect.value = creationStyleFor(state.avatar.outfit);
        updatePreview();
      });
      const styleSelect = stylePresets.querySelector('select');
      styleSelect.querySelector('[value=custom]').disabled = true;
      form.append(
        h('h2', { class: 'w-create-title', text: 'Create your avatar' }),
        h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: 'Name' }), nameInput),
        h('p', { class: 'w-label', text: 'Player model: textured 3D bomber jacket' }),
        stylePresets,
        colourway,
      );
      facePanel = mountLocalFacePanel({
        avatar: state.avatar,
        onPreview: (draft) => { faceDraft = draft; frame='face'; updateFrame(); updatePreview(); },
        onApply: (draft) => {
          state.avatar = { ...state.avatar, ...faceAppearance(draft) };
          faceDraft = draft;
          frame='face';
          updateFrame();
          updatePreview();
        },
        onPlayLook: () => { faceDraft = null; updatePreview(); },
      });
      form.append(facePanel.surface);
      const proportions=h('details',{class:'w-face-scan w-create-detail'},
        h('summary',{text:'Body proportions'}));
      const bodyGrid=h('div',{class:'w-face-grid'});
      for(const [id,{label,min,max,step:increment}] of Object.entries(BODY_SCULPT_CONTROLS)){
        const value=resolveBodySculpt(state.avatar)[id];
        const meter=h('output',{text:value.toFixed(2)});
        const input=h('input',{type:'range',min,max,step:increment,value,'aria-label':label,'data-body-sculpt':id});
        input.addEventListener('input',()=>{
          const next=Number(input.value);
          state.avatar={...state.avatar,[id]:next};meter.value=next.toFixed(2);updatePreview();
        });
        bodyGrid.append(h('label',{},h('span',{text:label}),input,meter));
      }
      proportions.append(bodyGrid);
      const styles=h('details',{class:'w-face-scan w-create-detail'},
        h('summary',{text:'Hair, ink and style layers'}));
      const layers=h('div',{class:'w-face-grid'});
      for(const [id,rows] of Object.entries(DRIP_CATALOG)){
        layers.append(group(DRIP_LABELS[id]||id, rows,normalizeDrip(state.avatar.drip)[id],value=>{
          state.avatar={...state.avatar,drip:normalizeDrip({...state.avatar.drip,[id]:value})};
          updatePreview();
        }));
      }
      styles.append(layers,h('p',{class:'w-fineprint',text:'The open-collar sculpt preview reveals covered arm and chest ink. The fixed gameplay outfit retains those choices without drawing ink over clothes.'}));
      form.append(proportions,styles);
      form.append(
        h(
          'div',
          { class: 'w-create-extra' },
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: 'Advanced editor',
            onclick: () => {
              if (facePanel) facePanel.surface.open = false;
              openAvatarStudio({
                avatar: state.avatar,
                playableOnly: true,
                // The studio edits the authored outfit, body and name; the
                // creation flow keeps the palette choices it already owns.
                onSave: (next) => {
                  state.avatar = selectPlayableAvatar({ ...state.avatar, ...next });
                  render();
                  updatePreview();
                },
              });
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
        h('span', {
          class: 'w-create-rail-kicker',
          text: step.id === 'background' ? 'My Origin' : `${step.label} · ${String(state.step + 1).padStart(2, '0')}`,
        }),
        stepsEl,
      ),
      form,
    );
    body.append(stage, rail);

    const nextLabel = state.step === STEPS.length - 1 ? 'Start career' : 'Continue';
    const footer = h(
      'footer',
      { class: 'w-create-foot' },
      h('span', step.id === 'look'
        ? { class: 'w-fineprint', text: 'Appearance is saved with your career.' }
        : { class: 'w-create-settings-note', text: 'You can change graphics and motion settings in the phone.' }),
      h('span',{class:'w-create-pad-hint',text:'A Select · RB / Start Continue'}),
      h(
        'div',
        { class: 'w-create-actions' },
        state.step > 0 ? h('button', { class: 'w-btn', type: 'button', 'data-creator-back':'', text: 'Back', onclick: () => { state.step -= 1; render(); } }) : null,
        h('button', {
          class: 'w-btn primary',
          type: 'button',
          text: nextLabel,
          'data-creator-continue':'',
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
