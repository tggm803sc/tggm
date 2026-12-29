import {SAVE_KEY} from '../../src/world/save.js';
import {REVIEW_KEY,REVIEW_CHECKS,isSha,isLocalReviewOrigin,draftBuildEvidence,privatePackageEvidence,confirmServedWorld,safeReviewLaunch,blankReview,readReview,reviewSummary,comparePair} from './candidate-review-domain.mjs';
import './candidate-review-board.css';
import {mountReviewTimeline} from './review-timeline.js';
import {REFERENCE_URL} from './review-timeline-domain.mjs';

export function mountCandidateReviewBoard(root,desk){
 const section=root.createElement('section');
 section.id='candidate-review';section.className='panel candidate-review';section.setAttribute('aria-labelledby','candidate-review-title');
 desk.after(section);
 const local=isLocalReviewOrigin(root.location.origin);
 section.innerHTML='<div class="section-head"><div><span class="eyebrow">TGG WORLD · PRIVATE CANDIDATE REVIEW</span><h2 id="candidate-review-title">Candidate review board</h2><p>Compare exact revisions, look at the evidence and record what you observed. This does not approve a release or alter careers.</p></div><span class="pill">REVIEW ONLY</span></div>';
 if(!local){
  section.append(Object.assign(root.createElement('p'),{className:'note',textContent:'Private screenshots, current revision, feedback and playable candidate controls are available only in the local Game Studio on loopback.'}));
  return {recordBuild:()=>{},setBacklog:()=>{}};
 }
 section.insertAdjacentHTML('beforeend',`
 <div class="candidate-review-grid">
 <article class="review-card"><span class="eyebrow">CURRENT · OWNER OBSERVED</span><h3 id="review-current-sha">Unknown</h3><p>Enter the exact revision observed in the current build receipt. This board cannot inspect a running game elsewhere.</p>
 <label>Current exact Git SHA<input id="review-current-input" maxlength="40" autocomplete="off" spellcheck="false" placeholder="40-character commit SHA"></label><button type="button" class="button secondary" id="review-current-confirm">Record observed current SHA</button></article>
 <article class="review-card"><span class="eyebrow">CANDIDATE · EVIDENCE</span><h3 id="review-candidate-sha">Not checked</h3><p id="review-candidate-evidence">Use Check exact draft above, or select the existing local QA package's BUILD.json.</p>
 <label>Review package BUILD.json<input id="review-package-file" type="file" accept=".json,application/json"></label><p id="review-package-status" class="note">No matching local disposable package selected.</p>
 <a id="review-open-candidate" class="button primary" hidden target="_blank" rel="noopener noreferrer">Open this private QA candidate</a>
 <p id="review-launch-state" class="note">Playable link held until exact compiled QA package identity matches.</p></article></div>
 <div class="review-toolbar"><span class="eyebrow">LOCAL ONLY · REFERENCE &amp; GAME REVIEW</span><button type="button" class="button secondary" id="review-fullscreen">Fullscreen review</button></div>
 <div class="candidate-review-grid review-matchup">
 <article class="review-card"><span class="eyebrow">REFERENCE · ORIGINAL VIDEO</span><h3>Reference view</h3><p>Open the supplied YouTube video in its own tab and use split screen beside the game. Playback and sound are yours to control. Nothing is embedded, downloaded, copied or automatically loaded here.</p><a id="review-reference" class="button secondary" target="_blank" rel="noopener noreferrer" href="${REFERENCE_URL}">Open reference on YouTube ↗</a></article>
 <article class="review-card"><span class="eyebrow">PRIVATE QA GAME · EXACT REVISION</span><h3 id="review-matchup-sha">No matching candidate</h3><p id="review-matchup-state">No verified playable package; no live monitor view inferred.</p><img id="review-matchup-image" alt="Selected candidate after screenshot, not a live render" hidden><a id="review-matchup-open" class="button primary" target="_blank" rel="noopener noreferrer" hidden>Open verified disposable candidate ↗</a><p class="note" id="review-latest-time">No received exact result.</p><p class="note">Use actual in-game room/editor controls in the separate game tab. No invented camera shortcuts or forced game reloads.</p></article></div>
 <p class="note" id="review-latest">No newer exact candidate observed.</p><button type="button" class="button secondary" id="review-switch" hidden>Review latest exact revision (keep prior notes)</button>
 <details id="review-history"><summary>Previous comparison feedback · local metadata</summary><div id="review-history-items"></div><button type="button" class="button secondary" id="review-clear-history">Clear previous feedback</button></details>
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
 let review=blankReview(),build=null,pkg=null,packageGeneration=0,urls={before:null,after:null},generation={before:0,after:0},downloadUrl=null,latest=null,latestPublic=null,pendingBuild=null,archives=[];
 const historyKey=REVIEW_KEY+'-history';
 let buildRunId=null,pendingBuildRunId=null;
 try{review=readReview(root.defaultView.localStorage.getItem(REVIEW_KEY))||review;
 const saved=JSON.parse(root.defaultView.localStorage.getItem(historyKey)||'[]');if(Array.isArray(saved))archives=saved.slice(-8).map(x=>readReview(JSON.stringify(x))).filter(Boolean);
 }catch{}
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
  if(which==='after'){const mirror=$('#review-matchup-image');mirror.removeAttribute('src');mirror.hidden=true;}
  $('#review-'+which+'-label').textContent='No '+which+' image selected.';
  $('#review-'+which+'-file').value='';
 }
 function setPair(candidate,current,reason){
  const changed=review.candidate?.sha!==candidate?.sha||review.candidate?.pr!==candidate?.pr||review.current!==current;
  if(changed)archiveActive();
  review=comparePair(review,candidate,current);
  if(changed){clearImage('before');clearImage('after');$('#review-status').textContent=reason+' · previous feedback preserved in local comparison history; images require selection for this exact pair.';renderNotes();renderArchives();}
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
  const newer=review.candidate&&[latest,latestPublic].some(x=>x&&x.sha!==review.candidate.sha&&x.pr===review.candidate.pr);
  const changedPreview=latestPublic&&review.candidate&&latestPublic.sha===review.candidate.sha&&latestPublic.pr===review.candidate.pr&&latestPublic.preview&&(latestPublic.preview.state!=='passed'||(buildRunId!==null&&String(buildRunId)!==latestPublic.preview.id));
  const launch=newer||changedPreview?null:safeReviewLaunch(pkg,build);
  const link=$('#review-open-candidate');link.hidden=!launch;
  if(launch)link.href=launch;else link.removeAttribute('href');
  const mirror=$('#review-matchup-open');mirror.hidden=!launch;if(launch)mirror.href=launch;else mirror.removeAttribute('href');
  $('#review-matchup-sha').textContent=review.candidate?.sha||'No matching candidate';
  $('#review-matchup-state').textContent=launch?'Exact disposable QA World identity matched · user-controlled open. Not a live monitor feed.':'No matching private playable link. Current game remains unchanged.';
  const different=latest&&(latest.sha!==review.candidate?.sha||(latest.pr!==null&&latest.pr!==review.candidate?.pr));
  $('#review-latest').textContent=latest?(different?'New exact candidate observed: '+latest.sha+' · your active comparison and feedback remain pinned.':'Latest receipt refers to active exact candidate: '+latest.sha):'No newer exact candidate observed.';
  $('#review-switch').hidden=!different||!latest?.pr;
  $('#review-latest-time').textContent=latest?'Receipt source: '+latest.source+' · '+new Date(latest.at).toLocaleString():'No received exact result.';
  $('#review-launch-state').textContent=launch?'Same-origin disposable QA game only. Opening it is explicit; this board has not inspected gameplay.':'Link held — exact compiled QA package/receipt required; conflicting GitHub evidence must be resolved.';
  $('#review-before-file').disabled=!review.current;$('#review-after-file').disabled=!review.candidate;
 }
 function captureNotes(){
  review.changes=$('#review-changes').value;review.feedback=$('#review-feedback').value;
  for(const c of REVIEW_CHECKS){const row=section.querySelector('[data-check="'+c.id+'"]');review.checks[c.id]={status:row.querySelector('select').value,evidence:row.querySelector('textarea').value};}
  return reviewSummary(review);
 }
 function archiveActive(){
  const data=captureNotes();if(!data||(!data.candidate&&!data.current&&!data.changes&&!data.feedback))return;
  const existing=archives.findIndex(x=>x.candidate?.sha===data.candidate?.sha&&x.current===data.current);
  if(existing>=0)archives.splice(existing,1);archives.push(data);archives=archives.slice(-8);
  try{window.localStorage.setItem(historyKey,JSON.stringify(archives));}catch{}
 }
 function renderArchives(){
  const el=$('#review-history-items');el.replaceChildren();
  for(const data of archives.slice().reverse()){
   const note=root.createElement('details'),summary=root.createElement('summary'),content=root.createElement('pre');
   summary.textContent=(data.candidate?.sha||'Unbound draft')+' compared with '+(data.current||'unknown');
   content.textContent=JSON.stringify(data,null,2);content.style.whiteSpace='pre-wrap';content.style.overflowWrap='anywhere';
   note.append(summary,content);el.append(note);
  }
  if(!archives.length)el.textContent='No previous comparison notes.';
 }
 function observeLatest(snapshot){
  if(!snapshot||!isSha(snapshot.sha))return;
  latest={sha:snapshot.sha,pr:snapshot.pr??null,source:snapshot.source,at:snapshot.at,preview:snapshot.rows?.find(row=>row.workflowPath==='.github/workflows/tgg-live-preview.yml')||null};
  if(snapshot.source==='GitHub exact workflow'||snapshot.source==='Existing Build Desk check')latestPublic=latest;
  // Only status text/links change automatically, never active form inputs,
  // screenshot objects, scroll, game state or comparison notes.
  render();
 }
 const timeline=mountReviewTimeline(root,section,{onLatest:observeLatest});
 function recordBuild(value){
  const found=draftBuildEvidence(value);
  if(!found){packageGeneration++;pkg=null;build=null;buildRunId=null;$('#review-package-status').textContent='Draft check unavailable. Previous package link held; reselect the exact local QA receipt.';render();return;}
  observeLatest({sha:found.sha,pr:found.pr,source:'Existing Build Desk check',at:new Date().toISOString()});
  if(review.candidate&&(review.candidate.sha!==found.sha||review.candidate.pr!==found.pr)){
   pendingBuild=found;pendingBuildRunId=found.state==='artifact-found'?value.run:null;$('#review-status').textContent='New exact candidate received. Active feedback preserved; choose Review latest to switch.';
   render();timeline.watch(found.pr,false);return;
  }
  build=found;buildRunId=found.state==='artifact-found'?value.run:null;pendingBuild=null;pendingBuildRunId=null;
  if(pkg&&(pkg.sha!==build.sha||pkg.pr!==build.pr)){packageGeneration++;pkg=null;$('#review-package-status').textContent='Prior package mismatch. Select the exact current candidate package again.';}
  setPair({sha:build.sha,pr:build.pr},review.current,'Candidate evidence updated');render();timeline.watch(found.pr,false);
 }
 $('#review-switch').onclick=()=>{
  if(!latest?.pr||latest.sha===review.candidate?.sha&&latest.pr===review.candidate?.pr)return;
  packageGeneration++;pkg=null;$('#review-package-status').textContent='Select this new exact candidate’s disposable package; no link inferred.';
  build=pendingBuild?.sha===latest.sha&&pendingBuild.pr===latest.pr?pendingBuild:null;buildRunId=build?pendingBuildRunId:null;pendingBuild=null;pendingBuildRunId=null;
  setPair({sha:latest.sha,pr:latest.pr},review.current,'Switched explicitly to latest exact revision');render();
 };
 $('#review-clear-history').onclick=()=>{archives=[];try{window.localStorage.removeItem(historyKey);}catch{}renderArchives();};
 $('#review-fullscreen').onclick=async()=>{
  try{if(root.fullscreenElement===section)await root.exitFullscreen();else if(root.fullscreenElement)throw Error('Other fullscreen view active');else await section.requestFullscreen();}
  catch{$('#review-status').textContent='Fullscreen unavailable; use your browser fullscreen manually.';}
 };
 root.addEventListener('fullscreenchange',()=>{$('#review-fullscreen').textContent=root.fullscreenElement===section?'Exit fullscreen review':'Fullscreen review';});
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
    if(which==='after'){const mirror=$('#review-matchup-image');mirror.src=urls[which];mirror.hidden=false;}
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
  review=blankReview();build=null;buildRunId=null;pkg=null;packageGeneration++;latest=null;latestPublic=null;pendingBuild=null;pendingBuildRunId=null;clearImage('before');clearImage('after');
  try{window.localStorage.removeItem(REVIEW_KEY);}catch{}
  $('#review-package-status').textContent='No matching local disposable package selected.';renderNotes();render();
  $('#review-status').textContent='Local review discarded; no career data changed.';
 });
 window.addEventListener('pagehide',()=>{clearImage('before');clearImage('after');if(downloadUrl)window.URL.revokeObjectURL(downloadUrl);});
 renderNotes();renderArchives();render();return {recordBuild,setBacklog:timeline.setBacklog};
}
