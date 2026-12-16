export function mountTeamViewer(panel, getCanvas, onViewingChange = () => {}) {
  const start = panel.querySelector('[data-team-viewer-start]');
  const end = panel.querySelector('[data-team-viewer-stop]');
  const status = panel.querySelector('[data-team-viewer-status]');
  const picture = panel.querySelector('[data-team-viewer-picture]').attachShadow({ mode: 'open' });
  const lifecycle = new AbortController();
  let active = null;
  let ready = false;

  const render = () => {
    start.disabled = !ready || !!active;
    end.disabled = !active;
  };

  function stop(message = 'Live Share stopped.') {
    const old = active;
    active = null;
    if (old) {
      clearTimeout(old.timer);old.controller.abort();old.cancel();
      for (const track of old.stream?.getTracks() ?? []) track.stop();
      if (old.video) {
        old.video.pause();
        old.video.srcObject = null;
      }
      old.frame.remove();
      status.textContent = message;
      onViewingChange();
    }
    render();
  }

  start.addEventListener('click', async () => {
    if (!ready || active) return;
    const frame = panel.ownerDocument.createElement('iframe');
    frame.title = 'TGG Team Viewer · game picture only';
    frame.setAttribute('sandbox', 'allow-same-origin');
    frame.tabIndex = -1;
    frame.style.cssText = 'width:100%;aspect-ratio:16 / 9;border:0;border-radius:8px;pointer-events:none';
    frame.srcdoc = "<body style='margin:0;background:#0a0d14'><video muted playsinline style='width:100%;height:100vh;object-fit:contain'></video></body>";
    let canceled;
    const cancellation = new Promise((_, reject) => { canceled = () => reject(new Error('Viewer stopped')); });
    const attempt = {frame,stream:null,video:null,cancel:canceled,controller:new AbortController(),timer:undefined};
    active = attempt;
    status.textContent = 'Waiting for the first game frame…';
    render();
    try {
      const deadline = new Promise((_, reject) => {
        attempt.timer=setTimeout(() => reject(new Error('Viewer start timed out')),10000);
      });
      const playing = async () => {
        const loaded=new Promise(resolve=>{
          const signal=attempt.controller.signal;
          const complete=()=>{signal.removeEventListener('abort',complete);resolve();};
          signal.addEventListener('abort',complete,{once:true});
          frame.addEventListener('load',complete,{once:true,signal});
        });
        picture.append(frame);
        await loaded;
        if (active !== attempt) return;
        const canvas = getCanvas();
        const video = frame.contentDocument?.querySelector('video');
        if (!canvas?.captureStream || !video) throw new Error('Canvas feed not ready');
        attempt.stream = canvas.captureStream(12);
        attempt.video = video;
        const tracks = attempt.stream.getTracks();
        if (tracks.length !== 1 || tracks[0].kind !== 'video') throw new Error('Not a video-only game feed');
        tracks[0].addEventListener('ended', () => {
          if (active === attempt) stop('Game feed ended. Start again to share.');
        }, {once:true,signal:attempt.controller.signal});
        video.srcObject = attempt.stream;
        await video.play();
      };
      await Promise.race([playing(), cancellation, deadline]);
      if (active === attempt) {
        attempt.viewing = true;
        status.textContent = 'Live · game view only · this computer';
        onViewingChange();
      }
    } catch {
      if (active === attempt) stop('No game picture reached the viewer. Start Live Share again while the test game is running.');
    } finally {
      clearTimeout(attempt.timer);
    }
  },{signal:lifecycle.signal});
  end.addEventListener('click',()=>stop(),{signal:lifecycle.signal});
  render();

  return {
    isViewing: () => active?.viewing === true,
    setReady(value) {
      ready = !!value;
      if (!ready) stop('Live Share stopped when the game feed paused.');
      else render();
    },
    stop,
    dispose(){ready=false;stop();lifecycle.abort();},
  };
}
