/**
 * The Atlas of Echoes, on screen.
 *
 * One overlay, four rooms: the book, the hero, the board, the realm. It is mounted
 * from the pause menu (or the main menu) and never opens by itself — the artifact
 * is optionally read, exactly like a book on a shelf.
 *
 * The jungle is drawn on a canvas from the expedition engine's tiles; the board
 * and the lock are plain DOM. Nothing here owns game state: every action calls an
 * engine function and re-renders the result, so the browser and the QC pass agree.
 */
import { REALMS, realmById } from '../mystic/atlas.js';
import { createBoardRun, rollAndMove, canEnterRealm, CELL_LABELS, MAX_THREAT } from '../mystic/board.js';
import {
  createJungleRealm,
  moveExpedition,
  beginPuzzle,
  takeSeal,
  escapeRealm,
  calmNearest,
  restoreStamina,
  atPortal,
  route,
  tileAt,
  TILE,
} from '../mystic/expedition.js';
import { turnDial, attemptPuzzle, readHint } from '../mystic/puzzle.js';
import { HEROES, heroById } from '../mystic/companion.js';
import { cinematicFor } from '../mystic/portal.js';
import { seedFrom } from '../mystic/dice.js';
import { readMystic, openRun, recordClear, updateRun, markDiscovered } from '../mystic/save.js';
// `mystic-2027.css` is loaded by the browser entry, so this module stays
// importable from Node (tests and tooling) without a stylesheet loader.

const h = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key === 'html') el.innerHTML = value;
    else if (key === 'style') Object.assign(el.style, value);
    else if (key === 'vars') for (const [prop, raw] of Object.entries(value)) el.style.setProperty(prop, raw);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else el.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
};

export function openMysticAdventure({ save, onSave, onClose, hud, onEnter3D } = {}) {
  const state = {
    save,
    mystic: readMystic(save),
    view: 'universes',
    focusIndex: 0,
    realm: null,
    heroId: 'warden',
    seed: 0,
    board: null,
    expedition: null,
    caption: null,
    result: null,
    busy: false,
  };

  const root = h('div', { class: 'w-mystic-root', role: 'dialog', 'aria-label': 'Atlas of Echoes' });
  const shell = h('div', { class: 'w-mystic-shell' });
  root.append(shell);
  const worldRoot = document.querySelector('.w-root') || document.body;
  worldRoot.append(root);

  const toast = (text) => hud?.showToast?.(text, 2.6);

  function persist(patch = {}) {
    if (!onSave) return;
    const next = onSave(state.save);
    if (next) state.save = next;
  }

  function showCaption(beat) {
    if (!state.realm) return;
    const shots = cinematicFor(beat, state.realm);
    if (!shots.length) return;
    state.caption = shots[0];
    render();
    const total = shots.reduce((sum, shot) => sum + shot.hold, 0);
    const timer = setTimeout(() => {
      state.caption = null;
      render();
    }, Math.min(total, 2600));
    state.captionTimer = timer;
  }

  function close() {
    if (state.captionTimer) clearTimeout(state.captionTimer);
    root.remove();
    window.removeEventListener('keydown', onKey, true);
    onClose?.();
  }

  // ---------------------------------------------------------------- the Atlas
  function chooseRealm(realm) {
    state.realm = realm;
    state.view = 'hero';
    state.seed = seedFrom(`${realm.id}:${Date.now()}:${state.mystic.seals.length}`);
    render();
  }

  function beginRun() {
    const realm = state.realm;
    const board = createBoardRun({ realm, characterId: state.heroId, seed: state.seed });
    state.board = board;
    state.view = 'board';
    state.save = openRun(state.save, { realmId: realm.id, seed: state.seed, characterId: state.heroId, board });
    persist();
    showCaption('board');
  }

  function roll() {
    if (!state.board || state.board.status !== 'playing') return;
    const result = rollAndMove(state.board, state.realm);
    state.board = result.run;
    state.save = updateRun(state.save, { board: state.board, phase: 'board' });
    persist();
    if (state.board.status === 'overrun') {
      toast('The board closes. Threat overran the trail.');
    }
    render();
  }

  function enterRealm() {
    if (!canEnterRealm(state.board)) return;
    state.expedition = createJungleRealm({
      realm: state.realm,
      seed: state.seed,
      heroId: state.heroId,
      playerName: state.save?.player?.name || null,
    });
    state.view = 'jungle';
    state.save = updateRun(state.save, { phase: 'jungle' });
    persist();
    showCaption('hazard');
    render();
  }

  // --------------------------------------------------------------- the realm
  function step(dx, dy) {
    if (!state.expedition || state.busy) return;
    const before = state.expedition;
    const result = moveExpedition(before, dx, dy);
    state.expedition = result.state;
    for (const event of result.events) {
      if (event.type === 'hazard') toast(`${event.hazard.name}: threat rising.`);
    }
    const tile = tileAt(state.expedition.map, state.expedition.player.x, state.expedition.player.y);
    if (tile === TILE.shrine && !state.expedition.puzzle) {
      state.expedition = beginPuzzle(state.expedition);
      toast('An altar. The lock needs four rings.');
    }
    if (tile === TILE.shrine && atPortal(state.expedition)) toast('The portal hums behind you.');
    state.save = updateRun(state.save, { phase: state.expedition.phase, threat: state.expedition.threat });
    render();
  }

  /** Kito's skill, as a button: one step along the real route, no map reading. */
  function companionLeads() {
    const exp = state.expedition;
    if (!exp) return;
    const target = exp.seal.taken ? exp.map.start : exp.map.shrine;
    const path = route(exp.map, exp.player, target);
    if (!path || !path.length) return;
    const next = path[0];
    step(Math.sign(next.x + 0.5 - exp.player.x), Math.sign(next.y + 0.5 - exp.player.y));
  }

  function tryLock() {
    if (!state.expedition?.puzzle) return;
    const result = attemptPuzzle(state.expedition.puzzle);
    state.expedition = { ...state.expedition, puzzle: result.puzzle };
    render();
  }

  function askCompanion() {
    if (!state.expedition?.puzzle) return;
    const result = readHint(state.expedition.puzzle);
    state.expedition = { ...state.expedition, puzzle: result.puzzle };
    render();
  }

  function turnRing(index, delta) {
    if (!state.expedition?.puzzle) return;
    state.expedition = { ...state.expedition, puzzle: turnDial(state.expedition.puzzle, index, delta) };
    render();
  }

  function takeTheSeal() {
    if (!state.expedition) return;
    const result = takeSeal(state.expedition);
    state.expedition = result.state;
    if (result.taken) showCaption('seal');
    toast(result.text);
    render();
  }

  function leaveRealm() {
    if (!state.expedition) return;
    const result = escapeRealm(state.expedition);
    state.expedition = result.state;
    if (!result.escaped) {
      toast(result.text);
      render();
      return;
    }
    const outcome = recordClear(state.save, {
      realmId: state.realm.id,
      sealId: state.realm.seal.id,
      seed: state.seed,
      characterId: state.heroId,
      threat: Math.round(state.expedition.threat),
      steps: state.expedition.steps,
      assists: state.expedition.puzzle?.assisted || 0,
    });
    state.save = outcome.save;
    persist();
    state.mystic = readMystic(state.save);
    state.result = {
      seal: state.realm.seal,
      steps: state.expedition.steps,
      threat: Math.round(state.expedition.threat),
      assists: state.expedition.puzzle?.assisted || 0,
      seals: state.mystic.seals.length,
    };
    state.view = 'summary';
    state.caption = null;
    render();
  }

  function closeAndReturn() {
    toast(`Seal recovered: ${state.result?.seal?.name || 'the realm'}. Your career is untouched.`);
    close();
  }

  // ---------------------------------------------------------------- rendering
  // ------------------------------------------------------- the universes
  /**
   * One door per universe the game actually contains: the living career, the
   * Atlas and the 3D reserve. Every door calls an existing entry point, so this
   * screen selects between worlds rather than inventing any.
   */
  function universeView() {
    const mystic = state.mystic;
    const held = new Set(mystic.seals).size;
    const doors = [
      {
        tone: 'living',
        num: 'Universe 01 · the living world',
        title: 'Meridian',
        sub: 'Chester to Charlotte with the phone in your pocket. Your career, your cars and this exact day.',
        foot: `${state.save?.profile?.name || 'Your life'}`,
        footMeta: 'Close the Atlas',
        onclick: close,
      },
      {
        tone: 'atlas',
        num: 'Universe 02 · the mythic',
        title: 'Atlas of Echoes',
        sub: 'Twelve realms bound in one book. A board, a shrine and a seal that has to leave with you.',
        foot: `${held} of ${REALMS.length} seals`,
        footMeta: 'Choose a realm',
        onclick: () => {
          state.view = 'atlas';
          render();
        },
      },
      {
        tone: onEnter3D ? 'wild' : 'locked',
        num: 'Universe 03 · the open realm',
        title: 'Wild Kingdom',
        sub: 'The reserve as a place you can walk: three runes, a shrine and wildlife that keeps its distance.',
        foot: onEnter3D ? 'Walk it in 3D' : 'Needs a live career',
        footMeta: onEnter3D ? 'Leave the menu' : 'Locked here',
        disabled: !onEnter3D,
        onclick: () => {
          close();
          onEnter3D();
        },
      },
    ];

    return h(
      'div',
      {},
      h(
        'div',
        { class: 'w-mystic-top' },
        h(
          'div',
          {},
          h('div', { class: 'w-mystic-kicker', text: 'Game universe · the Atlas of Echoes' }),
          h('h2', { class: 'w-mystic-title', text: 'Select a universe' }),
          h('p', {
            class: 'w-mystic-meta',
            text: 'The Atlas is read, never entered by accident. Whichever door you open, your life in TGG World is held exactly where you left it.',
          }),
        ),
        h('button', { class: 'w-mystic-close', type: 'button', text: 'Close', onclick: close }),
      ),
      h('div', { class: 'w-mystic-universes' }, ...doors.map((door) => h(
        'button',
        {
          class: 'w-mystic-door',
          type: 'button',
          'data-tone': door.tone,
          disabled: door.disabled ? 'true' : null,
          onclick: door.disabled ? null : door.onclick,
        },
        h('span', { class: 'w-mystic-door-num', text: door.num }),
        h('span', { class: 'w-mystic-door-title', text: door.title }),
        h('span', { class: 'w-mystic-door-sub', text: door.sub }),
        h(
          'span',
          { class: 'w-mystic-door-foot' },
          h('em', { text: door.foot }),
          h('span', { text: door.footMeta }),
        ),
      ))),
      h('p', { class: 'w-mystic-meta', text: 'Reading the Atlas is always voluntary. Your career, garage and save are untouched by anything in this book.' }),
    );
  }

  /** The twelve seal sockets, filled from the save. */
  function sealStrip(mystic) {
    const held = new Set(mystic.seals);
    return h(
      'div',
      { class: 'w-mystic-seals', 'aria-label': `${held.size} of ${REALMS.length} realm seals held` },
      ...REALMS.map((realm) => h('span', {
        class: `w-mystic-seal${held.has(realm.seal.id) ? ' held' : ''}`,
        title: held.has(realm.seal.id) ? `${realm.seal.name} · held` : `${realm.seal.name} · not yet held`,
      })),
      h('span', { class: 'w-mystic-seals-count', text: `${held.size} / ${REALMS.length} seals` }),
    );
  }

  function atlasView() {
    const mystic = state.mystic;
    const seals = new Set(mystic.seals);
    return h(
      'div',
      {},
      h(
        'div',
        { class: 'w-mystic-top' },
        h(
          'div',
          {},
          h('div', { class: 'w-mystic-kicker', text: 'Artifact · optional' }),
          h('h2', { class: 'w-mystic-title', text: 'Atlas of Echoes' }),
          h('p', { class: 'w-mystic-meta', text: `${seals.size} of ${REALMS.length} Realm Seals carried · ${mystic.totalRuns || 0} expeditions run` }),
        ),
        h(
          'div',
          { class: 'w-mystic-row' },
          onEnter3D
            ? h('button', {
                class: 'w-mystic-btn primary',
                type: 'button',
                text: 'Wild Kingdom · enter in 3D',
                onclick: () => {
                  close();
                  onEnter3D();
                },
              })
            : null,
          h('button', { class: 'w-mystic-close', type: 'button', text: 'Universes', onclick: () => { state.view = 'universes'; render(); } }),
          h('button', { class: 'w-mystic-close', type: 'button', text: 'Close', onclick: close }),
        ),
      ),
      mystic.active
        ? h(
            'div',
            { class: 'w-mystic-panel' },
            h('div', { class: 'w-mystic-kicker', text: 'Unfinished page' }),
            h('div', { class: 'w-mystic-name', text: realmById(mystic.active.realmId)?.title || mystic.active.realmId }),
            h('p', { class: 'w-mystic-meta', text: `Started ${new Date(mystic.active.startedAt).toLocaleString()} · seed ${mystic.active.seed}` }),
            h(
              'div',
              { class: 'w-mystic-row' },
              h('button', {
                class: 'w-mystic-btn primary',
                type: 'button',
                text: 'Open that page',
                onclick: () => {
                  const realm = realmById(mystic.active.realmId);
                  if (!realm) return;
                  state.realm = realm;
                  state.seed = mystic.active.seed;
                  state.heroId = mystic.active.characterId || 'warden';
                  state.board = createBoardRun({ realm, characterId: state.heroId, seed: state.seed });
                  if (mystic.active.board) state.board = mystic.active.board;
                  state.view = 'board';
                  render();
                },
              }),
            ),
          )
        : null,
      sealStrip(mystic),
      h(
        'div',
        { class: 'w-mystic-grid' },
        ...REALMS.map((realm) => {
          const unlocked = new Set(mystic.seals).size >= (realm.unlock?.sealsRequired ?? 0);
          const done = seals.has(realm.seal.id);
          return h(
            'button',
            {
              class: 'w-mystic-card',
              type: 'button',
              disabled: unlocked ? null : 'true',
              vars: {
                '--realm-accent': realm.palette?.accent || '#d8a850',
                '--realm-glow': tint(realm.palette?.accent, 0.3),
                '--realm-top': tint(realm.palette?.sky || realm.palette?.ground, 0.62),
              },
              onclick: () => chooseRealm(realm),
            },
            h('div', { class: 'w-mystic-num', text: `${realm.numeral}${done ? ' · SEAL HELD' : ''}` }),
            h('div', { class: 'w-mystic-name', text: realm.title }),
            h('div', { class: 'w-mystic-meta', text: realm.tagline }),
            h('div', { class: 'w-mystic-meta', text: unlocked ? `${realm.hazard.name} · ${realm.seal.name}` : `Locked · ${realm.unlock.sealsRequired} seals` }),
          );
        }),
      ),
      h('p', { class: 'w-mystic-meta', text: 'Reading the Atlas is always voluntary. Your life in TGG World is paused, not changed.' }),
    );
  }

  function heroView() {
    const realm = state.realm;
    return h(
      'div',
      {},
      h(
        'div',
        { class: 'w-mystic-top' },
        h(
          'div',
          {},
          h('div', { class: 'w-mystic-kicker', text: `${realm.numeral} · ${realm.title}` }),
          h('h2', { class: 'w-mystic-title', text: 'Who walks in?' }),
        ),
        h('button', { class: 'w-mystic-close', type: 'button', text: 'Back', onclick: () => { state.view = 'atlas'; render(); } }),
      ),
      h(
        'div',
        { class: 'w-mystic-grid' },
        ...HEROES.map((hero) =>
          h(
            'button',
            {
              class: 'w-mystic-card',
              type: 'button',
              onclick: () => { state.heroId = hero.id; beginRun(); },
            },
            h('div', { class: 'w-mystic-num', text: hero.ability.toUpperCase() }),
            h('div', { class: 'w-mystic-name', text: hero.name }),
            h('div', { class: 'w-mystic-meta', text: hero.text }),
          ),
        ),
        h(
          'button',
          {
            class: 'w-mystic-card',
            type: 'button',
            onclick: () => { state.heroId = 'warden'; beginRun(); },
          },
          h('div', { class: 'w-mystic-num', text: 'YOUR AVATAR' }),
          h('div', { class: 'w-mystic-name', text: state.save?.player?.name || 'Yourself' }),
          h('div', { class: 'w-mystic-meta', text: 'Walk in as the person you already are in TGG World.' }),
        ),
      ),
      h('p', { class: 'w-mystic-meta', text: `A companion joins you either way: ${realm.companions.join(' or ')}.` }),
    );
  }

  function boardView() {
    const realm = state.realm;
    const run = state.board;
    const cells = realm.board;
    const threatPct = Math.min(100, (run.threat / MAX_THREAT) * 100);
    return h(
      'div',
      {},
      h(
        'div',
        { class: 'w-mystic-top' },
        h(
          'div',
          {},
          h('div', { class: 'w-mystic-kicker', text: `${realm.numeral} · ${realm.title}` }),
          h('h2', { class: 'w-mystic-title', text: 'The board before the door' }),
        ),
        h('button', { class: 'w-mystic-close', type: 'button', text: 'Leave', onclick: close }),
      ),
      h(
        'div',
        { class: 'w-mystic-panel' },
        h('div', { class: 'w-mystic-row' }, h('strong', { text: `Threat ${run.threat}/${MAX_THREAT}` }), h('span', { class: 'w-mystic-meta', text: run.status === 'portal' ? 'Portal open' : 'Roll to move' })),
        h('div', { class: 'w-mystic-bar' }, h('i', { style: { width: `${threatPct}%` } })),
        h(
          'div',
          { class: 'w-mystic-track' },
          ...cells.map((kind, index) =>
            h(
              'div',
              { class: `w-mystic-cell${index === run.cell ? ' on' : ''}${kind === 'portal' ? ' portal' : ''}` },
              h('div', { text: `${index + 1}` }),
              h('div', { text: CELL_LABELS[kind] || kind }),
            ),
          ),
        ),
        h(
          'div',
          { class: 'w-mystic-row', style: { marginTop: '12px' } },
          h('button', { class: 'w-mystic-btn primary', type: 'button', text: 'Roll two dice', disabled: run.status !== 'playing' ? 'true' : null, onclick: roll }),
          h('button', { class: 'w-mystic-btn', type: 'button', text: 'Enter the realm', disabled: run.status === 'portal' ? null : 'true', onclick: enterRealm }),
          h('span', { class: 'w-mystic-meta', text: `Hand: ${run.hand.length ? run.hand.join(', ') : 'empty'}` }),
        ),
      ),
      h('ul', { class: 'w-mystic-log' }, ...run.log.slice(-6).map((line) => h('li', { text: line }))),
    );
  }

  function jungleView() {
    const exp = state.expedition;
    const canvas = h('canvas', { class: 'w-mystic-canvas', width: exp.map.width * 18, height: exp.map.height * 18 });
    const puzzle = exp.puzzle;
    const sealed = exp.seal.taken;
    return h(
      'div',
      {},
      h(
        'div',
        { class: 'w-mystic-top' },
        h(
          'div',
          {},
          h('div', { class: 'w-mystic-kicker', text: `${state.realm.numeral} · ${state.realm.title}` }),
          h('h2', { class: 'w-mystic-title', text: sealed ? 'The way back' : 'Find the shrine' }),
          h('p', { class: 'w-mystic-meta', text: `${exp.companion.name} · ${exp.companion.role} — ${exp.companion.skill}` }),
        ),
        h(
          'div',
          { class: 'w-mystic-row' },
          h('button', { class: 'w-mystic-btn ghost', type: 'button', text: 'Settle a creature (Q)', onclick: () => { const r = calmNearest(state.expedition); state.expedition = r.state; render(); } }),
          h('button', { class: 'w-mystic-btn', type: 'button', text: 'Let the companion lead (F)', onclick: companionLeads }),
        ),
      ),
      canvas,
      h(
        'div',
        { class: 'w-mystic-panel' },
        h(
          'div',
          { class: 'w-mystic-row' },
          h('strong', { text: `Stamina ${Math.round(exp.player.stamina)}` }),
          h('strong', { text: `Threat ${Math.round(exp.threat)}` }),
          h('span', { class: 'w-mystic-meta', text: exp.hazard.active ? `${exp.hazard.name} active` : 'Air clear' }),
          sealed ? h('strong', { text: `Seal: ${exp.seal.name}` }) : null,
        ),
        h('div', { class: 'w-mystic-bar' }, h('i', { style: { width: `${Math.max(4, (exp.player.stamina / exp.player.maxStamina) * 100)}%` } })),
        h(
          'div',
          { class: 'w-mystic-dpad' },
          h('span', {}),
          h('button', { type: 'button', text: '↑', onclick: () => step(0, -1) }),
          h('span', {}),
          h('button', { type: 'button', text: '←', onclick: () => step(-1, 0) }),
          h('button', { type: 'button', text: 'E', onclick: interact }),
          h('button', { type: 'button', text: '→', onclick: () => step(1, 0) }),
          h('span', {}),
          h('button', { type: 'button', text: '↓', onclick: () => step(0, 1) }),
          h('span', {}),
        ),
        h('p', { class: 'w-mystic-meta', text: 'WASD or arrows to walk · E at the altar to work the lock · E at the portal to leave once the seal is yours · Q to settle a creature.' }),
      ),
      puzzle
        ? h(
            'div',
            { class: 'w-mystic-panel' },
            h('div', { class: 'w-mystic-kicker', text: 'Echo Lock · cooperative' }),
            h('p', { class: 'w-mystic-meta', text: 'Four rings, four positions. Turn each ring until it reads true.' }),
            ...puzzle.dials.map((value, index) =>
              h(
                'div',
                { class: 'w-mystic-dial' },
                h('span', { text: `${index + 1}` }),
                h('button', { class: 'w-mystic-btn', type: 'button', text: '◀', onclick: () => turnRing(index, -1) }),
                h('b', { text: `${value}` }),
                h('button', { class: 'w-mystic-btn', type: 'button', text: '▶', onclick: () => turnRing(index, 1) }),
              ),
            ),
            h(
              'div',
              { class: 'w-mystic-row' },
              h('button', { class: 'w-mystic-btn primary', type: 'button', text: 'Test the lock', onclick: tryLock }),
              h('button', { class: 'w-mystic-btn', type: 'button', text: `Ask ${exp.companion.name.split(' ')[0]}`, onclick: askCompanion }),
            ),
            h('p', { class: 'w-mystic-meta', text: `${puzzle.feedback}  ·  ${puzzle.solved ? 'Lock open' : `${puzzle.attempts} failed attempts, ${puzzle.assisted} rings steadied`}` }),
            puzzle.solved ? h('button', { class: 'w-mystic-btn primary', type: 'button', text: `Take ${exp.seal.name}`, onclick: takeTheSeal }) : null,
          )
        : null,
      sealed ? h('button', { class: 'w-mystic-btn primary', type: 'button', text: 'Step through the portal', onclick: leaveRealm }) : null,
      h('ul', { class: 'w-mystic-log' }, ...exp.log.slice(-5).map((line) => h('li', { text: line }))),
      h('div', { style: { position: 'relative' } }),
      ...drawJungle(canvas, exp),
    );
  }

  function summaryView() {
    const result = state.result;
    return h(
      'div',
      {},
      h('div', { class: 'w-mystic-kicker', text: 'Realm cleared' }),
      h('h2', { class: 'w-mystic-title', text: result.seal.name }),
      h(
        'div',
        { class: 'w-mystic-panel' },
        h('p', { text: `${state.realm.title} let go of you. ${result.steps} steps, threat ${result.threat}, ${result.assists} rings steadied by your companion.` }),
        h('p', { class: 'w-mystic-meta', text: `${result.seals} of 12 Realm Seals carried.` }),
        h('button', { class: 'w-mystic-btn primary', type: 'button', text: 'Return to TGG World', onclick: closeAndReturn }),
      ),
    );
  }

  function render() {
    shell.textContent = '';
    if (state.caption) {
      shell.append(h('div', { class: 'w-mystic-cap', text: state.caption.card }));
      return;
    }
    if (state.view === 'universes') shell.append(universeView());
    else if (state.view === 'atlas') shell.append(atlasView());
    else if (state.view === 'hero') shell.append(heroView());
    else if (state.view === 'board') shell.append(boardView());
    else if (state.view === 'jungle') shell.append(jungleView());
    else if (state.view === 'summary') shell.append(summaryView());
  }

  function interact() {
    if (!state.expedition) return;
    const tile = tileAt(state.expedition.map, state.expedition.player.x, state.expedition.player.y);
    if (tile === TILE.shrine) {
      if (!state.expedition.puzzle) {
        state.expedition = beginPuzzle(state.expedition);
        render();
        return;
      }
      if (state.expedition.puzzle.solved && !state.expedition.seal.taken) {
        takeTheSeal();
        return;
      }
      toast('The altar waits for the four rings.');
      return;
    }
    if (tile === TILE.portal) {
      if (state.expedition.seal.taken) leaveRealm();
      else toast('The seal has to leave with you.');
      return;
    }
    if (tile === TILE.mist) {
      toast('Mist. Every step here costs more than it should.');
      return;
    }
    toast('Nothing to take hold of here.');
  }

  /** Every focusable control in the current view, in reading order. */
  function viewFocusables() {
    return [...root.querySelectorAll('button:not([disabled])')].filter((el) => el.offsetParent !== null);
  }

  /**
   * Arrow / D-pad travel between cards, so the Atlas is usable from a keyboard
   * or a controller without hunting for the pointer. Enter and Space are native
   * on a button; Escape steps back one room and then closes the book.
   */
  function moveFocus(step) {
    const items = viewFocusables();
    if (!items.length) return;
    // Follow whatever is actually focused (a click, a Tab, a D-pad), and fall
    // back to the stored cursor when the browser reports no active element.
    const focused = items.indexOf(document.activeElement);
    const current = focused >= 0 ? focused : (Number.isInteger(state.focusIndex) ? state.focusIndex : 0);
    const next = (current + step + items.length) % items.length;
    state.focusIndex = next;
    items[next]?.focus();
  }

  function stepBack() {
    if (state.caption) {
      state.caption = null;
      render();
      return;
    }
    if (state.view === 'universes') {
      close();
      return;
    }
    if (state.view === 'atlas') {
      state.view = 'universes';
      render();
      return;
    }
    state.view = 'atlas';
    render();
  }

  function onKey(event) {
    if (state.view !== 'jungle') {
      const forward = ['ArrowRight', 'ArrowDown'];
      const back = ['ArrowLeft', 'ArrowUp'];
      if (forward.includes(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        moveFocus(1);
      } else if (back.includes(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        moveFocus(-1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        stepBack();
      } else if (event.key === 'Enter' || event.key === ' ') {
        // Activate explicitly: a controller or D-pad maps to this key and must
        // open the focused door, not depend on the browser's default action.
        const items = viewFocusables();
        const focused = items.indexOf(document.activeElement);
        const target = items[focused >= 0 ? focused : (Number.isInteger(state.focusIndex) ? state.focusIndex : 0)];
        if (target) {
          event.preventDefault();
          event.stopPropagation();
          target.click();
        }
      }
      return;
    }
    if (state.caption) return;
    const key = event.key.toLowerCase();
    const moves = {
      w: [0, -1], arrowup: [0, -1],
      s: [0, 1], arrowdown: [0, 1],
      a: [-1, 0], arrowleft: [-1, 0],
      d: [1, 0], arrowright: [1, 0],
    };
    if (moves[key]) {
      event.preventDefault();
      event.stopPropagation();
      step(...moves[key]);
    } else if (key === 'e') {
      event.preventDefault();
      event.stopPropagation();
      interact();
    } else if (key === 'f') {
      event.preventDefault();
      event.stopPropagation();
      companionLeads();
    } else if (key === 'q') {
      event.preventDefault();
      event.stopPropagation();
      const result = calmNearest(state.expedition);
      state.expedition = result.state;
      render();
    }
  }

  window.addEventListener('keydown', onKey, true);
  state.save = markDiscovered(state.save);
  persist();
  render();

  // A saved run restores its board on open instead of starting over.
  if (state.mystic.active) {
    // handled by the "Open that page" button; opening the Atlas never auto-enters
  }

  return { close, state };
}

/**
 * Draw the realm. Everything comes from the engine's tiles, so what the QC pass
 * walks and what the player sees are the same world.
 */
function tint(hex, alpha = 0.35) {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!match) return `rgba(216, 168, 80, ${alpha})`;
  const value = parseInt(match[1], 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

function drawJungle(canvas, exp) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  const size = 18;
  const palette = exp.realm.palette;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < exp.map.height; y += 1) {
    for (let x = 0; x < exp.map.width; x += 1) {
      const tile = exp.map.tiles[y * exp.map.width + x];
      let color = palette.ground;
      if (tile === TILE.tree) color = palette.foliage;
      else if (tile === TILE.water) color = '#1c4a5e';
      else if (tile === TILE.mist) color = palette.haze;
      else if (tile === TILE.ruin) color = '#6a6252';
      else if (tile === TILE.shrine) color = palette.accent;
      else if (tile === TILE.portal) color = '#8bd3ff';
      else if (tile === TILE.path) color = '#8a7b5a';
      ctx.fillStyle = color;
      ctx.fillRect(x * size, y * size, size, size);
      if (tile === TILE.tree) {
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        ctx.beginPath();
        ctx.arc(x * size + size / 2, y * size + size / 2, size * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  for (const creature of exp.wildlife) {
    ctx.fillStyle = creature.mood === 'calm' ? '#9be7c4' : creature.mood === 'startled' ? '#ff9b7a' : '#d8c9a0';
    ctx.beginPath();
    ctx.arc(creature.x * size, creature.y * size, size * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(exp.player.x * size, exp.player.y * size, size * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0b1119';
  ctx.lineWidth = 2;
  ctx.stroke();
  return [];
}
