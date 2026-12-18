import { makeAct2RadioAudio } from './act2-radio-audio.js';
import { makeCustomMusicControls } from './world/game/custom-music-playback.js';
import {
  RADIO_CITIES, CYPHER_TOKENS, CYPHER_ROUNDS, normalizeAct2Radio, tuneAct2Radio,
  getAct2Broadcast, reactToAct2Broadcast, createAct2Cypher, act2CypherCues,
  act2CypherBarsDuration, tapAct2Cypher, endAct2CypherBars, answerAct2Cypher, settleAct2Cypher,
} from './act2-radio-state.js';
export { ACT2_CYPHER_SPOTS, normalizeAct2Radio } from './act2-radio-state.js';

function el(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}
function button(label, action, variant = '') {
  const item = el('button', variant, label);
  item.type = 'button';
  item.addEventListener('click', action);
  return item;
}

export function openAct2Radio({ cityId = null, mode = 'radio', state, releases = [],
  catalogPlayer, catalogTracks = [], onSave, onClose, onDuel, introCurb = false, container = document.body } = {}) {
  let stored = normalizeAct2Radio(state);
  let city = Object.hasOwn(RADIO_CITIES, cityId) ? cityId : stored.station;
  const isCypher = mode === 'cypher';
  const titleText = isCypher ? (introCurb ? 'Static Order · Curb Cypher' : `${RADIO_CITIES[city].label} Street Cypher`) :
    mode === 'stream' ? 'TGG Stream' : 'TGG Live Radio';
  let active = true;
  let playing = false;
  let audio = makeAct2RadioAudio();
  let stationTimer = null;
  let frame = null;
  let broadcast = null;
  const catalogSource = mode === 'stream' ? 'stream' : 'station';
  const catalog = !isCypher && catalogPlayer ? makeCustomMusicControls({
    player: catalogPlayer,
    onPlay: () => {
      finishAudio();
      listen.textContent = 'Listen live';
      changeRadio();
      setNotice('');
      return true;
    },
  }) : null;
  catalog?.setSource(catalogSource, catalogTracks);
  let battle = null;
  let pending = null;
  let roundStarted = null;
  let cues = [];
  let trackEl = null;
  const priorFocus = document.activeElement;
  const root = el('section', 'act2-radio-overlay');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', titleText);
  const panel = el('div', 'act2-radio-panel');
  const head = el('header', 'act2-radio-head');
  const title = el('h2', '', titleText);
  const leave = button(isCypher ? 'Leave cypher' : 'Close live radio', close, 'act2-radio-quiet');
  const eyebrow = el('div', 'act2-radio-eyebrow', mode === 'stream' ? 'TGG LIVE RADIO · CHESTER & CHARLOTTE' : 'TRU GO GETTA · COMMUNITY AUDIO');
  head.append(eyebrow, title, leave);
  const body = el('div', 'act2-radio-content');
  const notice = el('p', 'act2-radio-notice');
  notice.setAttribute('role', 'status');
  panel.append(head, body, notice);
  root.append(panel);
  container.append(root);

  function setNotice(message) { notice.textContent = message; }
  function cityColor() { root.style.setProperty('--act2-radio-accent', RADIO_CITIES[city].color); }
  function finishAudio() { audio.stop(); playing = false; }
  function persist(next) {
    try {
      if (onSave?.(next) === false) return false;
      stored = next;
      return true;
    } catch { return false; }
  }

  function close() {
    if (!active) return;
    active = false;
    if (stationTimer !== null) clearInterval(stationTimer);
    if (frame !== null) cancelAnimationFrame(frame);
    finishAudio();
    catalog?.destroy();
    document.removeEventListener('keydown', keydown, true);
    root.remove();
    if (priorFocus instanceof HTMLElement && priorFocus.isConnected) priorFocus.focus();
    onClose?.();
  }

  function keydown(event) {
    if (!active) return;
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopImmediatePropagation(); close(); return;
    }
    if (event.key === 'Tab') {
      const focusable = [...root.querySelectorAll('button:not(:disabled), summary, select:not([hidden])')]
        .filter(node => !node.closest('details:not([open])') || node.tagName === 'SUMMARY');
      if (!focusable.length) return;
      const idx = focusable.indexOf(document.activeElement);
      if (idx < 0 || (event.shiftKey && idx === 0) || (!event.shiftKey && idx === focusable.length - 1)) {
        event.preventDefault(); focusable[event.shiftKey ? focusable.length - 1 : 0].focus();
      }
      event.stopImmediatePropagation();
      return;
    }
    if (isCypher && ['1', '2', '3'].includes(event.key) && battle?.stage === 'bars') {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!event.repeat) tap(Number(event.key) - 1);
    }
  }
  document.addEventListener('keydown', keydown, true);

  let nowPlaying, announcer, progress, onAir, listen, hype;
  function activateAudioFailure() {
    if (!active) return;
    if (!isCypher) {
      playing = false;
      listen.textContent = 'Listen live';
      onAir.textContent = 'ON AIR · muted';
    }
    setNotice('Audio is unavailable. You can still follow the timing and the rotation.');
  }

  function changeRadio() {
    const next = getAct2Broadcast(city, Date.now(), releases);
    const switched = !broadcast || next.id !== broadcast.id;
    broadcast = next;
    if (switched) {
      nowPlaying.textContent = `${next.title} · ${next.artist}`;
      announcer.textContent = `${next.dj}: “${next.commentary}”`;
      if (playing && !audio.start(next, { onFailure: activateAudioFailure })) activateAudioFailure();
    }
    onAir.textContent = playing ? 'ON AIR · listening' : 'ON AIR · muted';
    progress.value = next.elapsedMs;
    hype.disabled = stored.reacts.includes(next.id);
    hype.textContent = hype.disabled ? 'Hype sent' : 'Send hype';
  }
  function renderRadio() {
    cityColor();
    const stations = el('div', 'act2-radio-actions');
    for (const [id, item] of Object.entries(RADIO_CITIES)) {
      const tab = button(`${item.label} ${item.frequency}`, () => {
        if (city === id) return;
        if (!persist(tuneAct2Radio(stored, id))) {
          setNotice('Could not save that station. Try again.');
          return;
        }
        city = id;
        broadcast = null;
        renderRadio();
        body.querySelector('[aria-pressed="true"]')?.focus();
        setNotice(`Tuned to ${item.show}.`);
      }, 'act2-radio-quiet');
      tab.setAttribute('aria-pressed', String(city === id));
      stations.append(tab);
    }
    onAir = el('p', 'act2-radio-on-air');
    nowPlaying = el('h3', 'act2-radio-track');
    announcer = el('p', 'act2-radio-announcer');
    announcer.setAttribute('aria-live', 'polite');
    progress = el('progress', 'act2-radio-progress');
    progress.max = 20_000; progress.value = 0;
    progress.setAttribute('aria-label','Current track rotation progress');
    const actions = el('div', 'act2-radio-actions');
    listen = button(playing ? 'Mute radio' : 'Listen live', () => {
      if (playing) {
        finishAudio();
        setNotice('Radio muted. The station is still rotating.');
      } else {
        catalogPlayer?.stop(catalogSource);
        playing = audio.start(broadcast, { onFailure: activateAudioFailure });
        if (playing) setNotice('Listening to the original station arrangement.');
        else activateAudioFailure();
      }
      listen.textContent = playing ? 'Mute radio' : 'Listen live';
      changeRadio();
    });
    hype = button('Send hype', () => {
      const shown = broadcast;
      changeRadio();
      if (shown?.id !== broadcast?.id) { setNotice('A new track is on now. Send hype again if you like it.'); return; }
      const result = reactToAct2Broadcast(stored, broadcast);
      if (!result.ok) return;
      if (!persist(result.state)) { setNotice('Could not save your hype. Try again.'); return; }
      changeRadio();
      setNotice(`${broadcast.dj}: “Appreciate you tuning in.” · ${stored.hype} hype`);
    }, 'act2-radio-quiet');
    actions.append(listen, hype);
    body.replaceChildren(stations, onAir, el('p', 'act2-radio-show', RADIO_CITIES[city].show),
      nowPlaying, announcer, progress, actions, ...(catalog ? [catalog.root] : []));
    broadcast = null;
    changeRadio();
  }

  function renderIntro() {
    cityColor();
    const spec = RADIO_CITIES[city];
    const stats = stored.cities[city];
    const label = el('p', 'act2-radio-eyebrow', introCurb ? 'STATIC ORDER · FICTIONAL CURB INVITATION' : `${spec.show} presents`);
    const rival = el('h3', 'act2-radio-track', `Jordan vs. ${spec.opponent}`);
    const tutorial = el('p', '', 'Ride the beat for three rounds. Tap 1 Flow, 2 Flip, or 3 Finish as each bar lights up, then pick your answer. Hold your timing and hand the mic back.');
    const record = el('p', 'act2-radio-show', `${stats.wins} wins / ${stats.plays} battles · best ${stats.best} · ${stored.hype} hype`);
    const start = button('Start battle', () => {
      battle = createAct2Cypher(city, Math.max(Date.now(), stored.lastSerial[city] + 1));
      renderBars(true);
    });
    const actions=el('div','act2-radio-actions');
    actions.append(start);
    if(typeof onDuel==='function')actions.append(button('Enter 1v1 battle',()=>{
      close();
      onDuel();
    }));
    body.replaceChildren(label, rival, tutorial, record, actions);
  }

  function tap(token) {
    if (battle?.stage !== 'bars') return;
    const elapsed = performance.now() - roundStarted;
    const old = battle;
    battle = tapAct2Cypher(battle, token, elapsed);
    if (battle === old) return;
    if (battle.mistakes !== old.mistakes) { setNotice('Off beat. Wait for the next light.'); return; }
    const newest = Object.keys(battle.hits).find(key => !Object.hasOwn(old.hits, key));
    const points = battle.hits[newest];
    setNotice(points === 5 ? 'Perfect pocket · +5' : points === 3 ? 'Clean bar · +3' : 'Wrong flow · 0');
  }

  function renderBars(focus = false) {
    const spec = RADIO_CITIES[city];
    const round = battle.round + 1;
    cues = act2CypherCues(battle);
    const progress = el('progress', 'act2-radio-progress');
    const duration = act2CypherBarsDuration(battle);
    progress.max = duration;
    progress.value = 0;
    progress.setAttribute('aria-label','Round beat progress');
    trackEl = el('ol', 'act2-radio-cues');
    trackEl.setAttribute('aria-label','Beat sequence');
    const rows = cues.map(cue => {
      const item = el('li', 'act2-radio-cue', `${cue.token + 1} · ${CYPHER_TOKENS[cue.token]}`);
      item.dataset.token = cue.token;
      item.dataset.active = 'false';
      item.setAttribute('aria-label', `Bar ${cue.index + 1}: ${CYPHER_TOKENS[cue.token]}`);
      trackEl.append(item);
      return item;
    });
    const actions = el('div', 'act2-radio-actions');
    CYPHER_TOKENS.forEach((name, token) => {
      const control = button(`${token + 1} ${name}`, () => tap(token));
      control.dataset.cypherToken = token;
      actions.append(control);
    });
    body.replaceChildren(el('p', 'act2-radio-eyebrow', `ROUND ${round} OF ${CYPHER_ROUNDS} · ${spec.bpm} BPM`),
      el('h3', 'act2-radio-track', 'Make it land'), el('p', '', `${spec.opponent}: “${spec.rounds[battle.round][0]}”`),
      trackEl, progress, actions);
    setNotice('Get ready…');
    if (focus) actions.firstElementChild?.focus();
    const leadIn = 430;
    roundStarted = performance.now() + leadIn;
    if (!audio.start({ city, bpm: spec.bpm, notes: spec.minor }, { delayMs: leadIn, onFailure: activateAudioFailure })) activateAudioFailure();
    const draw = () => {
      if (!active) return;
      const elapsed = performance.now() - roundStarted;
      if (elapsed >= duration) {
        battle = endAct2CypherBars(battle, elapsed);
        frame = null;
        finishAudio();
        renderReply();
        return;
      }
      progress.value = Math.max(0, elapsed);
      rows.forEach((item, i) => {
        const activeCue = String(Math.abs(cues[i].at - elapsed) <= 125);
        if (item.dataset.active !== activeCue) item.dataset.active = activeCue;
        const checked = Object.hasOwn(battle.hits, i);
        const result = checked ? (battle.hits[i] ? 'hit' : 'miss') : (elapsed > cues[i].at + 235 ? 'miss' : '');
        if (item.dataset.result !== result) item.dataset.result = result;
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
  }

  function renderReply() {
    const spec = RADIO_CITIES[city];
    const [line, ...choices] = spec.rounds[battle.round];
    const hits = Object.values(battle.hits).filter(x => x > 0).length;
    const actions = el('div', 'act2-radio-actions');
    choices.slice(0, 3).forEach((label, idx) => {
      const reply = button(label, () => {
        battle = answerAct2Cypher(battle, idx);
        if (battle.stage === 'complete') { pending = settleAct2Cypher(stored, battle); renderResult(); }
        else renderBars(true);
      });
      reply.dataset.cypherResponse = idx;
      actions.append(reply);
    });
    body.replaceChildren(el('p', 'act2-radio-eyebrow', `ROUND ${battle.round + 1} · ${hits}/8 BARS ON BEAT`),
      el('h3', 'act2-radio-track', 'Answer the verse'), el('p', '', `${spec.opponent}: “${line}”`), actions);
    actions.firstElementChild?.focus();
    setNotice(hits ? 'The circle is listening. Make the reply count.' : 'The beat ran out. You can still answer the verse.');
  }

  function renderResult() {
    if (!pending?.ok) { renderIntro(); setNotice('This battle could not be recorded.'); return; }
    const { verdict, player, opponent, hype, state: next } = pending;
    const saved = persist(next);
    const label = verdict === 'win' ? 'Battle won' : verdict === 'draw' ? 'Draw' : 'Battle lost';
    const score = el('p', 'act2-radio-track', `Jordan ${player} · ${RADIO_CITIES[city].opponent} ${opponent}`);
    const actions = el('div', 'act2-radio-actions');
    if (saved) {
      pending = null;
      setNotice(`Battle saved · +${hype} hype`);
      actions.append(button('Battle again', () => { battle = null; setNotice(''); renderIntro(); }));
    } else {
      setNotice('Could not save your result. Retry before leaving.');
      actions.append(button('Retry save', renderResult));
    }
    body.replaceChildren(el('h3','',label), score, actions);
    actions.firstElementChild?.focus();
  }

  if (isCypher && introCurb) {
    battle=createAct2Cypher(city,Math.max(Date.now(),stored.lastSerial[city]+1));
    renderBars(true);
  } else if (isCypher) renderIntro();
  else { renderRadio(); stationTimer = setInterval(changeRadio, 180); }
  leave.focus();
  return { close };
}
