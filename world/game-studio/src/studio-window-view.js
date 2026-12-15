const prefix = '/__tgg/window-view/';
const get = id => document.getElementById(id);
const status = get('status');
const join = get('join');
const begin = get('begin');
const end = get('end');
const frame = get('frame');
let watcher, capture, shown, generation = 0;
const timer = (name, handler) => setTimeout(handler, name === 'owner' ? 520 : 600);
const post = (path, body, type) => fetch(prefix + path, {
  method: 'POST', body, credentials: 'same-origin', cache: 'no-store',
  redirect: 'error', signal: AbortSignal.timeout(2500),
  ...(type ? { headers: { 'content-type': type } } : {}),
});
function clearFrame() {
  frame.removeAttribute('src');
  if (shown) URL.revokeObjectURL(shown);
  shown = null;
}
async function stopShare(message = 'Sharing stopped. A new owner-issued code is required.') {
  ++generation;
  clearTimeout(watcher);
  const active = capture;
  capture = null;
  active?.getTracks().forEach(track => track.stop());
  begin.hidden = end.hidden = true;
  join.hidden = false;
  status.textContent = message;
  try { await post('stop'); } catch { /* server expires last frame automatically */ }
}
join.addEventListener('submit', async event => {
  event.preventDefault();
  const role = event.submitter?.value;
  const code = get('code').value.trim();
  get('code').value = '';
  if (!['owner', 'viewer'].includes(role) || !/^[a-f0-9]{32}$/.test(code)) {
    status.textContent = 'Enter the private one-time code.';
    return;
  }
  try {
    const result = await post('claim', JSON.stringify({ role, code }), 'application/json');
    if (result.status !== 204) throw Error('claim');
    join.hidden = true;
    if (role === 'owner') {
      begin.hidden = end.hidden = false;
      status.textContent = 'Choose the exact TGG Engine Studio 2027 window. Screen and tab shares are rejected.';
      return;
    }
    const watch = ++generation;
    async function pull() {
      if (watch !== generation) return;
      try {
        const reply = await post('pull');
        if (watch !== generation) return;
        if (reply.status === 200) {
          const blob = await reply.blob();
          if (watch !== generation) return;
          if (blob.type !== 'image/jpeg' || blob.size > 180 * 1024) throw Error('frame');
          clearFrame();
          shown = URL.createObjectURL(blob);
          frame.src = shown;
          status.textContent = 'Watching only · no keyboard or mouse access.';
        } else if (reply.status === 204) {
          clearFrame();
          status.textContent = 'Waiting for a live frame from the owner.';
        } else if (reply.status !== 429) throw Error('ended');
        watcher = timer('viewer', pull);
      } catch {
        clearFrame(); join.hidden = false;
        status.textContent = 'The private view ended or disconnected.';
      }
    }
    await pull();
  } catch { status.textContent = 'This private code is unavailable or expired.'; }
});
begin.addEventListener('click', async () => {
  if (capture || begin.disabled) return;
  begin.disabled = true;
  const change = generation;
  try {
    const selected = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'window', frameRate: { ideal: 2, max: 4 } },
      audio: false, monitorTypeSurfaces: 'exclude', selfBrowserSurface: 'exclude',
    });
    if (generation !== change) { selected.getTracks().forEach(track => track.stop()); return; }
    const track = selected.getVideoTracks()[0];
    // The browser picker cannot enforce an application selection. Fail closed
    // on unclassified sources, monitors, tabs or titles other than our game.
    if (!track || track.getSettings().displaySurface !== 'window' ||
        !/^(?:window:\s*)?TGG Engine Studio 2027$/i.test(track.label.trim()) ||
        selected.getAudioTracks().length) {
      selected.getTracks().forEach(t => t.stop());
      status.textContent = 'Not shared. Select the named Studio window, not your desktop or another app.';
      return;
    }
    capture = selected;
    const started = ++generation;
    track.addEventListener('ended', () => { if (generation === started) void stopShare(); }, { once: true });
    begin.hidden = true;
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = selected;
    await video.play();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw Error('preview');
    status.textContent = 'Sharing Studio window only. Stop sharing is available now.';
    async function push() {
      if (generation !== started) return;
      try {
        if (video.videoWidth > 0 && video.videoHeight > 0 && !track.muted) {
          const scale = Math.min(640 / video.videoWidth, 360 / video.videoHeight, 1);
          canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
          canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .65));
          if (generation !== started) return;
          if (jpeg && jpeg.size <= 180 * 1024) {
            const result = await post('push', jpeg, 'image/jpeg');
            if (result.status !== 204 && result.status !== 429) throw Error('send');
          }
        }
        if (generation === started) watcher = timer('owner', push);
      } catch {
        if (generation === started) await stopShare('Private video connection lost. Sharing stopped.');
      }
    }
    await push();
  } catch {
    if (capture) await stopShare();
    else status.textContent = 'No window was shared.';
  } finally { begin.disabled = false; }
});
end.addEventListener('click', () => void stopShare());
window.addEventListener('pagehide', () => {
  ++generation;
  clearTimeout(watcher); clearFrame();
  const active = capture;
  capture = null;
  active?.getTracks().forEach(track => track.stop());
  if (active) void fetch(prefix + 'stop', { method: 'POST', credentials: 'same-origin', keepalive: true }).catch(() => {});
});
