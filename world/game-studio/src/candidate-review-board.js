import {SAVE_KEY} from '../../src/world/save.js';
import {REVIEW_KEY,REVIEW_CHECKS,isSha,isLocalReviewOrigin,draftBuildEvidence,privatePackageEvidence,confirmServedWorld,safeReviewLaunch,blankReview,readReview,reviewSummary,comparePair} from './candidate-review-domain.mjs';
import './candidate-review-board.css';

export function mountCandidateReviewBoard(root,desk){
 const section=root.createElement('section');
 section.id='candidate-review';section.className='panel candidate-review';section.setAttribute('aria-labelledby','candidate-review-title');
 desk.after(section);
 const local=isLocalReviewOrigin(root.location.origin);
 section.innerHTML='<div class="section-head"><div><span class="eyebrow">TGG WORLD · PRIVATE CANDIDATE REVIEW</span><h2 id="candidate-review-title">Candidate review board</h2><p>Compare exact revisions, look at the evidence and record what you observed. This does not approve a release or alter careers.</p></div><span class="pill">REVIEW ONLY</span></div>';
 if(!local){
  section.append(Object.assign(root.createElement('p'),{className:'note',textContent:'Private screenshots, current revision, feedback and playable candidate controls are available only in the local Game Studio on loopback.'}));
  return {recordBuild:()=>{}};
 }
 section.insertAdjacentHTML('beforeend',`
 <div class="candidate-review-grid">
 <article class="review-card"><span class="eyebrow">CURRENT · OWNER OBSERVED</span><h3 id="review-current-sha">Unknown</h3><p>Enter the exact revision observed in the current build receipt. This board cannot inspect a running game elsewhere.</p>
 <label>Current exact Git SHA<input id="review-current-input" maxlength="40" autocomplete="off" spellcheck="false" placeholder="40-character commit SHA"></label><button type="button" class="button secondary" id="review-current-confirm">Record observed current SHA</button></article>
 <article class="review-card"><span class="eyebrow">CANDIDATE · EVIDENCE</span><h3 id="review-candidate-sha">Not checked</h3><p id="review-candidate-evidence">Use Check exact draft above, or select the existing local QA package's BUILD.json.</p>
 <label>Review package BUILD.json<input id="review-package-file" type="file" accept=".json,application/json"></label><p id="review-package-status" class="note">No matching local disposable package selected.</p>
 <a id="review-open-candidate" class="button primary" hidden target="_blank" rel="noopener noreferrer">Open this private QA candidate</a>
 <p id="review-launch-state" class="note">Playable link held until exact compiled QA package identity matches.</p></article></div>
 <h3>Before / after evidence · selected images stay in this tab</h3>
 <div class="candidate-review-grid" aria-label="Before and after selected evidence">
 <figure class="review-frame"><figcaption>Before · current exact revision</figcaption><img id="review-before-image" alt="Selected before screenshot" hidden><p class="note" id="review-before-label">No before image selected.</p><label>Select local before image<input id="review-before-file" type="file" accept="image/png,image/jpeg,image/webp" disabled></label></figure>
 <figure class="review-frame"><figcaption>After · candidate exact revision</figcaption><img id="review-after-image" alt="Selected after screenshot" hidden><p class="note" id="review-after-label">No after image selected.</p><label>Select local after image<input id="review-after-file" type="file" accept="image/png,image/jpeg,image/webp" disabled></label></figure></div>
 <label>Concise change list · one change per line<textarea id="review-changes" rows="3" maxlength="700" placeholder="What changed? What should be visibly or playably different?"></textarea></label>
 <h3>Actual review checklist</h3><p class="note">Choose Pass or Fail only after observing the actual proof; add a device/route/metric or other check evidence. Missing evidence is held, not passed. A hosted build check alone does not pass these checks.</p>
 <div class="candidate-review-checks" id="review-checks"></div>
 <label>Local feedback<textarea id="review-feedback" rows="3" maxlength="1200" placeholder="What should stay, what needs correction, what to test next?"></textarea></label>
 <div class="actions"><button type="button" class="button primary" id="review-save">Save review feedback locally</button><button type="button" class="button secondary" id="review-export">Download review notes (metadata only)</button><button type="button" class="button secondary" id="review-clear">Discard local review</button></div>
 <p id="review-status" class="note" role="status" aria-live="polite">No live status or release approval inferred.</p>`);
 const $=sel=>section.querySelector(sel);
 let review=blankReview(),build=null,pkg=null,packageGeneration=0,urls={before:null,after:null},generation={before:0,after:0},downloadUrl=null;
 try{review=readReview(root.defaultView.localStorage.getItem(REVIEW_KEY))||review;}catch{}
 const window=root.defaultView;
 const makeCheck=c=>{
  const item=root.createElement('article');item.className='review-card';
  item.innerHTML='<h4>'+c.title+'</h4><p>'+c.prompt+'</p><label>Observed result<select><option value="not-run">Not run</option><option value="pass">Pass · observed</option><option value="fail">Fail · observed</option><option value="hold">Hold / incomplete</option></select></label><label>Evidence<textarea rows="2" maxlength="500"></textarea></label>';
  item.dataset.check=c.id;$('#review-checks').append(item);
 };
 REVIEW_CHECKS.forEach(makeCheck);
 function clearImage(which){
  generation[which]++;
  if(urls[which])window.URL.revokeObjectURL(urls[which]);urls[which]=null;
  const img=$('#review-'+which+'-image');img.removeAttribute('src');img.hidden=true;
  $('#review-'+which+'-label').textContent='No '+which+' image selected.';
  $('#review-'+which+'-file').value='';
 }
 function setPair(candidate,current,reason){
  const changed=review.candidate?.sha!==candidate?.sha||review.candidate?.pr!==candidate?.pr||review.current!==current;
  review=comparePair(review,candidate,current);
  if(changed){clearImage('before');clearImage('after');$('#review-status').textContent=reason+' · prior comparison notes and images cleared from the active review.';renderNotes();}
 }
 function renderNotes(){
  $('#review-current-input').value=review.current||'';
  $('#review-changes').value=review.changes;$('#review-feedback').value=review.feedback;
  for(const c of REVIEW_CHECKS){const row=section.querySelector('[data-check="'+c.id+'"]');row.querySelector('select').value=review.checks[c.id].status;row.querySelector('textarea').value=review.checks[c.id].evidence;}
 }
 function render(){
  $('#review-current-sha').textContent=review.current||'Unknown — no current runtime receipt';
  $('#review-candidate-sha').textContent=review.candidate?.sha||'Not checked';
  let evidence='No fresh candidate evidence. Saved comparison notes are not a live build receipt.';
  if(build)evidence=build.state==='artifact-found'?'GitHub confirmed a passing exact draft build and unexpired artifact. Gameplay and monitor not checked here.':'Exact draft build status: '+build.state+' · not a verified playable result.';
  if(pkg)evidence+=' Matching local package checkout, compiled disposable save namespace and actual served World identity confirmed; gameplay and ordinary-save behavior still require review.';
  $('#review-candidate-evidence').textContent=evidence;
  const launch=safeReviewLaunch(pkg,build);
  const link=$('#review-open-candidate');link.hidden=!launch;
  if(launch)link.href=launch;else link.removeAttribute('href');
  $('#review-launch-state').textContent=launch?'Same-origin disposable QA game only. Opening it is explicit; this board has not inspected gameplay.':'Link held — exact compiled QA package/receipt required; conflicting GitHub evidence must be resolved.';
  $('#review-before-file').disabled=!review.current;$('#review-after-file').disabled=!review.candidate;
 }
 function captureNotes(){
  review.changes=$('#review-changes').value;review.feedback=$('#review-feedback').value;
  for(const c of REVIEW_CHECKS){const row=section.querySelector('[data-check="'+c.id+'"]');review.checks[c.id]={status:row.querySelector('select').value,evidence:row.querySelector('textarea').value};}
  return reviewSummary(review);
 }
 function recordBuild(value){
  build=draftBuildEvidence(value);
  if(!build){packageGeneration++;pkg=null;$('#review-package-status').textContent='Draft check unavailable. Previous package link held; reselect the exact local QA receipt.';render();return;}
  if(pkg&&(pkg.sha!==build.sha||pkg.pr!==build.pr)){packageGeneration++;pkg=null;$('#review-package-status').textContent='Prior package mismatch. Select the exact current candidate package again.';}
  setPair({sha:build.sha,pr:build.pr},review.current,'Candidate evidence updated');render();
 }
 $('#review-current-confirm').addEventListener('click',()=>{
  const current=$('#review-current-input').value.trim();
  if(!isSha(current)){$('#review-status').textContent='Enter the full 40-character lowercase SHA from the observed current receipt.';return;}
  setPair(review.candidate,current,'Current revision recorded as operator supplied, not remotely observed');render();
 });
 $('#review-package-file').addEventListener('change',async event=>{
  const file=event.target.files?.[0];event.target.value='';const generation=++packageGeneration;
  pkg=null;render();
  try{
   if(!file||file.size>8192)throw Error();
   const data=JSON.parse(await file.text());
   const checkout=typeof __TGG_STUDIO_CHECKOUT__==='undefined'?null:__TGG_STUDIO_CHECKOUT__;
   const found=privatePackageEvidence(data,{origin:root.location.origin,pathname:root.location.pathname,checkout,saveKey:SAVE_KEY,production:import.meta.env.PROD,qaMode:import.meta.env.VITE_TGG_FAMILY_HOUSE_QA==='1'});
   if(!found)throw Error();
   if(build&&(build.sha!==found.sha||build.pr!==found.pr))throw Error();
   // Explicit receipt selection permits only a bounded inert HTML identity read
   // from this exact local origin. No World JS executes or navigation occurs.
   const response=await fetch(found.href,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4000)});
   if(!response.ok||response.url!==found.href||!response.headers.get('content-type')?.startsWith('text/html')||!response.body||Number(response.headers.get('content-length'))>256*1024)throw Error();
   const reader=response.body.getReader();let size=0;const parts=[];
   while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>256*1024){await reader.cancel();throw Error();}parts.push(value);}
   const text=new TextDecoder().decode(await new Blob(parts).arrayBuffer());
   const confirmed=confirmServedWorld(found,text);
   if(generation!==packageGeneration)return;
   if(!confirmed||build&&(build.sha!==found.sha||build.pr!==found.pr))throw Error();
   pkg=confirmed;setPair({sha:found.sha,pr:found.pr},review.current,'Local packaged candidate and served World identity matched');
   $('#review-package-status').textContent='Exact BUILD.json, compiled clean checkout, and served World QA markers match.';
  }catch{if(generation!==packageGeneration)return;$('#review-package-status').textContent='HOLD: selected receipt is missing, mismatched, or this Studio is not the exact packaged disposable QA build.';}
  render();
 });
 async function imageOkay(file){
  if(!file||file.size<12||file.size>8*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))return false;
  const h=new Uint8Array(await file.slice(0,12).arrayBuffer());
  return file.type==='image/png'?h[0]===137&&h[1]===80&&h[2]===78&&h[3]===71&&h[4]===13&&h[5]===10&&h[6]===26&&h[7]===10:
    file.type==='image/jpeg'?h[0]===255&&h[1]===216&&h[2]===255:
    h[0]===82&&h[1]===73&&h[2]===70&&h[3]===70&&h[8]===87&&h[9]===69&&h[10]===66&&h[11]===80;
 }
 for(const which of ['before','after']){
  $('#review-'+which+'-file').addEventListener('change',async event=>{
   const file=event.target.files?.[0];clearImage(which);const ticket=generation[which],ref=which==='before'?review.current:review.candidate?.sha;
   try{
    const okay=await imageOkay(file);if(ticket!==generation[which])return;
    if(!ref||!okay){$('#review-status').textContent='Image held: select a valid PNG, JPEG or WebP under 8 MiB for the exact revision.';return;}
    urls[which]=window.URL.createObjectURL(file);const img=$('#review-'+which+'-image');img.src=urls[which];img.hidden=false;
    $('#review-'+which+'-label').textContent='Selected local image for '+ref.slice(0,12)+' · not independently verified.';
   }catch{$('#review-status').textContent='Image held: unsupported or unreadable local file.';}
  });
 }
 $('#review-save').addEventListener('click',()=>{
  const result=captureNotes();if(!result||!result.candidate||!result.current){$('#review-status').textContent='Record both exact revisions before saving this comparison.';return;}
  try{window.localStorage.setItem(REVIEW_KEY,JSON.stringify(result));review=result;renderNotes();$('#review-status').textContent='Comparison notes saved on this local origin. Private images and launch information were not stored.';}
  catch{$('#review-status').textContent='Local feedback storage is unavailable. Use the metadata-only download.';}
 });
 $('#review-export').addEventListener('click',()=>{
  const result=captureNotes();if(!result||!result.candidate||!result.current){$('#review-status').textContent='Record both exact revisions before exporting this comparison.';return;}
  if(downloadUrl)window.URL.revokeObjectURL(downloadUrl);
  downloadUrl=window.URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
  const link=root.createElement('a');link.href=downloadUrl;link.download='tgg-review-'+result.candidate.sha.slice(0,12)+'.json';link.click();
  $('#review-status').textContent='Downloaded review metadata only. No private images, preview URL, release or save data.';
 });
 $('#review-clear').addEventListener('click',()=>{
  review=blankReview();build=null;pkg=null;packageGeneration++;clearImage('before');clearImage('after');
  try{window.localStorage.removeItem(REVIEW_KEY);}catch{}
  $('#review-package-status').textContent='No matching local disposable package selected.';renderNotes();render();
  $('#review-status').textContent='Local review discarded; no career data changed.';
 });
 window.addEventListener('pagehide',()=>{clearImage('before');clearImage('after');if(downloadUrl)window.URL.revokeObjectURL(downloadUrl);});
 renderNotes();render();return {recordBuild};
}
