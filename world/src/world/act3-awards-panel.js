import { AWARDS_CUES, AWARDS_SPEECHES } from './act3-awards.js';

const CARPET = ['Arrivals', 'Photo line', 'Auditorium doors'];
const CUE_WINDOW = 2100;
const CUE_GAP = 520;
const el = (document, tag, text = '', className = '') => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};

/** One lightweight playable scene. Closing early discards only this run.
 * The caller owns the live career and checks/writes the final receipt. */
export function openAct3Awards({ root = document.body, getView, onSettle, onClose } = {}) {
  const doc = root.ownerDocument;
  const dialog = el(doc, 'dialog', '', 'w-act3-gala');
  dialog.setAttribute('aria-label', 'Crownlight Music Awards');
  const frame = el(doc, 'section', '', 'w-act3-gala-frame');
  const head = el(doc, 'header', '', 'w-act3-gala-head');
  const body = el(doc, 'div', '', 'w-act3-gala-body');
  const info = el(doc, 'p', '', 'w-act3-gala-kicker');
  const welcome = el(doc, 'h2', 'Crownlight Music Awards');
  const headerText = el(doc, 'div');
  headerText.append(info, welcome);
  const exit = button('Leave gala', close);
  exit.classList.add('w-act3-gala-quiet');
  head.append(headerText, exit);
  frame.append(head, body);
  dialog.append(frame);

  const view = getView();
  const track = view.nominee?.id || null;
  let selected = track;
  let closed = false;
  let active = false;
  let timer = null;
  let finished = false;
  let step = -1;
  const hits = [];
  let speech = '';
  let busy = false;
  const awardNames = ids => ids.map(id => view.awardLabels[id]).filter(Boolean);
  const detail = text => el(doc, 'p', text, 'w-act3-gala-detail');
  const heading = text => el(doc, 'h3', text);

  function button(label, action) {
    const btn = el(doc, 'button', label, 'w-act3-gala-button');
    btn.type = 'button';
    btn.addEventListener('click', action);
    return btn;
  }
  function close() {
    if (closed || busy) return;
    closed = true;
    clearTimeout(timer);
    active = false;
    if (dialog.open) dialog.close();
    dialog.remove();
    onClose?.();
  }
  function paint(stage, ...nodes) {
    dialog.dataset.stage = stage;
    body.replaceChildren(...nodes);
    body.scrollTop = 0;
    queueMicrotask(() => {
      if (!closed && dialog.open) body.querySelector('button:not([disabled]), select')?.focus({ preventScroll: true });
    });
  }

  function invitation() {
    info.textContent = view.year ? `Hollywood · Year ${view.year}` : 'Hollywood · Annual gala';
    if (!view.canEnter) {
      const latest = view.latest;
      const copy = latest ? detail(`Last receipt · Year ${latest.year} · ${awardNames(latest.awards).join(' + ') || 'Headliner'}`) : null;
      paint('invitation', heading('Gala invitation'), detail(view.reason || 'Start a career to attend.'),
        ...(copy ? [copy] : []), button('Return to World', close));
      return;
    }
    const scores = el(doc, 'ul', '', 'w-act3-gala-scores');
    for (const row of view.chart.slice(0, 6)) scores.append(el(doc, 'li', `#${row.rank} · ${row.title} · ${row.score} chart points`));
    const categories = awardNames(view.eligible);
    const briefing = categories.length ? 'Shortlist · ' + categories.join(' / ') : 'Headline invitation · no award shortlist yet';
    const album = view.album
      ? `Album entry: ${view.album.title}, ${view.album.score} average chart points across three released masters.`
      : 'Album of the Year considers your three strongest charting releases from this year.';
    paint('invitation', heading(briefing), detail('Tonight’s chart · your current-year releases'), scores,
      detail(album), detail('Best New Artist: top 5 with 85 points. Album: top 3 lead and 90-point average. Land 3 cues to close an eligible award bid.'),
      button('Step onto the red carpet', walk));
  }

  function walk() {
    step += 1;
    if (step === CARPET.length) { setlist(); return; }
    const floor = el(doc, 'div', '', 'w-act3-gala-carpet');
    floor.style.setProperty('--carpet-step', String(step));
    floor.setAttribute('aria-hidden', 'true');
    const silhouette = el(doc, 'div', '', 'w-act3-gala-silhouette');
    const press = el(doc, 'div', '', 'w-act3-gala-press');
    floor.append(press, silhouette);
    const route = el(doc, 'ol', '', 'w-act3-gala-route');
    CARPET.forEach((mark, index) => {
      const item = el(doc, 'li', mark);
      if (index === step) item.setAttribute('aria-current', 'step');
      route.append(item);
    });
    const copy = ['The velvet ropes open. Cross the carpet to the photo line.',
      'Hold your pose for the press, then walk toward the auditorium doors.',
      'The doors open and your walk-on music is cued. Head inside to the stage.'][step];
    const label = ['Walk to photo line', 'Pose and walk to doors', 'Enter the auditorium'][step];
    paint('carpet', heading(CARPET[step]), floor, route, detail(copy), button(label, walk));
  }

  function setlist() {
    const label = el(doc, 'label', 'Headline master');
    const select = el(doc, 'select');
    for (const row of view.chart) {
      const option = el(doc, 'option', row.title);
      option.value = row.id;
      select.append(option);
    }
    select.value = selected;
    select.addEventListener('change', () => { selected = select.value; });
    label.append(select);
    paint('setlist', heading('Soundcheck'), detail('Play the six stage cues. When a cue lights, tap the cue button or press Enter with it focused.'), label,
      button('Start the headline set', perform));
  }

  function perform() {
    const sign = el(doc, 'div', 'CROWNLIGHT · ON AIR', 'w-act3-gala-stage');
    sign.setAttribute('aria-hidden', 'true');
    const meter = el(doc, 'p', 'Waiting for cue 1 of 6', 'w-act3-gala-meter');
    meter.setAttribute('role', 'status');
    const cue = button('Wait for the cue', () => finishCue(true));
    cue.classList.add('w-act3-gala-cue');
    cue.dataset.active = 'false';
    cue.setAttribute('aria-disabled', 'true');
    paint('stage', heading(view.chart.find(row => row.id === selected)?.title || 'Headline set'), sign, meter, cue);
    const set = value => {
      active = value;
      cue.dataset.active = String(value);
      cue.setAttribute('aria-disabled', String(!value));
    };
    function next() {
      if (closed) return;
      if (hits.length >= AWARDS_CUES.length) { finished = true; acceptance(); return; }
      set(true);
      cue.textContent = AWARDS_CUES[hits.length] + ' · hit now';
      meter.textContent = `Cue ${hits.length + 1} of ${AWARDS_CUES.length} · ${hits.filter(Boolean).length} landed`;
      timer = setTimeout(() => finishCue(false), CUE_WINDOW);
    }
    function finishCue(hit) {
      if (!active || closed) return;
      clearTimeout(timer);
      set(false);
      hits.push(hit);
      cue.textContent = hit ? 'Cue landed' : 'Cue missed';
      timer = setTimeout(next, CUE_GAP);
    }
    timer = setTimeout(next, CUE_GAP);
  }

  function acceptance() {
    const made = hits.filter(Boolean).length;
    const nomineeNames = made >= 3 ? awardNames(view.eligible) : [];
    const note = el(doc, 'p', '', 'w-act3-gala-detail');
    note.setAttribute('role', 'status');
    paint('acceptance', heading(nomineeNames.length ? 'Live acceptance' : 'Close the show'),
      detail(nomineeNames.length ? `The envelope names you: ${nomineeNames.join(' and ')}.`
        : 'The hosts thank you for closing the show. A ceremony receipt will go into your career.'),
      detail(`${made} of ${AWARDS_CUES.length} cues landed.`),
      ...Object.entries(AWARDS_SPEECHES).map(([id, item]) => button(item.label, () => { speech = id; void settle(note); })),
      note);
  }

  async function settle(note) {
    if (busy || closed || !finished || !speech) return;
    busy = true;
    body.querySelectorAll('button').forEach(btn => { btn.disabled = true; });
    exit.disabled = true;
    try {
      const result = await onSettle?.({ year: view.year, trackId: selected, hits: [...hits], speech });
      if (!result?.ok || !result.receipt) {
        note.textContent = result?.reason || 'The ceremony was not saved. Try again or return to World.';
        return;
      }
      const { receipt } = result;
      paint('receipt', heading(awardNames(receipt.awards).join(' + ') || 'Headliner receipt'),
        detail(`Year ${receipt.year} · ${receipt.title} · ${receipt.hits} cues landed`),
        el(doc, 'blockquote', AWARDS_SPEECHES[speech].quote), detail('Saved in your career.'),
        button('Return to World', close));
    } catch {
      note.textContent = 'The ceremony was not saved. Try again or return to World.';
    } finally {
      busy = false;
      exit.disabled = false;
      body.querySelectorAll('button').forEach(btn => { btn.disabled = false; });
    }
  }

  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('keydown', event => { event.stopPropagation(); });
  dialog.addEventListener('keyup', event => { event.stopPropagation(); });
  root.append(dialog);
  dialog.showModal();
  invitation();
  return { close, isOpen: () => !closed && dialog.open };
}
