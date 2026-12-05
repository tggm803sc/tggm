// Player identity and career selection for the TGG World FreeBuff build.
import {
  AVATAR_OPTIONS,
  BACKGROUND_OPTIONS,
  CAREER_OPTIONS,
  createPlayerProfile,
  loadPlayerProfile,
  savePlayerProfile,
} from './player-profile.js';
import { careerProgressSummary, nextCareerMilestone } from './career-progression.js';
import { SAVE_KEY, careerProgression, parseProgress } from './progress.js';

const STYLE = {
  section: 'margin:16px 0;padding:14px;border:1px solid rgba(199,255,0,.24);border-radius:16px;background:rgba(9,13,18,.72)',
  heading: 'margin:0 0 5px;color:#c7ff00;font-size:11px;letter-spacing:.16em;text-transform:uppercase',
  intro: 'margin:0 0 12px;color:#aeb8c5;font-size:13px;line-height:1.45',
  // auto-fit: two columns on the desktop card, one column on phones, so a
  // select never has to clip its own selected label.
  grid: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px',
  field: 'display:flex;flex-direction:column;gap:5px;min-width:0',
  label: 'color:#aeb8c5;font-size:11px;letter-spacing:.08em;text-transform:uppercase',
  input: 'width:100%;min-height:44px;box-sizing:border-box;padding:10px 11px;border:1px solid rgba(255,255,255,.2);border-radius:10px;background:#111821;color:#eef2f6;font:inherit;font-size:14px',
  status: 'min-height:18px;margin:10px 0 0;color:#aeb8c5;font-size:12px;line-height:1.4',
  focus: 'margin:8px 0 0;color:#8d98a6;font-size:11px;line-height:1.45',
};

let controls = null;
let status = null;
let savedProfile = null;

function optionList(items, selected) {
  return items.map((item) => {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.label;
    option.selected = item.id === selected;
    return option;
  });
}

function field(labelText, control) {
  const wrap = document.createElement('label');
  wrap.setAttribute('style', STYLE.field);
  const label = document.createElement('span');
  label.setAttribute('style', STYLE.label);
  label.textContent = labelText;
  wrap.append(label, control);
  return wrap;
}

function build() {
  const card = document.querySelector('#start .card');
  const startButton = document.getElementById('btnStart');
  if (!card || !startButton || document.getElementById('playerProfileCreator')) return;

  const loaded = loadPlayerProfile(safeStorage());
  savedProfile = loaded.status === 'ok' ? loaded.profile : null;
  const identity = document.getElementById('playerIdentity');
  const careerLabel = (value) => CAREER_OPTIONS.find((item) => item.id === value)?.label ?? 'Career';
  if (identity && savedProfile) identity.textContent = `${savedProfile.alias} · ${careerLabel(savedProfile.career)}`;
  const defaults = savedProfile ?? {
    alias: 'Local',
    career: 'artist',
    background: 'independent',
    avatar: 'streetwear',
  };

  const section = document.createElement('section');
  section.id = 'playerProfileCreator';
  section.setAttribute('style', STYLE.section);
  const heading = document.createElement('p');
  heading.setAttribute('style', STYLE.heading);
  heading.textContent = savedProfile ? 'Player profile · continue career' : 'Create your player';
  const intro = document.createElement('p');
  intro.setAttribute('style', STYLE.intro);
  intro.textContent = 'Choose your identity and starting lane. Your profile is saved separately from the original Act I driving record.';
  const grid = document.createElement('div');
  grid.setAttribute('style', STYLE.grid);

  const careerFocus = document.createElement('p');
  careerFocus.id = 'playerCareerFocus';
  careerFocus.setAttribute('style', 'margin:10px 0 0;color:#c7ff00;font-size:12px;line-height:1.5');

  // The saved career level, XP and reputation, read from save v3. This is the
  // profile view of the same numbers the in-game HUD shows.
  const careerProgress = document.createElement('p');
  careerProgress.id = 'playerCareerProgress';
  careerProgress.setAttribute('style', 'margin:8px 0 0;color:#aeb8c5;font-size:12px;line-height:1.5');

  const alias = document.createElement('input');
  alias.id = 'playerAlias';
  alias.type = 'text';
  alias.maxLength = 24;
  alias.autocomplete = 'nickname';
  alias.placeholder = 'Player name';
  alias.value = defaults.alias;
  alias.setAttribute('style', STYLE.input);

  const career = document.createElement('select');
  career.id = 'playerCareer';
  career.setAttribute('style', STYLE.input);
  career.append(...optionList(CAREER_OPTIONS, defaults.career));

  const background = document.createElement('select');
  background.id = 'playerBackground';
  background.setAttribute('style', STYLE.input);
  // Short option text, full description underneath: a 320px select cannot show
  // "Independent — building from the ground up" without truncating it.
  background.setAttribute('aria-describedby', 'playerBackgroundFocus');
  background.append(...optionList(
    BACKGROUND_OPTIONS.map((item) => ({ ...item, label: item.label.split(' — ')[0] })),
    defaults.background,
  ));

  const avatar = document.createElement('select');
  avatar.id = 'playerAvatar';
  avatar.setAttribute('style', STYLE.input);
  avatar.append(...optionList(AVATAR_OPTIONS, defaults.avatar));

  // Mobile browsers do not consistently honor scroll-padding when a native
  // select receives focus inside a sticky-dock card. Move the focused field
  // above the actual rendered dock after the browser's focus scroll.
  const keepFieldClearOfDock = (control) => {
    control.addEventListener('focus', () => {
      requestAnimationFrame(() => {
        const scrollContainer = control.closest('.card');
        const dock = scrollContainer?.querySelector('.cta-dock');
        if (!scrollContainer || !dock) return;
        const fieldBox = control.getBoundingClientRect();
        const dockBox = dock.getBoundingClientRect();
        const overlap = fieldBox.bottom - dockBox.top + 8;
        if (overlap > 0) scrollContainer.scrollTop += overlap;
      });
    });
  };
  [alias, career, background, avatar].forEach(keepFieldClearOfDock);

  grid.append(
    field('Player name', alias),
    field('Career path', career),
    field('Background', background),
    field('Avatar style', avatar),
  );
  status = document.createElement('p');
  status.id = 'playerProfileStatus';
  status.setAttribute('style', STYLE.status);
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.textContent = loaded.status === 'newer'
    ? 'A newer profile exists on this device. It will not be overwritten.'
    : savedProfile
      ? 'Existing profile loaded on this device.'
      : 'New profile · choose your path to begin.';
  const backgroundFocus = document.createElement('p');
  backgroundFocus.id = 'playerBackgroundFocus';
  backgroundFocus.setAttribute('style', STYLE.focus);
  const backgroundLabel = (value) => BACKGROUND_OPTIONS.find((item) => item.id === value)?.label ?? '';
  backgroundFocus.textContent = backgroundLabel(defaults.background);
  background.addEventListener('change', () => {
    backgroundFocus.textContent = backgroundLabel(background.value);
  });
  section.append(heading, intro, grid, backgroundFocus, careerFocus, careerProgress, status);
  // The button can sit inside the short-phone dock, so anchor on that wrapper.
  const anchor = startButton.closest('.cta-dock') ?? startButton;
  if (anchor.parentNode === card) card.insertBefore(section, anchor);
  else card.append(section);

  const updateCareerProgress = () => {
    const stored = parseProgress(safeStorage()?.getItem(SAVE_KEY) ?? null);
    const progression = careerProgression(stored.progress);
    const summary = careerProgressSummary(progression, career.value);
    if (!summary) {
      careerProgress.textContent = '';
      return;
    }
    const next = nextCareerMilestone(progression, career.value);
    const threshold = summary.nextLevelXp === null
      ? 'max level'
      : `${summary.xp}/${summary.nextLevelXp} XP to level ${summary.level + 1}`;
    careerProgress.textContent = `LEVEL ${summary.level} · ${threshold} · ${summary.reputation} REP · ${summary.milestoneCount}/${summary.milestoneTotal} milestones${next ? ` · next: ${next.label}` : ' · all recorded'}`;
  };
  const updateCareerFocus = () => {
    careerFocus.textContent = CAREER_OPTIONS.find((item) => item.id === career.value)?.focus ?? '';
    updateCareerProgress();
  };
  career.addEventListener('change', updateCareerFocus);
  updateCareerFocus();

  controls = { alias, career, background, avatar };
  startButton.addEventListener('click', (event) => {
    const result = createPlayerProfile({
      id: savedProfile?.id ?? makeProfileId(),
      alias: controls.alias.value,
      career: controls.career.value,
      background: controls.background.value,
      avatar: controls.avatar.value,
      createdAt: savedProfile?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    if (!result.ok) {
      event.preventDefault();
      event.stopImmediatePropagation();
      status.textContent = result.errors.join(' ');
      status.style.color = '#ff8a8a';
      controls.alias.focus();
      return;
    }
    const saved = savePlayerProfile(safeStorage(), result.profile);
    if (saved.status !== 'saved') {
      event.preventDefault();
      event.stopImmediatePropagation();
      status.textContent = 'Profile could not be saved on this device. Check browser storage and try again.';
      status.style.color = '#ff8a8a';
      return;
    }
    savedProfile = saved.profile;
    updateCareerProgress();
    if (identity) identity.textContent = `${saved.profile.alias} · ${careerLabel(saved.profile.career)}`;
    status.textContent = `Profile saved · ${saved.profile.alias} · ${saved.profile.career}`;
    status.style.color = '#c7ff00';
  }, true);
}

function safeStorage() {
  try { return window.localStorage; } catch { return null; }
}

function makeProfileId() {
  try {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  } catch { /* use the local fallback below */ }
  return `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', build, { once: true });
} else {
  build();
}
