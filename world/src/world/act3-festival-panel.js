import {
  FESTIVAL_CITIES, FESTIVAL_STAGES, FESTIVAL_LIGHTS, FESTIVAL_PYRO, FESTIVAL_INPUTS,
  FESTIVAL_SONGS, FESTIVAL_CUE_WINDOW_MS, festivalView,
} from './act3-festival.js';

const byId = (rows, id) => rows.find(row => row.id === id);
const defaultPlan = city => ({ city, config: { light: 'blue-hour', pyro: 'off' }, lineup: [] });
const READY_MS = 350;
const FEEDBACK_MS = 425;

const STYLES = `
.tgg-fest,.tgg-fest-dialog{--fest-line:#434268;--fest-muted:#c3bedb;--fest-bg:#18172c;--fest-accent:#ffe2a1}
.tgg-fest{display:grid;gap:12px;padding:14px;overflow-wrap:anywhere;color:#f6f2ff}
.tgg-fest header,.tgg-fest-dialog header{display:grid;gap:3px}
.tgg-fest h3,.tgg-fest h4,.tgg-fest p,.tgg-fest-dialog h2,.tgg-fest-dialog p,.tgg-fest-dialog ol{margin:0}
.tgg-fest .fest-kicker,.tgg-fest-dialog .fest-kicker{letter-spacing:.15em;font-weight:700;color:var(--fest-accent);font-size:.72rem}
.tgg-fest .fest-muted,.tgg-fest-dialog .fest-muted{color:var(--fest-muted);font-size:.83rem;line-height:1.38}
.tgg-fest .fest-design,.tgg-fest .fest-card,.tgg-fest-dialog .fest-card{display:grid;gap:8px;border:1px solid var(--fest-line);border-radius:14px;background:var(--fest-bg);padding:12px;min-width:0}
.tgg-fest .fest-rig{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
.tgg-fest label{display:grid;gap:4px;font-size:.84rem}
.tgg-fest select{min-width:0;width:100%;background:#252442;color:#fff;border:1px solid #656083;border-radius:8px;padding:8px;min-height:39px}
.tgg-fest button,.tgg-fest-dialog button{font:inherit;color:#fff;background:#302d50;padding:8px 12px;min-height:42px;border:1px solid #6c6390;border-radius:9px;cursor:pointer}
.tgg-fest button.fest-primary,.tgg-fest-dialog button.fest-primary{background:var(--fest-accent);color:#1b1528;font-weight:750;border-color:var(--fest-accent)}
.tgg-fest button:disabled,.tgg-fest-dialog button:disabled{opacity:.54;cursor:default}
.tgg-fest :focus-visible,.tgg-fest-dialog :focus-visible{outline:2px solid #a1eeff;outline-offset:2px}
.tgg-fest .fest-preview,.tgg-fest-dialog .fest-preview{width:100%;max-height:34vh;display:block;border-radius:12px;background:#101224;overflow:hidden}
.tgg-fest .fest-bill{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
.tgg-fest .fest-button-row,.tgg-fest-dialog .fest-button-row{display:flex;gap:8px;flex-wrap:wrap}
.tgg-fest-dialog{box-sizing:border-box;width:min(94vw,640px);max-height:94dvh;overflow:auto;border:1px solid var(--fest-line);border-radius:16px;padding:16px;background:#101021;color:#f6f2ff;box-shadow:0 16px 66px #070611cc}
.tgg-fest-dialog[open]{display:grid;gap:12px}
.tgg-fest-dialog::backdrop{background:#070612d9}
.tgg-fest-dialog .fest-headline{display:flex;align-items:start;justify-content:space-between;gap:8px}
.tgg-fest-dialog .fest-cues{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.tgg-fest-dialog .fest-cues button{font-size:.86rem;padding:6px;min-height:48px}
.tgg-fest-dialog .fest-cues kbd{display:block;color:inherit;font-weight:800}
.tgg-fest-dialog [data-phase="live"]{color:#ffe2a1;font-weight:800}
.tgg-fest-dialog label{display:inline-flex;align-items:center;gap:4px;font-size:.85rem}
.tgg-fest-dialog progress{width:100%;accent-color:var(--fest-accent)}
.tgg-fest-dialog ol{display:grid;gap:3px;padding-inline-start:1.35rem}
.tgg-fest-dialog [hidden]{display:none}
`;
function styles() {
  if (document.getElementById('tgg-fest-style')) return;
  const tag = document.createElement('style');
  tag.id = 'tgg-fest-style';
  tag.textContent = STYLES;
  document.head.append(tag);
}
function el(tag, value, attrs = {}) {
  const n = document.createElement(tag);
  if (value != null) n.textContent = value;
  for (const [key, val] of Object.entries(attrs)) n.setAttribute(key, val);
  return n;
}
function button(label, key, callback, { disabled = false, primary = false } = {}) {
  const node = el('button', label, { type: 'button', [key]: '' });
  if (primary) node.className = 'fest-primary';
  node.disabled = disabled;
  node.onclick = callback;
  return node;
}
function field(label, key, rows, value) {
  const wrapper = el('label', label);
  const select = el('select', null, { [key]: '' });
  for (const { id, label: text, disabled } of rows) {
    const opt = el('option', text, { value: id });
    opt.disabled = Boolean(disabled);
    select.append(opt);
  }
  select.value = value || '';
  wrapper.append(select);
  return { wrapper, select };
}

function stagePicture(node, plan, { live = false, cue = null, finale = false } = {}) {
  const tone = byId(FESTIVAL_LIGHTS, plan.config.light)?.color || '#70ccff';
  const hollywood = plan.city === 'hollywood';
  const sky = hollywood
    ? '<path d="M0 92 68 50l49 23 60-39 73 43 64-30 86 39v22H0z" fill="#2c2549"/><path d="M0 99 62 70l67 27 68-42 65 43 69-35 69 31v29H0z" fill="#191a32"/>'
    : '<path d="M0 95V57h18v14h16V45h27v44h16V41h18v53h20V78h20v19h92V76h26v20h22V38h21V24h13v11h12v62h18V46h23v45h17V66h21v46H0z" fill="#23243b"/><path d="M44 54h10m30-4h7m0 11h-7m192-15h15m-13 11h13m52-9h13m-3 12h-9" stroke="#b8a473" stroke-width="2" opacity=".6"/>';
  const crowd = Array.from({length:22}, (_, i) => {
    const x = 9 + i * 18.3;
    const y = 142 + (i % 3) * 9;
    return `<circle cx="${x}" cy="${y}" r="3.9"/><path d="M${x-4} ${y+8}h8l2 12h-12z"/>`;
  }).join('');
  const effects = plan.config.pyro === 'off' ? '' : plan.config.pyro === 'fountain'
    ? '<path d="M108 132q-19-32-38-31m37 31q-7-37-25-50m206 50q19-32 38-31m-37 31q7-37 25-50" stroke="#ffd287" stroke-width="2.5" opacity=".88" fill="none" stroke-dasharray="4 4"/>'
    : '<path d="m103 129-34-40m29 31L76 89m224 40 34-40m-29 31 22-31" stroke="#d6a0ff" stroke-width="3" opacity=".78" fill="none"/>';
  const bright = live && (cue === 'wash' || finale);
  node.dataset.festCity = hollywood ? 'hollywood' : 'charlotte';
  node.dataset.festLight = plan.config.light;
  node.dataset.festEffect = plan.config.pyro;
  node.innerHTML = `<svg width="100%" height="100%" viewBox="0 0 400 180" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
    <rect width="400" height="180" fill="${hollywood ? '#1e1a38' : '#161c34'}"/><circle cx="327" cy="33" r="14" fill="#e8d6a8" opacity=".68"/>
    ${sky}
    <path d="M5 125h93l20 14H0zm292 14 20-14h78l5 14z" fill="#393957"/>
    <path d="M16 124v-33h72v33m234 0v-33h59v33" fill="#1c253d" stroke="#6d668b" stroke-width="2"/>
    <path d="M124 124V63h152v61m-152-60 12-15h128l12 15" stroke="#a5a1b6" fill="#252640" stroke-width="3"/>
    <path d="M125 64l42 64h-58zm151 0-42 64h58zm-91 2-21 64h67l-18-64z" fill="${tone}" opacity="${bright ? '.47' : '.23'}"/>
    <path d="M134 83h132v40H134z" fill="#181734"/><path d="M137 88h126m-126 6h126m-126 6h126m-126 6h126m-126 6h126m-126 6h126" stroke="${tone}" opacity="${bright ? '.78' : '.42'}" stroke-width="2"/>
    <path d="M137 120h126l24 23H113z" fill="#4e496b"/><path d="M115 142h170" stroke="${tone}" stroke-width="4"/>
    <circle cx="198" cy="102" r="6" fill="#dca977"/><path d="M194 108q4-4 8 0l6 15h-19z" fill="#f5cd99"/><path d="M199 111l12-8m-16 19-3 12m9-12 3 12" fill="none" stroke="#cba285" stroke-width="3"/><path d="M212 101l3-3" stroke="#ece0b8" stroke-width="4" stroke-linecap="round"/>
    ${(!live || finale) && effects ? effects : ''}
    <path d="M0 153h400v27H0z" fill="#141423"/>
    <g fill="${cue === 'crowd' ? '#eab0ad' : '#6a6383'}">${crowd}</g>
    </svg>`;
}

export function renderFestivalPanel({ view, onAction, onOpen } = {}) {
  styles();
  const root = el('section', null, { class: 'w-phone-section tgg-fest', 'aria-label': 'Tru Go Getta Fest' });
  const header = el('header');
  header.append(el('small', 'ACT III / LIVE EVENTS', { class: 'fest-kicker' }), el('h3', 'Tru Go Getta Fest'),
    el('p', 'Book the label’s opening acts, choose the stage look, then headline three original songs.', { class: 'fest-muted' }));
  root.append(header);
  if (!view?.available) {
    root.append(el('p', 'Start a career to open the festival desk.'));
    return root;
  }
  const remaining = FESTIVAL_CITIES.filter(row => !view.receipts[row.id]);
  if (view.active) {
    const city = byId(FESTIVAL_CITIES, view.active.plan.city);
    const card = el('section', null, { class: 'fest-card' });
    card.append(el('h4', `${city.label} · Finale in progress`),
      el('p', `${view.active.songs.length} of 3 songs filed. Your next song is ${FESTIVAL_SONGS[view.active.songs.length].title}.`, { class: 'fest-muted' }),
      button('Resume the finale', 'data-fest-open', onOpen, { primary: true }));
    root.append(card);
  } else if (remaining.length) {
    const previous = view.plan && !view.receipts[view.plan.city] ? view.plan : null;
    const seed = previous || defaultPlan(remaining[0].id);
    const design = el('section', null, { class: 'fest-design', 'aria-label': 'Festival plan' });
    const preview = el('div', null, { class: 'fest-preview', role: 'img', 'aria-label': 'Festival stage preview' });
    const city = field('Festival city', 'data-fest-city', FESTIVAL_CITIES.map(row =>
      ({ id: row.id, label: row.label, disabled: Boolean(view.receipts[row.id]) })), seed.city);
    const light = field('Lighting wash', 'data-fest-light', FESTIVAL_LIGHTS, seed.config.light);
    const pyro = field('Simulated pyro', 'data-fest-pyro', FESTIVAL_PYRO, seed.config.pyro);
    const rig = el('div', null, { class: 'fest-rig' });
    rig.append(light.wrapper, pyro.wrapper);
    const pickers = view.artists.map(artist => {
      const { wrapper, select } = field(artist.name, 'data-fest-artist', [
        { id: '', label: 'Not booked' }, ...FESTIVAL_STAGES,
      ], seed.lineup.find(row => row.artistId === artist.id)?.stageId || '');
      select.dataset.festArtist = artist.id;
      return { artist, wrapper, select };
    });
    const bill = el('div', null, { class: 'fest-bill', 'aria-label': 'Festival bill' });
    const status = el('p', null, { role: 'status', class: 'fest-muted' });
    const formPlan = () => ({
      city: city.select.value, config: { light: light.select.value, pyro: pyro.select.value },
      lineup: pickers.filter(row => row.select.value).map(({ artist, select }) => ({ artistId: artist.id, stageId: select.value })),
    });
    const signature = plan => JSON.stringify(plan || null);
    const ordered = plan => plan && { ...plan, lineup: [...plan.lineup].sort((a, b) => a.artistId.localeCompare(b.artistId)) };
    const persisted = () => signature(ordered(formPlan())) === signature(ordered(previous));
    const open = button('Open the headline stage', 'data-fest-open', () => onOpen?.(), { primary: true });
    const save = button('Save festival plan', 'data-fest-save', () => {
      const result = onAction?.('configure', formPlan());
      if (!result?.ok) status.textContent = result?.reason || 'The plan could not be saved.';
    });
    const draw = () => {
      const current = formPlan();
      const cityInfo = byId(FESTIVAL_CITIES, current.city);
      stagePicture(preview, current);
      preview.setAttribute('aria-label', `${cityInfo?.venue || 'Festival'} · ${byId(FESTIVAL_LIGHTS, current.config.light)?.label} · ${byId(FESTIVAL_PYRO, current.config.pyro)?.label} simulated effects`);
      bill.replaceChildren(...FESTIVAL_STAGES.map(stage => {
        const row = el('article', null, { class: 'fest-card' });
        const names = current.lineup.filter(member => member.stageId === stage.id)
          .map(member => byId(view.artists, member.artistId)?.name).filter(Boolean);
        row.append(el('h4', stage.label), el('small', stage.slot, { class: 'fest-kicker' }),
          el('p', names.join(' · ') || 'No acts yet', { class: 'fest-muted' }));
        return row;
      }));
      const isSaved = persisted();
      open.disabled = !view.ready || !isSaved;
      save.disabled = isSaved;
      status.textContent = !view.eligible ? 'Scout and sign at least two artists in the Mogul label desk, then book a signed act on each stage.'
        : !isSaved ? 'Save to lock in this stage design and lineup.' : view.ready ? `9:30 PM · ${view.performer || 'Jordan'} headlines the main stage.` : 'Book a signed act on each stage to unlock the finale.';
    };
    for (const field of [city, light, pyro, ...pickers]) field.select.onchange = draw;
    design.append(city.wrapper, preview, rig, el('h4', 'Signed lineup'), ...pickers.map(row => row.wrapper),
      bill, status, save, open);
    root.append(design);
    draw();
  }
  for (const [id, receipt] of Object.entries(view.receipts)) {
    const card = el('article', null, { class: 'fest-card', 'data-fest-city-receipt': id });
    card.append(el('h4', `${byId(FESTIVAL_CITIES, id).label} · Headliner receipt`),
      el('p', `3 songs · ${receipt.hits}/${receipt.cues} cues · ${receipt.hype}% crowd hype`, { class: 'fest-muted' }));
    root.append(card);
  }
  return root;
}

/** Audible, original procedural previews, activated only by the player. */
function festivalAudio() {
  let context;
  let active = null;
  const stopPhrase = () => {
    if (!active) return;
    active.disconnect();
    active = null;
  };
  return {
    enable() {
      try {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (Audio) context ||= new Audio();
        if (context?.state !== 'running') void context?.resume().catch(() => {});
      } catch { /* The visual cues work with audio unavailable. */ }
    },
    play(song, index) {
      stopPhrase();
      if (context?.state !== 'running') return;
      try {
        const output = context.createGain();
        output.gain.value = 0.16;
        output.connect(context.destination);
        active = output;
        const beat = 60 / song.tempo;
        const at = context.currentTime + 0.02;
        const note = (pitch, when, duration, waveform, volume) => {
          const voice = context.createOscillator();
          const gain = context.createGain();
          voice.type = waveform;
          voice.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
          gain.gain.setValueAtTime(0.001, when);
          gain.gain.linearRampToValueAtTime(volume, when + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
          voice.connect(gain);
          gain.connect(output);
          voice.onended = () => { voice.disconnect(); gain.disconnect(); };
          voice.start(when);
          voice.stop(when + duration + 0.01);
        };
        for (let n = 0; n < 6; n++) {
          const pitch = song.notes[(index * 2 + n) % song.notes.length];
          note(pitch + 12, at + n * beat / 2, beat / 2, song.id === 'open-way' ? 'triangle' : 'sine', 0.19);
          if (n % 2 === 0) note(pitch - 12, at + n * beat / 2, beat * 0.65, 'sine', 0.32);
        }
      } catch { stopPhrase(); }
    },
    stop() { stopPhrase(); },
    close() {
      stopPhrase();
      if (context && context.state !== 'closed') void context.close().catch(() => {});
    },
  };
}

export function openFestivalFinale({ view, onAction, onClose } = {}) {
  if ((!view?.active && !view?.ready) || document.querySelector('dialog[data-fest-finale]')) return null;
  styles();
  const previousFocus = document.activeElement;
  const dialog = el('dialog', null, { class: 'tgg-fest-dialog', 'data-fest-finale': '', 'aria-labelledby': 'tgg-fest-dialog-title' });
  const header = el('div', null, { class: 'fest-headline' });
  const headings = el('header');
  const subtitle = el('p', null, { class: 'fest-muted' });
  const close = button('Close finale', 'data-fest-close', () => dialog.close());
  headings.append(el('small', '9:30 PM / MAIN STAGE', { class: 'fest-kicker' }), el('h2', `${view.performer || 'Jordan'} · Headline Set`, { id: 'tgg-fest-dialog-title' }), subtitle);
  header.append(headings, close);
  const preview = el('div', null, { class: 'fest-preview', 'aria-hidden': 'true' });
  const setBox = el('section', null, { class: 'fest-card', 'aria-label': 'Three-song set' });
  const setList = el('ol', null, { 'data-fest-set-list': '' });
  const progress = el('progress', null, { max: '3', value: '0', 'aria-label': 'Songs filed' });
  setBox.append(setList, progress);
  const controls = el('section', null, { class: 'fest-card', 'aria-label': 'Headliner controls' });
  const options = el('div', null, { class: 'fest-button-row' });
  const assist = el('input', null, { type: 'checkbox', 'data-fest-assist': '' });
  assist.checked = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const audioOption = el('input', null, { type: 'checkbox', 'data-fest-audio': '' });
  const easeLabel = el('label', 'Untimed cues ');
  const audioLabel = el('label', 'Play original synth ');
  easeLabel.prepend(assist);
  audioLabel.prepend(audioOption);
  options.append(easeLabel, audioLabel);
  const prompt = el('p', '', { 'data-fest-prompt': '', role: 'status', 'aria-live': 'polite', tabindex: '-1' });
  const actions = el('div', null, { class: 'fest-button-row' });
  const start = button('Start song 1', 'data-fest-start', () => startSong(), { primary: true });
  const abandon = button('Discard unfinished show', 'data-fest-abandon', () => discard());
  const keep = button('Keep this show', 'data-fest-keep', () => {
    discardArmed = false;
    paintIdle('Show kept. Close anytime to keep your completed songs.');
  });
  actions.append(start, abandon, keep);
  const cueRow = el('div', null, { class: 'fest-cues' });
  const cueButtons = FESTIVAL_INPUTS.map(input => {
    const cue = button(input.label, 'data-fest-response', () => answer(input.id));
    cue.dataset.festResponse = input.id;
    cue.setAttribute('aria-keyshortcuts', input.key);
    cue.prepend(el('kbd', input.key, { 'aria-hidden': 'true' }));
    cueRow.append(cue);
    return cue;
  });
  const output = el('output', null, { 'data-fest-final-receipt': '' });
  output.hidden = true;
  controls.append(options, actions, prompt, cueRow, output,
    el('p', 'Use keys 1–3 or tap the matching cue. Only completed songs are saved. Effects are drawn in the game and never flash.', { class: 'fest-muted' }));
  dialog.append(header, preview, setBox, controls);
  const listeners = new AbortController();
  const audio = festivalAudio();
  let active = view.active;
  const plan = active?.plan || view.plan;
  let receipt = null, timer = 0, onset = 0, phase = 'idle', closed = false;
  let responses = [], assisted = false, discardArmed = false;
  let pending = null;

  const city = byId(FESTIVAL_CITIES, plan.city);
  subtitle.textContent = `${city.label} · ${city.venue}`;
  function phaseMessage(text, next, input) {
    phase = next;
    prompt.textContent = text;
    prompt.dataset.phase = phase;
    prompt.dataset.input = input || '';
    cueButtons.forEach(cue => { cue.disabled = phase !== 'live'; });
    // A just-disabled Start/Cue button may drop focus to the document body.
    // Keep keyboard input in the modal while a song is playing.
    if (phase === 'ready' || phase === 'live') prompt.focus({ preventScroll: true });
  }
  function paintSet() {
    const songs = receipt?.songs || active?.songs || [];
    progress.value = songs.length;
    setList.replaceChildren(...FESTIVAL_SONGS.map((song, index) => {
      const stats = songs[index];
      return el('li', `${song.title} · ${stats ? `${stats.hits}/${stats.cues} cues filed` : song.texture}`);
    }));
  }
  function paintIdle(message) {
    const index = active?.songs.length || 0;
    paintSet();
    start.hidden = keep.hidden = abandon.hidden = false;
    keep.hidden = !discardArmed;
    abandon.hidden = !active;
    abandon.textContent = discardArmed ? 'Confirm discard' : 'Discard unfinished show';
    start.hidden = discardArmed;
    start.textContent = pending ? 'Retry saving song' : `Start song ${index + 1} · ${FESTIVAL_SONGS[index].title}`;
    start.disabled = false;
    assist.disabled = audioOption.disabled = false;
    stagePicture(preview, plan);
    phaseMessage(message || 'Soundcheck complete. Start when the band is ready.', 'idle');
  }
  function endSong() {
    audio.stop();
    const song = FESTIVAL_SONGS[active.songs.length];
    pending ||= { showId: active.id, songId: song.id, responses: [...responses], assisted };
    const result = onAction?.('song', pending);
    if (!result?.ok) {
      paintIdle(result?.reason || 'Could not file this song. Retry to keep your performance.');
      return;
    }
    pending = null;
    const updated = festivalView(result.save);
    active = updated.active;
    receipt = updated.receipts[plan.city] || null;
    if (!receipt) {
      paintIdle('Song saved. Take a breath, then start the next song.');
      start.focus();
      return;
    }
    paintSet();
    start.hidden = abandon.hidden = keep.hidden = true;
    assist.disabled = audioOption.disabled = true;
    output.hidden = false;
    output.textContent = `Finale filed · 3 songs · ${receipt.hits}/${receipt.cues} cues · ${receipt.hype}% crowd hype.`;
    stagePicture(preview, plan, { live: true, finale: true });
    phaseMessage('That’s the last song. The festival is in your career record.', 'complete');
    close.focus();
  }
  function nextCue() {
    if (closed) return;
    const song = FESTIVAL_SONGS[active.songs.length];
    const index = responses.length;
    if (index === song.cues.length) { endSong(); return; }
    const input = byId(FESTIVAL_INPUTS, song.cues[index]);
    phaseMessage(`${song.title} · Cue ${index + 1} of ${song.cues.length} · Get ready`, 'ready');
    timer = setTimeout(() => {
      if (closed) return;
      onset = performance.now();
      phaseMessage(`GO · ${input.label} [${input.key}]`, 'live', input.id);
      if (audioOption.checked) audio.play(song, index);
      if (!assisted) timer = setTimeout(() => answer(null), FESTIVAL_CUE_WINDOW_MS + 15);
    }, READY_MS);
  }
  function answer(input) {
    if (closed || phase !== 'live') return;
    clearTimeout(timer);
    const song = FESTIVAL_SONGS[active.songs.length];
    const elapsedMs = performance.now() - onset;
    const expected = song.cues[responses.length];
    const timely = elapsedMs <= FESTIVAL_CUE_WINDOW_MS || assisted;
    const hit = input === expected && timely;
    responses.push(input != null && timely ? { input, elapsedMs } : null);
    stagePicture(preview, plan, {
      live: true, cue: hit ? input : null,
      finale: hit && song.id === FESTIVAL_SONGS.at(-1).id && responses.length === song.cues.length,
    });
    phaseMessage(hit ? 'On cue. The crowd is with you.' : 'Missed cue. Stay with the band.', 'feedback');
    timer = setTimeout(nextCue, FEEDBACK_MS);
  }
  function startSong() {
    if (closed || phase !== 'idle' || discardArmed) return;
    if (pending) { endSong(); return; }
    if (!active) {
      const result = onAction?.('begin', { city: plan.city });
      if (!result?.ok) {
        paintIdle(result?.reason || 'The saved plan could not be started.');
        return;
      }
      active = festivalView(result.save).active;
    }
    if (!active) { paintIdle('There is no saved active show.'); return; }
    assisted = assist.checked;
    if (audioOption.checked) audio.enable();
    assist.disabled = audioOption.disabled = start.disabled = true;
    abandon.hidden = keep.hidden = true;
    responses = [];
    nextCue();
  }
  function discard() {
    if (!active || phase !== 'idle') return;
    if (!discardArmed) { discardArmed = true; paintIdle('Discard all contributions from this unfinished show? Your plan stays.'); return; }
    const result = onAction?.('abandon', { showId: active.id });
    if (result?.ok) dialog.close();
    else paintIdle(result?.reason || 'Could not discard this show.');
  }
  dialog.addEventListener('keydown', event => {
    const input = FESTIVAL_INPUTS.find(candidate => candidate.key === event.key);
    if (!input || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    event.preventDefault();
    event.stopPropagation();
    answer(input.id);
  }, { signal: listeners.signal });
  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    listeners.abort();
    audio.close();
    dialog.remove();
    if (previousFocus?.isConnected) previousFocus.focus();
    onClose?.();
  };
  dialog.addEventListener('close', cleanup, { signal: listeners.signal });
  document.body.append(dialog);
  dialog.showModal();
  paintIdle();
  start.focus();
  return { close: () => { if (dialog.open) dialog.close(); cleanup(); } };
}
