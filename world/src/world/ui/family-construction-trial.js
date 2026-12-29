/** The existing Build/Buy modal owns this temporary structural design mode.
 * It has its own bounded history, never passes a structural document into the
 * furniture economy, and never persists even when a disposable QA walk begins. */
import { buildBuyHistory } from './build-buy-history.js';
import { FINISHES } from '../builder/lot-construction.js';
import { DEFAULT_TRIAL } from '../game/family-structural-trial.js';
const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
export function mountFamilyConstructionTrial({trial,onClose,onCamera,onWalk,btn}){
 const panel=make('section');panel.className='w-build-shelf';panel.hidden=true;
 panel.setAttribute('aria-label','Construction trial editor');
 const state=make('p');state.setAttribute('role','status');
 const hint=make('p','Front-lawn sample room only. This does not enlarge, replace or save any authored house room. Choose dimensions, door side, window and finishes. The real game is paused during design.');
 panel.append(make('h3','Construction trial · session only'),hint);
 let config={...DEFAULT_TRIAL},history=buildBuyHistory(config,20),mounted=false;
 const fields={};
 function select(key,label,choices){
  const input=make('select');input.setAttribute('aria-label',label);
  for(const [value,text] of choices){const o=make('option',text);o.value=value;input.append(o);}
  fields[key]=input;input.addEventListener('change',()=>stage({...config,[key]:['width','depth'].includes(key)?Number(input.value):key==='window'?input.value==='yes':input.value}));
  const line=make('label',label+' ');line.append(input);panel.append(line);
 }
 select('width','Trial room width',[[2,'2 metres'],[3,'3 metres']]);
 select('depth','Trial room depth',[[2,'2 metres'],[3,'3 metres'],[4,'4 metres']]);
 select('door','Trial doorway side',[['north','House-facing side'],['south','Street-facing side']]);
 select('window','Trial opposite window',[['yes','Window'],['no','Solid wall']]);
 select('wall','Trial wall finish',FINISHES.filter(x=>x.kind==='wall').map(x=>[x.id,x.label]));
 select('floor','Trial floor finish',FINISHES.filter(x=>x.kind==='floor').map(x=>[x.id,x.label]));
 const undo=btn('Undo trial edit',()=>restore('undo')),redo=btn('Redo trial edit',()=>restore('redo'));
 const reset=btn('Reset trial',()=>stage({...DEFAULT_TRIAL}));
 const restoreControls=()=>{for(const [key,input] of Object.entries(fields))input.value=key==='window'?(config.window?'yes':'no'):String(config[key]);undo.disabled=!history.canUndo;redo.disabled=!history.canRedo;};
 function report(result){state.textContent=result.ok?result.area+' m² · existing capsule entry and exit verified ('+result.route.substeps+' steps) · no charge or save.':result.reason;}
 function stage(next,remember=true){
  const result=trial.stage(next);report(result);
  if(result.ok){config=remember?history.stage(next):next;
   onCamera?.({x:result.origin.x+next.width/2,z:16+next.depth/2});}
  restoreControls();return result;
 }
 function restore(way){
  const next=history[way](),result=stage(next,false);
  if(!result.ok){history[way==='undo'?'redo':'undo']();restoreControls();}
 }
 const validate=btn('Validate trial',()=>report(trial.revalidate()));
 const resume=btn('Validate and resume original house',()=>{
  const result=trial.revalidate();report(result);if(result.ok)onClose();
 });
 const discard=btn('Discard trial and resume',()=>onClose());
 const walk=trial.canWalk?btn('Walk trial (disposable QA only)',()=>{
  const result=trial.walk();report(result);if(result.ok)onWalk();
 }):null;
 const camera=make('div');for(const [id,label] of [['overhead','Trial overhead'],['free','Trial free view'],['orbit','Trial orbit']])camera.append(btn(label,()=>onCamera?.(id)));
 panel.append(camera,undo,redo,reset,validate,resume,discard,...(walk?[walk]:[]),state);
 return {panel,
  open(){panel.hidden=false;if(!mounted){mounted=true;config={...DEFAULT_TRIAL};history=buildBuyHistory(config,20);stage({...DEFAULT_TRIAL},false);}return config;},
  dispose(){panel.hidden=true;mounted=false;},
  onKey(key,shift){if(key==='z'||key==='y'){restore(key==='y'||shift?'redo':'undo');return true;}return false;},
 };
}
