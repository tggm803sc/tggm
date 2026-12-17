import {
  STADIUM_LIGHTS, STADIUM_PYRO, STADIUM_INPUTS, STADIUM_CUES, STADIUM_CUE_WINDOW_MS,
  stadiumVisualPolicy,
} from '../stadium-tour.js';

const options = choices => choices.map(({ id,label }) => `<option value="${id}">${label}</option>`).join('');
const readyMs=520;
const feedbackMs=580;

// One optional, local-only show per tour. Until the final receipt is saved,
// closing the panel discards the attempt, not the chosen stage setup or trip.
export function openStadiumDirector({view, profile, settings, onAction, onVisual, onClose}={}) {
  if (!view?.available || document.querySelector('.w-stadium-director')) return null;
  const showCues = view.cues || STADIUM_CUES;
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const policy=stadiumVisualPolicy(profile,settings,motion?.matches);
  const previousFocus=document.activeElement;
  const dialog=document.createElement('dialog');
  dialog.className='w-stadium-director';
  dialog.setAttribute('aria-labelledby','w-stadium-title');
  dialog.innerHTML=`
    <header>
      <div><small>LIVE WORLD TOUR · SOLO SHOW</small><h2 id="w-stadium-title">Stadium Stage Director</h2><p data-stage-venue></p></div>
      <button type="button" data-stage-close autofocus>Back to tour</button>
    </header>
    <div class="w-stadium-preview" aria-hidden="true" data-stage-preview data-effects="${policy.simulatedPyro ? 'enhanced' : 'static'}">
      <div class="w-stadium-rig"></div><div class="w-stadium-crowd"></div><div class="w-stadium-fountains"></div>
    </div>
    <fieldset><legend>Stage setup</legend>
      <label>Lighting wash <select data-stage-lights>${options(STADIUM_LIGHTS)}</select></label>
      <label>Simulated stage effects <select data-stage-pyro>${options(STADIUM_PYRO)}</select></label>
      <button type="button" data-stage-save>Save stage setup</button>
    </fieldset>
    <p class="w-stadium-hint" data-stage-safety></p>
    <section class="w-stadium-control" aria-label="Show cues">
      <label class="w-stadium-assist"><input type="checkbox" data-stage-assist> Untimed cues</label>
      <button type="button" data-stage-start>Start show</button>
      <p data-stage-prompt data-phase="idle" role="status" aria-live="polite">Set your rig, then start. Each cue asks for one matching action.</p>
      <div class="w-stadium-cue-buttons">
        ${STADIUM_INPUTS.map(({id,key,label})=>`<button type="button" data-stage-cue="${id}" aria-keyshortcuts="${key}" disabled><kbd>${key}</kbd> ${label}</button>`).join('')}
      </div>
      <output data-stage-receipt hidden></output>
    </section>
    <p class="w-stadium-hint" data-stage-tour-note></p>`;
  const $=query=>dialog.querySelector(query);
  const light=$('[data-stage-lights]'), pyro=$('[data-stage-pyro]'), assist=$('[data-stage-assist]');
  const start=$('[data-stage-start]'), preview=$('[data-stage-preview]'), prompt=$('[data-stage-prompt]');
  const output=$('[data-stage-receipt]'), save=$('[data-stage-save]'), close=$('[data-stage-close]');
  const buttons=[...dialog.querySelectorAll('[data-stage-cue]')];
  $('[data-stage-tour-note]').textContent = view.international
    ? 'International show · improve your city record to boost the fictional chart. No cash or story changes.'
    : 'Optional show · no cash or story changes. Back to tour leaves the return flight available.';
  $('[data-stage-venue]').textContent=`${view.city} · ${view.venue}`;
  $('[data-stage-safety]').textContent=policy.simulatedPyro ?
    'Effects use a restrained, non-flashing finale. No audio or external services.' :
    'Effects use captions and steady color here. No flashing, audio, or external services.';
  let chartPoints = view.chartPoints || 0;
  let savedConfig={...view.config}, receipt=view.receipt, responses=[], assisted=policy.reduced;
  let phase='idle', timer=0, onset=0, cue=null, closed=false, cleanupDone=false;
  light.value=savedConfig.light;
  pyro.value=savedConfig.pyro;
  assist.checked=assisted;

  const selected=()=>({light:light.value,pyro:pyro.value});
  function visual(config=savedConfig) {
    preview.dataset.cue=cue || '';
    preview.dataset.pyro=config.pyro;
    preview.style.setProperty('--stage-wash',STADIUM_LIGHTS.find(row=>row.id===config.light).color);
    onVisual?.({config,receipt,cue});
  }
  function message(text,next=phase) {
    phase=next;
    prompt.textContent=text;
    prompt.dataset.phase=next;
    buttons.forEach(b=>{ b.disabled=next!=='live'; });
    const keyed=next==='live' ? buttons.find(b=>b.dataset.stageCue===showCues[responses.length]?.input) : null;
    buttons.forEach(b=>{ b.classList.toggle('is-target',b===keyed); });
  }
  function paintReceipt() {
    light.disabled=pyro.disabled=save.disabled=assist.disabled=start.disabled=true;
    start.textContent='Show recorded';
    output.hidden=false;
    output.textContent=`${receipt.hits}/${receipt.cues} calls · ${receipt.hype}% crowd hype${receipt.assisted ? ' · untimed' : ''}${chartPoints ? ` · City record +${chartPoints} chart points` : ''}`;
    message('Show receipt saved. Head back to the CLT return gate when ready.','complete');
    visual();
  }
  function saveConfig() {
    const config=selected();
    if (config.light===savedConfig.light && config.pyro===savedConfig.pyro) return true;
    const result=onAction?.('stadium-configure', config);
    if (!result?.ok) { message(result?.reason || 'Stage setup could not be saved.','idle'); return false; }
    savedConfig=config;
    visual();
    message('Stage setup saved.','idle');
    return true;
  }
  function settle() {
    clearTimeout(timer);
    timer=0;
    cue=null;
    const result=onAction?.('stadium-settle', {responses,assisted});
    receipt=result?.ok ? result.save?.world?.tour?.stadium?.receipt : null;
    if (receipt) {
      chartPoints = result.save?.world?.internationalTourChart?.[view.hub]?.points || chartPoints;
      paintReceipt(); return;
    }
    start.disabled=false;
    start.textContent='Retry saving show';
    message(result?.reason || 'The show could not be saved. You can retry or leave without a receipt.','retry');
    visual();
  }
  function nextCue() {
    clearTimeout(timer);
    cue=null;
    visual();
    const index=responses.length;
    if (index===showCues.length) { settle(); return; }
    const pending=showCues[index];
    message(`Cue ${index+1} of ${showCues.length} · Ready: ${pending.text}`,'ready');
    timer=setTimeout(()=>{
      onset=performance.now();
      message(`GO · ${pending.text}`,'live');
      timer=assisted ? 0 : setTimeout(()=>answer(null),STADIUM_CUE_WINDOW_MS+16);
    },readyMs);
  }
  function answer(input) {
    if (phase!=='live') return;
    clearTimeout(timer);
    const elapsedMs=performance.now()-onset;
    const response=input && (assisted||elapsedMs<=STADIUM_CUE_WINDOW_MS) ? {input,elapsedMs} : null;
    const expected=showCues[responses.length].input;
    const hit=response?.input===expected;
    responses.push(response);
    cue=hit ? expected : null;
    visual();
    const effect=hit && expected==='finale' && savedConfig.pyro!=='off' ?
      ` · ${STADIUM_PYRO.find(option=>option.id===savedConfig.pyro).label}${policy.simulatedPyro ? '' : ' (captioned)'}` : '';
    message(hit ? `On cue! Crowd hype up${effect}.` : (response ? 'Wrong cue. Get ready for the next call.' : 'Missed cue. Keep the show going.'),'feedback');
    timer=setTimeout(nextCue,hit && expected==='finale' ? 950 : feedbackMs);
  }
  const controller=new AbortController();
  const listen=(el,event,callback)=>el.addEventListener(event,callback,{signal:controller.signal});
  function cleanup() {
    if (cleanupDone) return;
    cleanupDone=true;
    closed=true;
    clearTimeout(timer);
    controller.abort();
    dialog.remove();
    onClose?.();
    const focus=previousFocus?.isConnected ? previousFocus : document.querySelector('[data-testid="stadium-open"]');
    focus?.focus?.();
  }
  listen(close,'click',()=>dialog.close());
  listen(dialog,'close',cleanup);
  // Keep game shortcuts from receiving the native dialog's keyboard events.
  listen(dialog,'keydown',(event)=>{
    event.stopPropagation();
    if (event.key==='Escape') { event.preventDefault(); dialog.close(); return; }
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.target.matches('input,select')) return;
    const key=STADIUM_INPUTS.find(control=>control.key===event.key);
    if (key) { event.preventDefault(); answer(key.id); }
  });
  listen(dialog,'keyup',event=>event.stopPropagation());
  listen(light,'change',()=>visual(selected()));
  listen(pyro,'change',()=>visual(selected()));
  listen(save,'click',saveConfig);
  listen(start,'click',()=>{
    if (closed || receipt) return;
    if (phase==='retry') { settle(); return; }
    if (phase!=='idle' || !saveConfig()) return;
    assisted=assist.checked;
    responses=[];
    light.disabled=pyro.disabled=save.disabled=assist.disabled=start.disabled=true;
    close.focus();
    nextCue();
  });
  for (const b of buttons) listen(b,'click',()=>answer(b.dataset.stageCue));
  document.body.append(dialog);
  dialog.showModal();
  if(receipt) paintReceipt();
  else visual();
  return dialog;
}
