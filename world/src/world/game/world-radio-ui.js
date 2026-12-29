import { h } from '../../ui/dom.js';
import { WORLD_RADIO_STATIONS, DEFAULT_WORLD_RADIO_STATION } from './world-radio-program.js';
import { makeCustomMusicControls } from './custom-music-playback.js';

/** The panel is a remote control; closing it never closes the receiver. */
export function openWorldRadio({ radio, onClose, catalogPlayer, catalogTracks = [], aux = null, container = document.body } = {}) {
  if (!radio?.snapshot || !container) return null;
  const dial = h('div',{class:'w-world-radio-dial','aria-label':'Select a station'});
  const format = h('p',{class:'w-world-radio-format'});
  const track = h('h3',{class:'w-world-radio-title'});
  const caption = h('p',{class:'w-world-radio-caption','aria-live':'polite'});
  const state = h('p',{class:'w-world-radio-status',role:'status'});
  const progress = h('progress',{'aria-label':'Current program progress',max:1,value:0});
  const play = h('button',{type:'button',class:'w-btn primary',onclick:()=>{
    if (radio.snapshot().catalogActive) {
      catalogPlayer?.stop();
      return radio.toggle(true);
    }
    return radio.toggle();
  }});
  const catalog = catalogPlayer && catalogTracks.length
    ? makeCustomMusicControls({player:catalogPlayer, onPlay:()=>radio.snapshot().id===DEFAULT_WORLD_RADIO_STATION})
    : null;
  const voice = h('button',{type:'button',class:'w-btn',onclick:()=>radio.setVoiceWanted(!radio.snapshot().voiceWanted)});
  const auxStatus=h('p',{class:'w-world-radio-status',role:'status'});
  const passAux=h('button',{type:'button',class:'w-btn',text:'Pass AUX to passenger',onclick:()=>{
    aux?.pass();update(radio.snapshot());
  }});
  const takeAux=h('button',{type:'button',class:'w-btn primary',text:'Take back AUX',onclick:()=>{
    aux?.release();update(radio.snapshot());
  }});
  const auxControls=h('div',{class:'w-world-radio-controls w-world-radio-aux',hidden:true},auxStatus,passAux,takeAux);
  const closeButton = h('button',{type:'button',class:'w-btn',text:'Close World Radio',onclick:close});
  const heading = h('div',{class:'w-world-radio-brand'},
    h('span',{class:'w-kicker',text:'TGG / LOCAL FM'}),
    h('h2',{text:'World Radio'}));
  const dialog = h('dialog',{class:'w-world-radio','aria-label':'World Radio'},
    h('header',{class:'w-world-radio-head'},heading,closeButton),
    dial,
    h('section',{class:'w-world-radio-now','aria-label':'Now playing'},format,track,caption,progress),
    h('div',{class:'w-world-radio-controls'},play,voice),auxControls,
    catalog?.root ?? null, state,
    h('p',{class:'w-world-radio-help',text:'The same station follows you in the car, at home and at a pickup court. Cordell’s voice uses your device’s local English voice when available.'}),
  );
  const buttons = WORLD_RADIO_STATIONS.map(spec => h('button',{
      type:'button',class:'w-world-radio-station','data-world-station':spec.id,
      onclick:()=>{if(aux?.snapshot().owner!=='passenger')radio.tune(spec.id);},
    },
    h('strong',{text:spec.label}),h('small',{text:spec.format})));
  // CSS custom properties use setProperty rather than object assignment.
  WORLD_RADIO_STATIONS.forEach((station,i)=>buttons[i].style.setProperty('--world-station-color',station.color));
  dial.append(...buttons);
  let closed = false;
  let timer = null;
  let off = () => {};
  const write = (node,text) => { if (node.textContent!==text) node.textContent=text; };

  function update(view) {
    if (closed) return;
    const ownership=aux?.snapshot();
    if(aux)view=radio.snapshot(); // release can restore the driver's station while updating
    const passenger=ownership?.owner==='passenger';
    auxControls.hidden=!ownership?.available;
    passAux.hidden=!!passenger;
    passAux.disabled=!!view.catalogActive;
    takeAux.hidden=!passenger;
    write(auxStatus,passenger?'AUX: current fare passenger · driver retains mute':
      view.catalogActive?'AUX: driver · stop catalog playback before passing':'AUX: driver');
    buttons.forEach(button =>{
      button.disabled=!!passenger;
      button.setAttribute('aria-pressed',String(button.dataset.worldStation===view.id));
    });
    dialog.style.setProperty('--world-station-color',view.station.color);
    write(format,`${view.station.label} · ${view.station.host}`);
    write(track,view.title);
    write(caption,view.commentary);
    progress.max = view.duration; progress.value = view.elapsed;
    catalog?.setSource(!passenger&&view.id===DEFAULT_WORLD_RADIO_STATION ? 'station' : null, catalogTracks);
    write(play,view.catalogActive?'Switch to live station':view.listening?'Mute radio':'Listen live');
    play.setAttribute('aria-pressed',String(view.listening));
    voice.hidden = passenger||view.id!=='cordell-talk';
    write(voice,view.voiceWanted?'Turn off narration':'Enable local narration');
    voice.setAttribute('aria-pressed',String(view.voiceWanted));
    write(state,view.error || (view.muted ? 'GAME AUDIO MUTED' :
      view.catalogActive ? 'LIVE STATION HELD · catalog track active' :
      !view.listening ? 'ON AIR · muted' :
      view.paused ? 'PAUSED' :
      view.zone==='outside' ? 'TUNED · receiver out of earshot' :
      `ON AIR · ${{car:'car speakers',house:'home speakers',court:'courtside speaker'}[view.zone] || 'listening'}`));
  }

  function close() {
    if (closed) return;
    closed = true;
    if (timer !== null) clearInterval(timer);
    off();
    catalog?.destroy();
    dialog.remove();
    onClose?.();
  }
  dialog.addEventListener('cancel',event=>{ event.preventDefault(); close(); });
  dialog.addEventListener('close',close,{once:true});
  container.append(dialog);
  off = radio.subscribe(update);
  dialog.showModal();
  timer = setInterval(()=>update(radio.snapshot()),500);
  closeButton.focus({preventScroll:true});
  return { close };
}
