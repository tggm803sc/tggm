/**
 * TGG World main menu.
 */
import { h } from '../../ui/dom.js';
import { CHAPTERS, MISSIONS } from '../data/story.js';
import { CHARACTERS } from '../data/cast.js';
import { careerSummary, SLOT_LIMIT } from '../save.js';
import { missionAvailable } from '../progression.js';
import { endingRecord } from '../act4-offer.js';
import { launchMissionId } from '../launch.js';
import { worldSummary } from '../schema.js';
import { avatarSvg } from './avatar-preview.js';
import { defaultAvatarConfig } from '../avatar-config.js';
import { createFullscreenButton } from './fullscreen-button.js';

const fmtMoney = (value) => '$' + Math.max(0, Math.round(value || 0)).toLocaleString('en-US');

function mountSettings(root, settings = {}, onChange = () => {}) {
  const defaults = {
    displayProfile: 'auto',
    uiScale: 0,
    sound: true,
    subtitles: true,
    weatherFx: true,
    reducedMotion: false,
    cameraShake: true,
    trafficLaws: true,
    largeText: false,
  };
  const current = { ...defaults, ...(settings || {}) };
  const overlay = h('div', {
    class: 'w-menu-settings-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': 'Game settings',
  });
  const close = () => overlay.remove();
  const profile = h(
    'select',
    {
      class: 'w-select',
      value: current.displayProfile,
      'aria-label': 'Display profile',
      onchange: (event) => onChange({ displayProfile: event.target.value }),
    },
    [
      ['auto', 'Auto · device detection'],
      ['mobile', 'Mobile'],
      ['desktop', 'Desktop'],
      ['tv', 'TV / big screen'],
      ['performance', 'Performance'],
    ].map(([value, label]) => h('option', { value, selected: current.displayProfile === value }, label)),
  );
  const scale = h('input', {
    class: 'w-range',
    type: 'range',
    min: '0.8',
    max: '1.5',
    step: '0.05',
    value: String(current.uiScale >= 0.8 ? current.uiScale : 1),
    'aria-label': 'Interface scale',
    oninput: (event) => onChange({ uiScale: Number(event.target.value) }),
  });
  const toggles = [
    ['Sound', 'sound'],
    ['Subtitles', 'subtitles'],
    ['Weather effects', 'weatherFx'],
    ['Reduced motion', 'reducedMotion'],
    ['Camera shake', 'cameraShake'],
    ['Traffic rules', 'trafficLaws'],
    ['Large text', 'largeText'],
  ].map(([label, key]) =>
    h(
      'label',
      { class: 'w-menu-setting-toggle' },
      h('span', { text: label }),
      h('input', {
        type: 'checkbox',
        checked: !!current[key],
        'aria-label': label,
        onchange: (event) => onChange({ [key]: !!event.target.checked }),
      }),
    ),
  );
  const panel = h(
    'section',
    { class: 'w-menu-settings-panel' },
    h(
      'header',
      { class: 'w-menu-settings-head' },
      h('div', {}, h('span', { class: 'w-kicker', text: 'TGG WORLD · OPTIONS' }), h('h2', { text: 'Game settings' })),
      h('button', { class: 'w-icon-btn', type: 'button', text: '✕', 'aria-label': 'Close settings', onclick: close }),
    ),
    h('div', { class: 'w-menu-settings-grid' },
      h('label', { class: 'w-menu-setting-field' }, h('span', { class: 'w-label', text: 'Display profile' }), profile),
      h('label', { class: 'w-menu-setting-field' }, h('span', { class: 'w-label', text: 'Interface scale' }), scale),
      ...toggles,
    ),
    h('p', { class: 'w-fineprint', text: 'Settings are saved on this device and copied into your career save. Graphics quality can also be adjusted from the in-game pause menu.' }),
    h('footer', { class: 'w-menu-settings-foot' }, h('button', { class: 'w-btn primary', type: 'button', text: 'Done', onclick: close })),
  );
  overlay.appendChild(panel);
  root.appendChild(overlay);
}


function mountProfiles(root, profiles = [], activeSlot = 'slot-1', onSelectProfile = () => {}, onCreateInSlot = () => {}) {
  const bySlot = new Map((profiles || []).map((profile) => [profile.slot, profile]));
  const overlay = h('div', { class: 'w-menu-profiles-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Career profiles' });
  const close = () => overlay.remove();
  const cards = Array.from({ length: SLOT_LIMIT }, (_, index) => {
    const slot = `slot-${index + 1}`;
    const profile = bySlot.get(slot);
    if (!profile) {
      return h(
        'article',
        { class: 'w-profile-slot empty' },
        h('span', { class: 'w-profile-slot-no', text: `SLOT 0${index + 1}` }),
        h('strong', { text: 'Empty career slot' }),
        h('p', { class: 'w-fineprint', text: 'Start a separate character and career here.' }),
        h('button', { class: 'w-btn primary', type: 'button', text: 'Create career', onclick: () => { close(); onCreateInSlot(slot); } }),
      );
    }
    const summary = careerSummary(profile);
    const active = profile.slot === activeSlot;
    return h(
      'article',
      { class: `w-profile-slot ${active ? 'active' : ''}` },
      h('span', { class: 'w-profile-slot-no', text: `SLOT 0${index + 1}${active ? ' · ACTIVE' : ''}` }),
      h('div', { class: 'w-profile-slot-avatar', html: avatarSvg(profile.profile?.avatar || defaultAvatarConfig()) }),
      h('strong', { text: summary.name }),
      h('span', { class: 'w-profile-slot-career', text: `${summary.career} · ${summary.rank} · LV ${summary.level}` }),
      h('span', { class: 'w-profile-slot-cash', text: fmtMoney(summary.cash) }),
      h('button', { class: `w-btn ${active ? '' : 'primary'}`, type: 'button', text: active ? 'Currently selected' : 'Load career', disabled: active, onclick: () => { close(); onSelectProfile(slot); } }),
    );
  });
  const panel = h(
    'section',
    { class: 'w-menu-profiles-panel' },
    h(
      'header',
      { class: 'w-menu-settings-head' },
      h('div', {}, h('span', { class: 'w-kicker', text: 'TGG WORLD · PLAYER FILES' }), h('h2', { text: 'Choose your career' })),
      h('button', { class: 'w-icon-btn', type: 'button', text: '✕', 'aria-label': 'Close profiles', onclick: close }),
    ),
    h('div', { class: 'w-menu-profiles-grid' }, cards),
    h('p', { class: 'w-fineprint', text: 'Three independent career slots. Each character keeps their own appearance, story progress, cash, vehicles, relationships and settings.' }),
    h('footer', { class: 'w-menu-settings-foot' }, h('button', { class: 'w-btn primary', type: 'button', text: 'Done', onclick: close })),
  );
  overlay.appendChild(panel);
  root.appendChild(overlay);
}

export function mountMenu(root, { save, project, settings = {}, profiles = [], activeSlot = 'slot-1', onSelectProfile, onCreateInSlot, onSettingsChange, onCharacter, onNewCareer, onContinue, onPlayMission, onProduction, onAgency, onDelete }) {
  const summary = save ? careerSummary(save) : null;
  const world = worldSummary(project);
  const completed = save?.progress?.missionsCompleted || [];
  const ending = save ? endingRecord(save) : null;
  // Resume the furthest chapter the career can actually start. This is not a
  // fixed opening pointer: a festival save below its career-XP gate re-opens
  // the festival rather than restarting Deadline at Gate 9.
  const resumeId = save ? launchMissionId(save, MISSIONS) : 'm1-01-deadline-gate-9';
  const resumeMission = MISSIONS.find((mission) => mission.id === resumeId) || null;

  const screen = h('div', { class: 'w-screen w-menu' });
  screen.innerHTML = `
    <div class="w-menu-sky" aria-hidden="true">
      <div class="w-runway"></div>
      <div class="w-terminal"></div>
      <div class="w-menu-glow"></div>
      <div class="w-menu-grain"></div>
    </div>
  `;

  // The chrome is built as elements rather than parsed from a template, so the
  // menu renders under a headless DOM as well as in the browser.
  const header = h(
    'header',
    { class: 'w-menu-top' },
    h(
      'div',
      { class: 'w-brand' },
      h('span', { class: 'w-brand-mark', text: 'TGG' }),
      h('span', { class: 'w-brand-text' }, 'CREATIVE UNIVERSE ', h('em', { text: '·' }), ' WORLD'),
    ),
    h(
      'div',
      { class: 'w-menu-top-actions' },
      createFullscreenButton(),
      h('a', { class: 'w-btn ghost w-tv-link', href: './play.html', text: 'TV mode' }),
      h('button', { class: 'w-btn ghost', type: 'button', text: 'Profiles', onclick: () => mountProfiles(screen, profiles, activeSlot, onSelectProfile, onCreateInSlot) }),
      h('button', { class: 'w-btn ghost', type: 'button', text: 'Settings', onclick: () => mountSettings(screen, settings, onSettingsChange) }),
      h('button', { class: 'w-btn ghost', type: 'button', text: 'Agency HQ', onclick: onAgency }),
      h('button', { class: 'w-btn ghost', type: 'button', text: 'Production dashboard', onclick: onProduction }),
    ),
  );
  screen.appendChild(header);

  const hero = h(
    'section',
    { class: 'w-hero' },
    h('span', { class: 'w-kicker', text: 'A TGG CREATIVE UNIVERSE PRODUCTION' }),
    h('h1', { class: 'w-title' }, 'TGG ', h('span', { text: 'WORLD' })),
    h('p', { class: 'w-hero-logline', text: 'One contact. One crate. One night to prove the city’s sound belongs to the world.' }),
    h(
      'div',
      { class: 'w-hero-chips' },
      h('span', { class: 'w-chip' }, 'OPEN-WORLD CAREER SIM'),
      h('span', { class: 'w-chip' }, 'PC + ANDROID'),
      h('span', { class: 'w-chip' }, 'CHAPTER 1 PLAYABLE'),
    ),
    h(
      'div',
      { class: 'w-hero-actions' },
      save
        ? h('button', {
            class: 'w-btn primary large',
            type: 'button',
            onclick: () => onContinue(resumeId),
          }, summary ? `Continue · ${summary.name}` : 'Continue')
        : null,
      save
        ? h('button', { class: 'w-btn large', type: 'button', onclick: onCharacter }, 'Character Studio')
        : null,
      h('button', { class: 'w-btn large', type: 'button', onclick: onNewCareer }, save ? 'New career' : 'Start career'),
      h('button', { class: 'w-btn large ghost', type: 'button', onclick: onProduction }, 'Enter production'),
    ),
    save
      ? h(
          'div',
          { class: 'w-continue-card' },
          h('div', { class: 'w-continue-avatar', html: avatarSvg(save.profile.avatar || defaultAvatarConfig()) }),
          h(
            'div',
            { class: 'w-continue-info' },
            h('strong', { text: summary.name }),
            h('span', { class: 'w-continue-role', text: `${summary.career} · ${summary.rank} · LV ${summary.level}` }),
            h(
              'div',
              { class: 'w-continue-stats' },
              h('span', {}, h('em', { text: 'CASH' }), h('b', { text: fmtMoney(summary.cash) })),
              h('span', {}, h('em', { text: 'REP' }), h('b', { text: summary.reputation })),
              h('span', {}, h('em', { text: 'SESSIONS' }), h('b', { text: summary.releases })),
            ),
            h('span', {
              class: 'w-continue-next',
              text: ending
                ? `Act 4 ending · ${ending.title} · ${ending.career.label}`
                : resumeMission
                  ? `${completed.includes(resumeMission.id) ? 'Replay' : 'Next'}: ${resumeMission.title}`
                  : 'Opening chapter complete',
            }),
            ending
              ? h('span', { class: 'w-continue-next', text: `${ending.career.rank ? `${ending.career.rank} · ` : ''}${ending.rows.slice(1, 3).join(' · ')}` })
              : null,
          ),
          h('button', { class: 'w-icon-btn', type: 'button', title: 'Delete career', 'aria-label': 'Delete career', text: '⌫', onclick: onDelete }),
        )
      : null,
  );

  const chapterList = h(
    'aside',
    { class: 'w-menu-side' },
    h('h2', { class: 'w-side-title', text: 'THE STORY SO FAR' }),
    CHAPTERS.map((chapter) => {
      const missions = MISSIONS.filter((mission) => mission.chapterId === chapter.id).sort((a, b) => a.order - b.order);
      return h(
        'div',
        { class: 'w-chapter' },
        h('div', { class: 'w-chapter-head' }, h('span', { class: 'w-chapter-no', text: `CH ${chapter.number}` }), h('strong', { text: chapter.title }), h('span', { class: `w-status ${chapter.status}`, text: chapter.status === 'in-production' ? 'IN PRODUCTION' : 'DESIGNED' })),
        h('p', { class: 'w-chapter-line', text: chapter.logline }),
        h(
          'ul',
          { class: 'w-mission-list' },
          missions.map((mission) => {
            const done = completed.includes(mission.id);
            const playable = mission.status === 'implemented';
            const access = save ? missionAvailable(save, mission) : { available: true, reason: '' };
            const locked = playable && !access.available;
            return h(
              'li',
              { class: `w-mission ${done ? 'done' : ''} ${playable ? 'playable' : ''} ${locked ? 'locked' : ''}` },
              h('span', { class: 'w-mission-no', text: `${chapter.number}.${mission.order}` }),
              h('span', { class: 'w-mission-name', text: mission.title }),
              playable && !locked
                ? h('button', {
                    class: 'w-mission-play',
                    type: 'button',
                    text: done ? 'Replay' : 'Play',
                    onclick: () => onPlayMission(mission.id),
                  })
                : h('span', { class: 'w-mission-lock', text: locked ? 'Locked' : 'In production', title: locked ? access.reason : '' }),
            );
          }),
        ),
      );
    }),
  );

  const cast = h(
    'div',
    { class: 'w-menu-cast' },
    h('span', { class: 'w-side-title small', text: 'OPENING CAST' }),
    h(
      'div',
      { class: 'w-cast-strip' },
      CHARACTERS.filter((character) => ['maya-osei', 'tariq-vaughn', 'marisol-vega', 'zara-kade'].includes(character.id)).map((character) =>
        h('span', { class: 'w-cast-chip', title: character.role }, character.name),
      ),
    ),
  );

  const footer = h(
    'footer',
    { class: 'w-menu-footer' },
    h('span', { text: `${world?.playable || 0} playable missions · ${world?.departments || 0} director departments · ${world?.stagesComplete || 0}/${world?.stagesTotal || 0} production stages generated` }),
    h('span', { text: 'Build 1.0.0-alpha · Meridian, night' }),
  );

  const main = h('main', { class: 'w-menu-main' }, hero, h('div', { class: 'w-menu-side-wrap' }, chapterList, cast));
  screen.append(main, footer);
  root.appendChild(screen);
}
 + Math.max(0, Math.round(value || 0)).toLocaleString('en-US');

function mountSettings(root, settings = {}, onChange = () => {}) {
  const defaults = {
    displayProfile: 'auto',
    uiScale: 0,
    sound: true,
    subtitles: true,
    weatherFx: true,
    reducedMotion: false,
    cameraShake: true,
    trafficLaws: true,
    largeText: false,
  };
  const current = { ...defaults, ...(settings || {}) };
  const overlay = h('div', {
    class: 'w-menu-settings-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': 'Game settings',
  });
  const close = () => overlay.remove();
  const profile = h(
    'select',
    {
      class: 'w-select',
      value: current.displayProfile,
      'aria-label': 'Display profile',
      onchange: (event) => onChange({ displayProfile: event.target.value }),
    },
    [
      ['auto', 'Auto · device detection'],
      ['mobile', 'Mobile'],
      ['desktop', 'Desktop'],
      ['tv', 'TV / big screen'],
      ['performance', 'Performance'],
    ].map(([value, label]) => h('option', { value, selected: current.displayProfile === value }, label)),
  );
  const scale = h('input', {
    class: 'w-range',
    type: 'range',
    min: '0.8',
    max: '1.5',
    step: '0.05',
    value: String(current.uiScale >= 0.8 ? current.uiScale : 1),
    'aria-label': 'Interface scale',
    oninput: (event) => onChange({ uiScale: Number(event.target.value) }),
  });
  const toggles = [
    ['Sound', 'sound'],
    ['Subtitles', 'subtitles'],
    ['Weather effects', 'weatherFx'],
    ['Reduced motion', 'reducedMotion'],
    ['Camera shake', 'cameraShake'],
    ['Traffic rules', 'trafficLaws'],
    ['Large text', 'largeText'],
  ].map(([label, key]) =>
    h(
      'label',
      { class: 'w-menu-setting-toggle' },
      h('span', { text: label }),
      h('input', {
        type: 'checkbox',
        checked: !!current[key],
        'aria-label': label,
        onchange: (event) => onChange({ [key]: !!event.target.checked }),
      }),
    ),
  );
  const panel = h(
    'section',
    { class: 'w-menu-settings-panel' },
    h(
      'header',
      { class: 'w-menu-settings-head' },
      h('div', {}, h('span', { class: 'w-kicker', text: 'TGG WORLD · OPTIONS' }), h('h2', { text: 'Game settings' })),
      h('button', { class: 'w-icon-btn', type: 'button', text: '✕', 'aria-label': 'Close settings', onclick: close }),
    ),
    h('div', { class: 'w-menu-settings-grid' },
      h('label', { class: 'w-menu-setting-field' }, h('span', { class: 'w-label', text: 'Display profile' }), profile),
      h('label', { class: 'w-menu-setting-field' }, h('span', { class: 'w-label', text: 'Interface scale' }), scale),
      ...toggles,
    ),
    h('p', { class: 'w-fineprint', text: 'Settings are saved on this device and copied into your career save. Graphics quality can also be adjusted from the in-game pause menu.' }),
    h('footer', { class: 'w-menu-settings-foot' }, h('button', { class: 'w-btn primary', type: 'button', text: 'Done', onclick: close })),
  );
  overlay.appendChild(panel);
  root.appendChild(overlay);
}

export function mountMenu(root, { save, project, settings = {}, onSettingsChange, onCharacter, onNewCareer, onContinue, onPlayMission, onProduction, onAgency, onDelete }) {
  const summary = save ? careerSummary(save) : null;
  const world = worldSummary(project);
  const completed = save?.progress?.missionsCompleted || [];
  const ending = save ? endingRecord(save) : null;
  // Resume the furthest chapter the career can actually start. This is not a
  // fixed opening pointer: a festival save below its career-XP gate re-opens
  // the festival rather than restarting Deadline at Gate 9.
  const resumeId = save ? launchMissionId(save, MISSIONS) : 'm1-01-deadline-gate-9';
  const resumeMission = MISSIONS.find((mission) => mission.id === resumeId) || null;

  const screen = h('div', { class: 'w-screen w-menu' });
  screen.innerHTML = `
    <div class="w-menu-sky" aria-hidden="true">
      <div class="w-runway"></div>
      <div class="w-terminal"></div>
      <div class="w-menu-glow"></div>
      <div class="w-menu-grain"></div>
    </div>
  `;

  // The chrome is built as elements rather than parsed from a template, so the
  // menu renders under a headless DOM as well as in the browser.
  const header = h(
    'header',
    { class: 'w-menu-top' },
    h(
      'div',
      { class: 'w-brand' },
      h('span', { class: 'w-brand-mark', text: 'TGG' }),
      h('span', { class: 'w-brand-text' }, 'CREATIVE UNIVERSE ', h('em', { text: '·' }), ' WORLD'),
    ),
    h(
      'div',
      { class: 'w-menu-top-actions' },
      createFullscreenButton(),
      h('a', { class: 'w-btn ghost w-tv-link', href: './play.html', text: 'TV mode' }),
      h('button', { class: 'w-btn ghost', type: 'button', text: 'Settings', onclick: () => mountSettings(screen, settings, onSettingsChange) }),
      h('button', { class: 'w-btn ghost', type: 'button', text: 'Agency HQ', onclick: onAgency }),
      h('button', { class: 'w-btn ghost', type: 'button', text: 'Production dashboard', onclick: onProduction }),
    ),
  );
  screen.appendChild(header);

  const hero = h(
    'section',
    { class: 'w-hero' },
    h('span', { class: 'w-kicker', text: 'A TGG CREATIVE UNIVERSE PRODUCTION' }),
    h('h1', { class: 'w-title' }, 'TGG ', h('span', { text: 'WORLD' })),
    h('p', { class: 'w-hero-logline', text: 'One contact. One crate. One night to prove the city’s sound belongs to the world.' }),
    h(
      'div',
      { class: 'w-hero-chips' },
      h('span', { class: 'w-chip' }, 'OPEN-WORLD CAREER SIM'),
      h('span', { class: 'w-chip' }, 'PC + ANDROID'),
      h('span', { class: 'w-chip' }, 'CHAPTER 1 PLAYABLE'),
    ),
    h(
      'div',
      { class: 'w-hero-actions' },
      save
        ? h('button', {
            class: 'w-btn primary large',
            type: 'button',
            onclick: () => onContinue(resumeId),
          }, summary ? `Continue · ${summary.name}` : 'Continue')
        : null,
      save
        ? h('button', { class: 'w-btn large', type: 'button', onclick: onCharacter }, 'Character Studio')
        : null,
      h('button', { class: 'w-btn large', type: 'button', onclick: onNewCareer }, save ? 'New career' : 'Start career'),
      h('button', { class: 'w-btn large ghost', type: 'button', onclick: onProduction }, 'Enter production'),
    ),
    save
      ? h(
          'div',
          { class: 'w-continue-card' },
          h('div', { class: 'w-continue-avatar', html: avatarSvg(save.profile.avatar || defaultAvatarConfig()) }),
          h(
            'div',
            { class: 'w-continue-info' },
            h('strong', { text: summary.name }),
            h('span', { class: 'w-continue-role', text: `${summary.career} · ${summary.rank} · LV ${summary.level}` }),
            h(
              'div',
              { class: 'w-continue-stats' },
              h('span', {}, h('em', { text: 'CASH' }), h('b', { text: fmtMoney(summary.cash) })),
              h('span', {}, h('em', { text: 'REP' }), h('b', { text: summary.reputation })),
              h('span', {}, h('em', { text: 'SESSIONS' }), h('b', { text: summary.releases })),
            ),
            h('span', {
              class: 'w-continue-next',
              text: ending
                ? `Act 4 ending · ${ending.title} · ${ending.career.label}`
                : resumeMission
                  ? `${completed.includes(resumeMission.id) ? 'Replay' : 'Next'}: ${resumeMission.title}`
                  : 'Opening chapter complete',
            }),
            ending
              ? h('span', { class: 'w-continue-next', text: `${ending.career.rank ? `${ending.career.rank} · ` : ''}${ending.rows.slice(1, 3).join(' · ')}` })
              : null,
          ),
          h('button', { class: 'w-icon-btn', type: 'button', title: 'Delete career', 'aria-label': 'Delete career', text: '⌫', onclick: onDelete }),
        )
      : null,
  );

  const chapterList = h(
    'aside',
    { class: 'w-menu-side' },
    h('h2', { class: 'w-side-title', text: 'THE STORY SO FAR' }),
    CHAPTERS.map((chapter) => {
      const missions = MISSIONS.filter((mission) => mission.chapterId === chapter.id).sort((a, b) => a.order - b.order);
      return h(
        'div',
        { class: 'w-chapter' },
        h('div', { class: 'w-chapter-head' }, h('span', { class: 'w-chapter-no', text: `CH ${chapter.number}` }), h('strong', { text: chapter.title }), h('span', { class: `w-status ${chapter.status}`, text: chapter.status === 'in-production' ? 'IN PRODUCTION' : 'DESIGNED' })),
        h('p', { class: 'w-chapter-line', text: chapter.logline }),
        h(
          'ul',
          { class: 'w-mission-list' },
          missions.map((mission) => {
            const done = completed.includes(mission.id);
            const playable = mission.status === 'implemented';
            const access = save ? missionAvailable(save, mission) : { available: true, reason: '' };
            const locked = playable && !access.available;
            return h(
              'li',
              { class: `w-mission ${done ? 'done' : ''} ${playable ? 'playable' : ''} ${locked ? 'locked' : ''}` },
              h('span', { class: 'w-mission-no', text: `${chapter.number}.${mission.order}` }),
              h('span', { class: 'w-mission-name', text: mission.title }),
              playable && !locked
                ? h('button', {
                    class: 'w-mission-play',
                    type: 'button',
                    text: done ? 'Replay' : 'Play',
                    onclick: () => onPlayMission(mission.id),
                  })
                : h('span', { class: 'w-mission-lock', text: locked ? 'Locked' : 'In production', title: locked ? access.reason : '' }),
            );
          }),
        ),
      );
    }),
  );

  const cast = h(
    'div',
    { class: 'w-menu-cast' },
    h('span', { class: 'w-side-title small', text: 'OPENING CAST' }),
    h(
      'div',
      { class: 'w-cast-strip' },
      CHARACTERS.filter((character) => ['maya-osei', 'tariq-vaughn', 'marisol-vega', 'zara-kade'].includes(character.id)).map((character) =>
        h('span', { class: 'w-cast-chip', title: character.role }, character.name),
      ),
    ),
  );

  const footer = h(
    'footer',
    { class: 'w-menu-footer' },
    h('span', { text: `${world?.playable || 0} playable missions · ${world?.departments || 0} director departments · ${world?.stagesComplete || 0}/${world?.stagesTotal || 0} production stages generated` }),
    h('span', { text: 'Build 1.0.0-alpha · Meridian, night' }),
  );

  const main = h('main', { class: 'w-menu-main' }, hero, h('div', { class: 'w-menu-side-wrap' }, chapterList, cast));
  screen.append(main, footer);
  root.appendChild(screen);
}
