import { h } from '../../ui/dom.js';
import { createProceduralPreview, PREVIEW_STEMS, DEFAULT_PREVIEW_BPM } from '../studio-procedural-beat.js';

/** Local preview beside the actual console. No imported beat, take, bounce or
 * release is altered. A user click starts playback; visibility loss stops it. */
export function createProceduralBeatPanel({canPlay=()=>true}={}){
 const status=h('p',{class:'w-console-hint','aria-live':'polite',text:'Original loop preview only. Press Play to hear the five synthesized stems.'});
 const bpm=h('input',{type:'number',min:'40',max:'220',step:'1',value:String(DEFAULT_PREVIEW_BPM),'aria-label':'Preview BPM'});
 const play=h('button',{class:'w-btn',type:'button',text:'Play original beat preview',onclick:async()=>{
  if(!canPlay()){status.textContent='Stop the console transport or microphone before previewing.';return;}
  const result=await preview.play(bpm.value);
  if(result.ok)status.textContent='Playing at '+result.bpm+' BPM · stops automatically after 90 seconds.';
  else if(result.reason!=='Preview cancelled.')status.textContent=result.reason;
 }});
 const stop=h('button',{class:'w-btn',type:'button',text:'Stop preview',onclick:()=>preview.stop()});
 const preview=createProceduralPreview({onState:info=>{
  play.disabled=info.active||info.starting;
  stop.disabled=!(info.active||info.starting);
  if(!info.active&&!info.starting)status.textContent='Preview stopped. No audio or session changes saved.';
 }});
 stop.disabled=true;
 const level=(label,initial,change)=>h('label',{class:'w-console-slider'},
  h('span',{text:label}),
  h('input',{type:'range',min:'0',max:'1',step:'.05',value:String(initial),'aria-label':label,oninput:e=>change(e.target.value)}));
 bpm.addEventListener('change',()=>{preview.stop();status.textContent='Tempo changed. Press Play to hear it.';});
 const stemLabels={kick:'Kick',snare:'Snare',hat:'Hi-hat',bass_808:'808 bass',synth_pad:'Synth pad'};
 const controls=PREVIEW_STEMS.map(id=>h('div',{class:'w-console-tuning-row'},
  level(stemLabels[id]+' level',1,value=>preview.setVolume(id,value)),
  h('label',{},h('input',{type:'checkbox','aria-label':'Mute '+stemLabels[id],onchange:e=>preview.setMute(id,e.target.checked)}),
   h('span',{text:'Mute '+stemLabels[id]}))));
 const root=h('section',{class:'w-console-rack','aria-label':'Original procedural beat preview'},
  h('div',{class:'w-console-rack-head'},h('strong',{text:'TGG ORIGINAL BEAT LAB'}),h('span',{class:'w-kicker',text:'preview only · no samples'})),
  h('div',{class:'w-console-tuning-row'},play,stop,h('label',{},h('span',{text:'Preview BPM'}),bpm),level('Preview master level',.65,v=>preview.setMaster(v))),
  h('div',{class:'w-console-sliders'},...controls),status);
 const onVisibility=()=>{if(document.hidden)preview.stop();};
 document.addEventListener('visibilitychange',onVisibility);
 return {root,stop:()=>preview.stop(),dispose:()=>{document.removeEventListener('visibilitychange',onVisibility);preview.stop();}};
}
