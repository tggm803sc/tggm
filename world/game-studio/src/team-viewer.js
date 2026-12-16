export function mountTeamViewer(panel, getCanvas) {
  const start = panel.querySelector('[data-team-viewer-start]');
  const end = panel.querySelector('[data-team-viewer-stop]');
  const status = panel.querySelector('[data-team-viewer-status]');
  const picture = panel.querySelector('[data-team-viewer-picture]').attachShadow({ mode: 'open' });
  const destination = panel.ownerDocument.createElement('iframe');
  destination.title = 'TGG Team Viewer · game picture only';
  destination.setAttribute('sandbox', 'allow-same-origin');
  destination.style.cssText = 'width:100%;aspect-ratio:16 / 9;border:0;border-radius:8px';
  destination.srcdoc = "<body style='margin:0;background:#0a0d14'><video muted playsinline style='width:100%;height:100vh;object-fit:contain'></video></body>";
  picture.append(destination);
  let stream = null;
  let video = null;
  let ready = false;

  const render = () => {
    start.disabled = !ready || !!stream;
    end.disabled = !stream;
    destination.hidden = !stream;
  };

  function stop(message = 'Live Share stopped.') {
    const active = !!stream;
    const oldStream = stream;
    const oldVideo = video;
    stream = null;
    video = null;
    for (const track of oldStream?.getTracks() ?? []) track.stop();
    if (oldVideo) {
      oldVideo.pause();
      oldVideo.srcObject = null;
    }
    if (active) status.textContent = message;
    render();
  }

  start.addEventListener('click', async () => {
    if (!ready || stream) return;
    let startedStream;
    let startupTimer;
    status.textContent = 'Waiting for the first game frame…';
    try {
      const canvas = getCanvas();
      const target = destination.contentDocument?.querySelector('video');
      if (!canvas?.captureStream || !target) throw new Error('Canvas feed not ready');
      stream = canvas.captureStream(12);
      video = target;
      startedStream = stream;
      const tracks = stream.getTracks();
      if (tracks.length !== 1 || tracks[0].kind !== 'video') throw new Error('Not a video-only game feed');
      tracks[0].addEventListener('ended', () => {
        if (stream === startedStream) stop('Game feed ended. Start again to share.');
      }, { once: true });
      video.srcObject = stream;
      render();
      await Promise.race([
        video.play(),
        new Promise((_, reject) => {
          startupTimer = setTimeout(() => reject(new Error('Viewer start timed out')), 10000);
        }),
      ]);
      if (stream === startedStream) status.textContent = 'Live · game view only · this computer';
    } catch {
      if (startedStream && stream !== startedStream) return;
      stop();
      status.textContent = 'No game picture reached the viewer. Start Live Share again while the test game is running.';
    } finally {
      clearTimeout(startupTimer);
    }
  });
  end.addEventListener('click', () => stop());
  render();

  return {
    setReady(value) {
      ready = !!value;
      if (!ready) stop('Live Share stopped when the game feed paused.');
      else render();
    },
    stop,
  };
}
