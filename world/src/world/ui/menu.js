/**
 * TGG World main menu.
 *
 * The menu is where a player decides what they are doing: start a life, continue
 * one, play the original campaign, or walk into the city with no mission at all.
 * None of those entries starts Deadline at Gate 9 by accident; the campaign is
 * one item on the list and it says so.
 */
import { h } from '../../ui/dom.js';
import { CHAPTERS, MISSIONS } from '../data/story.js';
import { CHARACTERS } from '../data/cast.js';
import { careerSummary } from '../save.js';
import { missionAvailable } from '../progression.js';
import { endingRecord } from '../act4-offer.js';
import { launchMissionId } from '../launch.js';
import { worldSummary } from '../schema.js';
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
  onPlayMission,
  onProduction,
  onAgency,
  onDelete,
  onSettings,
  onAtlas,
  onLife,
  recovery = null,
}) {
  const summary = save ? careerSummary(save) : null;
  const world = worldSummary(project);
  const completed = save?.progress?.missionsCompleted || [];
  const ending = save ? endingRecord(save) : null;
  const entry = save ? entrySummary(save) : null;
  // The Atlas is an artifact, so it sits on the menu as a book you may open, not
  // as a mission you are handed.
  const mystic = save ? mysticSummary(save) : null;
  // What the campaign button would open, computed but never auto-started.
  const campaignId = save ? launchMissionId(save, MISSIONS) : 'm1-01-deadline-gate-9';
  const campaignMission = MISSIONS.find((mission) => mission.id === campaignId) || null;
  // Continue resumes what the player is actually doing. The decision lives in
  // entry.js so this label and the place it opens cannot disagree.
  const resume = save ? continueDecision(save, { nextMissionId: campaignId }) : null;
  const resumeId = resume?.target || 'free-roam';

  const screen = h('div', { class: 'w-screen w-menu' });
  screen.innerHTML = `
    <div class="w-menu-sky" aria-hidden="true">
      <div class="w-runway"></div>
      <div class="w-terminal"></div>
      <div class="w-menu-glow"></div>
      <div class="w-menu-grain"></div>
    </div>
  `;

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
      h('button', { class: 'w-btn ghost', type: 'button', text: 'Agency HQ', onclick: onAgency }),
      h('button', { class: 'w-btn ghost', type: 'button', text: 'Production dashboard', onclick: onProduction }),
    ),
  );
  screen.appendChild(header);

  const settingsPanel = h('div', { class: 'w-menu-settings', hidden: true });
  let settingsOpen = false;

  function renderSettings() {
    settingsPanel.innerHTML = '';
    settingsPanel.append(
      h('h3', { class: 'w-side-title small', text: 'SETTINGS' }),
      ...SETTINGS_ROWS.map((row) => {
        const on = save ? save.settings?.[row.id] !== false : true;
        return h(
          'button',
          {
            class: `w-btn ${on ? '' : 'ghost'}`,
            type: 'button',
            text: `${row.label} · ${on ? 'ON' : 'OFF'}`,
            onclick: () => {
              onSettings?.(row.id, !on);
              renderSettings();
            },
          },
        );
      }),
      h('p', {
        class: 'w-phone-sub',
        text: 'Display scale and touch controls live in the phone’s Settings app once you are in the world.',
      }),
    );
  }
  renderSettings();

  function entryButton(label, sub, onclick, { primary = false, disabled = false, tag = '' } = {}) {
    return h(
      'button',
      {
        class: `w-menu-entry ${primary ? 'primary' : ''} ${disabled ? 'is-disabled' : ''}`.trim(),
        type: 'button',
        disabled,
        'aria-disabled': disabled ? 'true' : 'false',
        onclick: disabled ? null : onclick,
      },
      h('span', { class: 'w-menu-entry-label', text: label }),
      h('span', { class: 'w-menu-entry-sub', text: sub }),
      tag ? h('span', { class: 'w-menu-entry-tag', text: tag }) : null,
    );
  }

  const entryGrid = h(
    'div',
    { class: 'w-menu-grid' },
    entryButton('Start a New Life', 'A life, a hometown and a car of your own. No mission attached.', onNewLife, {
      primary: !save,
    }),
    save
      ? entryButton('Continue Your Story', `${summary.name} · ${resume?.detail || 'in the city'}`, () => onContinue(resumeId), { primary: true })
      : entryButton('Continue Your Story', 'No career yet.', null, { disabled: true }),
    entryButton(
      'Original Campaign',
      campaignMission ? `Meridian story · ${campaignMission.title}` : 'The Meridian story.',
      () => onCampaign(campaignId),
      { tag: 'GATE 9' },
    ),
    save
      ? entryButton('Free Roam', `Walk out with no mission · ${entry?.vehicle.name || 'your car'}`, () => onFreeRoam())
      : entryButton('Free Roam', 'Needs a career first.', null, { disabled: true }),
    save
      ? entryButton('Vehicle Collection', `Currently driving ${entry?.vehicle.name || 'a car'}`, () => onVehicles())
      : entryButton('Vehicle Collection', 'Needs a career first.', null, { disabled: true }),
    entryButton(
      'Atlas of Echoes',
      mystic?.discovered
        ? `${mystic.seals} of 12 Realm Seals carried · ${mystic.runs} expeditions`
        : 'A book that opens twelve realms. Reading it is optional.',
      save && onAtlas ? onAtlas : null,
      save ? { tag: 'MYSTIC REALMS' } : { disabled: true },
    ),
    entryButton('Character Creator', 'Build a person, then choose where they wake up.', onNewCareer),
    entryButton('Story Universe', 'Chapters, missions and the cast.', () => {
      const side = screen.querySelector('.w-menu-side');
      side?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      side?.classList?.add('is-open');
    }),
    entryButton(
      'Life & World',
      'Apartment, travel, World Atlas, school, producer career and city activities.',
      save && onLife ? onLife : null,
      save ? { tag: 'LIVING UNIVERSE' } : { disabled: true },
    ),
    entryButton('Career Universe', 'Every career, and what each one unlocks.', null, {
      disabled: true,
      tag: 'IN PRODUCTION',
    }),
    entryButton('Settings', 'Sound, motion, text size and subtitles.', () => {
      settingsOpen = !settingsOpen;
      settingsPanel.hidden = !settingsOpen;
      settingsPanel.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }),
  );

  const hero = h(
    'section',
    { class: 'w-hero' },
    h('span', { class: 'w-kicker', text: 'A TGG CREATIVE UNIVERSE PRODUCTION' }),
    h('h1', { class: 'w-title' }, 'TGG ', h('span', { text: 'WORLD' }), h('small', { class: 'w-title-year', text: '2027' })),
    h('p', {
      class: 'w-hero-logline',
      text: 'Your Life. Your City. Your Legacy.',
    }),
    h(
      'div',
      { class: 'w-hero-chips' },
      h('span', { class: 'w-chip' }, 'OPEN-WORLD CAREER SIM'),
      h('span', { class: 'w-chip' }, 'PC + ANDROID'),
      h('span', { class: 'w-chip', text: save ? `${completed.length} MISSIONS CLEARED` : 'NEW LIFE READY' }),
    ),
    entryGrid,
    settingsPanel,
    save && entry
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
                : `${entry.label} · ${entry.vehicle.name}`,
            }),
            h('span', {
              class: 'w-continue-next',
              text: entry.origin
                ? `${entry.origin.hometown}, ${entry.origin.state} → ${entry.origin.destination}, ${entry.origin.destinationState}`
                : '',
            }),
          ),
          h('button', { class: 'w-icon-btn', type: 'button', title: 'Delete career', 'aria-label': 'Delete career', text: '⌫', onclick: onDelete }),
        )
      : null,
    save && entry?.mode === 'new-life'
      ? h(
          'div',
          { class: 'w-continue-card w-moving-card' },
          h(
            'div',
            { class: 'w-continue-info' },
            h('strong', { text: `Chapter 1 · ${entry.movingDay.chapter}` }),
            h('span', {
              class: 'w-continue-role',
              text: `${entry.movingDay.done.length}/${entry.movingDay.total} objectives · ${entry.movingDay.rows.filter((row) => !row.done).map((row) => row.label).join(' · ') || 'complete'}`,
            }),
            h('span', { class: 'w-continue-next', text: 'Continue Your Story drops you back on the street where you left off.' }),
          ),
        )
      : null,
    recovery?.stuck
      ? h(
          'div',
          { class: 'w-continue-card w-recovery-card' },
          h(
            'div',
            { class: 'w-continue-info' },
            h('strong', { text: 'Mission recovery' }),
            h('span', { class: 'w-continue-role', text: recovery.line }),
            h(
              'div',
              { class: 'w-phone-actions' },
              ...recovery.options.map((option) =>
                h('button', {
                  class: `w-btn ${option.id === 'suspend' ? 'primary' : ''}`,
                  type: 'button',
                  disabled: !option.enabled,
                  title: option.line,
                  text: option.label,
                  onclick: option.enabled ? () => onRecovery?.(option.id) : null,
                }),
              ),
            ),
          ),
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
    h('span', { text: 'TGG WORLD 2027 · Development build' }),
  );

  const main = h('main', { class: 'w-menu-main' }, hero, h('div', { class: 'w-menu-side-wrap' }, chapterList, cast));
  screen.append(main, footer);
  root.appendChild(screen);
}
