import { createBrowserViewFixture } from './browser-live-view-fixture.mjs';

const panel = document.querySelector('#studio-browser-live-view');
if (panel) {
  const find = id => panel.querySelector('#browser-view-' + id);
  let fixture = null, clock = null, shown = null;
  function sync() {
    shown = fixture?.state() ?? null;
    find('demo').hidden = !shown || shown.closed;
    find('start').hidden = Boolean(shown && !shown.closed);
    if (!shown || shown.closed) {
      clearInterval(clock);
      clock = null;
      find('timer').textContent = '';
      find('status').textContent = shown ? 'Preview stopped. No one has control.' : 'No preview opened.';
      return;
    }
    let status = shown.holder === 'guest' ? 'Guest has control.' : 'Owner has control. Guest is watching.';
    find('timer').textContent = shown.seconds === null ? '' : shown.seconds + ' seconds before control returns to owner';
    if (shown.offer !== null) status += ' Waiting for the guest to accept.';
    if (find('status').textContent !== status) find('status').textContent = status;
    for (const pane of ['owner', 'guest']) {
      find(pane + '-page').hidden = shown.view !== 'desk';
      find(pane + '-checks').hidden = shown.view !== 'checks';
      find(pane + '-lamp').textContent = shown.lamp ? 'Lamp on' : 'Lamp off';
      find(pane + '-page').classList.toggle('lit', shown.lamp);
      for (const button of panel.querySelectorAll('[data-browser-view-role="' + pane + '"]'))
        button.disabled = pane !== shown.holder;
    }
    find('offer').disabled = shown.holder !== 'owner' || shown.offer !== null;
    find('accept').disabled = shown.offer === null;
    find('take-back').disabled = shown.holder !== 'guest' && shown.offer === null;
  }
  function stop() {
    fixture?.owner.close();
    clearInterval(clock);
    clock = null;
    sync();
  }
  find('start').addEventListener('click', () => {
    fixture = createBrowserViewFixture();
    clock = setInterval(sync, 250);
    sync();
  });
  find('offer').addEventListener('click', () => { fixture?.owner.offer(); sync(); });
  find('accept').addEventListener('click', () => { fixture?.guest.accept(shown?.offer); sync(); });
  find('take-back').addEventListener('click', () => { fixture?.owner.takeBack(); sync(); });
  find('stop').addEventListener('click', stop);
  for (const button of panel.querySelectorAll('[data-browser-view-role]')) {
    const role = button.dataset.browserViewRole;
    const action = button.dataset.browserViewAction;
    button.addEventListener('click', () => {
      if (fixture && shown) fixture[role].input(action, shown.epoch, shown.sequence + 1);
      sync();
    });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && fixture) stop(); });
  window.addEventListener('pagehide', () => { if (fixture) stop(); });
  sync();
}
