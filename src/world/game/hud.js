/**
 * TGG World HUD, phone, map, pause, dialogue and mission overlays.
 *
 * The HUD owns presentation only: gameplay state is passed in, and every
 * action (pause, save, continue, dashboard) is a callback owned by the session.
 */
import { h } from '../../ui/dom.js';
import { TRACKS } from './sequencer.js';

const fmtMoney = (value) => `$${Math.max(0, Math.round(value)).toLocaleString('en-US')}`;

function fmtClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createHud({ root, touch = false, reducedMotion = false } = {}) {
  const state = {
    pauseOpen: false,
    phoneOpen: false,
    dialogueOpen: false,
    completeOpen: false,
    touch: { x: 0, y: 0, interact: false, brake: false, active: false },
    handlers: {},
    stats: null,
    save: null,
    sceneInfo: null,
  };

  const hud = h('div', { class: 'w-hud' });

  // Left: mission objectives.
  const missionTitle = h('strong', { class: 'w-objective-title', text: 'Ready' });
  const missionTimer = h('span', { class: 'w-objective-timer', text: '0:00' });
  const objectiveList = h('ul', { class: 'w-objective-list' });
  const objectives = h(
    'div',
    { class: 'w-objectives' },
    h('div', { class: 'w-objective-head' }, missionTitle, missionTimer),
    objectiveList,
  );

  // Right: career stats.
  const statCash = h('strong', { class: 'w-stat-value', text: '$0' });
  const statRep = h('strong', { class: 'w-stat-value', text: '0' });
  const statName = h('span', { class: 'w-stat-name', text: 'Newcomer' });
  const statRank = h('span', { class: 'w-stat-rank', text: 'Unknown' });
  const stats = h(
    'div',
    { class: 'w-stats' },
    h('div', { class: 'w-stat-identity' }, statName, statRank),
    h('div', { class: 'w-stat' }, h('span', { text: 'CASH' }), statCash),
    h('div', { class: 'w-stat' }, h('span', { text: 'REP' }), statRep),
  );

  // Bottom-left: minimap.
  const miniCanvas = h('canvas', { class: 'w-minimap', width: 360, height: 220, 'aria-label': 'District map' });
  const miniLabel = h('span', { class: 'w-minimap-label', text: 'THE RUNWAY' });
  const minimap = h('div', { class: 'w-minimap-wrap' }, miniCanvas, miniLabel);

  // Bottom-center: prompt, subtitles, toast.
  const promptLabel = h('span', { class: 'w-prompt-label', text: '' });
  const promptFill = h('span', { class: 'w-prompt-fill' });
  const prompt = h('div', { class: 'w-prompt hidden' }, promptLabel, h('span', { class: 'w-prompt-bar' }, promptFill));
  const subtitleSpeaker = h('strong', { class: 'w-sub-speaker', text: '' });
  const subtitleLine = h('span', { class: 'w-sub-line', text: '' });
  const subtitles = h('div', { class: 'w-subtitles hidden', 'aria-live': 'polite' }, subtitleSpeaker, subtitleLine);
  const toast = h('div', { class: 'w-toast hidden', 'aria-live': 'polite' });
  const tutorial = h('div', { class: 'w-tutorial hidden' });
  const center = h('div', { class: 'w-center-stack' }, tutorial, prompt, subtitles, toast);

  // Bottom-right controls.
  const phoneBtn = h('button', { class: 'w-round-btn', type: 'button', title: 'Phone (P)', 'aria-label': 'Phone', text: '☎', onclick: () => togglePhone() });
  const pauseBtn = h('button', { class: 'w-round-btn', type: 'button', title: 'Pause (Escape)', 'aria-label': 'Pause', text: '⏸', onclick: () => setPaused(true) });
  const hudButtons = h('div', { class: 'w-hud-buttons' }, phoneBtn, pauseBtn);

  // Touch controls.
  const stickKnob = h('span', { class: 'w-stick-knob' });
  const stick = h('div', { class: 'w-stick', 'aria-label': 'Movement stick' }, h('span', { class: 'w-stick-ring' }), stickKnob);
  const interactBtn = h('button', { class: 'w-touch-btn interact', type: 'button', text: 'ACT' });
  const brakeBtn = h('button', { class: 'w-touch-btn brake', type: 'button', text: 'BRAKE' });
  const touchLayer = h('div', { class: 'w-touch-controls' }, stick, h('div', { class: 'w-touch-right' }, brakeBtn, interactBtn));

  hud.append(objectives, stats, minimap, center, hudButtons);
  if (touch) hud.appendChild(touchLayer);
  root.appendChild(hud);

  // Overlays live outside the HUD layer so pointer events stay simple.
  const overlayHost = h('div', { class: 'w-overlay-host' });
  root.appendChild(overlayHost);

  // Pause overlay.
  const pauseOverlay = h(
    'div',
    { class: 'w-overlay w-pause', role: 'dialog', 'aria-label': 'Paused', hidden: true },
    h(
      'div',
      { class: 'w-modal' },
      h('span', { class: 'w-kicker', text: 'TGG WORLD' }),
      h('h2', { text: 'Paused' }),
      h(
        'div',
        { class: 'w-pause-actions' },
        h('button', { class: 'w-btn primary', type: 'button', text: 'Resume', onclick: () => setPaused(false) }),
        h('button', { class: 'w-btn', type: 'button', text: 'Phone', onclick: () => { setPaused(false); togglePhone(true); } }),
        h('button', { class: 'w-btn', type: 'button', text: 'Save career', onclick: () => call('save') }),
        h('button', { class: 'w-btn', type: 'button', text: 'Production dashboard', onclick: () => call('dashboard') }),
        h('button', { class: 'w-btn', type: 'button', text: 'Settings', onclick: () => togglePhone(true, 'settings') }),
        h('button', { class: 'w-btn danger', type: 'button', text: 'Main menu', onclick: () => call('menu') }),
      ),
      h('p', { class: 'w-fineprint', text: 'Progress saves when you complete a mission or press Save career.' }),
    ),
  );
  overlayHost.appendChild(pauseOverlay);

  // Phone overlay.
  const phoneHost = h('div', { class: 'w-phone-body' });
  const phoneOverlay = h(
    'div',
    { class: 'w-overlay w-phone', role: 'dialog', 'aria-label': 'Phone', hidden: true },
    h(
      'div',
      { class: 'w-phone-shell' },
      h(
        'div',
        { class: 'w-phone-head' },
        h('span', { class: 'w-phone-time', text: '11:48' }),
        h('span', { class: 'w-phone-carrier', text: 'MERIDIAN LTE' }),
        h('button', { class: 'w-icon-btn', type: 'button', 'aria-label': 'Close phone', text: '✕', onclick: () => togglePhone(false) }),
      ),
      phoneHost,
    ),
  );
  overlayHost.appendChild(phoneOverlay);

  // Dialogue overlay.
  const dialogueSpeaker = h('strong', { class: 'w-dialogue-speaker', text: '' });
  const dialogueLine = h('p', { class: 'w-dialogue-line', text: '' });
  const dialogueChoices = h('div', { class: 'w-dialogue-choices' });
  const dialogueNext = h('button', { class: 'w-btn primary', type: 'button', text: 'Continue ▸', onclick: () => advanceDialogue() });
  const dialogueOverlay = h(
    'div',
    { class: 'w-overlay w-dialogue', role: 'dialog', 'aria-label': 'Conversation', hidden: true },
    h(
      'div',
      { class: 'w-dialogue-box' },
      dialogueSpeaker,
      dialogueLine,
      dialogueChoices,
      h('div', { class: 'w-dialogue-foot' }, dialogueNext),
    ),
  );
  overlayHost.appendChild(dialogueOverlay);

  // Mission complete overlay.
  const completeHost = h('div', { class: 'w-complete-body' });
  const completeOverlay = h(
    'div',
    { class: 'w-overlay w-complete', role: 'dialog', 'aria-label': 'Mission complete', hidden: true },
    h('div', { class: 'w-modal w-complete-card' }, completeHost),
  );
  overlayHost.appendChild(completeOverlay);

  // Paused display.
  let paused = false;
  let toastTimer = null;
  let subtitleTimer = null;
  let dialogueQueue = [];
  let dialogueIndex = 0;
  let dialogueResolve = null;
  let dialogueChoice = null;
  let dialogueBranch = null;

  function call(name, payload) {
    state.handlers[name]?.(payload);
  }

  function setPaused(value) {
    if (state.dialogueOpen || state.completeOpen) return;
    paused = !!value;
    state.pauseOpen = paused;
    pauseOverlay.hidden = !paused;
    hud.classList.toggle('paused', paused);
    if (paused) call('pause');
    else call('resume');
  }

  function setStats(summary) {
    state.stats = summary;
    if (!summary) return;
    statCash.textContent = fmtMoney(summary.cash);
    statRep.textContent = String(summary.reputation || 0);
    statName.textContent = summary.name || 'Newcomer';
    statRank.textContent = `${summary.rank || 'Unknown'} · LV ${summary.level || 1}`;
  }

  function setMission(mission, run) {
    missionTitle.textContent = mission ? mission.title : 'Free roam';
    const list = run?.steps
      ? run.steps.map((step, index) => ({
          id: step.objectiveId,
          label: step.label,
          detail: step.detail,
          state: index < run.stepIndex ? 'done' : index === run.stepIndex ? 'active' : 'locked',
        }))
      : mission?.objectives?.map((objective, index) => ({
          id: objective.id,
          label: objective.label,
          detail: objective.detail,
          state: index === 0 ? 'active' : 'locked',
        })) || [];
    objectiveList.innerHTML = '';
    list.forEach((entry) => {
      objectiveList.appendChild(
        h(
          'li',
          { class: `w-objective ${entry.state}`, title: entry.detail || '' },
          h('span', { class: 'w-objective-mark', text: entry.state === 'done' ? '✓' : entry.state === 'active' ? '▸' : '·' }),
          h('span', { text: entry.label }),
        ),
      );
    });
  }

  function setTimer(seconds, par = 0) {
    missionTimer.textContent = fmtClock(seconds);
    missionTimer.classList.toggle('over', par > 0 && seconds > par);
  }

  function setPrompt(text, progress = null) {
    if (!text) {
      prompt.classList.add('hidden');
      promptFill.style.width = '0%';
      return;
    }
    prompt.classList.remove('hidden');
    promptLabel.textContent = text;
    promptFill.style.width = `${Math.round((progress || 0) * 100)}%`;
    prompt.querySelector('.w-prompt-bar').classList.toggle('show', progress != null);
  }

  function showSubtitle(speaker, line, duration = 4) {
    if (!state.save?.settings?.subtitles && state.save) return;
    subtitleSpeaker.textContent = speaker || '';
    subtitleSpeaker.classList.toggle('hidden', !speaker);
    subtitleLine.textContent = line;
    subtitles.classList.remove('hidden');
    if (subtitleTimer) clearTimeout(subtitleTimer);
    subtitleTimer = setTimeout(() => subtitles.classList.add('hidden'), duration * 1000);
  }

  function showToast(text, seconds = 3.2) {
    toast.textContent = text;
    toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), seconds * 1000);
  }

  function showTutorial(text, seconds = 6) {
    if (!text) {
      tutorial.classList.add('hidden');
      return;
    }
    tutorial.textContent = text;
    tutorial.classList.remove('hidden');
    clearTimeout(tutorial.dataset.timer);
    tutorial.dataset.timer = String(
      setTimeout(() => tutorial.classList.add('hidden'), seconds * 1000),
    );
  }

  function togglePhone(force, tab = 'career') {
    const next = typeof force === 'boolean' ? force : !state.phoneOpen;
    state.phoneOpen = next;
    phoneOverlay.hidden = !next;
    if (next) renderPhone(tab);
    if (next) state.handlers.phoneOpen?.();
    else state.handlers.phoneClose?.();
  }

  function renderPhone(tab = 'career') {
    phoneHost.innerHTML = '';
    const save = state.save;
    const tabs = h(
      'div',
      { class: 'w-phone-tabs' },
      ...[
        ['career', 'Career'],
        ['missions', 'Missions'],
        ['contacts', 'Contacts'],
        ['music', 'Music'],
        ['settings', 'Settings'],
      ].map(([id, label]) =>
        h('button', {
          class: `w-phone-tab ${id === tab ? 'active' : ''}`,
          type: 'button',
          text: label,
          onclick: () => renderPhone(id),
        }),
      ),
    );
    const body = h('div', { class: 'w-phone-content' });
    phoneHost.append(tabs, body);
    if (!save) {
      body.appendChild(h('p', { class: 'w-fineprint', text: 'No career loaded.' }));
      return;
    }
    if (tab === 'career') {
      body.append(
        h('h3', { text: save.profile.name }),
        h('p', { class: 'w-phone-sub', text: `${save.profile.careerLabel} · ${save.profile.districtId}` }),
        h(
          'div',
          { class: 'w-phone-stats' },
          phoneStat('Cash', fmtMoney(save.profile.cash)),
          phoneStat('Reputation', save.profile.reputation),
          phoneStat('Level', save.progress.level),
          phoneStat('Energy', `${save.profile.energy}%`),
        ),
        h('h4', { text: 'Skills' }),
        h(
          'ul',
          { class: 'w-phone-list' },
          Object.entries(save.profile.skills || {}).map(([skill, value]) =>
            h('li', {}, h('span', { text: skill }), h('strong', { text: `${value}` })),
          ),
        ),
      );
    }
    if (tab === 'missions') {
      body.append(
        h('h3', { text: 'Missions' }),
        h(
          'ul',
          { class: 'w-phone-list' },
          (state.missions || []).map((mission) =>
            h(
              'li',
              { class: save.progress.missionsCompleted.includes(mission.id) ? 'done' : '' },
              h('span', { text: `${mission.chapterId.replace('ch', 'CH ').split('-')[0]} · ${mission.title}` }),
              h('strong', { text: save.progress.missionsCompleted.includes(mission.id) ? 'Complete' : mission.status === 'implemented' ? 'Playable' : 'In production' }),
            ),
          ),
        ),
      );
    }
    if (tab === 'contacts') {
      body.append(
        h('h3', { text: 'Contacts' }),
        h(
          'ul',
          { class: 'w-phone-list contacts' },
          (state.contacts || []).map((contact) =>
            h('li', {}, h('span', { text: contact.name }), h('strong', { text: contact.role })),
          ),
        ),
        h('p', { class: 'w-fineprint', text: 'Contacts unlock as missions introduce them.' }),
      );
    }
    if (tab === 'music') {
      const releases = save.releases || [];
      body.append(
        h('h3', { text: 'Sessions & releases' }),
        releases.length
          ? h(
              'ul',
              { class: 'w-phone-list' },
              releases.map((release) =>
                h('li', {}, h('span', { text: release.title }), h('strong', { text: `${release.bpm} BPM · master` })),
              ),
            )
          : h('p', { class: 'w-fineprint', text: 'No session saved yet. Studio 808 is on Studio Row.' }),
      );
    }
    if (tab === 'settings') {
      const settings = save.settings || {};
      body.append(
        h('h3', { text: 'Settings' }),
        settingRow('Graphics', h(
          'select',
          {
            class: 'w-select',
            onchange: (event) => call('profile', event.target.value),
          },
          h('option', { value: 'auto', selected: settings.profile === 'auto' }, 'Auto'),
          h('option', { value: 'pc', selected: settings.profile === 'pc' }, 'PC · Cinematic'),
          h('option', { value: 'mobile', selected: settings.profile === 'mobile' }, 'Mobile · Performance'),
        )),
        settingRow('Time of day', h(
          'select',
          {
            class: 'w-select',
            onchange: (event) => call('timeOfDay', event.target.value),
          },
          h('option', { value: 'night', selected: (settings.timeOfDay || 'night') === 'night' }, 'Night'),
          h('option', { value: 'dusk', selected: settings.timeOfDay === 'dusk' }, 'Dusk'),
          h('option', { value: 'day', selected: settings.timeOfDay === 'day' }, 'Day'),
        )),
        settingRow('Reduced motion', toggleSwitch(settings.reducedMotion, (value) => call('reducedMotion', value))),
        settingRow('Sound', toggleSwitch(settings.sound, (value) => call('sound', value))),
        settingRow('Subtitles', toggleSwitch(settings.subtitles, (value) => call('subtitles', value))),
        settingRow(
          'Traffic fines',
          toggleSwitch(settings.trafficLaws !== false, (value) => call('trafficLaws', value)),
        ),
        h('button', { class: 'w-btn', type: 'button', text: 'Save settings', onclick: () => call('saveSettings') }),
      );
    }
  }

  function phoneStat(label, value) {
    return h('div', { class: 'w-phone-stat' }, h('span', { text: label }), h('strong', { text: String(value) }));
  }

  function settingRow(label, control) {
    return h('div', { class: 'w-setting-row' }, h('span', { text: label }), control);
  }

  function toggleSwitch(checked, onChange) {
    return h('button', {
      class: `w-switch ${checked ? 'on' : ''}`,
      type: 'button',
      role: 'switch',
      'aria-checked': checked ? 'true' : 'false',
      onclick: (event) => {
        const next = !event.currentTarget.classList.contains('on');
        event.currentTarget.classList.toggle('on', next);
        event.currentTarget.setAttribute('aria-checked', next ? 'true' : 'false');
        onChange(next);
      },
    }, h('span', {}));
  }

  /** Blocking conversation with optional branch. Resolves to the chosen id. */
  function playDialogue({ lines = [], branch = null, speakerFor = (id) => id } = {}) {
    return new Promise((resolve) => {
      dialogueQueue = lines.map((line) => ({ ...line, speaker: speakerFor(line.speakerId) || 'Player' }));
      dialogueIndex = 0;
      dialogueResolve = resolve;
      dialogueChoice = null;
      dialogueBranch = branch || null;
      state.dialogueOpen = true;
      dialogueOverlay.hidden = false;
      dialogueChoices.innerHTML = '';
      if (!lines.length) return finishDialogue();
      renderDialogueLine();
    });
  }

  function renderDialogueLine() {
    const line = dialogueQueue[dialogueIndex];
    if (!line) return;
    dialogueSpeaker.textContent = line.speaker;
    dialogueLine.textContent = line.line;
    dialogueChoices.innerHTML = '';
    dialogueNext.hidden = false;
    dialogueNext.textContent = 'Continue ▸';
    if (dialogueIndex === dialogueQueue.length - 1 && dialogueBranch) {
      dialogueNext.hidden = true;
      dialogueBranch.options.forEach((option) => {
        dialogueChoices.appendChild(
          h('button', {
            class: 'w-choice',
            type: 'button',
            onclick: () => {
              dialogueChoice = option.id;
              dialogueChoices.innerHTML = '';
              dialogueLine.textContent = option.response;
              state.handlers.choice?.(option.id);
              dialogueNext.hidden = false;
              dialogueNext.textContent = 'Finish ▸';
            },
          }, h('strong', { text: option.label }), h('span', { text: option.response })),
        );
      });
    }
  }

  function advanceDialogue() {
    if (!state.dialogueOpen) return;
    dialogueIndex += 1;
    if (dialogueIndex >= dialogueQueue.length) finishDialogue();
    else renderDialogueLine();
  }

  function finishDialogue() {
    state.dialogueOpen = false;
    dialogueOverlay.hidden = true;
    dialogueQueue = [];
    const resolve = dialogueResolve;
    const choice = dialogueChoice;
    dialogueResolve = null;
    dialogueChoice = null;
    dialogueBranch = null;
    resolve?.(choice);
  }

  function showComplete({ title, subtitle, rewards, rows = [], primaryLabel = 'Continue', onPrimary, secondaryLabel = 'Main menu', onSecondary }) {
    state.completeOpen = true;
    completeHost.innerHTML = '';
    completeHost.append(
      h('span', { class: 'w-kicker', text: 'MISSION COMPLETE' }),
      h('h2', { text: title }),
      subtitle ? h('p', { class: 'w-complete-sub', text: subtitle }) : null,
      rewards
        ? h(
            'div',
            { class: 'w-rewards' },
            h('div', {}, h('span', { text: 'Cash' }), h('strong', { text: fmtMoney(rewards.cash) })),
            h('div', {}, h('span', { text: 'Reputation' }), h('strong', { text: `+${rewards.reputation}` })),
            h('div', {}, h('span', { text: 'XP' }), h('strong', { text: `+${rewards.xp}` })),
            rewards.parBonus ? h('div', { class: 'bonus' }, h('span', { text: 'Par bonus' }), h('strong', { text: fmtMoney(rewards.parBonus) })) : null,
          )
        : null,
      rows.length ? h('ul', { class: 'w-complete-rows' }, rows.map((row) => h('li', { text: row }))) : null,
      h(
        'div',
        { class: 'w-complete-actions' },
        h('button', {
          class: 'w-btn primary',
          type: 'button',
          text: primaryLabel,
          onclick: () => {
            hideComplete();
            onPrimary?.();
          },
        }),
        onSecondary
          ? h('button', {
              class: 'w-btn',
              type: 'button',
              text: secondaryLabel,
              onclick: () => {
                hideComplete();
                onSecondary();
              },
            })
          : null,
      ),
    );
    completeOverlay.hidden = false;
  }

  function hideComplete() {
    state.completeOpen = false;
    completeOverlay.hidden = true;
  }

  function drawMinimap({ map, player, van, mission, scene, heading = 0, markers = [], objective = null } = {}) {
    if (!map) return;
    const canvas = miniCanvas;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(8,11,16,0.86)';
    ctx.fillRect(0, 0, width, height);
    // Bounds derived from the scene, padded.
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const consider = (x, z) => {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    };
    map.buildings?.forEach((b) => {
      consider(b.x - b.w / 2, b.z - b.d / 2);
      consider(b.x + b.w / 2, b.z + b.d / 2);
    });
    map.roads?.forEach((r) => {
      consider(r.x - r.w / 2, r.z - r.d / 2);
      consider(r.x + r.w / 2, r.z + r.d / 2);
    });
    if (player) consider(player.x, player.z);
    if (van) consider(van.x, van.z);
    if (!Number.isFinite(minX)) {
      minX = -20;
      maxX = 20;
      minZ = -20;
      maxZ = 20;
    }
    const pad = 14;
    const rangeX = Math.max(maxX - minX, 20);
    const rangeZ = Math.max(maxZ - minZ, 20);
    const scale = Math.min((width - pad * 2) / rangeX, (height - pad * 2) / rangeZ);
    const offsetX = (width - rangeX * scale) / 2;
    const offsetY = (height - rangeZ * scale) / 2;
    const px = (x) => offsetX + (x - minX) * scale;
    const py = (z) => offsetY + (z - minZ) * scale;

    if (map.water) {
      ctx.fillStyle = '#122b3a';
      ctx.fillRect(px(map.water.x - map.water.w / 2), py(map.water.z - map.water.d / 2), map.water.w * scale, map.water.d * scale);
    }
    ctx.fillStyle = '#2b313b';
    (map.roads || []).forEach((road) => {
      ctx.fillRect(px(road.x - road.w / 2), py(road.z - road.d / 2), Math.max(2, road.w * scale), Math.max(2, road.d * scale));
    });
    ctx.fillStyle = '#3d4854';
    (map.buildings || []).forEach((building) => {
      ctx.fillRect(px(building.x - building.w / 2), py(building.z - building.d / 2), Math.max(2, building.w * scale), Math.max(2, building.d * scale));
      if (building.label && scale > 1.4) {
        ctx.fillStyle = 'rgba(220,228,238,0.55)';
        ctx.font = '9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(building.label, px(building.x), py(building.z) - 3);
        ctx.fillStyle = '#3d4854';
      }
    });
    (map.zones || []).forEach((zone) => {
      ctx.strokeStyle = '#f0a35e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px(zone.x), py(zone.z), Math.max(3, zone.r * scale), 0, Math.PI * 2);
      ctx.stroke();
    });
    // Discoverable places: a labelled pin, so navigation is not guesswork.
    markers.forEach((marker) => {
      const x = px(marker.x);
      const y = py(marker.z);
      ctx.fillStyle = marker.color || '#f0a35e';
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 5, y);
      ctx.lineTo(x, y + 5);
      ctx.lineTo(x - 5, y);
      ctx.closePath();
      ctx.fill();
      if (scale > 0.7) {
        ctx.fillStyle = 'rgba(236,241,246,0.86)';
        ctx.font = 'bold 8px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(marker.label, x, y - 8);
      }
    });
    if (objective) {
      const pulse = 5 + (reducedMotion ? 0 : Math.abs(Math.sin(performance.now() / 320)) * 2.5);
      ctx.strokeStyle = '#ffd27a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px(objective.x), py(objective.z), pulse + 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (van) {
      ctx.fillStyle = '#e6e2d6';
      ctx.beginPath();
      ctx.arc(px(van.x), py(van.z), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (player) {
      ctx.save();
      ctx.translate(px(player.x), py(player.z));
      ctx.rotate(-heading);
      ctx.fillStyle = '#7cf6c9';
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (mission) {
      ctx.fillStyle = 'rgba(240,163,94,0.9)';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(mission, 8, 13);
    }
    if (scene) miniLabel.textContent = scene.toUpperCase();
    if (!reducedMotion) {
      // subtle pulse while running, skipped for reduced motion
      ctx.strokeStyle = 'rgba(124,246,201,0.15)';
      ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
    }
  }

  // Touch joystick.
  let stickPointer = null;
  stick.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    stick.setPointerCapture(event.pointerId);
    stickPointer = event.pointerId;
    state.touch.active = true;
    updateStick(event);
  });
  stick.addEventListener('pointermove', (event) => {
    if (event.pointerId !== stickPointer) return;
    updateStick(event);
  });
  const endStick = (event) => {
    if (stickPointer != null && event.pointerId !== stickPointer) return;
    stickPointer = null;
    state.touch.x = 0;
    state.touch.y = 0;
    state.touch.active = false;
    stickKnob.style.transform = 'translate(0px, 0px)';
  };
  stick.addEventListener('pointerup', endStick);
  stick.addEventListener('pointercancel', endStick);

  function updateStick(event) {
    const rect = stick.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const max = rect.width * 0.38;
    const length = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(length, max);
    const nx = (dx / length) * (clamped / max);
    const ny = (dy / length) * (clamped / max);
    state.touch.x = nx;
    state.touch.y = ny;
    stickKnob.style.transform = `translate(${nx * max}px, ${ny * max}px)`;
  }

  interactBtn.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    state.touch.interact = true;
    interactBtn.classList.add('active');
  });
  const releaseInteract = () => {
    state.touch.interact = false;
    interactBtn.classList.remove('active');
  };
  interactBtn.addEventListener('pointerup', releaseInteract);
  interactBtn.addEventListener('pointercancel', releaseInteract);
  interactBtn.addEventListener('pointerleave', releaseInteract);
  brakeBtn.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    state.touch.brake = true;
    brakeBtn.classList.add('active');
  });
  const releaseBrake = () => {
    state.touch.brake = false;
    brakeBtn.classList.remove('active');
  };
  brakeBtn.addEventListener('pointerup', releaseBrake);
  brakeBtn.addEventListener('pointercancel', releaseBrake);

  // Keyboard support for advancing dialogue.
  const onKey = (event) => {
    if (!state.dialogueOpen) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!dialogueNext.hidden) advanceDialogue();
    }
  };
  window.addEventListener('keydown', onKey);

  return {
    el: hud,
    state,
    setStats,
    setMission,
    setTimer,
    setPrompt,
    showSubtitle,
    showToast,
    showTutorial,
    playDialogue,
    showComplete,
    hideComplete,
    drawMinimap,
    togglePhone,
    setPaused,
    get paused() {
      return paused;
    },
    get dialogueOpen() {
      return state.dialogueOpen;
    },
    get phoneOpen() {
      return state.phoneOpen;
    },
    get touchState() {
      return state.touch;
    },
    get overlayRoot() {
      return overlayHost;
    },
    setSave(save) {
      state.save = save;
      setStats(save ? saveSummary(save) : null);
    },
    setMissions(missions) {
      state.missions = missions;
    },
    setContacts(contacts) {
      state.contacts = contacts;
    },
    bind(handlers) {
      state.handlers = handlers;
    },
    refreshPhone() {
      if (state.phoneOpen) renderPhone();
    },
    destroy() {
      window.removeEventListener('keydown', onKey);
      hud.remove();
      overlayHost.remove();
    },
  };
}

function saveSummary(save) {
  const level = save.progress?.level || 1;
  return {
    name: save.profile?.name || 'Newcomer',
    career: save.profile?.careerLabel,
    cash: save.profile?.cash || 0,
    reputation: save.profile?.reputation || 0,
    level,
    rank: save.profile?.rank || rankFor(level),
  };
}

function rankFor(level) {
  const ranks = ['Unknown', 'Open Mic', 'Local Feature', 'Session Player', 'Room Holder', 'Headliner', 'City Sound', 'Name in Lights', 'Meridian Signature'];
  return ranks[Math.min(Math.max(level - 1, 0), ranks.length - 1)];
}

export { TRACKS };
