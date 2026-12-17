import './act3-crew-panel.css';

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function renderAct3CrewPanel({ data, act }) {
  const crew = data?.act3Crew;
  const panel = el('section', null, 'w-phone-section act3-crew-panel');
  panel.setAttribute('aria-label', 'Tour crew');
  panel.append(el('h3', 'TOUR CREW'), el('p', 'Offline crew · one teammate per role.'));
  if (!crew) return panel;
  const status = el('p', '', 'act3-crew-status');
  status.setAttribute('role', 'status');
  const send = async payload => {
    const result = await act('act3Crew', payload);
    if (status.isConnected) status.textContent = result?.message || result?.reason || '';
  };
  const button = (label, payload, disabled = false) => {
    const node = el('button', label, 'w-home-now-btn');
    node.type = 'button';
    node.disabled = disabled;
    node.addEventListener('click', () => { void send(payload); });
    return node;
  };
  const roster = el('ul', null, 'act3-crew-roster');
  for (const member of crew.members) {
    const card = el('li', null, 'act3-crew-card');
    card.append(el('strong', `${member.title} · ${member.name}`), el('small', member.skill),
      button(member.hired ? `Release ${member.title}` : `Recruit ${member.title}`,
        { kind: member.hired ? 'release' : 'hire', role: member.id }, !!crew.ride));
    roster.append(card);
  }
  panel.append(roster);

  const bus = el('section', null, 'act3-crew-cabin');
  bus.setAttribute('aria-label', 'Tour bus cabin');
  const seats = el('ol', null, 'act3-crew-seats');
  seats.setAttribute('aria-label', 'Coach seats');
  const riders = crew.members.filter(member => crew.ride?.riders.includes(member.id));
  const names = crew.ride ? ['Jordan', ...riders.map(member => member.name)] : [];
  for (let i = 0; i < 4; i += 1) {
    const seat = el('li', null, 'act3-crew-seat');
    seat.dataset.occupied = String(!!names[i]);
    seat.append(el('span', `Seat ${i + 1}`), el('strong', names[i] || 'Empty'));
    seats.append(seat);
  }
  bus.append(el('h4', 'TGG TOUR COACH'), seats);
  if (crew.ride) {
    bus.dataset.state = crew.arrived ? 'arrived' : 'boarding';
    bus.append(el('p', `Stop ${crew.ride.stop + 1} of 3 · ${crew.stopLabel}`));
    if (!crew.arrived) bus.append(button('Ride to next stop', { kind: 'advance', route: crew.ride.route, stop: crew.ride.stop }));
    bus.append(button(crew.arrived ? 'Leave coach at arrival' : 'End coach ride', { kind: 'leave' }));
  } else {
    bus.append(el('p', crew.canBoard
      ? 'Choose a ride, then follow the stops from the cabin.'
      : 'Board near the Studio 808 forecourt or CLT departures curb with no active flight itinerary.'));
    for (const route of crew.routes) {
      bus.append(button(`Board · ${route.label}`, { kind: 'board', route: route.id }, !route.canBoard || !crew.roster.length));
    }
  }
  panel.append(bus);
  const studio = el('section', null, 'act3-crew-studio');
  studio.append(el('h4', 'STUDIO 808 · CREW SESSION'),
    el('p', crew.studio.ready ? 'Producer ready. Save a recorded take at the real Studio 808 desk.' : 'Book your Producer at the desk for a crew quality review.'),
    button('Start crew studio mission', { kind: 'studio' }, !crew.atStudio || !crew.roster.includes('producer') || crew.studio.ready || !!crew.ride));
  if (crew.studio.lastQuality !== null) studio.append(el('p', `Last crew-reviewed session quality: ${crew.studio.lastQuality}/100.`));
  panel.append(studio, status);
  return panel;
}
