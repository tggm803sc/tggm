/**
 * TGG World — application bootstrap.
 *
 * A separate page inside the TGG Creative Universe app. It owns its project
 * document and career saves and never touches the studio scene, the frozen RC
 * or any release artifact.
 */
import './world.css';
import { app, loadPrefs } from '../core/state.js';
import { bootstrapWorldProject } from './bootstrap.js';
import { saveWorldProject, worldSummary } from './schema.js';
import { addRelease, applyMissionResult, createCareerSave, deleteSave, loadSave, writeSave } from './save.js';
import { levelForXp } from './avatar-config.js';
import { createHud } from './game/hud.js';
import { createSession } from './game/session.js';
import { createAudio } from './game/audio.js';
import { detectProfile, webglSupported } from './game/engine.js';
import { mountMenu } from './ui/menu.js';
import { mountCreation } from './ui/creation.js';
import { mountDashboard } from './ui/dashboard.js';
import {
  approveGate,
  refineStageWithProvider,
  requestRevision,
  runReadyStages,
  runStage,
  withdrawGate,
} from './director.js';
import { artifactToText } from './pipeline.js';
import { missionById, MISSIONS } from './data/story.js';
import { resetWorldProduction } from './bootstrap.js';
import { completeJSON, providerReady, providerStatus } from '../ai/providers.js';
import { h } from '../ui/dom.js';

const root = document.getElementById('world-root');
const RUNTIME = {
  project: null,
  save: null,
  session: null,
  hud: null,
  audio: null,
  dash: null,
  lastMission: 'm1-01-deadline-gate-9',
};

function persistSave() {
  if (!RUNTIME.save) return { ok: false };
  const result = writeSave(RUNTIME.save);
  if (!result.ok) console.warn('[TGG World] save failed', result.message);
  return result;
}

function persistProject() {
  if (!RUNTIME.project) return { ok: false };
  const result = saveWorldProject(RUNTIME.project);
  if (!result.ok) console.warn('[TGG World] production save failed', result.message);
  return result;
}

function clearRoot() {
  teardownGame();
  root.innerHTML = '';
}

function teardownGame() {
  if (RUNTIME.session) {
    try {
      RUNTIME.session.destroy();
    } catch (error) {
      console.warn('[TGG World] session teardown', error);
    }
    RUNTIME.session = null;
  }
  if (RUNTIME.hud) {
    RUNTIME.hud.destroy();
    RUNTIME.hud = null;
  }
  if (RUNTIME.audio) {
    RUNTIME.audio.dispose();
    RUNTIME.audio = null;
  }
  const existing = document.querySelector('.w-game');
  if (existing) existing.remove();
  document.body.classList.remove('world-playing');
}

function showMenu() {
  clearRoot();
  mountMenu(root, {
    save: RUNTIME.save,
    project: RUNTIME.project,
    onContinue: (missionId) => startGame(missionId),
    onPlayMission: (missionId) => {
      if (!RUNTIME.save) {
        showCreation();
        return;
      }
      startGame(missionId);
    },
    onNewCareer: () => {
      if (RUNTIME.save && !window.confirm('Start a new career? This replaces your slot-1 save once the new profile is created.')) return;
      showCreation();
    },
    onProduction: () => showDashboard('overview', null, 'menu'),
    onDelete: () => {
      if (!window.confirm('Delete this career save? The TGG World production project stays.')) return;
      deleteSave('slot-1');
      RUNTIME.save = null;
      showMenu();
    },
  });
}

function showCreation() {
  clearRoot();
  mountCreation(root, {
    onCancel: showMenu,
    onCreate: (profile) => {
      const created = createCareerSave({ profile });
      if (!created.ok) {
        window.alert(created.message);
        return;
      }
      RUNTIME.save = created.save;
      persistSave();
      startGame('m1-01-deadline-gate-9');
    },
  });
}

function startGame(missionId) {
  if (!RUNTIME.save) {
    showCreation();
    return;
  }
  if (!webglSupported()) {
    clearRoot();
    root.appendChild(
      h(
        'div',
        { class: 'w-fallback' },
        h('h1', { text: 'Graphics not available' }),
        h('p', { text: 'TGG World needs WebGL 2 or WebGL 1. Enable hardware acceleration or try another browser, then reload.' }),
        h('button', { class: 'w-btn primary', type: 'button', text: 'Reload', onclick: () => location.reload() }),
      ),
    );
    return;
  }
  clearRoot();
  RUNTIME.lastMission = missionId;
  document.body.classList.add('world-playing');
  const gameRoot = h('div', { class: 'w-game' });
  const canvasHost = h('div', { class: 'w-canvas-host' });
  gameRoot.appendChild(canvasHost);
  root.appendChild(gameRoot);

  const hud = createHud({
    root: gameRoot,
    touch: detectProfile() === 'mobile',
    reducedMotion: !!RUNTIME.save.settings?.reducedMotion,
  });
  const audio = createAudio({ enabled: RUNTIME.save.settings?.sound !== false });
  RUNTIME.hud = hud;
  RUNTIME.audio = audio;
  hud.setSave(RUNTIME.save);

  const session = createSession({
    container: canvasHost,
    hud,
    audio,
    save: RUNTIME.save,
    callbacks: {
      onMissionComplete: ({ missionId: completedId, rewards }) => {
        const mission = missionById(completedId);
        const applied = applyMissionResult(RUNTIME.save, {
          missionId: completedId,
          rewards: {
            ...rewards,
            unlocks: mission?.unlocks || [],
            districts:
              completedId === 'm1-01-deadline-gate-9'
                ? ['studio-row']
                : completedId === 'm1-03-play-it-for-the-city'
                  ? ['midtown']
                  : [],
          },
        });
        if (applied.ok) {
          RUNTIME.save = applied.save;
          persistSave();
          hud.setSave(RUNTIME.save);
        }
        return RUNTIME.save;
      },
      onVenue: ({ venueId, state, cash = 0, reputation = 0, xp = 0 }) => {
        const save = RUNTIME.save;
        const profile = save.profile;
        const nextXp = Math.max(0, (profile.xp || 0) + (Number(xp) || 0));
        RUNTIME.save = {
          ...save,
          world: {
            ...(save.world || {}),
            venues: { ...(save.world?.venues || {}), [venueId]: state },
          },
          profile: {
            ...profile,
            cash: Math.max(0, (profile.cash || 0) + (Number(cash) || 0)),
            reputation: Math.max(0, (profile.reputation || 0) + (Number(reputation) || 0)),
            xp: nextXp,
          },
          progress: { ...save.progress, level: levelForXp(nextXp).level, xp: nextXp },
          modified: Date.now(),
        };
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onViolation: ({ fine }) => {
        const cash = Math.max(0, (RUNTIME.save.profile?.cash || 0) - (Number(fine) || 0));
        RUNTIME.save = {
          ...RUNTIME.save,
          profile: { ...RUNTIME.save.profile, cash },
          modified: Date.now(),
        };
        persistSave();
        hud.setSave(RUNTIME.save);
        return RUNTIME.save;
      },
      onRelease: (payload) => {
        const result = addRelease(RUNTIME.save, payload);
        if (result.ok) {
          RUNTIME.save = result.save;
          persistSave();
          hud.setSave(RUNTIME.save);
          hud.refreshPhone();
        }
      },
      onContinueStory: (nextMission) => startGame(nextMission),
      onExit: showMenu,
    },
  });
  RUNTIME.session = session;

  hud.bind({
    save: () => {
      const result = persistSave();
      hud.showToast(result.ok ? 'Career saved.' : 'Could not save this career.', 3);
    },
    dashboard: () => showDashboard('overview', null, 'game'),
    menu: () => showMenu(),
    phoneOpen: () => hud.refreshPhone(),
    phoneClose: () => {
      hud.refreshPhone();
    },
    profile: (id) => {
      RUNTIME.save.settings = { ...(RUNTIME.save.settings || {}), profile: id };
      persistSave();
      session.applyProfile(id);
    },
    timeOfDay: (id) => {
      RUNTIME.save.settings = { ...(RUNTIME.save.settings || {}), timeOfDay: id };
      persistSave();
      session.setTimeOfDay(id);
    },
    reducedMotion: (value) => {
      RUNTIME.save.settings = { ...(RUNTIME.save.settings || {}), reducedMotion: value };
      persistSave();
      hud.showToast('Reduced motion applies to the next launch.', 3);
    },
    sound: (value) => {
      RUNTIME.save.settings = { ...(RUNTIME.save.settings || {}), sound: value };
      audio.setMuted(!value);
      persistSave();
    },
    subtitles: (value) => {
      RUNTIME.save.settings = { ...(RUNTIME.save.settings || {}), subtitles: value };
      persistSave();
    },
    trafficLaws: (value) => {
      RUNTIME.save.settings = { ...(RUNTIME.save.settings || {}), trafficLaws: value };
      persistSave();
      hud.showToast(value ? 'Traffic fines on.' : 'Traffic fines off.', 2.4);
    },
    saveSettings: () => {
      persistSave();
      hud.showToast('Settings saved.', 2.4);
    },
    choice: () => {
      // Choices are recorded on the mission run; effects surface in later missions.
    },
  });

  session.start(missionId);
  window.__TGG_WORLD__ = {
    session,
    hud,
    get save() {
      return RUNTIME.save;
    },
    get project() {
      return RUNTIME.project;
    },
    startGame,
    showMenu,
    showDashboard,
    missions: MISSIONS,
    persistSave,
  };
}

function aiStatus() {
  const provider = app.ai?.provider || 'local';
  return {
    provider,
    ready: providerReady(),
    label: providerStatus(),
    detail: provider === 'local' ? 'Deterministic local generators. Configure a provider in the studio settings.' : 'External provider configured; refinements require review.',
  };
}

function showDashboard(tab = 'overview', artifact = null, origin = 'menu', message = '') {
  const existing = root.querySelector('.w-dash');
  if (existing) existing.remove();
  if (RUNTIME.dash?.origin === 'game' && origin === 'game' && RUNTIME.hud) {
    RUNTIME.hud.setPaused(true);
  }
  const previousGame = root.querySelector('.w-game');
  if (origin === 'game' && previousGame) {
    previousGame.style.display = 'none';
    if (RUNTIME.hud) RUNTIME.hud.setPaused(true);
  }
  if (origin === 'menu') clearRoot();

  const navigate = (nextTab, nextArtifact) => {
    RUNTIME.dash = { tab: nextTab, artifact: nextArtifact, origin, message: '' };
    showDashboard(nextTab, nextArtifact, origin, '');
  };

  const remount = (nextMessage = '') => {
    showDashboard(RUNTIME.dash?.tab || tab, RUNTIME.dash?.artifact || artifact, origin, nextMessage);
  };

  const actions = {
    back: () => {
      if (origin === 'game') {
        root.querySelector('.w-dash')?.remove();
        const game = root.querySelector('.w-game');
        if (game) game.style.display = '';
        if (RUNTIME.hud) RUNTIME.hud.setPaused(false);
        RUNTIME.dash = null;
      } else {
        RUNTIME.dash = null;
        showMenu();
      }
    },
    navigate,
    runStage: (stageId) => {
      const result = runStage(RUNTIME.project, stageId);
      persistProject();
      remount(result.message || result.error || 'Stage updated.');
    },
    runReady: () => {
      const result = runReadyStages(RUNTIME.project, { max: 8 });
      persistProject();
      remount(result.message || 'No stage is ready.');
    },
    approve: (gateId) => {
      const result = approveGate(RUNTIME.project, gateId, { by: 'Producer', notes: 'Approved in the production dashboard.' });
      persistProject();
      remount(result.message || 'Gate updated.');
    },
    withdraw: (gateId) => {
      const result = withdrawGate(RUNTIME.project, gateId);
      persistProject();
      remount(result.message || 'Gate updated.');
    },
    revise: (stageId, notes) => {
      const result = requestRevision(RUNTIME.project, stageId, notes);
      persistProject();
      remount(result.message || 'Revision failed.');
    },
    refine: async (stageId) => {
      const status = aiStatus();
      if (!status.ready || status.provider === 'local') {
        remount('Configure Google AI Studio or TGG AI in studio settings first.');
        return;
      }
      remount('Refining with AI — this can take a moment.');
      const result = await refineStageWithProvider(RUNTIME.project, stageId, {
        completeFn: (prompt, opts) => completeJSON(prompt, opts),
        providerLabel: `${status.provider} · ${app.ai.model || 'default model'}`,
        actor: 'AI refinement',
      });
      persistProject();
      showDashboard(RUNTIME.dash?.tab || 'pipeline', RUNTIME.dash?.artifact || null, origin, result.message);
    },
    reset: () => {
      if (!window.confirm('Reset the TGG World production project? The founding pass will regenerate all sixteen deliverables. Career saves are not touched.')) return;
      const result = resetWorldProduction({ storage: localStorage });
      if (result.project) RUNTIME.project = result.project;
      showDashboard('overview', null, origin, result.message || 'Production reset.');
    },
    copy: async (text) => {
      try {
        await navigator.clipboard.writeText(text);
        remount('Deliverable copied to the clipboard.');
      } catch {
        remount('Clipboard unavailable in this browser.');
      }
    },
    download: (artifact) => {
      const blob = new Blob([artifactToText(artifact)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `tgg-world-${artifact.stageId}.json`;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      remount('Deliverable downloaded.');
    },
  };

  RUNTIME.dash = { tab, artifact, origin, message };
  mountDashboard(root, {
    project: RUNTIME.project,
    aiStatus: aiStatus(),
    initialTab: tab,
    initialArtifact: artifact,
    actions,
    message,
  });
}

function boot() {
  loadPrefs();
  const booted = bootstrapWorldProject({ storage: localStorage });
  RUNTIME.project = booted.project;
  if (!booted.ok && !booted.project) {
    root.appendChild(
      h(
        'div',
        { class: 'w-fallback' },
        h('h1', { text: 'TGG World could not start' }),
        h('p', { text: booted.message || 'The production project could not be created.' }),
        h('button', { class: 'w-btn primary', type: 'button', text: 'Reload', onclick: () => location.reload() }),
      ),
    );
    return;
  }
  const saved = loadSave('slot-1');
  RUNTIME.save = saved.save || null;
  if (saved.errors?.length) console.warn('[TGG World] save errors', saved.errors);
  if (!webglSupported()) {
    showMenu();
    return;
  }
  showMenu();
  document.documentElement.dataset.tggWorld = booted.restored ? 'restored' : 'created';
  console.info('[TGG World]', booted.message, worldSummary(RUNTIME.project));
}

try {
  boot();
} catch (error) {
  console.error('[TGG World] boot failed', error);
  root.innerHTML = '';
  root.appendChild(
    h(
      'div',
      { class: 'w-fallback' },
      h('h1', { text: 'TGG World boot failed' }),
      h('p', { text: String(error?.message || error) }),
      h('button', { class: 'w-btn primary', type: 'button', text: 'Reload', onclick: () => location.reload() }),
    ),
  );
}

window.addEventListener('beforeunload', () => {
  try {
    if (RUNTIME.save) writeSave(RUNTIME.save);
    if (RUNTIME.project) saveWorldProject(RUNTIME.project);
  } catch {
    // storage can be blocked
  }
});
