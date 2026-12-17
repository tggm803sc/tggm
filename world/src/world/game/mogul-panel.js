import { MOGUL_ARTISTS, MOGUL_FILM, MOGUL_MOTIFS, MOGUL_VENUES } from '../mogul-empire.js';

let playback = null;
export function stopMogulAudio() {
  if (!playback) return;
  clearTimeout(playback.timer);
  clearInterval(playback.pictureTimer);
  playback.onStop?.();
  void playback.audio.close().catch(() => {});
  playback = null;
}

/** The radio plays short original, synthesized station cues; no recording is fetched. */
function playOriginal(sequence, picture = null) {
  stopMogulAudio();
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) return false;
  let audio;
  try {
    audio = new Audio();
    void audio.resume().catch(stopMogulAudio);
    const out = audio.createGain();
    out.gain.value = 0.45;
    out.connect(audio.destination);
    const start = audio.currentTime + 0.025;
    sequence.forEach((key, index) => {
      const motif = Object.hasOwn(MOGUL_MOTIFS, key) && MOGUL_MOTIFS[key];
      if (!motif) return;
      for (let n = 0; n < 8; n += 1) {
        const osc = audio.createOscillator();
        const envelope = audio.createGain();
        const when = start + index * 4 + n * 0.47;
        osc.type = motif.wave;
        osc.frequency.value = 440 * 2 ** ((motif.notes[n % motif.notes.length] - 69) / 12);
        envelope.gain.setValueAtTime(0, when);
        envelope.gain.linearRampToValueAtTime(0.16, when + 0.035);
        envelope.gain.exponentialRampToValueAtTime(0.001, when + 0.42);
        osc.connect(envelope);
        envelope.connect(out);
        osc.start(when);
        osc.stop(when + 0.435);
      }
    });
    playback = { audio, timer: setTimeout(stopMogulAudio, 4_050 * sequence.length) };
    if (picture) {
      let frame = -1;
      const draw = () => {
        const current = Math.min(sequence.length - 1, Math.floor(Math.max(0, audio.currentTime - start) / 4));
        if (current !== frame) { picture(current); frame = current; }
      };
      draw();
      playback.pictureTimer = setInterval(draw, 80);
      playback.onStop = () => picture(null);
    }
    return true;
  } catch {
    if (audio) void audio.close().catch(() => {});
    return false;
  }
}

const labelTime = (hour) => `${String(hour).padStart(2, '0')}:00`;
const h = (tag, text, props = {}) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  for (const [name, value] of Object.entries(props)) node.setAttribute(name, value);
  return node;
};
function box(title, detail) {
  const el = h('section', null, { class: 'w-phone-card mogul-card' });
  el.append(h('h3', title), h('p', detail, { class: 'w-fineprint' }));
  return el;
}
function select(name, label, options) {
  const wrapped = h('label', label, { class: 'mogul-field' });
  const input = h('select', null, { name });
  for (const [value, text] of options) input.append(h('option', text, { value }));
  wrapped.append(input);
  return { wrapped, input };
}
function button(label, action, handler, disabled = false) {
  const el = h('button', label, { class: 'w-phone-action mogul-action', type: 'button', 'data-label-action': action });
  el.disabled = disabled;
  el.addEventListener('click', handler);
  return el;
}

// Original, vector-only locked-picture animatic. These are scene shapes, not imported media.
const PICTURE = [
  [['#262845','M0 17h45v80H0z M55 6h76v87H55z M145 28h52v80h-52z M226 0h94v99h-94z'],
   ['#e8ac5a','M76 33h22v26H76z M245 24h5v37h-5z M232 24h29v4h-29z'],
   ['#68526f','M0 111l320-20v55H0z M0 148l320-30v62H0z']],
  [['#2d2840','M0 0h205v137H0z M240 0h80v160h-80z'],
   ['#a27552','M96 108h161v12H96z M112 120h11v60h-11z M229 120h11v60h-11z'],
   ['#171723','M149 92h48v19h-48z'],['#9fe4d5','M154 95h38v12h-38z'],['#e8ac5a','M0 142l125-2 0 40H0z']],
  [['#363148','M0 0h154v135H0z M215 0h105v156H215z'],['#e8ac5a','M145 19h69v129h-69z'],
   ['#191a29','M166 146l9-60-2-12 15-9 11 9-2 15 18 57h-21l-9-33-7 33z'],
   ['#a37364','M0 158l320-18v40H0z']],
];

function showPicture(svg, index) {
  const frame = Math.max(0, Math.min(2, index));
  svg.replaceChildren(...PICTURE[frame].map(([fill, d]) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', fill);
    return path;
  }));
  svg.dataset.frame = String(frame);
}

export function renderMogulPanel({ data, act, nav }) {
  const root = h('div', null, { class: 'mogul-panel', 'data-label-desk': '' });
  const view = data.mogul;
  if (!view) return root;
  const fire = (kind, payload) => act('mogul', { kind, ...payload });
  const say = h('p', '', { role: 'status', class: 'w-fineprint' });
  root.append(say);
  const roster = box('Tru Go Getta Label', 'A&R · listen to the local roster, scout, then offer a fictional label deal.');
  for (const artist of MOGUL_ARTISTS) {
    const row = h('div', null, { class: 'mogul-row', 'data-label-artist': artist.id });
    const status = view.roster.find((entry) => entry.id === artist.id)?.status || 'new';
    row.append(h('strong', artist.name), h('span', `${artist.genre} · ${status === 'new' ? 'New lead' : status}`, { class: 'w-fineprint' }));
    row.append(button('Listen to demo', 'demo', () => {
      say.textContent = playOriginal([artist.motif]) ? `Playing ${artist.name}’s original demo cue.` : 'Audio unavailable.';
    }));
    if (status === 'new') row.append(button('Scout', 'scout', () => fire('scout', { artistId: artist.id })));
    if (status === 'scouted') row.append(h('p', artist.note), button('Sign to TGG', 'sign', () => fire('sign', { artistId: artist.id })));
    roster.append(row);
  }
  root.append(roster);

  const signed = view.roster.filter((entry) => entry.status === 'signed').map((entry) =>
    MOGUL_ARTISTS.find((artist) => artist.id === entry.id)).filter(Boolean);
  const studio = box('Studio 808 room sheet', 'Each label booking holds one hour. Record or finish the score at the console during that slot.');
  const performers = signed.filter((artist) => !view.releases.some((release) => release.id === artist.id));
  const studioArtist = select('studioArtist', 'Session', [
    ...performers.map((artist) => [artist.id, artist.name]),
    ...(!view.film ? [['score', MOGUL_FILM.title + ' · film score']] : []),
  ]);
  const slot = select('studioDay', 'Studio slot', view.upcoming.map(({ day, hour }) => [`${day}:${hour}`, `Day ${day} · ${labelTime(hour)}`]));
  studio.append(studioArtist.wrapped, slot.wrapped, button('Reserve Studio 808', 'reserve-studio', () => {
    const [day, hour] = slot.input.value.split(':').map(Number);
    fire('reserve-studio', { artistId: studioArtist.input.value, purpose: studioArtist.input.value === 'score' ? 'score' : 'artist', day, hour });
  }, !studioArtist.input.options.length || !slot.input.options.length));
  if (!view.studioDesk) studio.append(button('Route to Studio 808', 'route', () => nav('venue:studio-808')));
  root.append(studio);

  const film = box(MOGUL_FILM.title, MOGUL_FILM.pictureVersion + ' · new score, no licensed tracks');
  const picture = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  picture.setAttribute('viewBox', '0 0 320 180');
  picture.setAttribute('role', 'img');
  picture.setAttribute('aria-label', 'Last Light on Trade Street original three-shot animatic');
  picture.classList.add('mogul-picture');
  const frameLabel = h('p', '', { class: 'w-fineprint' });
  const drawPicture = (frame) => {
    showPicture(picture, frame ?? 0);
    frameLabel.textContent = frame == null ? 'Original 12-second animatic' : MOGUL_FILM.cues[frame].label;
  };
  drawPicture(null);
  film.append(picture, frameLabel);
  const scoreFields = MOGUL_FILM.cues.map((cue, index) => {
    const field = select(`cue${index}`, `0:${String(cue.at).padStart(2, '0')} · ${cue.label}`, Object.entries(MOGUL_MOTIFS).map(([key, motif]) => [key, motif.label]));
    field.input.value = view.film?.cues?.[index] || ['glass', 'rail', 'soft'][index];
    field.input.disabled = Boolean(view.film);
    film.append(field.wrapped);
    return field.input;
  });
  film.append(button(view.film ? 'Play mastered score' : 'Audition cue sheet', 'audition', () => {
    say.textContent = playOriginal(scoreFields.map((input) => input.value), drawPicture) ? 'Playing the three original cues in picture order.' : 'Audio unavailable.';
  }));
  root.append(film);

  const tour = box('Tour desk', 'Pay one deposit, then collect one settlement after the booked show ends.');
  const artistField = select('tourArtist', 'Artist', signed.map((artist) => [artist.id, artist.name]));
  const venueField = select('tourVenue', 'Venue', MOGUL_VENUES.map((venue) => [venue.id, `${venue.name} · $${venue.fee}${venue.repGate ? ` · ${venue.repGate} rep` : ''}`]));
  const dayField = select('tourDay', 'Show day', Array.from({ length: 7 }, (_, n) => [String(view.day + n), `Day ${view.day + n}`]));
  dayField.input.value = String(view.day + 1);
  tour.append(artistField.wrapped, venueField.wrapped, dayField.wrapped, button('Book show', 'book-tour', () => fire('book-tour', {
    artistId: artistField.input.value, venueId: venueField.input.value, day: Number(dayField.input.value),
  }), !signed.length));
  root.append(tour);

  const agenda = box('Label calendar', 'Reservations and receipts in this career.');
  for (const entry of [...view.agenda].sort((a, b) => b.start - a.start)) {
    const item = h('div', null, { class: 'mogul-row', 'data-label-booking': entry.id });
    const artist = MOGUL_ARTISTS.find((row) => row.id === entry.artistId);
    const label = entry.kind === 'score' ? 'Film score' : entry.kind === 'session' ? artist?.name : MOGUL_VENUES.find((row) => row.id === entry.space)?.name;
    item.append(h('strong', label), h('span', `Day ${entry.day} · ${labelTime(entry.hour)} · ${entry.status}`, { class: 'w-fineprint' }));
    if (entry.status === 'booked') {
      if (entry.kind === 'tour') {
        item.append(button('Collect show payout', 'settle-tour', () => fire('settle-tour', { id: entry.id }), view.now < entry.end));
      } else {
        const eligible = view.studioDesk && view.now >= entry.start && view.now < entry.end;
        const scoring = entry.kind === 'score';
        item.append(button(scoring ? 'Master score' : 'Cut and release debut', scoring ? 'master-score' : 'master-session',
          () => fire(scoring ? 'master-score' : 'master-session', { id: entry.id, cues: scoreFields.map((input) => input.value) }), !eligible));
        item.append(button('Cancel reservation', 'cancel-booking', () => fire('cancel-booking', { id: entry.id })));
      }
    } else if (entry.paid) {
      item.append(h('span', `Settled once · $${entry.paid.cash}`, { class: 'w-fineprint' }));
    }
    agenda.append(item);
  }
  root.append(agenda);

  const press = box('Meridian chart & 91.7 FM', `Reputation: ${view.reputation} · offline station rotation follows chart rank and reputation.`);
  for (const row of view.chart) {
    press.append(h('p', `#${row.rank} · ${row.title} · ${row.artist}`, { 'data-label-chart-rank': row.rank }));
  }
  if (view.rotation.length) {
    press.append(h('p', '91.7 cue rotation: ' + view.rotation.map((row) => row.title).join(' → '), { 'data-label-rotation': '' }));
    press.append(button('Play offline radio', 'radio-play', () => {
      say.textContent = playOriginal(view.rotation.map((row) => row.motif)) ? 'Playing original station cues, not imported masters.' : 'Audio unavailable.';
    }), button('Stop radio', 'radio-stop', () => { stopMogulAudio(); say.textContent = 'Radio stopped.'; }));
  } else press.append(h('p', 'Release a record or score to start radio rotation.'));
  root.append(press);
  return root;
}
