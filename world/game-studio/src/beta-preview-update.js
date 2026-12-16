const ENTRY = '/beta-driving-f76e1b6/game-studio/index.html';
const SAFE_PATH = /^\/(?:beta-[a-z0-9-]{2,90}|studio-2027-[0-9a-f]{7}(?:-\d{14})?)\/game-studio\/index\.html$/;
const READY_WAIT = 12_000;
const POLL = 15_000;
export const isLocalPreview = name => ['127.0.0.1','localhost','[::1]'].includes(name);

export function previewCandidate(html, currentPath) {
  const match = typeof html === 'string' && html.length < 4096
    ? /<script>location\.replace\((['"])([^'"\r\n]+)\1\)<\/script>/.exec(html) : null;
  const path = match?.[2];
  return path && SAFE_PATH.test(path) && path !== ENTRY && path !== currentPath ? path : null;
}

export function maySwitchPreview({ visible, enabled, open, armed, unsaved, parkedSince, lastSceneAt, now }) {
  if (!visible || !enabled || armed || unsaved) return false;
  return !open || (parkedSince != null && now - parkedSince >= READY_WAIT
    && lastSceneAt != null && now - lastSceneAt <= 2500);
}

export function isNewerPreview(current, next) {
  const valid = value => value && /^[a-f0-9]{40}$/.test(value.commit) &&
    /^\d{1,15}$/.test(String(value.run)) && Number(value.run) > 0;
  return !!(valid(current) && valid(next) && current.commit !== next.commit && Number(next.run) > Number(current.run));
}

export function installPreviewUpdater({ read, post, status, toggle }) {
  if (!isLocalPreview(location.hostname) || !SAFE_PATH.test(location.pathname) || location.pathname === ENTRY) return () => {};
  status.hidden = false;
  let checking=false,target=null,pending=null,closed=false,current=null;
  const savePreference = () => {
    try { sessionStorage.setItem('tgg-beta-auto-update', toggle.checked ? 'yes' : 'no'); } catch { /* optional */ }
    if (!toggle.checked) reset();
  };
  try { toggle.checked = sessionStorage.getItem('tgg-beta-auto-update') !== 'no'; } catch { /* default on */ }
  toggle.addEventListener('change', savePreference);
  const ready = () => maySwitchPreview({
    ...read(), visible: !document.hidden, enabled: toggle.checked, now: Date.now(),
  });
  const go = (path, resume = false) => {
    if(closed)return;
    const url = new URL(path, location.origin);
    if (resume) url.searchParams.set('resume-test', '1');
    location.replace(url.href);
  };
  async function check() {
    if(closed||checking||document.hidden||!toggle.checked)return;
    if (pending && Date.now() - pending.at < 4000) return;
    pending = null;
    checking=true;
    const controller=current=new AbortController();
    const deadline=setTimeout(()=>controller.abort(),3000);
    const options={cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal};
    try {
      const entry = await fetch(ENTRY, options);
      const next = entry.ok ? previewCandidate(await entry.text(), location.pathname) : null;
      if (!next) { target = null; return; }
      const prefix = next.replace(/game-studio\/index\.html$/, '');
      const [built, running] = await Promise.all([
        fetch(prefix + 'tgg-preview-build.json', options),
        fetch(location.pathname.replace(/game-studio\/index\.html$/, 'tgg-preview-build.json'), options),
      ]);
      if (!built.ok || !running.ok || !isNewerPreview(await running.json(), await built.json())) return;
      const candidate = await fetch(next, { ...options, method: 'HEAD' });
      const game = await fetch(prefix+'world.html', { ...options, method: 'HEAD' });
      if(closed||controller.signal.aborted||!candidate.ok||!game.ok)return;
      target = next;
      if (!ready()) {
        status.querySelector('[data-update-message]').textContent = read().unsaved
          ? 'Update ready. End the test session first to keep your live edits from being interrupted.'
          : 'Update ready. Waiting for the truck to be parked with controls returned.';
        return;
      }
      if (!read().open) { go(next); return; }
      pending = { nonce: crypto.randomUUID().replaceAll('-',''), at: Date.now(), path: next };
      post('update-checkpoint', pending.nonce);
    } catch { /* Leave the current game running when the preview server is unavailable. */ }
    finally {clearTimeout(deadline);if(current===controller){current=null;checking=false;} }
  }
  const ticker = setInterval(check, POLL);
  check();
  function reset(){pending=null;target=null;current?.abort();}
  const ack=message=>{
    if(closed||!pending||message.nonce!==pending.nonce)return;
    const next = pending.path;
    pending = null;
    if (message.saved === true && next === target && ready()) go(next, true);
  };
  ack.reset=reset;
  ack.dispose=()=>{if(closed)return;closed=true;clearInterval(ticker);toggle.removeEventListener('change',savePreference);reset();};
  return ack;
}
