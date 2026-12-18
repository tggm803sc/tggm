import { renderGramFrame, renderGramStoryboard } from './act2-gram-clip.js';
import { GRAM_FAN_POSTS, GRAM_REACTIONS, normalizeGramState, publishGramDirectorClip, setGramReaction } from './act2-gram-state.js';

export { normalizeGramState } from './act2-gram-state.js';

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function button(text, handler, className = '') {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', handler);
  return node;
}

export function createAct2Gram({ onSave = () => {}, onClose = () => {}, onPlayDirectorClip = null, normalizeDirectorTake = null } = {}) {
  let state = normalizeGramState();
  let world = { posts: [], rank: 100 };
  let view = 'gram';
  let heading;
  let description;
  let modal;
  let feed;
  let live;
  let error;
  let animation = 0;
  let activePreview = null;
  let priorFocus = null;
  const positions = new WeakMap();

  function stopPreview() {
    cancelAnimationFrame(animation);
    animation = 0;
    if (!activePreview) return;
    activePreview.label.textContent = positions.get(activePreview.canvas) > 0 ? 'Resume clip' : activePreview.playLabel;
    activePreview = null;
  }

  function displayClip(post, canvas, label, timer, playLabel) {
    const wasPlaying = activePreview?.canvas === canvas;
    stopPreview();
    if (wasPlaying) return;
    const zero = performance.now() - (positions.get(canvas) ?? 0);
    const context = canvas.getContext('2d');
    if (!context) return;
    activePreview = { canvas, label, playLabel };
    label.textContent = 'Pause clip';
    function draw(now) {
      const elapsed = Math.min(post.durationMs, Math.max(0, now - zero));
      if (post.director && post.take) renderGramStoryboard(context, post.take, elapsed);
      else renderGramFrame(context, post.style, elapsed / post.durationMs);
      positions.set(canvas, elapsed < post.durationMs ? elapsed : 0);
      timer.textContent = `${(elapsed / 1000).toFixed(1)} / ${(post.durationMs / 1000).toFixed(1)} s`;
      if (elapsed < post.durationMs && modal?.open) animation = requestAnimationFrame(draw);
      else {
        stopPreview();
        if (live) live.textContent = `${post.title} preview ended.`;
      }
    }
    animation = requestAnimationFrame(draw);
  }

  function persist(next) {
    try {
      if (onSave(normalizeGramState(next, normalizeDirectorTake)) === false) throw new Error('save failed');
    } catch {
      if (error) {
        error.textContent = 'Could not save. Check browser storage and try again.';
        error.hidden = false;
      }
      return false;
    }
    state = next;
    if (error) error.hidden = true;
    return true;
  }

  function render() {
    if (!feed) return;
    stopPreview();
    feed.replaceChildren();
    heading.textContent = view === 'stream' ? 'TGG Stream' : 'TGG Gram';
    description.textContent = view === 'stream' ? 'City trending chart · simulated · offline' : 'City feed · fictional clips · offline';
    if (view === 'stream') {
      const headline = element('article', 'tgg-gram-card');
      headline.append(element('p','tgg-gram-eyebrow','CITY TRENDING'),
        element('h3','',world.posts.length ? `#${world.rank} · Jordan` : 'Not charting yet'),
        element('p','tgg-gram-note',world.posts.length ? 'Rank reflects recent in-game buzz, not royalty or real stream counts.' : 'Release a track or make a name around town to enter the chart.'));
      feed.append(headline);
    }
    for (const post of world.posts) {
      const card = element('article','tgg-gram-card');
      card.dataset.worldReaction = post.kind;
      card.append(element('p','tgg-gram-eyebrow',`${post.author} · ${post.place} · Day ${post.day}`),
        element('h3','',post.title), element('p','',post.detail),
        element('p','tgg-gram-note',`“${post.comment}”`));
      if (view === 'stream') card.append(element('p','tgg-gram-note',
        post.newRank < post.oldRank ? `Chart move: #${post.oldRank} to #${post.newRank}` : `Chart held at #${post.newRank}`));
      feed.append(card);
    }
    if (view === 'stream') return;
    const posts = [
      ...state.clips.map((clip) => ({
        ...clip, author: 'Jordan', place: 'Director Desk', style: 'director', base: [0, 0, 0],
        caption: 'A take from your offline director reel.', director: true,
      })),
      ...GRAM_FAN_POSTS,
    ];
    for (const post of posts) {
      const article = element('article', 'tgg-gram-card');
      article.dataset.clipId = post.id;
      const eyebrow = element('p', 'tgg-gram-eyebrow', `${post.author}  ·  ${post.place}`);
      const title = element('h3', '', post.title);
      const stage = element('div', 'tgg-gram-stage');
      const canvas = element('canvas');
      canvas.width = 416;
      canvas.height = 200;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `${post.title} animated clip`);
      const ctx = canvas.getContext('2d');
      if (ctx) renderGramFrame(ctx, post.style, 0);
      const timing = element('span', 'tgg-gram-timer', `0.0 / ${(post.durationMs / 1000).toFixed(1)} s`);
      const playLabel = post.director ? 'Play storyboard' : 'Play fan clip';
      stage.append(canvas);
      if (!post.director || post.take) {
        const toggle = button(playLabel, () => displayClip(post, canvas, toggle, timing, playLabel), 'tgg-gram-play');
        stage.append(toggle, timing);
      }

      const note = element('p', 'tgg-gram-note', post.director && post.take
        ? 'Animated storyboard · camera and lighting cues, not the recorded scene.' : post.caption);
      const row = element('div', 'tgg-gram-reactions');
      row.setAttribute('aria-label', 'Reactions');
      function renderReactions() {
        [...row.children].forEach((control, i) => {
          const rx = GRAM_REACTIONS[i];
          const selected = state.reactions[post.id] === rx.id;
          control.textContent = `${rx.label} · ${post.base[i] + Number(selected)}`;
          control.setAttribute('aria-pressed', String(selected));
        });
      }
      for (const rx of GRAM_REACTIONS) {
        const control = button('', () => {
          const next = setGramReaction(state, post.id, rx.id, normalizeDirectorTake);
          if (!persist(next)) return;
          renderReactions();
          live.textContent = next.reactions[post.id] === rx.id
            ? `Reacted to ${post.title}.` : `Removed your reaction to ${post.title}.`;
        });
        control.dataset.reaction = rx.id;
        row.append(control);
      }
      renderReactions();
      article.append(eyebrow, title, stage, note, row);
      if (post.director && post.take && onPlayDirectorClip) {
        article.append(button('Open director replay', () => {
          close();
          onPlayDirectorClip({ id: post.id, title: post.title, durationMs: post.durationMs, take: normalizeDirectorTake(post.take) });
        }));
      }
      feed.append(article);
    }
  }

  function close() {
    if (modal?.open) modal.close();
  }

  function setup() {
    modal = element('dialog', 'tgg-gram');
    const header = element('header', 'tgg-gram-head');
    const copy = element('div');
    heading = element('h2', '', 'TGG Gram');
    heading.id = 'tgg-gram-title';
    modal.setAttribute('aria-labelledby', heading.id);
    description = element('p');
    copy.append(heading, description);
    const dismiss = button('Close', close, 'tgg-gram-close');
    dismiss.autofocus = true;
    header.append(copy, dismiss);
    feed = element('div', 'tgg-gram-feed');
    live = element('p', 'tgg-gram-live');
    live.setAttribute('aria-live', 'polite');
    error = element('p', 'tgg-gram-error');
    error.setAttribute('role', 'alert');
    error.hidden = true;
    modal.append(header, error, feed, live);
    modal.addEventListener('keydown', (event) => event.stopPropagation());
    modal.addEventListener('keyup', (event) => event.stopPropagation());
    modal.addEventListener('close', () => {
      stopPreview();
      if (priorFocus?.isConnected) priorFocus.focus();
      priorFocus = null;
      onClose();
    });
    document.body.append(modal);
  }

  return {
    open(mode = 'gram') {
      if (!modal) setup();
      if (modal.open) return;
      priorFocus = document.activeElement;
      error.hidden = true;
      view = mode;
      render();
      modal.showModal();
    },
    close,
    dispose() {
      close();
      stopPreview();
      modal?.remove();
      modal = feed = live = error = null;
    },
    isOpen: () => Boolean(modal?.open),
    setState(raw) {
      state = normalizeGramState(raw, normalizeDirectorTake);
      if (modal?.open) render();
    },
    setWorldFeed(next) { world = next; if (modal?.open) render(); },
    getState: () => normalizeGramState(state, normalizeDirectorTake),
    addDirectorClip(metadata) {
      const next = publishGramDirectorClip(state, metadata, normalizeDirectorTake);
      if (next.clips[0]?.id === state.clips[0]?.id || !next.clips.length) return false;
      if (!persist(next)) return false;
      if (modal?.open) render();
      return true;
    },
  };
}
