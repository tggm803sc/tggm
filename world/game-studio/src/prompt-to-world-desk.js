/** Prompt-to-World desk is mounted ONLY by disposable Studio editor host. */
import {compileWorldPrompt,validateEditedPrompt,PROMPT_EXAMPLE} from './prompt-to-world.js';
const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
const button=(label,callback)=>{const el=make('button',label);el.type='button';el.className='w-btn';el.addEventListener('click',callback);return el;};
export function mountPromptToWorldDesk({getContext,stageRoom,previewRoom}){
 const panel=make('details');panel.className='w-build-catalog-inspector';panel.setAttribute('aria-label','TGG Prompt-to-World review');
 panel.append(make('summary','TGG Prompt-to-World · disposable scene compiler'),
  make('p','One bounded prompt selects real existing Family House furnishing pockets, original catalog pieces, whole-unit finishes, swatches and a disposable budget. This deterministic compiler is not a general generative AI or new game engine.'));
 const prompt=make('textarea');prompt.rows=3;prompt.maxLength=240;prompt.value=PROMPT_EXAMPLE;
 prompt.setAttribute('aria-label','Prompt-to-World request');
 const help=make('p','Example: '+PROMPT_EXAMPLE+'. Items: chair, stool, side table, sofa, fridge, TV, rug, floor lamp, monitor stand, framed art, or exact catalog ID. Optional swatch clause. No removals.');
 const output=make('textarea');output.rows=7;output.maxLength=16000;output.setAttribute('aria-label','Editable prompt layout JSON');output.spellcheck=false;
 const info=make('div');info.setAttribute('aria-label','Prompt-to-World plan');
 const status=make('p');status.setAttribute('aria-label','Prompt-to-World status');status.setAttribute('role','status');
 let plan=null,approvedText=null,lastDraft=null,applying=false,disposed=false;
 const signature=()=>JSON.stringify(getContext().room);
 function clearVisual(){previewRoom(null);approvedText=null;apply.disabled=true;}
 function clearPlan(message='Prompt changed. Compile again.'){
  clearVisual();plan=null;output.value='';info.replaceChildren();status.textContent=message;verify.disabled=true;
 }
 function showPlan(){
  const p=plan;
  info.replaceChildren(make('p','Pocket: '+p.zoneId+' · '+p.added.length+' original catalog piece(s) · $'+p.cost+' of $'+p.budget+' disposable prompt budget.'),
   make('p','Catalog: '+p.added.map(a=>a.catalogId).join(', ')),
   ...p.tasks.map(t=>make('p',t.status+' · '+t.detail)),
   make('p','Source: '+Object.values(p.sourcePaths).join(' · ')));
 }
 function showPreview(room){
  previewRoom(room,plan.zoneId);
  approvedText=output.value;apply.disabled=false;
 }
 function compile(){
  clearVisual();plan=null;info.replaceChildren();output.value='';verify.disabled=true;
  try{
   const context=getContext();
   if(!context.valid)throw Error(context.reason||'Resolve existing draft first.');
   const result=compileWorldPrompt(prompt.value,context);
   if(!result.ok)throw Error(result.reason);
   plan=result.plan;lastDraft=signature();output.value=JSON.stringify(plan.room,null,2);showPlan();verify.disabled=false;
   showPreview(plan.room);
   status.textContent='Unapplied 3D preview ready. Edit JSON positions/swatches/finishes, validate, then explicitly Apply to disposable editor draft.';
  }catch(err){clearPlan('Prompt refused: '+err.message);}
 }
 function validate(){
  clearVisual();
  try{
   if(!plan)throw Error('Compile a prompt first.');
   const context=getContext();
   const result=validateEditedPrompt(plan,output.value,context);
   if(!result.ok)throw Error(result.reason);
   if(!context.valid)throw Error(context.reason||'Current draft is invalid.');
   showPreview(result.room);
   status.textContent='Edited layout validated. Unapplied 3D preview ready; apply only to disposable editor draft.';
  }catch(err){status.textContent='Edited layout refused: '+err.message;}
 }
 function stage(){
  try{
   if(!plan||approvedText!==output.value)throw Error('Validate the current layout before Apply.');
   const context=getContext();const result=validateEditedPrompt(plan,output.value,context);
   if(!result.ok)throw Error(result.reason);
   applying=true;const staged=stageRoom(result.room,lastDraft);
   if(!staged.ok)throw Error(staged.reason);
   clearVisual();plan=null;verify.disabled=true;output.value='';info.replaceChildren();
   status.textContent='Prompt layout applied to disposable editor draft. Undo / Redo available. No career or production save changed.';
  }catch(err){clearVisual();status.textContent='Apply refused: '+err.message;}
  finally{applying=false;}
 }
 const compileBtn=button('Compile prompt and preview 3D',compile);
 const verify=button('Validate edited prompt layout',validate),apply=button('Apply prompt layout to disposable editor',stage);
 verify.disabled=apply.disabled=true;
 prompt.addEventListener('input',()=>clearPlan());
 output.addEventListener('input',()=>{clearVisual();status.textContent='Edited layout not validated. Preview cleared; validate before Apply.';});
 panel.addEventListener('toggle',()=>{if(!panel.open&&plan){clearVisual();status.textContent='Preview cleared while closed. Validate layout again to preview.';}});
 panel.append(help,prompt,compileBtn,info,output,verify,apply,status);
 return {panel,refresh(){
  if(disposed||applying||!plan)return;
  if(signature()!==lastDraft)clearPlan('Editor draft changed. Compile again; stale preview cleared.');
 },dispose(){disposed=true;clearVisual();}};
}
