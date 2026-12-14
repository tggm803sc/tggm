import { getLayoutVersion, listLayoutVersions, normalizeLayoutState, putLayoutVersion } from './beta-layout-versions.js';

export function mountLayoutPanel(host, post) {
  host.innerHTML = `
    <details class="beta-layout">
      <summary>Building &amp; road layout</summary>
      <p class="note">Place one preview building and sketch one road segment on I‑77. The sketch is not drivable and does not change traffic or collisions.</p>
      <form data-build-preview>
        <label>Building finish <select name="finish"><option value="brick">Brick</option><option value="concrete">Concrete</option></select></label>
        <label>Building X <input name="x" type="number" min="-90" max="120" step="1" value="-76" required></label>
        <label>Building Z <input name="z" type="number" min="0" max="900" step="1" value="600" required></label>
        <button type="submit" class="button secondary">Place or move building</button>
      </form>
      <form data-road-preview>
        <label>Road start X <input name="x1" type="number" min="-90" max="120" value="-32" required></label>
        <label>Road start Z <input name="z1" type="number" min="0" max="900" value="532" required></label>
        <label>Road end X <input name="x2" type="number" min="-90" max="120" value="-58" required></label>
        <label>Road end Z <input name="z2" type="number" min="0" max="900" value="584" required></label>
        <button type="submit" class="button secondary">Preview road sketch</button>
      </form>
      <button type="button" class="button secondary" data-clear-layout>Clear layout preview</button>
      <form data-save-layout>
        <label>Scene version name <input name="label" maxlength="48" placeholder="Rock Hill layout A" required></label>
        <button type="submit" class="button secondary">Save scene version</button>
      </form>
      <label>Saved scene versions <select data-saved-layout></select></label>
      <button type="button" class="button secondary" data-load-layout>Load scene version</button>
      <p role="status" data-layout-result></p>
    </details>`;
  const status = host.querySelector('[data-layout-result]');
  const choices = host.querySelector('[data-saved-layout]');
  const loader = host.querySelector('[data-load-layout]');
  const building = host.querySelector('[data-build-preview]');
  const road = host.querySelector('[data-road-preview]');
  const saver = host.querySelector('[data-save-layout]');
  let current = { building: null, road: null };
  let pending = null;

  const withStorage = fn => {
    try { return fn(window.localStorage); } catch { return null; }
  };
  const refresh = () => {
    const entries = withStorage(listLayoutVersions) || [];
    choices.replaceChildren(...entries.map(entry => new Option(entry.label, entry.id)));
    loader.disabled = !entries.length;
  };
  const apply = (value, message) => {
    const state = normalizeLayoutState(value);
    if (!state || (state.road && Math.hypot(state.road.x2 - state.road.x1, state.road.z2 - state.road.z1) < 1)) {
      status.textContent = 'Enter valid coordinates and use two different road endpoints.';
      return;
    }
    if (pending) return;
    pending = message;
    status.textContent = 'Applying layout to the current scene…';
    post('corridor-layout', state);
  };
  const numbers = (form, keys) => Object.fromEntries(keys.map(k => [k, form.elements[k].valueAsNumber]));
  building.onsubmit = event => {
    event.preventDefault();
    apply({ ...current, building: { ...numbers(building, ['x','z']), finish: building.elements.finish.value } }, 'Building placed in preview.');
  };
  road.onsubmit = event => {
    event.preventDefault();
    apply({ ...current, road: numbers(road, ['x1','z1','x2','z2']) }, 'Road sketch updated in preview.');
  };
  host.querySelector('[data-clear-layout]').onclick = () => apply({ building: null, road: null }, 'Layout preview cleared.');
  saver.onsubmit = event => {
    event.preventDefault();
    if (pending || (!current.building && !current.road)) {
      status.textContent = 'Apply a building or road sketch before saving.';
      return;
    }
    const saved = withStorage(storage => putLayoutVersion(storage, saver.elements.label.value.trim(), current));
    status.textContent = saved ? 'Scene version saved on this browser.' : 'Could not save a scene version.';
    refresh();
  };
  loader.onclick = () => {
    const entry = withStorage(storage => getLayoutVersion(storage, choices.value));
    if (entry) apply(entry.state, 'Scene version restored in preview.');
    else status.textContent = 'That scene version is no longer available.';
  };
  refresh();
  return {
    acknowledge(input) {
      const next = normalizeLayoutState(input);
      if (!next || !pending) return;
      current = next;
      if (next.building) for (const [key, value] of Object.entries(next.building)) building.elements[key].value = value;
      if (next.road) for (const [key, value] of Object.entries(next.road)) road.elements[key].value = value;
      status.textContent = pending;
      pending = null;
    },
    resetRoom() {
      pending = null;
      current = { building: null, road: null };
      status.textContent = '';
      refresh();
    },
  };
}
