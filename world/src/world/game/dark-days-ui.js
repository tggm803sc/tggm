/** Present one authored Dark Days story beat; the session owns all outcomes. */
let nextSceneId = 0;

const STAGES = Object.freeze({
  verse: { name: 'Verse', number: 1, prompt: 'Choose your approach' },
  hook: { name: 'Hook', number: 2, prompt: 'Make your move' },
  consequence: { name: 'Consequence', number: 3, prompt: 'See what follows' },
});

const CSS = `
.tgg-dd {
  position:absolute; inset:0; z-index:35; display:grid; align-items:end;
  box-sizing:border-box; overflow:auto; overscroll-behavior:contain;
  padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right))
    max(18px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));
  color:#fbf1e5; font:500 15px/1.4 system-ui,sans-serif;
  background:linear-gradient(180deg,#100d1805,#100d1833 28%,#100d18e9);
  pointer-events:auto; text-align:left;
}
.tgg-dd [hidden] {display:none}
.tgg-dd-card {
  box-sizing:border-box; width:min(100%,690px); justify-self:center;
  padding:clamp(14px,3vw,24px); border-radius:16px; border:1px solid #d8b5966b;
  background:linear-gradient(140deg,#221b29fa,#100e16fa 65%);
  box-shadow:0 14px 54px #08060bce, inset 0 1px #ffffff14;
  display:grid; gap:12px;
}
.tgg-dd-head {display:flex; flex-wrap:wrap; gap:6px 14px; justify-content:space-between; align-items:center}
.tgg-dd-eyebrow {margin:0; color:#edbf8e; font-weight:750; font-size:11px; letter-spacing:.17em; text-transform:uppercase}
.tgg-dd-steps {display:flex; list-style:none; gap:4px; margin:0; padding:0}
.tgg-dd-steps li {padding:2px 6px; color:#d0c1d1; border-bottom:2px solid #645368; font-size:11px}
.tgg-dd-steps li[aria-current] {color:#ffe5ad; border-color:#ffc784; font-weight:750}
.tgg-dd-title {margin:0; line-height:1.08; color:#fff3e2; font-size:clamp(23px,5.5vw,39px); letter-spacing:-.035em; overflow-wrap:anywhere}
.tgg-dd-subtitle {margin:4px 0 0; color:#f5ccae; font-weight:650; font-size:13px}
.tgg-dd-detail {margin:0; max-width:62ch; color:#eee2e7; white-space:pre-line; overflow-wrap:anywhere}
.tgg-dd-timer {display:flex; gap:8px; align-items:center; color:#ffe1ad; font-weight:650; font-size:13px; font-variant-numeric:tabular-nums}
.tgg-dd-timer progress {width:min(160px,44vw); height:6px; accent-color:#ffc784}
.tgg-dd-timer[data-urgent=true] {color:#ffc3b9}
.tgg-dd-options {display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,222px),1fr)); gap:8px}
.tgg-dd button {
  font:inherit; color:inherit; cursor:pointer; text-align:left; min-height:44px;
  border-radius:9px; border:1px solid #a98ca985; background:#33283c;
  touch-action:manipulation; overflow-wrap:anywhere;
}
.tgg-dd button:hover {background:#45354b; border-color:#e6b386}
.tgg-dd button:focus-visible {outline:2px solid #ffd694; outline-offset:2px}
.tgg-dd button:disabled {cursor:default}
.tgg-dd-choice {display:grid; grid-template-columns:1.65em minmax(0,1fr); align-items:start; gap:8px; padding:9px}
.tgg-dd-key {display:grid; place-items:center; min-width:24px; min-height:24px; border-radius:5px; border:1px solid #a38072; color:#ffe1af; font-size:12px; font-weight:700}
.tgg-dd-choice-label {display:block; font-weight:750; color:#fff3e3}
.tgg-dd-choice-detail {display:block; color:#eadce7; font-size:12px; margin-top:3px}
.tgg-dd-footer {display:flex; justify-content:space-between; align-items:center; gap:10px}
.tgg-dd-hints {color:#cebfd0; font-size:11px}
.tgg-dd button.tgg-dd-cancel {padding:3px 9px; background:#27202f; font-size:12px}
@media(max-height:490px) {
  .tgg-dd {padding-block:8px}
  .tgg-dd-card {gap:7px; padding:12px; border-radius:11px}
  .tgg-dd-title {font-size:clamp(20px,4.5vw,30px)}
  .tgg-dd-detail {font-size:14px}
}
@media(forced-colors:active) {
  .tgg-dd button:focus-visible {outline-color:Highlight}
  .tgg-dd-steps li[aria-current] {border-color:Highlight}
}
`;

/**
 * Mount a keyboard/touch decision overlay without writing saves, driving the
 * clock or depending on audio. Call dispose() before mounting the next beat.
 * An optional getTimeLeftMs callback displays the owner's clock only. It
 * doesn't select, concede or otherwise resolve an expired decision.
 */
export function mountDarkDaysScene({ container, title, chapter, step, detail, options = [],
  onSelect = () => {}, onCancel = () => {}, getTimeLeftMs } = {}) {
  const doc = container?.ownerDocument;
  if (!doc?.createElement) return () => {};
  const view = doc.defaultView;
  const previous = doc.activeElement;
  const stage = STAGES[step] || STAGES.verse;
  const id = `tgg-dd-${++nextSceneId}`;
  const element = (tag, className, content) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (content != null) node.textContent = String(content);
    return node;
  };
  const style = element('style', '', CSS);
  const root = element('section', 'tgg-dd');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', id + '-title');
  root.setAttribute('tabindex', '-1');

  const card = element('div', 'tgg-dd-card');
  const head = element('div', 'tgg-dd-head');
  const breadcrumb = element('p', 'tgg-dd-eyebrow', chapter ? `Dark Days · ${chapter}` : 'Dark Days');
  const steps = element('ol', 'tgg-dd-steps');
  steps.setAttribute('aria-label', 'Story sections');
  for (const entry of Object.values(STAGES)) {
    const item = element('li', '', entry.name);
    if (stage.number === entry.number) item.setAttribute('aria-current', 'step');
    steps.appendChild(item);
  }
  head.append(breadcrumb, steps);
  card.append(head);
  const introduction = element('div');
  const heading = element('h2', 'tgg-dd-title', title || 'Dark Days');
  heading.id = id + '-title';
  introduction.append(heading, element('p', 'tgg-dd-subtitle', stage.prompt));
  card.appendChild(introduction);
  if (detail) {
    const story = element('p', 'tgg-dd-detail', detail);
    story.id = id + '-detail';
    root.setAttribute('aria-describedby', story.id);
    card.appendChild(story);
  }

  const timer = element('div', 'tgg-dd-timer');
  timer.setAttribute('role', 'timer');
  timer.setAttribute('aria-live', 'off');
  timer.hidden = true;
  const timerLabel = element('span');
  const progress = element('progress');
  progress.setAttribute('aria-hidden', 'true');
  timer.append(timerLabel, progress);
  card.appendChild(timer);
  let interval = null;
  let originalMs = 0;
  function repaintTime() {
    let now;
    try { now = getTimeLeftMs?.(); }
    catch { now = null; }
    timer.hidden = !Number.isFinite(now);
    if (timer.hidden) return;
    const ms = Math.max(0, now);
    originalMs = Math.max(originalMs, ms, 1);
    const secs = Math.ceil(ms / 1000);
    const label = secs > 0 ? `Time left: ${secs}s` : 'Time is up';
    if (timerLabel.textContent !== label) timerLabel.textContent = label;
    timer.dataset.urgent = String(secs <= 5);
    progress.max = originalMs;
    progress.value = ms;
  }

  let disposed = false;
  let activated = false;
  const actions = element('div', 'tgg-dd-options');
  const buttons = [];
  const optionIds = new Set();
  function activate(callback, value) {
    if (disposed || activated) return;
    activated = true;
    // Allow the controller to reject a no-longer-available choice and keep
    // the panel interactive; a normal successful choice is accepted once.
    try {
      if (callback(value) === false) activated = false;
    } catch (error) {
      activated = false;
      throw error;
    }
  }
  for (const option of Array.isArray(options) ? options : []) {
    if (typeof option?.id !== 'string' || !option.id || optionIds.has(option.id)) continue;
    optionIds.add(option.id);
    const index = buttons.length + 1;
    const button = element('button', 'tgg-dd-choice');
    button.type = 'button';
    button.dataset.darkDaysOption = option.id;
    const badge = element('span', 'tgg-dd-key', index < 10 ? index : '·');
    badge.setAttribute('aria-hidden', 'true');
    if (index < 10) button.setAttribute('aria-keyshortcuts', String(index));
    const line = element('span');
    line.appendChild(element('strong', 'tgg-dd-choice-label', option.label || option.id));
    if (option.detail) line.appendChild(element('span', 'tgg-dd-choice-detail', option.detail));
    button.append(badge, line);
    button.addEventListener('click', () => activate(onSelect, option.id));
    actions.appendChild(button);
    buttons.push(button);
  }
  card.appendChild(actions);

  const footer = element('div', 'tgg-dd-footer');
  const hints = element('span', 'tgg-dd-hints', 'Pick a numbered choice or tap it.');
  const cancel = element('button', 'tgg-dd-cancel', 'Leave scene');
  cancel.type = 'button';
  cancel.setAttribute('aria-keyshortcuts', 'Escape');
  cancel.addEventListener('click', () => activate(onCancel));
  footer.append(hints, cancel);
  card.appendChild(footer);
  root.appendChild(card);
  container.append(style, root);

  const focusable = [...buttons, cancel];
  const focus = (node) => node?.focus?.({ preventScroll: true });
  const keyTarget = view?.addEventListener ? view : root;
  function onKeyDown(event) {
    if (disposed) return;
    const key = event.key;
    if (key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) activate(onCancel);
    } else if (/^[1-9]$/.test(key) && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) buttons[Number(key) - 1]?.click();
    } else if (key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      const index = focusable.indexOf(doc.activeElement);
      const next = index < 0 ? (event.shiftKey ? focusable.length - 1 : 0)
        : (index + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
      focus(focusable[next]);
    } else if (key.length === 1 || key.startsWith('Arrow')) {
      // At the window capture layer the original game sees no movement;
      // retain native Space/Enter default activation of focused buttons.
      event.stopPropagation();
      if (key !== ' ' || !focusable.includes(doc.activeElement)) event.preventDefault();
    }
  }
  keyTarget.addEventListener('keydown', onKeyDown, true);
  focus(focusable[0] || root);
  if (typeof getTimeLeftMs === 'function') {
    repaintTime();
    interval = setInterval(repaintTime, 200);
  }
  return () => {
    if (disposed) return;
    disposed = true;
    if (interval !== null) clearInterval(interval);
    keyTarget.removeEventListener('keydown', onKeyDown, true);
    const ownedFocus = doc.activeElement === doc.body
      || doc.activeElement === root || focusable.includes(doc.activeElement);
    root.remove();
    style.remove();
    if (ownedFocus && previous?.isConnected !== false) focus(previous);
  };
}
