import {
  BLOCK_TYPES, MAX_SETLIST_BLOCKS, SETLIST_STORAGE_KEY, SETLIST_VENUES, buildSetlistReceipt, displayRuntime,
  makeSetlistBlock, restoreSetlist, setMetadata, shiftSetlistBlock,
} from './setlist-builder.js';

const markup = `
<span class="eyebrow">TGG MUSIC / LIVE PRODUCTION</span>
<h2>Setlist Builder</h2>
<p class="muted">Plan a show in a real TGG room. Stack songs, changeovers and an encore, then hand the running order and notes to your crew. The browser does not book or run the show.</p>
<form id="tgg-set-list-show">
  <div class="field-grid">
    <label class="field-label">Show title<input name="title" required maxlength="100" placeholder="Midnight showcase"></label>
    <label class="field-label">Artist (optional)<input name="artist" maxlength="80" placeholder="Original TGG artist"></label>
    <label class="field-label">TGG room<select name="venue" aria-label="TGG room"></select></label>
    <label class="field-label">Show start (24-hour)<input name="start" required pattern="[0-9]{2}:[0-9]{2}" value="22:00"></label>
    <label class="field-label">Slot in minutes<input name="slot" type="number" min="1" max="240" step="1" required value="30"></label>
  </div>
  <button class="button primary" type="submit">Set show details</button>
</form>
<form id="tgg-set-list-block" class="storyboard-tools">
  <div class="field-grid">
    <label class="field-label">Block type<select name="type" aria-label="Block type"></select></label>
    <label class="field-label">Block name<input name="title" required maxlength="100" placeholder="Opening song"></label>
    <label class="field-label">Duration (M:SS)<input name="duration" required value="3:30"></label>
    <label class="field-label">Crew cue (optional)<input name="cue" maxlength="180" placeholder="Warm wash on first beat; mic 2 ready"></label>
  </div>
  <button id="tgg-set-list-add" class="button" type="submit" disabled>Add block</button>
  <button id="tgg-set-list-cancel" class="button" type="button" hidden>Cancel edit</button>
</form>
<p class="muted" id="tgg-set-list-summary" aria-live="polite"></p>
<ol id="tgg-set-list-running"></ol>
<button class="button" id="tgg-set-list-export" type="button" disabled>Download running order</button>
<p class="notice" role="status" id="tgg-set-list-note"></p>
`;
function button(label, action, disabled = false) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'button';
  element.textContent = label;
  element.addEventListener('click', action);
  element.disabled = disabled;
  return element;
}
function text(tag, value, className = '') {
  const item = document.createElement(tag);
  item.textContent = value;
  item.className = className;
  return item;
}
function fileDownload(receipt) {
  const blob = new Blob([JSON.stringify(receipt, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'tgg-show-running-order.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
export function mountSetlistBuilder(host, nav) {
  if (!host || host.querySelector('#tgg-setlist-builder')) return;
  const root = document.createElement('article');
  root.id = 'tgg-setlist-builder';
  root.className = 'panel';
  root.innerHTML = markup; // constant markup; all user text is rendered as text nodes
  host.prepend(root);
  if (nav) {
    const link = text('a', 'Setlist Builder');
    link.href = '#tgg-setlist-builder';
    nav.append(link);
  }
  const get = (selector) => root.querySelector(selector);
  const showForm = get('#tgg-set-list-show');
  const blockForm = get('#tgg-set-list-block');
  const summary = get('#tgg-set-list-summary');
  const running = get('#tgg-set-list-running');
  const note = get('#tgg-set-list-note');
  const add = get('#tgg-set-list-add');
  const cancel = get('#tgg-set-list-cancel');
  const download = get('#tgg-set-list-export');
  let state = null;
  let editing = -1;
  try { state = restoreSetlist(localStorage.getItem(SETLIST_STORAGE_KEY)); } catch { /* storage blocked */ }
  const say = (message) => { note.textContent = message; };
  const select = showForm.elements.namedItem('venue');
  for (const v of SETLIST_VENUES) select.append(new Option(v.name, v.id));
  for (const t of BLOCK_TYPES) blockForm.elements.namedItem('type').append(new Option(t.label, t.id));
  if (state) {
    for (const key of ['title', 'artist', 'venue', 'start']) showForm.elements.namedItem(key).value = state.show[key];
    showForm.elements.namedItem('slot').value = state.show.slotSeconds / 60;
  }
  function discardEdit() {
    editing = -1;
    add.textContent = 'Add block';
    cancel.hidden = true;
    blockForm.reset();
  }
  function persist(message) {
    try {
      localStorage.setItem(SETLIST_STORAGE_KEY, JSON.stringify(buildSetlistReceipt(state)));
      say(message);
    } catch {
      say(message + ' Browser storage isn’t available; download your copy before closing.');
    }
  }
  function render() {
    running.replaceChildren();
    add.disabled = !state || (editing === -1 && state.blocks.length >= MAX_SETLIST_BLOCKS);
    download.disabled = !state || !state.blocks.length;
    if (!state) { summary.textContent = 'Set the show details to start the running order.'; return; }
    const result = buildSetlistReceipt(state);
    const balance = result.slotRemainingSeconds;
    summary.textContent = result.show.venueName + ' · ' + displayRuntime(result.totalSeconds) + ' total · finishes ' + result.finish
      + (balance >= 0 ? ' · ' + displayRuntime(balance) + ' left in slot' : ' · ' + displayRuntime(-balance) + ' over slot')
      + (result.fitsVenueHours === false ? ' · outside published in-game venue hours' : '');
    result.blocks.forEach((block, index) => {
      const li = text('li', '', 'idea-row');
      const controls = text('div', '', 'actions');
      const canMove = editing === -1;
      const label = BLOCK_TYPES.find((v) => v.id === block.type).label;
      li.append(text('strong', block.title),
        text('p', label + ' · ' + block.clock + ' · +' + displayRuntime(block.startOffsetSeconds) + ' · ' + displayRuntime(block.durationSeconds)),
        text('p', block.cue ? 'Crew: ' + block.cue : 'No crew cue yet.', 'muted'));
      const move = (direction) => {
        state.blocks = shiftSetlistBlock(state.blocks, index, direction);
        persist('Running order updated.');
        render();
        running.children[index + direction]?.querySelector('button:not(:disabled)')?.focus();
      };
      controls.append(button('Move up', () => move(-1), !canMove || index === 0),
        button('Move down', () => move(1), !canMove || index === result.blocks.length - 1),
        button('Edit block', () => {
          editing = index;
          for (const key of ['title', 'type', 'cue']) blockForm.elements.namedItem(key).value = block[key];
          blockForm.elements.namedItem('duration').value = displayRuntime(block.durationSeconds);
          add.textContent = 'Save block';
          cancel.hidden = false;
          render();
          blockForm.elements.namedItem('title').focus();
        }, !canMove),
        button('Remove block', () => {
          state.blocks = state.blocks.filter((_, i) => i !== index);
          persist('Block removed.');
          render();
        }, !canMove));
      li.append(controls);
      running.append(li);
    });
  }
  showForm.addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      state = { show: setMetadata(Object.fromEntries(new FormData(showForm))), blocks: state?.blocks || [] };
      persist('Show details saved to this browser.');
      render();
    } catch (error) { say(error.message); }
  });
  blockForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!state || (editing === -1 && state.blocks.length >= MAX_SETLIST_BLOCKS)) return;
    try {
      const block = makeSetlistBlock(Object.fromEntries(new FormData(blockForm)));
      if (editing < 0) state.blocks.push(block);
      else state.blocks[editing] = block;
      discardEdit();
      persist('Block saved.');
      render();
    } catch (error) { say(error.message); }
  });
  cancel.addEventListener('click', () => { discardEdit(); render(); });
  download.addEventListener('click', () => {
    if (!state?.blocks.length) return;
    fileDownload(buildSetlistReceipt(state));
    say('Running order downloaded. No game data changed.');
  });
  render();
  if (location.hash === '#tgg-setlist-builder') root.scrollIntoView();
}
