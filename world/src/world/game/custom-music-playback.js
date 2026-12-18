import { normalizeCatalogAudioPath } from '../story/custom-music-catalog.js';

export const CUSTOM_MUSIC_SOURCES = Object.freeze({
  car: '98.7 Charlotte Heat',
  station: '98.7 Charlotte Heat',
  stream: 'TGG Stream · Charlotte Heat releases',
  studio: 'Studio 808 playback monitors',
  boombox: 'Family House boombox',
  stage: 'Stage playback',
});

export const FAMILY_BOOMBOX = Object.freeze({ x: -5.62, z: 6.59, radius: 2.5 });

/** Static relative references only. Keep the deployed directory prefix (e.g.
 * /tggm/world/) and reject a malformed base or a path outside the catalog. */
export function customMusicAudioURL(path, baseURL) {
  const normalized = normalizeCatalogAudioPath(path);
  if (!normalized) return null;
  try {
    const base = new URL(baseURL);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) return null;
    const folder = new URL('./audio/tgg-catalog/', base);
    const file = new URL(normalized, base);
    const basename = file.pathname.slice(folder.pathname.length);
    return file.origin === base.origin && file.pathname.startsWith(folder.pathname) &&
      basename && !basename.includes('/') && !file.search && !file.hash ? file.href : null;
  } catch { return null; }
}

/** One media element at a time. Nothing is created or loaded until Play. Stop
 * detaches the URL so leaving a source also cancels buffering. */
export function createCustomMusicPlayback({
  baseURL = globalThis.location?.href ?? globalThis.document?.URL,
  createMedia = () => new Audio(),
  isMuted = () => false,
} = {}) {
  let media = null;
  let request = 0;
  let snapshot = Object.freeze({ state: 'idle', source: null, title: '' });
  const listeners = new Set();
  const publish = (state, source = null, title = '') => {
    snapshot = Object.freeze({ state, source, title });
    for (const listener of listeners) listener(snapshot);
  };

  function clear() {
    ++request;
    const previous = media;
    media = null;
    if (!previous) return;
    try {
      previous.pause();
      previous.removeAttribute('src');
      previous.load();
    } catch { /* The media element may already have been detached. */ }
  }

  function stop(source) {
    if (source && source !== snapshot.source) return;
    clear();
    if (snapshot.state !== 'idle') publish('idle');
  }

  function play(track, source) {
    if (!Object.hasOwn(CUSTOM_MUSIC_SOURCES, source)) return false;
    clear();
    const title = typeof track?.title === 'string' ? track.title : '';
    if (isMuted()) {
      publish('muted', source, title);
      return false;
    }
    const url = customMusicAudioURL(track?.audioPath, baseURL);
    if (!url) {
      publish('unavailable', source, title);
      return false;
    }

    const token = request;
    const fail = () => {
      if (token !== request) return;
      clear();
      publish('unavailable', source, title);
    };
    try {
      const item = createMedia();
      media = item;
      item.volume = source === 'car' ? 0.32 : 0.42;
      item.preload = 'none';
      item.disableRemotePlayback = true;
      item.addEventListener('error', fail, { once: true });
      item.addEventListener('ended', () => {
        if (token === request) stop(source);
      }, { once: true });
      item.src = url;
      publish('loading', source, title);
      // Synchronous from the clicked control, not after waiting on a Promise.
      const started = item.play();
      Promise.resolve(started).then(() => {
        if (token !== request) return;
        if (isMuted()) { stop(source); return; }
        publish('playing', source, title);
      }, fail);
      return true;
    } catch {
      fail();
      return false;
    }
  }

  return {
    get state() { return snapshot; },
    play, stop,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
  };
}

/** A small shared control; the radio overlay and contextual in-world source
 * use the same player. Selection alone never starts or preloads audio. */
export function makeCustomMusicControls({
  player,
  document = globalThis.document,
  onPlay = () => true,
} = {}) {
  const make = tag => document.createElement(tag);
  const root = make('details');
  root.className = 'w-custom-music';
  const summary = make('summary');
  const panel = make('div');
  const picker = make('select');
  picker.setAttribute('aria-label', 'Choose a catalog track');
  const play = make('button');
  play.type = 'button';
  const stop = make('button');
  stop.type = 'button';
  stop.textContent = 'Stop';
  const note = make('p');
  note.setAttribute('role', 'status');
  const actions = make('div');
  actions.className = 'w-custom-music-actions';
  actions.append(play, stop);
  panel.append(picker, actions, note);
  root.append(summary, panel);
  let source = null;
  let tracks = [];
  let trackKey = null;

  function update(snapshot) {
    const current = snapshot.source === source;
    const running = current && ['loading', 'playing'].includes(snapshot.state);
    play.textContent = 'Play track';
    play.disabled = !tracks.length;
    stop.disabled = !running;
    const text = !tracks.length
      ? (['car', 'station', 'stream'].includes(source) ? 'No catalog releases on air yet.' : 'No catalog audio is available in this build.')
      : current && snapshot.state === 'loading' ? `Loading “${snapshot.title}”…`
      : current && snapshot.state === 'playing' ? `Playing “${snapshot.title}”`
      : current && snapshot.state === 'unavailable' ? 'Audio could not play. Check that this build includes the track file, then retry.'
      : current && snapshot.state === 'muted' ? 'Game sound is muted. Turn it on, then press Play.'
      : 'Choose a track and press Play.';
    if (note.textContent !== text) note.textContent = text;
  }

  const unsubscribe = player.subscribe(update);
  play.addEventListener('click', () => {
    const track = tracks.find(row => row.id === picker.value);
    if (track && source && onPlay(source, track) !== false) player.play(track, source);
  });
  stop.addEventListener('click', () => player.stop(source));
  root.addEventListener('toggle', () => { if (!root.open && source) player.stop(source); });

  return {
    root,
    setSource(next, nextTracks = []) {
      const key = JSON.stringify(nextTracks.map(({ id, title, audioPath }) => [id, title, audioPath]));
      if (source === next && trackKey === key) return;
      if (source !== next) { if (source) player.stop(source); root.open = false; }
      source = next;
      tracks = nextTracks;
      trackKey = key;
      root.hidden = !source;
      summary.textContent = CUSTOM_MUSIC_SOURCES[source] || 'Catalog audio';
      const remembered = picker.value;
      picker.replaceChildren(...tracks.map(track => {
        const option = make('option');
        option.value = track.id;
        option.textContent = track.artist ? `${track.title} · ${track.artist}` : track.title;
        return option;
      }));
      if (tracks.some(track => track.id === remembered)) picker.value = remembered;
      picker.hidden = !tracks.length;
      update(player.state);
    },
    destroy() {
      if (source) player.stop(source);
      unsubscribe();
      root.remove();
    },
  };
}

/** Synchronous handoff before Audio.play, including while the file buffers.
 * A failed/stopped/ended file releases the already-armed receiver, preserving
 * its tuned frequency and broadcast clock. There is no new autoplay gesture. */
export function linkCatalogToWorldRadio(player, radio) {
  return player.subscribe(({ state }) => radio.setCatalogActive(state === 'loading' || state === 'playing'));
}
