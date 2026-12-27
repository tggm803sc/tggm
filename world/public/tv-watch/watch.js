(() => {
  'use strict';
  const status = document.getElementById('status');
  const standby = document.getElementById('standby');
  const videos = [document.getElementById('clip-a'), document.getElementById('clip-b')];
  const root = new URL('.', location.href);
  const period = 5000, requestTimeout = 3000, startupTimeout = 8000;
  const maxBytes = 4096, maxAge = 7 * 24 * 60 * 60 * 1000;
  let active = null, applied = 0, timer = 0, pending = null, failedVersion = 0, failures = 0;

  let networkFailures = 0, retryMediaAt = 0;
  function signalReason(code) { status.setAttribute('data-diagnostic', code); }

  function candidate(raw) {
    if (raw && (raw.status !== 'ready' || raw.verified !== true)) throw Error('not-verified');
    if (raw && Number.isSafeInteger(raw.sequence) && raw.sequence <= applied) return null;
    if (!raw || raw.schema !== 1
        || !Number.isSafeInteger(raw.sequence) || raw.sequence <= applied
        || typeof raw.sourceSha !== 'string' || !/^[a-f0-9]{40}$/.test(raw.sourceSha)
        || typeof raw.mediaSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(raw.mediaSha256)
        || !Number.isSafeInteger(raw.publishedAt)
        || raw.publishedAt > Date.now() + 60_000 || Date.now() - raw.publishedAt > maxAge
        || raw.file !== 'clips/' + raw.mediaSha256 + '.mp4'
        || typeof raw.title !== 'string' || raw.title.trim().length < 1 || raw.title.length > 100
        || /[\x00-\x1f\x7f]/.test(raw.title)) throw Error('invalid-metadata');
    const uri = new URL(raw.file, root);
    if (uri.origin !== location.origin) throw Error('invalid-metadata');
    return { sequence: raw.sequence, uri, title: raw.title, sourceSha: raw.sourceSha };
  }

  async function boundedJson(response, controller) {
    if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || '')
        || Number(response.headers.get('content-length')) > maxBytes) throw Error(response.ok ? 'invalid-metadata' : 'feed-unavailable');
    if (!response.body || !response.body.getReader) throw Error('feed-unavailable');
    const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
    let value = '', bytes = 0;
    for (;;) {
      const { done, value: chunk } = await reader.read();
      if (done) {
        try { return JSON.parse(value + decoder.decode()); } catch (_) { throw Error('invalid-metadata'); }
      }
      bytes += chunk.length;
      if (bytes > maxBytes) { controller.abort(); throw Error('invalid-metadata'); }
      value += decoder.decode(chunk, { stream: true });
    }
  }

  function unload(video) {
    if (!video) return;
    video.pause();
    video.removeAttribute('src');
    video.load();
  }

  function prime(video, url, signal) {
    return new Promise((resolve, reject) => {
      let deadline, finished = false;
      const cleanup = () => {
        clearTimeout(deadline);
        video.removeEventListener('timeupdate', progressed);
        video.removeEventListener('error', failed);
        signal.removeEventListener('abort', failed);
      };
      function failed() {
        if (finished) return;
        finished = true;
        cleanup();
        reject(Error('candidate not playable'));
      }
      function progressed() {
        if (video.readyState < 2 || video.paused || video.currentTime < 0.05 || !video.videoWidth) return;
        finished = true;
        cleanup();
        resolve();
      }
      if (signal.aborted) { failed(); return; }
      signal.addEventListener('abort', failed, { once: true });
      video.addEventListener('timeupdate', progressed);
      video.addEventListener('error', failed, { once: true });
      deadline = setTimeout(failed, startupTimeout);
      video.muted = true;
      video.src = url.href;
      try {
        const playing = video.play();
        if (playing && playing.catch) playing.catch(failed);
      } catch (_) { failed(); }
    });
  }

  function later(delay = period) {
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(check, delay);
  }

  async function check() {
    if (pending || document.hidden) return;
    const controller = new AbortController();
    pending = controller;
    let clock, trial = null, clip = null, delay = period;
    try {
      clock = setTimeout(() => controller.abort(), requestTimeout);
      const response = await fetch(new URL('ready.json', root).href, {
        cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: controller.signal
      });
      const raw = await boundedJson(response, controller);
      clearTimeout(clock);
      networkFailures = 0;
      clip = candidate(raw);
      if (!clip || clip.sequence < failedVersion) { signalReason('stale-or-current'); return; }
      if (controller.signal.aborted || document.hidden) return;
      if (failedVersion !== clip.sequence) { failedVersion = clip.sequence; failures = 0; retryMediaAt = 0; }
      if (failures >= 3) { signalReason('revision-quarantined'); return; }
      if (Date.now() < retryMediaAt) { signalReason('media-cooldown'); return; }
      trial = active === videos[0] ? videos[1] : videos[0];
      await prime(trial, clip.uri, controller.signal);
      if (controller.signal.aborted || document.hidden) return;
      const old = active;
      active = trial;
      trial = null;
      applied = clip.sequence;
      active.setAttribute('data-active', '');
      active.setAttribute('aria-hidden', 'false');
      if (old) {
        old.removeAttribute('data-active');
        old.setAttribute('aria-hidden', 'true');
        unload(old);
      }
      standby.hidden = true;
      status.textContent = clip.title + ' · ' + clip.sourceSha.slice(0, 7);
      signalReason('playing');
    } catch (error) {
      if (!document.hidden) {
        if (trial && !controller.signal.aborted) {
          failures += 1;
          retryMediaAt = Date.now() + period * 2 ** (failures - 1);
          signalReason(failures >= 3 ? 'revision-quarantined' : 'media-unplayable');
        } else if (error.message === 'invalid-metadata' || error.message === 'not-verified') {
          signalReason(error.message);
        } else {
          networkFailures = Math.min(networkFailures + 1, 3);
          delay = period * 2 ** networkFailures;
          signalReason('feed-unavailable');
        }
        if (!active) status.textContent = 'Waiting for a playable verified clip. Press Play / Retry if needed.';
      }
    } finally {
      clearTimeout(clock);
      if (trial) unload(trial);
      pending = null;
      later(delay);
    }
  }

  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer);
    if (document.hidden) {
      if (pending) pending.abort();
      if (active) active.pause();
    } else {
      if (active) { const play = active.play(); if (play && play.catch) play.catch(() => {}); }
      later(0);
    }
  });
  document.getElementById('retry').addEventListener('click', () => {
    failures = 0;
    retryMediaAt = 0;
    networkFailures = 0;
    if (active && active.paused) { const play = active.play(); if (play && play.catch) play.catch(() => {}); }
    later(0);
  });
  later(0);
})();
