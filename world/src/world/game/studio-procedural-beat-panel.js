import { h } from '../../ui/dom.js';
import { createProceduralPreview, PREVIEW_STEMS, DEFAULT_PREVIEW_BPM, DEFAULT_STEM_LEVELS } from '../studio-procedural-beat.js';

/** Local preview beside the actual console. No imported beat, take, bounce or
 * release is altered. A user click starts playback; visibility loss stops it. */
export function createProceduralBeatPanel({canPlay=()=>true}={}){
 const status=h('p',{class:'w-console-hint','aria-live':'polite',text:'Original loop preview only. Press Play to hear the six synthesized stems.'});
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
 const stemLabels={kick:'Kick',snare:'Snare',hat:'Hi-hat',bass_808:'808 bass',lead:'Lead',synth_pad:'Synth pad'};
 const controls=PREVIEW_STEMS.map(id=>h('div',{class:'w-console-tuning-row'},
  level(stemLabels[id]+' level',DEFAULT_STEM_LEVELS[id],value=>preview.setVolume(id,value)),
  h('label',{},h('input',{type:'checkbox','aria-label':'Mute '+stemLabels[id],onchange:e=>preview.setMute(id,e.target.checked)}),
   h('span',{text:'Mute '+stemLabels[id]}))));
 let downloadUrl=null;
 const exportBtn=h('button',{class:'w-btn',type:'button',text:'Export preview WAV',onclick:()=>{
  try{
   const bytes=preview.exportWav(bpm.value);
   if(downloadUrl)URL.revokeObjectURL(downloadUrl);
   downloadUrl=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
   const link=h('a',{href:downloadUrl,download:'tgg-original-beat.wav'});
   root.appendChild(link);link.click();link.remove();
   status.textContent='Four-bar preview WAV exported locally. Not a career release.';
  }catch{status.textContent='Could not export this preview.';}
 }});
 const stepGrid=h('details',{},h('summary',{text:'Edit 16-step pattern'}),
  ...PREVIEW_STEMS.map(id=>h('div',{class:'w-console-tuning-row'},h('strong',{text:stemLabels[id]}),
   ...Array.from({length:16},(_,i)=>{
    const button=h('button',{class:'w-btn',type:'button',text:String(i+1),'aria-label':stemLabels[id]+' step '+(i+1),
     'aria-pressed':String(preview.pattern[id][i]),onclick:()=>{
      const next=!preview.pattern[id][i];preview.setStep(id,i,next);
      button.setAttribute('aria-pressed',String(next));button.classList.toggle('on',next);
      status.textContent='Pattern updated. Press Play to hear it.';
     }});
    button.classList.toggle('on',preview.pattern[id][i]);return button;
   }))));
 const root=h('section',{class:'w-console-rack','aria-label':'Original procedural beat preview'},
  h('div',{class:'w-console-rack-head'},h('strong',{text:'TGG ORIGINAL BEAT LAB'}),h('span',{class:'w-kicker',text:'preview only · no samples'})),
  h('div',{class:'w-console-tuning-row'},play,stop,exportBtn,h('label',{},h('span',{text:'Preview BPM'}),bpm),level('Preview master level',.65,v=>preview.setMaster(v))),
  h('div',{class:'w-console-sliders'},...controls),stepGrid,status);
 const onVisibility=()=>{if(document.hidden)preview.stop();};
 document.addEventListener('visibilitychange',onVisibility);
 return {root,stop:()=>preview.stop(),dispose:()=>{document.removeEventListener('visibilitychange',onVisibility);preview.stop();if(downloadUrl)URL.revokeObjectURL(downloadUrl);}};
}
