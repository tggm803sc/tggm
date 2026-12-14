import { getLayoutVersion, listLayoutVersions, normalizeLayoutState, putLayoutVersion } from './beta-layout-versions.js';

const RECOVERY_KEY = 'tgg-world:qa:builder:layout-recovery:v1';

export function mountLayoutPanel(host, post) {
  host.innerHTML = `
    <details class="beta-layout">
      <summary>Building &amp; road layout</summary>
      <p class="note">Place one preview building and sketch one road segment on I‑77. The sketch is not drivable and does not change traffic or collisions.</p>
      <button type="button" class="button secondary" data-layout-starter>Build Rock Hill starter layout</button>
      <label><span>Update and recover layout automatically</span><input type="checkbox" data-auto-layout checked></label>
      <div class="beta-catalog-drop">
        <button type="button" class="button secondary" draggable="true" data-building-tile>Drag storefront onto the map</button>
        <div data-building-map role="group" aria-label="Studio Builder placement map">
          <span>Fuel &amp; Go • Rock Hill</span><span data-model-marker hidden></span>
        </div>
        <p class="note">Drag the tile to place a 9 × 7 m storefront. On touch, tap the map or use the coordinates below.</p>
      </div>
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
      <button type="button" class="button secondary" data-restore-layout>Restore latest automatic copy</button>
      <p role="status" data-layout-result></p>
    </details>`;
  const status = host.querySelector('[data-layout-result]');
  const choices = host.querySelector('[data-saved-layout]');
  const loader = host.querySelector('[data-load-layout]');
  const building = host.querySelector('[data-build-preview]');
  const road = host.querySelector('[data-road-preview]');
  const map = host.querySelector('[data-building-map]');
  const tile = host.querySelector('[data-building-tile]');
  const marker = host.querySelector('[data-model-marker]');
  const plot = { minX:-84,maxX:-32,minZ:542,maxZ:616 };
  const ratio = value => Math.max(0,Math.min(1,value));
  function positionFromMap(event) {
    const rect = map.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.round(plot.minX + (plot.maxX - plot.minX)*ratio((event.clientX-rect.left)/rect.width)),
      z: Math.round(plot.minZ + (plot.maxZ - plot.minZ)*ratio((event.clientY-rect.top)/rect.height)),
    };
  }
  function placeFromMap(event) {
    const point = positionFromMap(event);
    if (point) apply({...current,building:{...point,finish:building.elements.finish.value}},'Building placed in preview.');
  }
  tile.addEventListener('dragstart',event => { event.dataTransfer.setData('application/x-tgg-building','storefront');event.dataTransfer.effectAllowed='copy'; });
  map.addEventListener('dragover',event=>{if(event.dataTransfer.types.includes('application/x-tgg-building'))event.preventDefault();});
  map.addEventListener('drop',event=>{
    if(event.dataTransfer.getData('application/x-tgg-building')!=='storefront')return;
    event.preventDefault();placeFromMap(event);
  });
  map.addEventListener('click',placeFromMap);

  const saver = host.querySelector('[data-save-layout]');
  let current = { building: null, road: null };
  let pending = null, timeout, debounce, queued = null;
  const automatic = host.querySelector('[data-auto-layout]');
  const recover = host.querySelector('[data-restore-layout]');

  const withStorage = fn => {
    try { return fn(window.localStorage); } catch { return null; }
  };
  const recovery = () => withStorage(storage => normalizeLayoutState(JSON.parse(storage.getItem(RECOVERY_KEY))));
  const refresh = () => {
    const entries = withStorage(listLayoutVersions) || [];
    choices.replaceChildren(...entries.map(entry => new Option(entry.label, entry.id)));
    loader.disabled = !entries.length;
    recover.disabled = !recovery();
  };
  const apply = (value, message) => {
    const state = normalizeLayoutState(value);
    if (!state || (state.road && Math.hypot(state.road.x2 - state.road.x1, state.road.z2 - state.road.z1) < 1)) {
      status.textContent = 'Enter valid coordinates and use two different road endpoints.';
      return;
    }
    if (pending) { queued = { state, message }; return; }
    pending = message;
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      pending = null; queued = null;
      status.textContent = 'No response from the game. Return to I‑77 and try again.';
    }, 2500);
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
  const scheduleEdit = () => {
    clearTimeout(debounce);
    if (!automatic.checked) return;
    debounce = setTimeout(() => {
      const active = queued?.state || current;
      if (!active.building && !active.road) return;
      apply({
        building: active.building && building.checkValidity() ? { ...numbers(building, ['x','z']), finish: building.elements.finish.value } : active.building,
        road: active.road && road.checkValidity() ? numbers(road, ['x1','z1','x2','z2']) : active.road,
      }, 'Layout updated automatically.');
    }, 350);
  };
  for (const form of [building, road]) form.addEventListener('input', scheduleEdit);
  automatic.onchange = () => { if (!automatic.checked) clearTimeout(debounce); };
  host.querySelector('[data-layout-starter]').onclick = () => apply({
    building: { x:-76, z:600, finish:'brick' },
    road: { x1:-32, z1:532, x2:-58, z2:584 },
  }, 'Rock Hill starter layout built.');
  recover.onclick = () => {
    const state = recovery();
    if (state) apply(state, 'Automatic layout copy restored.');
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
      marker.hidden = !next.building || next.building.x < plot.minX || next.building.x > plot.maxX ||
        next.building.z < plot.minZ || next.building.z > plot.maxZ;
      if(!marker.hidden) {
        marker.style.left = ((next.building.x-plot.minX)/(plot.maxX-plot.minX)*100)+'%';
        marker.style.top = ((next.building.z-plot.minZ)/(plot.maxZ-plot.minZ)*100)+'%';
      }
      if (next.building) for (const [key, value] of Object.entries(next.building)) building.elements[key].value = value;
      if (next.road) for (const [key, value] of Object.entries(next.road)) road.elements[key].value = value;
      clearTimeout(timeout);
      status.textContent = pending;
      pending = null;
      if (automatic.checked && (next.building || next.road)) {
        withStorage(storage => storage.setItem(RECOVERY_KEY, JSON.stringify(next)));
        refresh();
      }
      if (queued) {
        const { state, message } = queued;
        queued = null;
        apply(state, message);
      }
    },
    resetRoom() {
      clearTimeout(timeout); clearTimeout(debounce);
      pending = null; queued = null;
      current = { building: null, road: null };
      marker.hidden = true;
      status.textContent = '';
      refresh();
    },
  };
}
