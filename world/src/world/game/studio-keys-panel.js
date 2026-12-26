import {h} from '../../ui/dom.js';
import {createKeysAudition,KEYBOARD_NOTES,KEY_NAMES,KEY_CODES,KEY_PRESETS} from '../studio-keys.js';

/** An independent audition rack inside the existing studio console. */
export function createStudioKeysPanel({canEnable=()=>true,beforeEnable=()=>{}}={}){
 const summary=h('summary',{text:'TGG SOUND LAB · Keys'});
 const status=h('p',{class:'w-console-hint','aria-live':'polite',text:'Off · choose Enable keys to audition original notes locally.'});
 const enable=h('button',{class:'w-btn',type:'button',text:'Enable keys'});
 const stop=h('button',{class:'w-btn',type:'button',text:'Stop keys',disabled:true});
 const preset=h('select',{'aria-label':'Keys preset'},...Object.entries(KEY_PRESETS).map(([id,p])=>h('option',{value:id,text:p.label})));
 const knob=(label,min,max,value)=>h('input',{type:'range',min:String(min),max:String(max),step:'.05',value:String(value),'aria-label':label});
 const volume=knob('Keys volume',0,1,.45),tone=knob('Keys tone',.5,1.5,1);
 const grid=h('div',{role:'group','aria-label':'Play notes with pointer, touch or computer keyboard'});
 Object.assign(grid.style,{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(36px,1fr))',gap:'3px',margin:'8px 0'});
 const keys=KEYBOARD_NOTES.map((n,i)=>{
  const b=h('button',{type:'button','aria-label':'Play '+KEY_NAMES[i], 'aria-pressed':'false',class:'w-btn','data-tgg-keys-note':'',text:KEY_NAMES[i]+' · '+KEY_CODES[i].toUpperCase()});
  Object.assign(b.style,{minWidth:'0',height:'50px',padding:'2px',fontSize:'10px',touchAction:'none',borderRadius:'3px',fontWeight:'bold',background:KEY_NAMES[i].includes('♯')?'#242b3c':'#e7e6e2',color:KEY_NAMES[i].includes('♯')?'#fff':'#171b22'});
  b.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();b.focus();b.setPointerCapture(e.pointerId);voice.noteOn('p'+e.pointerId,n);});
  for(const name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,e=>voice.noteOff('p'+e.pointerId));
  b.addEventListener('tgg-studio-key-hold',()=>{if(root.open&&document.activeElement===b)voice.noteOn('pad',n);});
  b.addEventListener('tgg-studio-key-release',()=>voice.noteOff('pad'));
  b.addEventListener('blur',()=>voice.noteOff('pad'));
  // Screen-reader generated activation does not have a pointer or held key.
  b.addEventListener('click',e=>{if(e.detail===0&&voice.noteOn('activation'+n,n))setTimeout(()=>voice.noteOff('activation'+n),160);});
  grid.appendChild(b);return b;
 });
 const root=h('details',{class:'w-console-rack','aria-label':'TGG Sound Lab Keys','data-tgg-keys-rack':''},summary,
  h('div',{class:'w-console-rack-head'},h('strong',{text:'Original local synthesizer'}),h('span',{class:'w-kicker',text:'audition only · no recording'})),
  h('p',{class:'w-console-hint',text:'Controller: D-pad selects controls and notes. A holds a key, release A to stop. Left/right adjusts presets and sliders. B leaves the console.'}),
  h('div',{class:'w-console-tuning-row'},enable,stop,h('label',{},h('span',{text:'Preset'}),preset)),
  h('div',{class:'w-console-tuning-row'},h('label',{class:'w-console-slider'},h('span',{text:'Volume'}),volume),h('label',{class:'w-console-slider'},h('span',{text:'Tone'}),tone)),
  grid,status);
 const voice=createKeysAudition({onState:s=>{
  enable.setAttribute('aria-disabled',String(s.enabled||s.starting));stop.disabled=!s.enabled&&!s.starting;
  root.dataset.keysEnabled=String(s.enabled);
  root.dataset.activeNotes=String(s.notes.length);
  for(let i=0;i<keys.length;i++){
   const active=s.notes.includes(KEYBOARD_NOTES[i]);keys[i].setAttribute('aria-pressed',String(active));
   keys[i].style.outline=active?'3px solid #4ee1bd':'';
  }
  status.textContent=s.starting?'Starting local audio…':s.enabled?'Keys ready · '+s.notes.length+' held · up to 4 voices.':'Off · no notes sounding.';
 }});
 root.dataset.keysEnabled='false';root.dataset.activeNotes='0';
 enable.onclick=async()=>{
  if(voice.state().enabled||voice.state().starting)return;
  if(!canEnable()){status.textContent='Stop other console audio or microphone before enabling keys.';return;}
  beforeEnable();
  if(!await voice.enable())status.textContent='Local audio did not start. If your browser requires a direct gesture, use Enable keys with touch or mouse. No notes started.';
 };
 stop.onclick=()=>voice.stop();preset.onchange=()=>voice.setPreset(preset.value);volume.oninput=()=>voice.setLevel(volume.value);tone.oninput=()=>voice.setCutoff(tone.value);
 const keyboardNote=e=>{const i=KEY_CODES.indexOf(e.key.toLowerCase());if(i>=0)return KEYBOARD_NOTES[i];if(e.key==='Enter'||e.key===' '){const j=keys.indexOf(e.target);return KEYBOARD_NOTES[j];}};
 const down=e=>{
  if(!grid.contains(e.target)||e.ctrlKey||e.altKey||e.metaKey)return;
  const n=keyboardNote(e);if(n===undefined)return;
  e.preventDefault();e.stopPropagation();if(!e.repeat)voice.noteOn('k'+e.code,n);
 };
 const up=e=>{if(!grid.contains(e.target)||keyboardNote(e)===undefined)return;e.preventDefault();e.stopPropagation();voice.noteOff('k'+e.code);};
 grid.addEventListener('keydown',down);grid.addEventListener('keyup',up);
 const blur=()=>voice.stop(),visibility=()=>{if(document.hidden)blur();};
 root.addEventListener('tgg-studio-keys-disarm',blur);
 root.addEventListener('toggle',()=>{if(!root.open)blur();});
 root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget))blur();});
 window.addEventListener('blur',blur);document.addEventListener('visibilitychange',visibility);
 return {root,stop:blur,dispose(){window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',visibility);voice.dispose();}};
}
