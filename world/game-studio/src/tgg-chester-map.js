// Approximate public FAA/NRHP inventory coordinates; no Google map content or street survey.
export const CHESTER_SOURCE = 'https://www.faa.gov/sites/faa.gov/files/air_traffic/environmental_issues/ared_documentation/Appendix_A_Agency_Coordination_Agency_Consultation_and_Public_Involvement.pdf#page=111';
export const CHESTER_PLACES = Object.freeze([
  Object.freeze({ id: 'historic-district', name: 'Chester Historic District', lat: 34.7057, lon: -81.2151, brief: 'Design an original brick storefront row and a walkable entrance to a music venue. The marker locates the district generally, not a specific parcel.' }),
  Object.freeze({ id: 'opera-house', name: 'Historic City Hall and Opera House', lat: 34.7031, lon: -81.2128, brief: 'Use the civic landmark as a reference for an original venue facade. Verify the site on separate source material before laying out its footprint.' }),
]);

export function chesterPoint(lat, lon) {
  return {
    east: Math.round((lon + 81.214) * 111320 * Math.cos(34.7044 * Math.PI / 180)),
    north: Math.round((lat - 34.7044) * 111320),
  };
}

export function mountChesterMap(host = document.querySelector('[data-tgg-chester-map]')) {
  if (!host || host.dataset.chesterMounted) return;
  host.dataset.chesterMounted = 'true';
  const elem = (type, label = '') => {
    const node = document.createElement(type);
    node.textContent = label;
    return node;
  };
  const button = (label, action) => {
    const node = elem('button', label);
    node.type = 'button';
    node.className = 'button secondary';
    node.addEventListener('click', action);
    return node;
  };
  const title = elem('h2', 'TGG Maps · Downtown Chester');
  const hint = elem('p', 'Offline planning map. Pins are approximate reference points only; no surveyed roads, parcel boundaries, or game placements.');
  const tools = elem('div');
  const map = elem('div');
  map.setAttribute('role', 'group');
  map.setAttribute('aria-label', 'Downtown Chester landmark map, north up');
  Object.assign(map.style, {
    position: 'relative', height: '290px', overflow: 'hidden', border: '1px solid #456575',
    borderRadius: '14px', backgroundColor: '#101e29', backgroundSize: '32px 32px',
    backgroundImage: 'linear-gradient(#294454 1px,transparent 1px),linear-gradient(90deg,#294454 1px,transparent 1px)',
  });
  const north = elem('span', '↑ N');
  Object.assign(north.style, { position: 'absolute', right: '12px', top: '8px', pointerEvents: 'none' });
  map.append(north);
  const list = elem('div');
  list.setAttribute('aria-label', 'Landmarks');
  const detail = elem('p');
  detail.setAttribute('role', 'status');
  const source = elem('a', 'Source: FAA National Register inventory');
  source.href = CHESTER_SOURCE;
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  let center = {east: 0, north: 0}, span = 360;
  let selected = CHESTER_PLACES[0];
  const markers = CHESTER_PLACES.map(place => {
    const select = () => {
      selected = place;
      center = chesterPoint(place.lat, place.lon);
      render();
    };
    const pin = button(place.name, select);
    Object.assign(pin.style, {
      position: 'absolute', transform: 'translate(-50%, -50%)', maxWidth: '85%',
      minWidth: '0', whiteSpace: 'normal', fontSize: '13px',
    });
    const row = button(place.name, select);
    list.append(row);
    map.append(pin);
    return { place, pin, row };
  });
  function render() {
    const height = span;
    const ratio = Math.max(1, map.clientWidth / 290);
    const width = span * ratio;
    for (const {place, pin, row} of markers) {
      const point = chesterPoint(place.lat, place.lon);
      const x = 50 + (point.east - center.east) / width * 100;
      const y = 50 - (point.north - center.north) / height * 100;
      pin.hidden = x < 8 || x > 92 || y < 8 || y > 92;
      pin.style.display = pin.hidden ? 'none' : '';
      pin.style.left = x + '%';
      pin.style.top = y + '%';
      for (const control of [pin, row]) control.setAttribute('aria-pressed', String(place.id === selected.id));
      pin.style.outline = place.id === selected.id ? '2px solid #7cf3d2' : '';
    }
    detail.textContent = selected.name + ' · ' + selected.lat.toFixed(4) + ', ' + selected.lon.toFixed(4) + '. ' + selected.brief;
  }
  tools.append(button('Zoom in', () => { span = Math.max(110, span * .75); render(); }),
    button('Zoom out', () => { span = Math.min(900, span / .75); render(); }),
    button('Reset map', () => { center = {east: 0, north: 0}; span = 360; render(); }));
  host.append(title, hint, tools, map, list, detail, source);
  render();
}
