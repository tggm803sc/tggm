import { normalizeCatalogAudioPath } from '../story/custom-music-catalog.js';
import { isSuperstarLocalRelease } from '../story/superstar-release-rotation.js';

const LOCAL_AUDIO_LIMIT = 64 * 1024 * 1024;
const LOCAL_AUDIO_EXTENSIONS = /\.(?:mp3|wav|ogg|oga|m4a|aac|flac|opus|webm)$/i;

function validLocalAudio(file) {
  return typeof File !== 'undefined' && file instanceof File &&
    file.size > 0 && file.size <= LOCAL_AUDIO_LIMIT && LOCAL_AUDIO_EXTENSIONS.test(file.name) &&
    (!file.type || file.type.startsWith('audio/') || file.type === 'video/webm');
}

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
  createObjectURL = file => URL.createObjectURL(file),
  revokeObjectURL = url => URL.revokeObjectURL(url),
} = {}) {
  let media = null;
  let objectURL = null;
  // Exactly one optional file, held only for the current game session. No DB,
  // save, upload, history, or attempt to infer an original recording.
  let attached = null;
  const fileListeners = new Set();
  const hasLocal = id => attached !== null && attached.id === id;
  const publishFile = () => { for (const listener of fileListeners) listener(); };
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
    try {
      if (previous) {
        previous.pause();
        previous.removeAttribute('src');
        previous.load();
      }
    } catch { /* The media element may already have been detached. */ }
    if (objectURL !== null) {
      const url = objectURL;
      objectURL = null;
      revokeObjectURL(url);
    }
  }

  function stop(source) {
    if (source && source !== snapshot.source) return;
    clear();
    if (snapshot.state !== 'idle') publish('idle');
  }

  function attachLocal(id, file) {
    if (!isSuperstarLocalRelease(id) || !validLocalAudio(file)) return false;
    if (objectURL !== null) stop();
    attached = { id, file };
    publishFile();
    return true;
  }

  function forgetLocal(id) {
    if (!attached || (id && !hasLocal(id))) return;
    if (objectURL !== null) stop();
    attached = null;
    publishFile();
  }

  function play(track, source) {
    if (!Object.hasOwn(CUSTOM_MUSIC_SOURCES, source)) return false;
    clear();
    const title = typeof track?.title === 'string' ? track.title : '';
    if (isMuted()) {
      publish('muted', source, title);
      return false;
    }
    const local = isSuperstarLocalRelease(track?.id);
    const url = local ? null : customMusicAudioURL(track?.audioPath, baseURL);
    if (local ? !hasLocal(track.id) : !url) {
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
      if (local) objectURL = createObjectURL(attached.file);
      const item = createMedia();
      media = item;
      item.volume = source === 'car' ? 0.32 : 0.42;
      item.preload = 'none';
      item.disableRemotePlayback = true;
      item.addEventListener('error', fail, { once: true });
      item.addEventListener('ended', () => {
        if (token === request) stop(source);
      }, { once: true });
      item.src = local ? objectURL : url;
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
    play, stop, attachLocal, forgetLocal, hasLocal,
    subscribeFile(listener) {
      fileListeners.add(listener);
      return () => fileListeners.delete(listener);
    },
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
  const file = make('input');
  file.type = 'file';
  file.accept = 'audio/*,.mp3,.wav,.ogg,.oga,.m4a,.aac,.flac,.opus,.webm';
  file.setAttribute('aria-label', 'Choose local audio for this release');
  const attach = make('button');
  attach.type = 'button';
  attach.textContent = 'Choose local audio';
  const forget = make('button');
  forget.type = 'button';
  forget.textContent = 'Remove local audio';
  const localOptions = make('div');
  localOptions.className = 'w-custom-music-actions';
  localOptions.append(attach, forget);
  file.hidden = true;
  const note = make('p');
  note.setAttribute('role', 'status');
  const actions = make('div');
  actions.className = 'w-custom-music-actions';
  actions.append(play, stop);
  panel.append(picker, localOptions, file, actions, note);
  root.append(summary, panel);
  let source = null;
  let tracks = [];
  let trackKey = null;
  let rejected = false;
  const selectedTrack = () => tracks.find(row => row.id === picker.value);

  function update(snapshot) {
    const current = snapshot.source === source;
    const running = current && ['loading', 'playing'].includes(snapshot.state);
    const selected = selectedTrack();
    const requiresLocal = !!selected?.localOnly;
    const attached = requiresLocal && player.hasLocal(selected.id);
    play.textContent = 'Play track';
    play.disabled = !selected || (requiresLocal && !attached);
    localOptions.hidden = !requiresLocal;
    forget.hidden = !attached;
    stop.disabled = !running;
    const text = !tracks.length
      ? (['car', 'station', 'stream'].includes(source) ? 'No catalog releases on air yet.' : 'No catalog audio is available in this build.')
      : current && snapshot.state === 'loading' ? `Loading “${snapshot.title}”…`
      : current && snapshot.state === 'playing' ? `Playing “${snapshot.title}”`
      : rejected ? 'Choose a supported audio file up to 64 MB.'
      : requiresLocal && !attached ? 'Release listing only. Choose your own audio file to play it locally; no recording is included.'
      : current && snapshot.state === 'unavailable' ? 'Audio could not play. Check the file and format, then retry.'
      : current && snapshot.state === 'muted' ? 'Game sound is muted. Turn it on, then press Play.'
      : attached ? 'Local audio ready for this session. Press Play to listen.'
      : 'Choose a track and press Play.';
    if (note.textContent !== text) note.textContent = text;
  }

  const unsubscribe = player.subscribe(update);
  const unsubscribeFile = player.subscribeFile(() => update(player.state));
  picker.addEventListener('change', () => { rejected = false; update(player.state); });
  attach.addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const track = selectedTrack();
    const item = file.files?.[0];
    file.value = '';
    if (!item || !track?.localOnly || !source || onPlay(source, track) === false) return;
    rejected = !player.attachLocal(track.id, item);
    update(player.state);
  });
  forget.addEventListener('click', () => {
    const track = selectedTrack();
    if (track?.localOnly) player.forgetLocal(track.id);
    rejected = false;
    update(player.state);
  });
  play.addEventListener('click', () => {
    const track = selectedTrack();
    if (track && source && !play.disabled && onPlay(source, track) !== false) {
      rejected = false;
      player.play(track, source);
    }
  });
  stop.addEventListener('click', () => player.stop(source));
  root.addEventListener('toggle', () => { if (!root.open && source) player.stop(source); });

  return {
    root,
    setSource(next, nextTracks = []) {
      const key = JSON.stringify(nextTracks.map(({ id, title, audioPath, localOnly }) => [id, title, audioPath, localOnly]));
      if (source === next && trackKey === key) return;
      if (source !== next) { if (source) player.stop(source); root.open = false; }
      source = next;
      tracks = nextTracks;
      rejected = false;
      trackKey = key;
      root.hidden = !source;
      summary.textContent = CUSTOM_MUSIC_SOURCES[source] || 'Catalog audio';
      const remembered = picker.value;
      picker.replaceChildren(...tracks.map(track => {
        const option = make('option');
        option.value = track.id;
        const title = track.artist ? `${track.title} · ${track.artist}` : track.title;
        option.textContent = track.localOnly ? `${title} (local audio)` : title;
        return option;
      }));
      if (tracks.some(track => track.id === remembered)) picker.value = remembered;
      picker.hidden = !tracks.length;
      update(player.state);
    },
    destroy() {
      if (source) player.stop(source);
      unsubscribe();
      unsubscribeFile();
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
