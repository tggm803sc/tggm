import * as THREE from 'three';
import { h } from '../../ui/dom.js';
import { sagaNotesForCue } from '../chester-story-saga.js';
import './chester-story-panel.css';

export function makeChesterStoryMarker(){
  const circle=new THREE.RingGeometry(.46,.62,28), mat=new THREE.MeshBasicMaterial({
    color:0x86e6ee,side:THREE.DoubleSide,depthWrite:false,
  });
  const mesh=new THREE.Mesh(circle,mat);
  mesh.name='chester-episode-ground-marker';mesh.rotation.x=-Math.PI/2;
  return { place(root,point,y){
    if(!root||!point||!Number.isFinite(y)){mesh.removeFromParent();return;}
    if(mesh.parent!==root)root.add(mesh);
    mesh.position.set(point.x,y+.032,point.z);
  },dispose(){mesh.removeFromParent();circle.dispose();mat.dispose();} };
}

/** Generated local sound only. Never accesses microphone, recorded tracks or a network service. */
export function createChesterSagaAudio(win=globalThis){
  let ctx=null,utterance=null;
  function cue(id){
    const Audio=win.AudioContext||win.webkitAudioContext,notes=sagaNotesForCue(id);
    if(!Audio||!notes.length)return;
    try{
      ctx??=new Audio();
      void ctx.resume().catch(()=>{});
      const start=ctx.currentTime+.026;
      for(const offset of notes){
        const voice=ctx.createOscillator(),gain=ctx.createGain(),at=start+offset;
        voice.type='sine';voice.frequency.setValueAtTime(110,at);
        voice.frequency.exponentialRampToValueAtTime(42,at+.14);
        gain.gain.setValueAtTime(.0001,at);
        gain.gain.exponentialRampToValueAtTime(.24,at+.012);
        gain.gain.exponentialRampToValueAtTime(.0001,at+.28);
        voice.connect(gain);gain.connect(ctx.destination);voice.start(at);voice.stop(at+.30);
        voice.onended=()=>{voice.disconnect();gain.disconnect();};
      }
    }catch{/* captions and progress stay available */}
  }
  function say(text){
    const speech=win.speechSynthesis;
    const voice=speech?.getVoices?.().find(it=>it.localService===true&&/^en(?:-|$)/i.test(it.lang));
    if(!voice||!win.SpeechSynthesisUtterance||speech.speaking||speech.pending)return false;
    try{
      const clip=new win.SpeechSynthesisUtterance(text);
      clip.voice=voice;clip.rate=.95;clip.volume=.6;
      clip.onend=clip.onerror=()=>{if(clip===utterance)utterance=null;};
      utterance=clip;speech.speak(clip);return true;
    }catch{utterance=null;return false;}
  }
  function stopVoice(){
    if(!utterance)return;
    utterance=null;
    win.speechSynthesis?.cancel?.();
  }
  return {cue,say,stopVoice,dispose(){stopVoice();if(ctx)void ctx.close().catch(()=>{});ctx=null;}};
}

export function openChesterSagaPanel(host,row,{onChoose,voice,onClose}={}){
  if(!host?.ownerDocument)return null;
  const doc=host.ownerDocument,previous=doc.activeElement;
  let closed=false;
  const close=()=>{
    if(closed)return;closed=true;
    dialog.close?.();dialog.remove();onClose?.();
    if(previous?.isConnected)previous.focus?.({preventScroll:true});
  };
  const actions=h('div',{class:'w-chester-saga-actions'});
  const status=h('p',{class:'w-fineprint',role:'status'});
  const control=(text,run)=>h('button',{class:'w-btn',type:'button',text,onclick:run});
  const dialog=h('dialog',{class:'w-chester-saga-dialog','aria-label':row.title,'aria-modal':'true'},
    h('p',{class:'w-kicker',text:`Chester Story Saga · Episode ${String(row.number).padStart(2,'0')}`}),
    h('h2',{text:row.title}),
    h('p',{class:'w-fineprint',text:row.site.label}),
    h('strong',{text:row.speaker}),
    h('p',{class:'w-chester-saga-caption',text:row.line}),
    status,actions);
  const cancel=control('Leave story stop',close);actions.append(cancel);
  for(const action of row.actions)actions.append(control(action.label,()=>{
    const result=onChoose?.(action.id);
    if(result?.ok)close();
    else status.textContent=result?.reason||'Could not save this story stop.';
  }));
  if(voice)actions.append(control('Read caption with local voice',()=>{
    if(!voice(row.line))status.textContent='No local English system voice is available. The caption is above.';
  }));
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  dialog.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}
  });
  host.append(dialog);
  if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
  cancel.focus({preventScroll:true});
  return {close};
}
