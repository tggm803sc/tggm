import { installController, visibleControls, moveFocusIndex } from '../world/game/controller.js';

const SELECTOR = '.tgg-game-dialog[open]';
const style = `
.tgg-game-dialog { color-scheme: dark; color: #fff4e6; border: 1px solid #ad8c66;
  border-radius: 18px; width: min(34rem, calc(100% - 2rem)); box-sizing: border-box;
  max-height: 90dvh; overflow: auto; padding: clamp(1rem,4vw,2rem); text-align: left;
  font: 1rem/1.5 system-ui, sans-serif; background: linear-gradient(155deg,#242a3c,#101622);
  box-shadow: 0 24px 80px #000c; }
.tgg-game-dialog::backdrop { background: #060913b8; backdrop-filter: blur(6px); }
.tgg-game-dialog h2 { margin: 0 0 .75rem; font-size: clamp(1.3rem,3vw,1.65rem); }
.tgg-game-dialog p { white-space: pre-wrap; margin: 0 0 1rem; overflow-wrap: anywhere; }
.tgg-game-dialog footer { display:flex; flex-wrap:wrap; gap:.6rem; margin-top: 1.25rem; justify-content: flex-end; }
.tgg-game-dialog button,.tgg-game-dialog input { color: inherit; background:#1c283b; border:1px solid #738197;
  border-radius:8px; font:inherit; min-height:44px; padding:.5rem .9rem; box-sizing:border-box; }
.tgg-game-dialog input { width:100%; margin-top:.35rem; }
.tgg-game-dialog button { cursor:pointer; }
.tgg-game-dialog .tgg-pad-hint { display:inline-block; margin-right:.5rem; font-size:.8em;
  font-weight:700; border:1px solid currentColor; border-radius:.25rem; padding:0 .25rem; }
.tgg-game-dialog button[data-primary] { background:#f0cb88; color:#1b1711; border-color:#f0cb88; }
.tgg-game-dialog :focus-visible,.tgg-game-dialog .w-pad-focus { outline:3px solid #9fe3f0; outline-offset:3px; }
`;
let serial = 0;
const opened = new WeakSet();

function show(kind, message, { title, accept = 'Continue', initialValue = '', focus = 'cancel' } = {}) {
  const doc = globalThis.document;
  const win = doc?.defaultView;
  const rejected = kind === 'prompt' ? null : false;
  if (!doc?.body || !win || opened.has(doc) || doc.querySelector(SELECTOR)) return Promise.resolve(rejected);
  const dialog = doc.createElement('dialog');
  if (typeof dialog.showModal !== 'function') return Promise.resolve(rejected);
  opened.add(doc);
  const before = doc.activeElement;
  if (!doc.querySelector('style[data-tgg-dialog-css]')) {
    const css = doc.createElement('style');
    css.dataset.tggDialogCss = '';
    css.textContent = style;
    doc.head.append(css);
  }
  dialog.className = 'tgg-game-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  const heading = doc.createElement('h2');
  const details = doc.createElement('p');
  heading.id = `tgg-dialog-title-${++serial}`;
  details.id = `tgg-dialog-message-${serial}`;
  heading.textContent = title ?? (kind === 'confirm' ? 'Confirm action' : kind === 'prompt' ? 'Enter details' : 'TGG World');
  details.textContent = String(message);
  dialog.setAttribute('aria-labelledby', heading.id);
  dialog.setAttribute('aria-describedby', details.id);
  dialog.append(heading, details);
  const field = kind === 'prompt' ? doc.createElement('input') : null;
  if (field) {
    field.type = 'text';
    field.value = String(initialValue);
    field.setAttribute('aria-label', heading.textContent);
    dialog.append(field);
  }
  const footer = doc.createElement('footer');
  const cancel = kind !== 'alert' ? doc.createElement('button') : null;
  const submit = doc.createElement('button');
  const setButton = (button, label, padKey) => {
    button.setAttribute('aria-label', label);
    const hint = doc.createElement('span');
    hint.setAttribute('aria-hidden', 'true');
    hint.className = 'tgg-pad-hint';
    hint.textContent = padKey;
    button.append(hint, label);
  };
  if (cancel) {
    cancel.type = 'button';
    setButton(cancel, 'Cancel', 'B');
    footer.append(cancel);
  }
  submit.type = 'button';
  setButton(submit, kind === 'alert' ? 'OK' : accept, 'A');
  submit.dataset.primary = '';
  footer.append(submit);
  dialog.append(footer);
  doc.body.append(dialog);

  return new Promise((resolve) => {
    let extraController;
    let finished = false;
    const close = (value) => {
      if (finished) return;
      finished = true;
      win.removeEventListener('keydown', key, true);
      extraController?.destroy();
      if (dialog.open) dialog.close();
      dialog.remove();
      opened.delete(doc);
      if (before?.isConnected && typeof before.focus === 'function') before.focus({ preventScroll: true });
      resolve(value);
    };
    const acceptValue = () => close(field ? field.value : true);
    const key = event => {
      if (!['Tab', 'Escape', 'Enter'].includes(event.key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === 'Tab') {
        const controls = visibleControls(dialog);
        controls[moveFocusIndex(controls.length, controls.indexOf(doc.activeElement), event.shiftKey ? 'up' : 'down')]?.focus();
      } else if (!event.repeat && event.key === 'Escape') close(rejected);
      else if (!event.repeat) {
        if (doc.activeElement === cancel) close(rejected);
        else acceptValue();
      }
    };
    cancel?.addEventListener('click', () => close(rejected));
    submit.addEventListener('click', acceptValue);
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(rejected); });
    dialog.addEventListener('close', () => close(rejected));
    try { dialog.showModal(); }
    catch { close(rejected); return; }
    win.addEventListener('keydown', key, true);
    (field || (focus === 'accept' ? submit : cancel) || submit).focus({ preventScroll: true });
    // Forge and Universe don’t run the World controller. Run the same input
    // logic temporarily, with connection edges primed from the held buttons.
    if (!doc.body.classList.contains('w-pad-ready')) extraController = installController({ doc, win });
  });
}

export const gameConfirm = (message, options) => show('confirm', message, options);
export const gameAlert = (message, options) => show('alert', message, options);
export const gamePrompt = (message, initialValue = '') => show('prompt', message, { initialValue, title: message });
