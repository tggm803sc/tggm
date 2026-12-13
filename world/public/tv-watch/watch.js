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
  let refreshClipAfterCheck = false;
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
      const retryNow = refreshClipAfterCheck;
      refreshClipAfterCheck = false;
      later(retryNow ? 0 : delay);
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

  // Independent, bounded still-frame feed. It never controls verified playback.
  const buildScreen = document.getElementById('build-screen');
  const buildStandby = document.getElementById('build-standby');
  const buildStatus = document.getElementById('build-status');
  let frameTimer, frameRequest, shownFrame, shownUrl, frameSequence = 0, frameFailures = 0;
  const frameLimit = 512 * 1024;
  let refreshFrameAfterCheck = false;
  function laterFrame(delay = 10000) {
    clearTimeout(frameTimer);
    if (!document.hidden) frameTimer = setTimeout(checkFrame, delay);
  }
  async function readFrame(response) {
    if (!response.ok || (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() !== 'image/png'
        || Number(response.headers.get('content-length')) > frameLimit || !response.body?.getReader) throw Error('frame-unavailable');
    const reader = response.body.getReader();
    const bytes = new Uint8Array(frameLimit);
    let size = 0;
    try {
      for (;;) {
        const {done, value} = await reader.read();
        if (done) break;
        if (size + value.length > frameLimit) throw Error('frame-too-large');
        bytes.set(value, size);
        size += value.length;
      }
    } finally {
      reader.cancel().catch(() => {});
    }
    return bytes.subarray(0, size);
  }
  async function checkFrame() {
    if (frameRequest || document.hidden) return;
    const controller = new AbortController();
    frameRequest = controller;
    const clock = setTimeout(() => controller.abort(), 4000);
    const options = {cache:'no-store', credentials:'omit', redirect:'error', signal:controller.signal};
    let stagedUrl;
    try {
      const raw = await boundedJson(await fetch(new URL('build-frame.json', root).href, options), controller);
      if (!raw || raw.schema !== 1 || !Number.isSafeInteger(raw.sequence) || raw.sequence < 1
          || !/^[a-f0-9]{40}$/.test(raw.sourceSha || '') || typeof raw.sourceSha !== 'string'
          || !/^[a-f0-9]{64}$/.test(raw.imageSha256 || '') || typeof raw.imageSha256 !== 'string'
          || !Number.isSafeInteger(raw.capturedAt) || raw.capturedAt > Date.now() + 60000
          || Date.now() - raw.capturedAt > maxAge
          || raw.file !== 'frames/' + raw.imageSha256 + '.png') throw Error('invalid-frame');
      if (raw.sequence <= frameSequence) { frameFailures = 0; return; }
      const png = await readFrame(await fetch(new URL(raw.file, root).href, options));
      if (png.length < 33 || ![137,80,78,71,13,10,26,10].every((v,i)=>png[i]===v)
          || String.fromCharCode(...png.subarray(12,16)) !== 'IHDR') throw Error('invalid-png');
      const header = new DataView(png.buffer, png.byteOffset, png.byteLength);
      const w = header.getUint32(16), h = header.getUint32(20);
      if (!w || !h || w > 960 || h > 540) throw Error('invalid-dimensions');
      const actual = new Uint8Array(await crypto.subtle.digest('SHA-256', png));
      if (Array.from(actual, b=>b.toString(16).padStart(2,'0')).join('') !== raw.imageSha256) throw Error('checksum');
      stagedUrl = URL.createObjectURL(new Blob([png],{type:'image/png'}));
      const image = new Image();
      image.alt = 'Game screenshot from the build in progress';
      image.src = stagedUrl;
      await image.decode();
      if (controller.signal.aborted || document.hidden) return;
      if (shownFrame) shownFrame.replaceWith(image); else buildScreen.append(image);
      if (shownUrl) URL.revokeObjectURL(shownUrl);
      shownFrame = image;
      shownUrl = stagedUrl;
      stagedUrl = null;
      frameSequence = raw.sequence;
      frameFailures = 0;
      buildStandby.hidden = true;
      buildStatus.textContent = 'Capture · ' + raw.sourceSha.slice(0,7) + ' · ' + new Date(raw.capturedAt).toISOString().slice(11,16) + ' UTC';
      buildStatus.dataset.diagnostic = 'showing';
    } catch (_) {
      if (!document.hidden) {
        frameFailures = Math.min(frameFailures + 1, 3);
        buildStatus.dataset.diagnostic = 'unavailable';
        if (shownFrame) buildStatus.textContent = 'Last available capture · waiting for a new frame';
      }
    } finally {
      clearTimeout(clock);
      if (stagedUrl) URL.revokeObjectURL(stagedUrl);
      frameRequest = null;
      const retryNow = refreshFrameAfterCheck;
      refreshFrameAfterCheck = false;
      laterFrame(retryNow ? 0 : 10000 * 2 ** frameFailures);
    }
  }
  document.addEventListener('visibilitychange', () => {
    clearTimeout(frameTimer);
    if (document.hidden) frameRequest?.abort(); else laterFrame(0);
  });
  // A restored connection skips network backoff. Don't clear the media
  // quarantine, restart playback, or replace anything that hasn't passed its gate.
  window.addEventListener('online', () => {
    if (document.hidden) return;
    networkFailures = 0;
    frameFailures = 0;
    if (pending) refreshClipAfterCheck = true; else later(0);
    if (frameRequest) refreshFrameAfterCheck = true; else laterFrame(0);
  });
  laterFrame(0);
})();
