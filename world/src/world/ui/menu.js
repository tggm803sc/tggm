/**
 * TGG World 2027 main menu.
 *
 * A premium game front end: a live three.js city behind a title block and one
 * short column of actions. The story chapters, the save slot and the settings
 * live in a side drawer so the menu never becomes a dashboard, and every old
 * entry (campaign, free roam, garage, Atlas, creator) is still one click away.
 */
import { universeModeRows } from '../universe-modes.js';
import { buildUniverseModeList } from './universe-mode-list.js';
import { h } from '../../ui/dom.js';
import { CHAPTERS, MISSIONS } from '../data/story.js';
import { CHARACTERS } from '../data/cast.js';
import { careerSummary } from '../save.js';
import { missionAvailable } from '../progression.js';
import { endingRecord } from '../act4-offer.js';
import { launchMissionId } from '../launch.js';
import { continueDecision, entrySummary } from '../entry.js';
import { mysticSummary } from '../mystic/save.js';
import { avatarSvg } from './avatar-preview.js';
import { defaultAvatarConfig } from '../avatar-config.js';
import { createFullscreenButton } from './fullscreen-button.js';

const fmtMoney = (value) => `$${Math.max(0, Math.round(value || 0)).toLocaleString('en-US')}`;

const SETTINGS_ROWS = [
  { id: 'sound', label: 'Sound', kind: 'toggle' },
  { id: 'reducedMotion', label: 'Reduced motion', kind: 'toggle' },
  { id: 'largeText', label: 'Large text', kind: 'toggle' },
  { id: 'subtitles', label: 'Subtitles', kind: 'toggle' },
];

export function mountMenu(root, {
  save,
  project,
  onNewLife,
  onContinue,
  onCampaign,
  onFreeRoam,
  onVehicles,
  onRecovery,
  onNewCareer,
  onMap,
  onInventory,
  onCareerSelect,
  onSettingsScreen,
  onPlayMission,
  onProduction,
  onAgency,
  onDelete,
  onSettings,
  onAtlas,
  onLife,
  onLostHeir,
  onUniverseMode,
  onUniverseProfileExport,
  universeCapabilities,
  recovery = null,
}) {
  const summary = save ? careerSummary(save) : null;
  const completed = save?.progress?.missionsCompleted || [];
  const ending = save ? endingRecord(save) : null;
  const entry = save ? entrySummary(save) : null;
  const mystic = save ? mysticSummary(save) : null;
  const campaignId = save ? launchMissionId(save, MISSIONS) : 'm1-01-deadline-gate-9';
  const campaignMission = MISSIONS.find((mission) => mission.id === campaignId) || null;
  const resume = save ? continueDecision(save, { nextMissionId: campaignId }) : null;
  const resumeId = resume?.target || 'free-roam';

  const screen = h('div', { class: 'w-screen w-menu w-menu-2027 w-game-front w-nextgen-front' });
  const cityHost = h('div', { class: 'tgg-city' });
  cityHost.setAttribute('aria-hidden', 'true');
  screen.append(
    cityHost,
    h('div', { class: 'tgg-vignette', 'aria-hidden': 'true' }),
    h('div', { class: 'tgg-grain', 'aria-hidden': 'true' }),
  );

  /* ------------------------------------------------------------------ top */

  const header = h(
    'header',
    { class: 'tgg-top' },
    h(
      'div',
      { class: 'tgg-brand' },
      h('span', { class: 'tgg-mark', text: 'TGG' }),
      h(
        'div',
        { class: 'tgg-brand-copy' },
        h('strong', { text: 'TGG World' }),
        h('em', { text: 'Tru Go Getta Productions · 2027' }),
      ),
    ),
    h(
      'div',
      { class: 'tgg-top-actions' },
      createFullscreenButton(),
      h('a', { class: 'tgg-top-btn', href: './play.html', text: 'TV mode' }),

    ),
  );
  screen.appendChild(header);

  /* ----------------------------------------------------------------- nav */

  function navItem({ index, label, sub, onclick, disabled = false, primary = false, ariaLabel = '', tag = '', artwork = '' }) {
    const button = h(
      'button',
      {
        class: `w-menu-entry tgg-nav-item ${primary ? 'is-primary' : ''} ${disabled ? 'is-disabled' : ''}`.trim(),
        type: 'button',
        disabled,
        dataset: { index },
        'aria-disabled': disabled ? 'true' : 'false',
        onclick: disabled ? null : onclick,
      },
      artwork ? h('span', { class: `tgg-nav-art tgg-nav-art--${artwork}`, 'aria-hidden': 'true' }) : null,
      h(
        'span',
        { class: 'tgg-nav-copy' },
        h(
          'span',
          { class: 'w-menu-entry-label tgg-nav-label' },
          label,
          tag ? h('em', { class: 'tgg-nav-tag', text: tag }) : null,
        ),
        h('span', { class: 'w-menu-entry-sub tgg-nav-sub', text: sub }),
      ),
      h('span', { class: 'tgg-nav-go', 'aria-hidden': 'true', text: '›' }),
    );
    if (ariaLabel) button.setAttribute('aria-label', ariaLabel);
    return button;
  }

  function moreItem(label, onclick, { disabled = false, tag = '' } = {}) {
    return h(
      'button',
      {
        class: `w-menu-entry tgg-more-btn ${disabled ? 'is-disabled' : ''}`.trim(),
        type: 'button',
        disabled,
        text: tag ? `${label} · ${tag}` : label,
        onclick: disabled ? null : onclick,
      },
    );
  }

  const nav = h(
    'nav',
    { class: 'tgg-nav', 'aria-label': 'Main menu' },
    navItem({
      index: '01',
      label: 'New Game',
      sub: 'Start Your Life · create a character',
      primary: !save,
      ariaLabel: 'Start a New Life',
      tag: 'New Chapter',
      artwork: 'chapter',
      onclick: () => onNewLife?.(),
    }),
    navItem({
      index: '02',
      label: 'Continue',
      sub: save ? `${summary.name} · ${resume?.detail || 'in the city'}` : 'No career on this device',
      disabled: !save,
      primary: !!save,
      artwork: 'continue',
      onclick: () => onContinue?.(resumeId),
    }),
    navItem({
      index: '03',
      label: 'Load Game',
      sub: save ? `${entry?.vehicle.name || 'Garage ready'} · saved on this device` : 'No saved career yet',
      artwork: 'load',
      onclick: () => openPanel('load'),
    }),
    navItem({
      index: '04',
      label: 'World Map',
      sub: save ? 'Meridian · Chester · Charlotte · Fort Mill' : 'Start a life to open the map',
      disabled: !save || !(onMap || onLife),
      onclick: () => (onMap ? onMap() : onLife?.()),
    }),
    navItem({
      index: '05',
      label: 'Game Modes',
      sub: 'Campaign · free roam · career · universe',
      onclick: () => openPanel('modes'),
    }),
    navItem({
      index: '06',
      label: 'Settings',
      sub: 'Sound, motion, text size and subtitles.',
      onclick: () => (onSettingsScreen ? onSettingsScreen() : openPanel('settings')),
    }),
    ...(onLostHeir ? [navItem({
      index: '07',
      label: 'The Lost Heir',
      ariaLabel: 'The Lost Heir Bonus Episode',
      sub: 'A Princess’s Promise · separate four-chapter story',
      tag: 'Bonus Episode',
      artwork: 'chapter',
      onclick: () => onLostHeir(),
    })] : []),
  );

  const more = h(
    'div',
    { class: 'tgg-more', 'aria-label': 'More game modes' },
    moreItem('Story & Missions', () => openPanel('story')),
    moreItem('Agency HQ', () => onAgency?.(), { disabled: !onAgency }),
    moreItem('Production', () => onProduction?.(), { disabled: !onProduction }),
    moreItem('Original Campaign', () => onCampaign?.(campaignId), { tag: campaignMission ? 'Gate 9' : '' }),
    h('span', { class: 'tgg-more-sep', text: '·' }),
    moreItem('Free Roam', () => onFreeRoam?.(), { disabled: !save || !onFreeRoam }),
    h('span', { class: 'tgg-more-sep', text: '·' }),
    moreItem('Vehicles', () => onVehicles?.(), { disabled: !save || !onVehicles }),
    h('span', { class: 'tgg-more-sep', text: '·' }),
    moreItem('Character Creator', () => onNewCareer?.(), { disabled: !onNewCareer }),
    h('span', { class: 'tgg-more-sep', text: '·' }),
    moreItem('Careers', () => (onCareerSelect ? onCareerSelect() : onNewCareer?.()), { disabled: !save || !(onCareerSelect || onNewCareer) }),
    h('span', { class: 'tgg-more-sep', text: '·' }),
    moreItem('Inventory', () => onInventory?.(), { disabled: !save || !onInventory }),
    h('span', { class: 'tgg-more-sep', text: '·' }),
    moreItem('Life & World', () => onLife?.(), { disabled: !save || !onLife }),
    h('span', { class: 'tgg-more-sep', text: '·' }),
    moreItem('Atlas of Echoes', () => onAtlas?.(), { disabled: !save || !onAtlas, tag: mystic?.discovered ? `${mystic.seals}/12` : '' }),
  );

  const cityStreet = h('button', { class: 'tgg-look-btn', type: 'button', 'aria-pressed': 'true', text: 'Street level' });
  const citySkyline = h('button', { class: 'tgg-look-btn', type: 'button', 'aria-pressed': 'false', text: 'Skyline' });
  const selectCityLook = (view) => {
    cityHost.dataset.view = view;
    cityStreet.setAttribute('aria-pressed', String(view === 'street'));
    citySkyline.setAttribute('aria-pressed', String(view === 'skyline'));
  };
  cityStreet.addEventListener('click', () => selectCityLook('street'));
  citySkyline.addEventListener('click', () => selectCityLook('skyline'));
  selectCityLook('street');

  const profileStrip = save && entry
    ? h(
        'div',
        { class: 'tgg-profile', 'aria-label': 'Saved career summary' },
        h('div', { class: 'w-continue-avatar', html: avatarSvg(save.profile.avatar || defaultAvatarConfig()) }),
        h(
          'div',
          { class: 'tgg-profile-info' },
          h('strong', { text: summary.name }),
          h('span', { text: `${summary.career} · ${summary.rank} · LV ${summary.level}` }),
          h('span', {
            text: ending
              ? `Act 4 · ${ending.title}`
              : entry.origin
                ? `${entry.origin.hometown}, ${entry.origin.state} → ${entry.origin.destination}`
                : entry.label,
          }),
        ),
        h(
          'div',
          { class: 'tgg-profile-stats' },
          h('span', {}, h('em', { text: 'Cash' }), h('b', { text: fmtMoney(summary.cash) })),
          h('span', {}, h('em', { text: 'Rep' }), h('b', { text: summary.reputation })),
          h('span', {}, h('em', { text: 'Sessions' }), h('b', { text: summary.releases })),
        ),
        h('button', { class: 'w-icon-btn', type: 'button', title: 'Delete career', 'aria-label': 'Delete career', text: '⌫', onclick: onDelete }),
      )
    : null;

  const recoveryStrip = recovery?.stuck
    ? h(
        'div',
        { class: 'tgg-recovery' },
        h('strong', { text: 'Mission recovery' }),
        h('p', { text: recovery.line }),
        h(
          'div',
          { class: 'tgg-recovery-actions' },
          ...recovery.options.map((option) =>
            h('button', {
              class: `tgg-action ${option.id === 'suspend' ? 'primary' : ''}`.trim(),
              type: 'button',
              disabled: !option.enabled,
              title: option.line,
              text: option.label,
              onclick: option.enabled ? () => onRecovery?.(option.id) : null,
            }),
          ),
        ),
      )
    : null;

  const hero = h(
    'section',
    { class: 'tgg-hero' },
    h('span', { class: 'tgg-kicker', text: 'A Tru Go Getta Production' }),
    h(
      'h1',
      { class: 'tgg-title' },
      h('span', { class: 'tgg-title-world', text: 'TGG World' }),
      h('span', { class: 'tgg-title-year', text: '2027' }),
    ),
    h('p', { class: 'tgg-tagline', text: 'Your Life. Your City. Your Legacy.' }),
    nav,
    onProduction ? h('div', { class: 'tgg-studio-shortcut' },
      navItem({
        index: '07',
        label: 'Studio 2027',
        sub: 'Open the production workspace in this game',
        artwork: 'studio',
        onclick: () => onProduction(),
      }),
    ) : null,
    recoveryStrip,
  );

  const side = h(
    'aside',
    { class: 'tgg-side' },
    h('span', { class: 'tgg-side-city', text: 'Meridian' }),
    h('span', { class: 'tgg-side-rule' }),
    h('span', { class: 'tgg-side-meta', text: 'Chester · Rock Hill · Charlotte' }),
    h('div', { class: 'tgg-city-looks', 'aria-label': 'Meridian live preview', role: 'group' }, cityStreet, citySkyline),
    h('span', { class: 'tgg-side-objective', text: save ? `${summary.career} · ${summary.rank}` : 'New life ready' }),
    h('span', { class: 'tgg-side-meta', text: `${completed.length} missions cleared · ${entry?.vehicle.name || 'no car yet'}` }),
    profileStrip,
    h('span', { class: 'tgg-side-hint' }, h('b', { text: '↑ ↓' }), ' select · ', h('b', { text: 'Enter' }), ' confirm · ', h('b', { text: 'Esc' }), ' back'),
  );

  const main = h('main', { class: 'tgg-main' }, hero, side);

  const foot = h(
    'footer',
    { class: 'tgg-foot' },
    h('span', { text: '↑ ↓  SELECT     ENTER  CONFIRM' }),
    h('span', { text: 'TGG WORLD / 2027' }),
  );

  /* --------------------------------------------------------------- drawer */

  const scrim = h('div', { class: 'tgg-scrim', hidden: true, onclick: () => closePanel() });
  const drawer = h('aside', { class: 'tgg-drawer', 'aria-label': 'TGG World panel', role: 'dialog', hidden: true });
  let panelKind = null;

  function panelHead(title, kicker) {
    return h(
      'div',
      { class: 'tgg-drawer-head' },
      h('div', {}, h('span', { class: 'tgg-kicker', text: kicker }), h('h2', { class: 'tgg-drawer-title', text: title })),
      h('button', { class: 'tgg-drawer-close', type: 'button', 'aria-label': 'Close panel', text: '✕', onclick: () => closePanel() }),
    );
  }

  const chapterList = h(
    'div',
    { class: 'w-menu-side' },
    h('h2', { class: 'w-side-title', text: 'THE STORY SO FAR' }),
    CHAPTERS.map((chapter) => {
      const missions = MISSIONS.filter((mission) => mission.chapterId === chapter.id).sort((a, b) => a.order - b.order);
      return h(
        'div',
        { class: 'w-chapter' },
        h(
          'div',
          { class: 'w-chapter-head' },
          h('span', { class: 'w-chapter-no', text: `CH ${chapter.number}` }),
          h('strong', { text: chapter.title }),
          h('span', { class: `w-status ${chapter.status}`, text: chapter.status === 'in-production' ? 'IN PRODUCTION' : 'DESIGNED' }),
        ),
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
                    onclick: () => {
                      closePanel();
                      onPlayMission?.(mission.id);
                    },
                  })
                : h('span', { class: 'w-mission-lock', text: locked ? 'Locked' : 'In production', title: locked ? access.reason : '' }),
            );
          }),
        ),
      );
    }),
  );

  function renderSettings(body) {
    body.innerHTML = '';
    body.append(
      ...[
        h(
        'div',
        { class: 'tgg-panel-rows' },
        ...SETTINGS_ROWS.map((row) => {
          const on = save ? save.settings?.[row.id] !== false : true;
          return h(
            'button',
            {
              class: 'tgg-toggle',
              type: 'button',
              'aria-pressed': on ? 'true' : 'false',
              onclick: () => {
                onSettings?.(row.id, !on);
                if (save?.settings) save.settings[row.id] = !on;
                renderSettings(body);
              },
            },
            h('span', { text: row.label }),
            h('b', { text: on ? 'ON' : 'OFF' }),
          );
        }),
      ),
      onSettingsScreen
        ? h('button', {
            class: 'tgg-action primary',
            type: 'button',
            text: 'Open full settings',
            style: { marginTop: '14px', width: '100%' },
            onclick: () => {
              closePanel();
              onSettingsScreen();
            },
          })
        : null,
      h('p', {
        class: 'tgg-note',
        text: 'Display scale, accessibility and touch controls also live in the full settings screen; the phone’s Settings app has the in-world copy.',
      }),
      h('p', { class: 'tgg-note', text: `${CHARACTERS.length} cast members · ${completed.length} missions cleared · ${mystic?.discovered ? `${mystic.seals}/12 realm seals` : 'Atlas unopened'}` }),
      ].filter(Boolean),
    );
  }

  function renderLoad(body) {
    body.innerHTML = '';
    body.append(
      h(
        'div',
        { class: 'tgg-slot' },
        h('span', { class: 'tgg-slot-kicker', text: 'Slot 01 · this device' }),
        h('strong', { text: summary?.name || 'Empty slot' }),
        h('p', {
          text: summary
            ? `${summary.career} · ${summary.rank} · LV ${summary.level} · ${fmtMoney(summary.cash)} cash`
            : 'No career has been saved here. Start a new life to fill it.',
        }),
        save && resume?.detail
          ? h('div', { class: 'tgg-slot-resume' },
              h('span', { text: 'Resume point' }),
              h('span', { text: resume.detail }))
          : null,
        h(
          'div',
          { class: 'tgg-slot-actions' },
          save
            ? h('button', {
                class: 'tgg-action primary',
                type: 'button',
                text: 'Load',
                onclick: () => {
                  closePanel();
                  onContinue?.(resumeId);
                },
              })
            : null,
          h('button', {
            class: 'tgg-action',
            type: 'button',
            text: save ? 'New Life' : 'Start a New Life',
            onclick: () => {
              closePanel();
              onNewLife?.();
            },
          }),
          save
            ? h('button', {
                class: 'tgg-action danger',
                type: 'button',
                text: 'Delete career',
                onclick: () => {
                  closePanel();
                  onDelete?.();
                },
              })
            : null,
        ),
      ),
      h('p', { class: 'tgg-note', text: 'Saves are local to this browser. Loading replaces the career currently in memory; the slot above is the only one.' }),
    );
  }

  function openPanel(kind) {
    panelKind = kind;
    drawer.hidden = false;
    scrim.hidden = false;
    screen.classList.add('has-panel');
    drawer.innerHTML = '';
    if (kind === 'modes') {
      const modes = onUniverseMode ? buildUniverseModeList(universeModeRows({
        hasCareer: Boolean(save?.profile?.id), capabilities: universeCapabilities,
      }), { onLaunch:onUniverseMode, onExport:save ? onUniverseProfileExport : null }) : null;
      drawer.append(panelHead('Game Modes', 'One career · many ways to play'), h('div', { class:'tgg-drawer-body' }, modes, more));
    } else if (kind === 'story') {
      drawer.append(panelHead('Game Universe', 'chapters · cast · realms'), h('div', { class: 'tgg-drawer-body' }, chapterList));
    } else if (kind === 'settings') {
      const body = h('div', { class: 'tgg-drawer-body' });
      renderSettings(body);
      drawer.append(panelHead('Settings', 'system'), body);
    } else {
      const body = h('div', { class: 'tgg-drawer-body' });
      renderLoad(body);
      drawer.append(panelHead('Load Game', 'save management'), body);
    }
    drawer.querySelector('.tgg-drawer-close')?.focus?.();
  }

  function closePanel() {
    panelKind = null;
    drawer.hidden = true;
    scrim.hidden = true;
    screen.classList.remove('has-panel');
  }

  // The story list lives in the hidden drawer from mount time: the menu tests
  // and the mission board read `.w-mission` rows even while the drawer is shut,
  // and opening the drawer moves the same nodes into view.
  drawer.appendChild(chapterList);
  screen.append(main, foot, scrim, drawer);
  root.appendChild(screen);

  // The live city is a large three.js scene. Load it after the menu has painted
  // and the browser is idle, so the title, the save summary and the first
  // button are interactive before the backdrop costs a frame. The CSS gradient
  // underneath is the fallback and is visible immediately.
  const startCity = () => {
    import('./menu-city.js')
      .then(({ mountCityBackdrop }) => {
        if (!screen.isConnected) return;
        mountCityBackdrop(cityHost);
      })
      .catch((error) => console.warn('[world] menu backdrop unavailable', error));
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(startCity, { timeout: 1400 });
  else setTimeout(startCity, 280);

  /* ------------------------------------------------------- game controls */

  const onKeyDown = (event) => {
    if (!screen.isConnected) {
      document.removeEventListener('keydown', onKeyDown);
      return;
    }
    if (event.key === 'Escape') {
      if (panelKind) {
        event.preventDefault();
        closePanel();
        screen.querySelector('.tgg-nav-item')?.focus?.();
      }
      return;
    }
    if (panelKind) return;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = [...nav.querySelectorAll('.tgg-nav-item:not(.is-disabled)')];
    const index = items.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const last = items.length - 1;
    let next = index;
    if (event.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    if (event.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = last;
    items[next]?.focus?.();
  };
  document.addEventListener('keydown', onKeyDown);
  // Keyboard navigation begins on the appropriate playable action.
  (nav.querySelector('.is-primary') || nav.querySelector('.tgg-nav-item'))?.focus?.();
}
