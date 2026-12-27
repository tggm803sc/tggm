/**
 * Studio 808 step sequencer.
 *
 * Four tracks, eight steps, real WebAudio playback. The resulting pattern is
 * stored on the release record so the session is a persistent artifact, not a
 * cutscene.
 */
import { h } from '../../ui/dom.js';

export const TRACKS = [
  { id: 'kick', label: 'Kick', color: '#f0a35e' },
  { id: 'bass', label: 'Bass', color: '#7cf6c9' },
  { id: 'chord', label: 'Chord', color: '#8f6cff' },
  { id: 'melody', label: 'Melody', color: '#d94f8a' },
];

export const STEPS = 8;

export function defaultPattern() {
  return {
    kick: [true, false, false, false, true, false, false, false],
    bass: [true, false, true, false, true, false, true, false],
    chord: [false, false, true, false, false, false, true, false],
    melody: [false, false, false, true, false, false, false, true],
  };
}

export function patternDensity(pattern) {
  const total = TRACKS.length * STEPS;
  const active = TRACKS.reduce((sum, track) => sum + (pattern[track.id] || []).filter(Boolean).length, 0);
  return { active, total, percent: Math.round((active / total) * 100) };
}

/** Deterministic producer feedback so the review is honest and repeatable. */
export function reviewPattern(pattern, bpm, { reviewer = 'Maya' } = {}) {
  const density = patternDensity(pattern);
  const notes = [];
  const kick = pattern.kick.filter(Boolean).length;
  const bass = pattern.bass.filter(Boolean).length;
  const melody = pattern.melody.filter(Boolean).length;
  if (kick < 2) notes.push('The kick is too shy — the room needs a floor.');
  else notes.push('The kick has a floor. Good.');
  if (bass < 2) notes.push('Bass is barely there. Low end is not optional.');
  else notes.push('Low end is doing its job.');
  if (melody === 0) notes.push('No melody yet. That is a choice, not a song.');
  else if (melody > 5) notes.push('Melody is busy — leave the room some air.');
  else notes.push('The melody leaves space. Keep it.');
  if (bpm > 104) notes.push('Tempo is pushing. Make sure the vocal can breathe.');
  const verdict =
    density.percent >= 35 && kick >= 2 && bass >= 2
      ? `${reviewer} listens twice, then says: “Don’t touch it. Save it before you ruin it.”`
      : `${reviewer} listens once and says: “It’s a start. Make me care about bar five.”`;
  return { density, notes, verdict, approved: density.percent >= 30 && kick >= 2 && bass >= 2 };
}

/** Only a confirmed, completed first-take audition of the current four-lane
 * game pattern can settle the existing story mission. No sound file is needed. */
export function validFirstTakeProof(payload){
 const p=payload?.pattern;
 return payload?.firstTakeProof?.edited===true&&payload.firstTakeProof.steps===STEPS&&
   payload.reviewed===true&&payload.approved===true&&Number.isInteger(payload.bpm)&&payload.bpm>=78&&payload.bpm<=112&&
   !!p&&TRACKS.every(track=>Array.isArray(p[track.id])&&p[track.id].length===STEPS&&
      p[track.id].every(v=>typeof v==='boolean')&&p[track.id].some(Boolean))&&reviewPattern(p,payload.bpm).approved;
}
export function mountSequencer({
  root,
  audio,
  initial,
  onSave,
  onClose,
  venue = 'STUDIO 808 · CONTROL ROOM',
  heading = 'The Room',
  defaultTitle = 'Room 808 — Take 1',
  reviewLabel = 'Play for Maya',
  reviewer = 'Maya',
  saveLabel = 'Save session',
  practice = null,
  firstTake = false,
}) {
  const overlay = h('div', { class: 'w-overlay w-sequencer', role: 'dialog', 'aria-modal': 'true', 'data-pad-choice': '', 'aria-label': `${heading} session` });
  const pattern = initial?.pattern ? JSON.parse(JSON.stringify(initial.pattern)) : defaultPattern();
  let bpm = initial?.bpm || 92;
  let playing = false;
  let stepIndex = 0;
  let timer = null;
  let reviewed = false;
  let saved = false;
  let closed = false;
  let auditioned = false;
  let firstTakeEdited = false;
  let mixId = practice?.mixes?.some(mix=>mix.id===initial?.mixId) ? initial.mixId : practice?.mixes?.[0]?.id;
  const fixedGuide=Boolean(practice?.referenceOnly||practice?.editStep);
  // An optional reference-only learning marker is not an instrument note.
  const markerTarget=practice?.referenceOnly&&Number.isInteger(practice.pickupMarker)&&practice.pickupMarker>=0&&practice.pickupMarker<STEPS?practice.pickupMarker:null;
  let pickedMarker=null;
  const markerPads=[];
  const laneGain = lane => practice?.mixes?.find(mix=>mix.id===mixId)?.gain[lane] ?? 1;

  const pads = {};
  const stepCells = [];
  const header = h(
    'div',
    { class: 'w-modal-head' },
    h('div', {}, h('span', { class: 'w-kicker', text: venue }), h('h2', { text: heading })),
    h('button', { class: 'w-icon-btn', type: 'button', 'aria-label': 'Close session', onclick: () => close(), text: '✕' }),
  );

  const transport = h('div', { class: 'w-seq-transport' });
  const playBtn = h('button', {
    class: 'w-btn primary',
    type: 'button',
    text: '▶ Play',
    onclick: () => togglePlay(),
  });
  const bpmLabel = h('span', { class: 'w-seq-bpm', text: `${bpm} BPM` });
  const bpmInput = h('input', {
    type: 'range',
    min: 78,
    max: 112,
    step: 1,
    value: bpm,
    class: 'w-range',
    disabled: fixedGuide,
    oninput: (event) => {
      bpm = Number(event.target.value);
      bpmLabel.textContent = `${bpm} BPM`;
      if(practice||firstTake)invalidateAudition();
      if (playing) restart();
    },
  });
  const clearBtn = h('button', {
    class: 'w-btn',
    type: 'button',
    text: 'Clear',
    disabled: fixedGuide,
    onclick: () => {
      TRACKS.forEach((track) => {
        pattern[track.id] = Array(STEPS).fill(false);
        syncPads(track.id);
      });
      reviewed = false;
      if(firstTake)firstTakeEdited=true;
      if(practice||firstTake)invalidateAudition();
      updateReview();
    },
  });
  transport.append(playBtn, bpmLabel, bpmInput, clearBtn);
  if(practice?.mixes?.length){
    const options=practice.mixes.map(mix=>h('option',{value:mix.id,text:mix.label}));
    const picker=h('select',{class:'w-input','aria-label':'Practice mix',disabled:fixedGuide,onchange:event=>{
      mixId=event.target.value;invalidateAudition();
    }},options);
    picker.value=mixId;
    transport.append(h('label',{class:'w-field'},h('span',{class:'w-label',text:'Monitor mix'}),picker));
  }

  const grid = h('div', { class: 'w-seq-grid' });
  TRACKS.forEach((track) => {
    const row = h('div', { class: 'w-seq-row' });
    row.appendChild(h('span', { class: 'w-seq-label', text: track.label, style: { color: track.color } }));
    pads[track.id] = [];
    for (let step = 0; step < STEPS; step += 1) {
      const pad = h('button', {
        type: 'button',
        class: `w-pad ${pattern[track.id][step] ? 'on' : ''}`,
        'aria-label': `${track.label} step ${step + 1}`,
        'aria-pressed':String(!!pattern[track.id][step]),
        disabled: fixedGuide&&!(practice?.editStep?.track===track.id&&practice.editStep.step===step),
        style: { '--pad': track.color },
        onclick: () => {
          pattern[track.id][step] = !pattern[track.id][step];
          pad.classList.toggle('on', pattern[track.id][step]);
          pad.setAttribute('aria-pressed',String(!!pattern[track.id][step]));
          if(firstTake)firstTakeEdited=true;
          if(practice||firstTake)invalidateAudition();
          else if (playing) audio.step(track.id, step);
          reviewed = false;
          updateReview();
        },
      });
      pads[track.id].push(pad);
      row.appendChild(pad);
      if (track.id === 'kick') {
        const cell = h('span', { class: 'w-step-cell', text: String(step + 1) });
        stepCells.push(cell);
      }
    }
    grid.appendChild(row);
    if (track.id === 'kick') {
      const numbers = h('div', { class: 'w-seq-row numbers' }, h('span', { class: 'w-seq-label', text: '' }), ...stepCells);
      grid.appendChild(numbers);
    }
  });

  if(markerTarget!==null){
    const row=h('div',{class:'w-seq-row w-seq-pickup-marker'},h('span',{class:'w-seq-label',text:'Pickup marker'}));
    for(let step=0;step<STEPS;step++){
      const button=h('button',{type:'button',class:'w-pad','aria-label':'Pickup marker step '+(step+1),
        'aria-pressed':'false',disabled:true,text:String(step+1),style:{'--pad':'#dfc679'},
        onclick:()=>{if(!auditioned)return;pickedMarker=step;updatePractice();}});
      markerPads.push(button);row.append(button);
    }
    grid.append(row);
  }
  const reviewHost = h('div', { class: 'w-seq-review', 'aria-live': 'polite' });
  const titleInput = h('input', {
    class: 'w-input',
    type: 'text',
    value: initial?.title || defaultTitle,
    maxlength: '40',
    'aria-label': 'Session title',
    disabled: fixedGuide,
  });
  const saveBtn = h('button', {
    class: 'w-btn primary',
    type: 'button',
    text: saveLabel,
    onclick: () => save(),
  });
  const auditionHint=(practice||firstTake)?h('p',{class:'w-seq-hint','aria-live':'polite',text:''}):null;
  const playForMaya = h('button', {
    class: 'w-btn accent',
    type: 'button',
    text: reviewLabel,
    onclick: () => review(),
  });
  const footer = h(
    'div',
    { class: 'w-seq-footer' },
    h('div', { class: 'w-field' }, h('span', { class: 'w-label', text: 'Session name' }), titleInput),
    h('div', { class: 'w-seq-actions' }, practice?null:playForMaya, saveBtn),
  );

  overlay.append(
    h(
      'div',
      { class: 'w-modal w-modal-wide' },
      header,
      h('p', { class: 'w-seq-hint', text: practice?.instructions||(practice?.referenceOnly?'Play the original reference loop all the way through, then confirm the audition. No recording or release.':practice?'Program the existing eight-step instruments. Audition your synthesized mix, then save a private Chester practice take. No microphone, release or charge.':`Program four tracks across eight steps. Press Play, then ${reviewLabel.toLowerCase()}. Nothing here resolves itself.`) }),
      transport,
      grid,
      reviewHost,
      auditionHint,
      footer,
    ),
  );
  root.appendChild(overlay);

  function syncPads(trackId) {
    pads[trackId].forEach((pad,index)=>{
      pad.classList.toggle('on',!!pattern[trackId][index]);
      pad.setAttribute('aria-pressed',String(!!pattern[trackId][index]));
    });
  }

  function updatePractice(message) {
    if(!practice)return;
    const hasLayers=TRACKS.filter(track=>pattern[track.id].some(Boolean)).length>=2;
    markerPads.forEach((pad,index)=>{
      pad.disabled=!auditioned;pad.classList.toggle('on',pickedMarker===index);
      pad.setAttribute('aria-pressed',String(pickedMarker===index));
    });
    saveBtn.disabled=!auditioned||!hasLayers||(markerTarget!==null&&pickedMarker!==markerTarget);
    const markerHint=markerTarget!==null&&auditioned?(pickedMarker===null?'Mark the pickup just before the next downbeat.':
      pickedMarker===markerTarget?'Pickup marked · confirm the guide.':'That marker is not before the next downbeat. Try again.'):null;
    auditionHint.textContent=message||markerHint||(auditioned&&hasLayers?(practice.referenceOnly?'Full reference loop auditioned. Confirm to continue.':'Full loop auditioned. Your private take is ready.'):
      hasLayers?(practice.referenceOnly?'Play one full loop to unlock Confirm audition.':('Play one full loop to unlock '+saveLabel+'.')):'Activate steps in at least two instruments.');
  }

  function updateFirstTake(message){
    if(!firstTake)return;
    const hasAll=TRACKS.every(track=>pattern[track.id].some(Boolean));
    const ready=firstTakeEdited&&hasAll&&auditioned;
    const approved=reviewed&&reviewPattern(pattern,bpm,{reviewer}).approved;
    playForMaya.disabled=!ready;
    saveBtn.disabled=!(ready&&approved);
    auditionHint.textContent=message||(saveBtn.disabled?(ready?'Full loop played · ask Maya to review this exact arrangement.':
      !firstTakeEdited?'Edit a step to build your loop.':!hasAll?'Program at least one step in all four instruments.':
      'Play a complete eight-step loop before asking Maya for review.'):'Maya approved this loop · save the session.');
  }
  function invalidateAudition(){
    auditioned=false;
    if(markerTarget!==null)pickedMarker=null;
    if(firstTake){reviewed=false;updateReview();}
    // Editing while running starts a new loop only when Play is pressed again.
    // Do not count a mixed/editing pass as a complete audition.
    if(playing)stop();
    updatePractice();updateFirstTake();
  }

  function updateReview() {
    if (!reviewed) {
      reviewHost.innerHTML = '';
      if(firstTake){playForMaya.textContent=reviewLabel;delete playForMaya.dataset.approved;updateFirstTake();}
      return;
    }
    const result = reviewPattern(pattern, bpm, { reviewer });
    reviewHost.innerHTML = '';
    const density = h('div', { class: 'w-seq-density' }, h('strong', { text: `${result.density.percent}% arrangement density` }));
    const list = h('ul', { class: 'w-seq-notes' }, result.notes.map((note) => h('li', { text: note })));
    reviewHost.append(density, list, h('p', { class: 'w-seq-verdict', text: result.verdict }));
    playForMaya.textContent = result.approved ? 'Approved — save it' : `Play again: ${reviewLabel.toLowerCase()}`;
    playForMaya.dataset.approved = result.approved ? '1' : '0';
    updateFirstTake();
  }

  function review() {
    if(firstTake&&playForMaya.disabled)return;
    if (playing) stop();
    reviewed = true;
    updateReview();
    const result = reviewPattern(pattern, bpm, { reviewer });
    if (result.approved) audio.success();
    else audio.fail();
    onReview?.(result);
    playForMaya.dataset.approved = result.approved ? '1' : '0';
  }

  function tick() {
    if((practice||firstTake)&&stepIndex===STEPS){
      auditioned=true;
      stop();
      updatePractice();updateFirstTake();
      return;
    }
    const step = stepIndex % STEPS;
    stepCells.forEach((cell, index) => cell.classList.toggle('active', index === step));
    TRACKS.forEach((track) => {
      if (pattern[track.id][step]) audio.step(track.id, step, 0, laneGain(track.id));
      if(practice)return;
      pads[track.id][step]?.classList.add('flash');
      setTimeout(() => pads[track.id][step]?.classList.remove('flash'), 90);
    });
    stepIndex += 1;
  }

  function start() {
    if (playing || closed) return;
    if(practice){auditioned=false;if(markerTarget!==null)pickedMarker=null;audio.unlock?.();updatePractice('Audition running · one loop…');}
    if(firstTake){auditioned=false;reviewed=false;updateReview();audio.unlock?.();updateFirstTake('Playing one full eight-step loop…');}
    playing = true;
    playBtn.textContent = '■ Stop';
    stepIndex = 0;
    timer = setInterval(tick, (60 / bpm / 2) * 1000);
    tick();
  }

  function stop() {
    playing = false;
    playBtn.textContent = '▶ Play';
    if (timer) clearInterval(timer);
    timer = null;
    stepCells.forEach((cell) => cell.classList.remove('active'));
  }

  function restart() {
    stop();
    start();
  }

  function togglePlay() {
    if (playing) {stop();updatePractice();updateFirstTake();}
    else start();
  }

  function save() {
    if(closed||saved||saveBtn.disabled)return;
    const result = reviewPattern(pattern, bpm, { reviewer });
    const payload = {
      title: titleInput.value.trim() || defaultTitle,
      bpm,
      pattern: JSON.parse(JSON.stringify(pattern)),
      notes: result.notes.join(' '),
      approved: result.approved,
      reviewed,
    };
    if(firstTake){
      const proof={...payload,firstTakeProof:{edited:firstTakeEdited,steps:auditioned?STEPS:0}};
      if(!validFirstTakeProof(proof))return;
      const receipt=onSave?.(proof);
      if(receipt?.ok!==true){updateFirstTake(receipt?.reason||'Session could not be saved. Try again.');return;}
    }else if(practice){
      const receipt=onSave?.({...payload,mixId,auditioned,...(markerTarget!==null?{pickupMarker:pickedMarker}:{})});
      if(receipt?.ok!==true){updatePractice(receipt?.reason||'Practice was not saved. Try again.');return;}
    }else{
      onSave?.(payload);
      audio.success();
    }
    saved = true;
    close();
  }

  function interruptPractice(event) {
    if(event.type==='keydown'){
      if(event.key!=='Escape')return;
      event.preventDefault();event.stopImmediatePropagation();close();
    }else if(document.hidden){
      invalidateAudition();
    }
  }
  function close() {
    if(closed)return;
    closed=true;
    window.removeEventListener('keydown',interruptPractice,true);
    if(practice)document.removeEventListener('visibilitychange',interruptPractice);
    stop();
    overlay.remove();
    onClose?.({ saved, reviewed });
  }

  let onReview = null;
  updateReview();
  window.addEventListener('keydown',interruptPractice,true);
  if(practice||firstTake){
    document.addEventListener('visibilitychange',interruptPractice);
    updatePractice();updateFirstTake();
  }
  playBtn.focus();

  return {
    onReview(fn) {
      onReview = fn;
    },
    close,
    get pattern() {
      return pattern;
    },
    get bpm() {
      return bpm;
    },
    hasSaved: () => saved,
  };
}
