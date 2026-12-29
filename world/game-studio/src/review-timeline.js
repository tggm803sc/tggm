import {backlogRows,parseReviewFeed,readExactWorkflowTimeline,trackTimeline} from './review-timeline-domain.mjs';
import './review-timeline.css';

// Read only; existing production backlog, explicit public draft query, and an
// explicitly selected metadata file. No directory scanning, host control,
// queue execution, arbitrary network URLs, or navigation of the active game.
export function mountReviewTimeline(root,section,{onLatest=()=>{},readTimeline=readExactWorkflowTimeline,publicInterval=60_000,fileInterval=2000}={}){
 const win=root.defaultView;
 const panel=root.createElement('section');panel.className='review-timeline';panel.id='review-timeline';panel.setAttribute('aria-labelledby','review-timeline-heading');
 panel.innerHTML=`<div class="section-head"><div><span class="eyebrow">TGG WORLD · RECEIPT TIMELINE</span><h3 id="review-timeline-heading">Live review timeline &amp; task history</h3><p>Only actual recorded work items or received exact-revision evidence. Updates never reload the game, grant control, replace your active comparison or erase feedback.</p></div><button type="button" class="button secondary" id="timeline-pause-all">Pause updates</button></div><p id="timeline-pause-state" class="note">Review updates enabled when an evidence source is explicitly watched.</p>
 <div class="timeline-source"><h4>Public draft workflow receipts</h4><p>Watch only the selected official draft. Actual GitHub workflow state, not gameplay. Public request limits may pause watching.</p>
 <div class="actions"><label>Draft PR<input id="timeline-pr" type="number" min="1" max="999999999" inputmode="numeric" placeholder="Draft PR"></label><button type="button" class="button secondary" id="timeline-watch">Watch public receipts</button><button type="button" class="button secondary" id="timeline-pause" disabled>Pause watch</button></div><p class="note" id="timeline-public-status" role="status">No public draft being watched.</p>
 <div class="timeline-list" id="timeline-public-rows" aria-label="Exact GitHub workflow receipts"></div></div>
 <div class="timeline-source"><h4>Private build / test / walkthrough receipt feed</h4><p>Choose only the worker's exact revision review-feed JSON. If this browser supports a read-only file handle, the same selected file refreshes automatically; otherwise load it when a new receipt arrives. No private path, video or game is fetched.</p>
 <div class="actions"><button type="button" class="button secondary" id="timeline-follow-file">Follow selected local receipt file</button><label>Load receipt once<input id="timeline-local-file" type="file" accept=".json,application/json"></label><button type="button" class="button secondary" id="timeline-stop-file" disabled>Stop file watch</button></div><p class="note" id="timeline-local-status" role="status">No local receipt selected.</p>
 <div class="timeline-list" id="timeline-local-rows" aria-label="Selected exact private test and walkthrough receipts"></div></div>
 <div class="timeline-source"><h4>Existing Studio backlog</h4><p>Actual local production task records. Done is a team-entered planning status, never a hosted or walkthrough pass.</p><div class="timeline-list" id="timeline-backlog" aria-label="Existing recorded production task queue"></div></div>
 <div class="timeline-source"><h4>Observed change history</h4><div class="timeline-list" id="timeline-history" aria-label="Observed receipt status changes"></div></div>
`;
 section.append(panel);
 const $=q=>panel.querySelector(q);
 let history=null,publicTimer=null,fileTimer=null,publicEpoch=0,fileEpoch=0,activePr=null,attempts=0,publicBusy=false,fileBusy=false,watchedHandle=null,lastLocal=null,publicAbort=null,paused=false;
 function renderList(el,rows,empty){
  const scroll=el.scrollTop;
  el.replaceChildren();
  if(!rows.length){const p=root.createElement('p');p.className='note';p.textContent=empty;el.append(p);return;}
  for(const r of rows){
   const a=root.createElement('article');a.className='timeline-row';
   const meta=root.createElement('div'),title=root.createElement('strong'),state=root.createElement('span'),detail=root.createElement('p');
   title.textContent=r.title;state.className='timeline-state';state.textContent=r.state;meta.append(title,state);a.append(meta);
   detail.textContent=[r.sha?'SHA '+r.sha.slice(0,12):'',r.evidence||'',r.reason||'',r.at?new Date(r.at).toLocaleTimeString():''].filter(Boolean).join(' · ');a.append(detail);
   if(r.proof){const proof=root.createElement('small');proof.textContent='Reported rendered frames '+r.proof.renderedFrames+' · save isolation '+(r.proof.saveIsolation?'confirmed in report':'not confirmed')+' · '+r.proof.route;a.append(proof);}
   if(r.source==='GitHub exact workflow'&&/^https:\/\/github\.com\/tggm803sc\/tggm\/actions\/runs\/[1-9][0-9]*$/.test(r.url||'')){const link=root.createElement('a');link.href=r.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open workflow receipt ↗';a.append(link);}
   el.append(a);
  }
  el.scrollTop=scroll;
 }
 const renderHistory=()=>renderList($('#timeline-history'),(history?.events||[]).slice().reverse(),'No exact receipt changes observed yet.');
 function observe(snapshot,element){
  const x=win.scrollX,y=win.scrollY;
  history=trackTimeline(history,snapshot);renderHistory();
  renderList(element,snapshot.rows,'No actual receipts returned for this exact revision.');
  onLatest(snapshot);
  if(win.scrollX!==x||win.scrollY!==y)win.scrollTo(x,y);
 }
 function stopPublic(message='Public receipt watch paused.'){
  publicEpoch++;if(publicTimer!==null)win.clearInterval(publicTimer);publicTimer=null;publicAbort?.abort();publicAbort=null;activePr=null;publicBusy=false;
  $('#timeline-pause').disabled=true;$('#timeline-public-status').textContent=message;
 }
 async function pollPublic(){
  if(paused||activePr===null||publicBusy)return;
  if(attempts>=10){stopPublic('Public request budget reached. Start watch again when needed; last exact receipts remain visible.');return;}
  publicBusy=true;attempts++;const epoch=publicEpoch,pr=activePr;
  try{
   const controller=new AbortController();publicAbort=controller;const timer=win.setTimeout(()=>controller.abort(),9000);
   let snapshot;try{snapshot=await readTimeline(pr,{signal:controller.signal});}finally{win.clearTimeout(timer);}
   if(epoch!==publicEpoch)return;
   observe(snapshot,$('#timeline-public-rows'));
   $('#timeline-public-status').textContent='Exact '+snapshot.sha+' · '+snapshot.rows.length+' actual workflow receipts · checked '+new Date(snapshot.at).toLocaleTimeString()+'.';
  }catch{if(epoch===publicEpoch)stopPublic('Public receipt check unavailable, moved or rate limited. Existing comparison retained; use a local receipt or restart watch.');}
  finally{if(epoch===publicEpoch){publicBusy=false;publicAbort=null;}}
 }
 function watch(pr,immediate=true){
  const value=String(pr??'').trim();if(!/^[1-9][0-9]{0,8}$/.test(value)){stopPublic('Enter a valid official draft PR number.');return;}
  stopPublic();activePr=Number(value);$('#timeline-pr').value=value;attempts=0;$('#timeline-pause').disabled=false;
  $('#timeline-public-status').textContent='Watching exact draft #'+value+' every '+Math.round(publicInterval/1000)+' seconds within a bounded public request budget.';
  publicTimer=win.setInterval(()=>void pollPublic(),publicInterval);
  if(immediate)void pollPublic();
 }
 $('#timeline-watch').onclick=()=>watch($('#timeline-pr').value);
 $('#timeline-pause').onclick=()=>stopPublic();
 function stopFile(message='File watch stopped. Last selected receipt remains visible.'){
  fileEpoch++;if(fileTimer!==null)win.clearInterval(fileTimer);fileTimer=null;watchedHandle=null;fileBusy=false;
  $('#timeline-stop-file').disabled=true;$('#timeline-local-status').textContent=message;
 }
 async function acceptFile(file,epoch){
  if(!file||file.size>64*1024)throw Error('invalid size');
  const snapshot=parseReviewFeed(await file.text());if(epoch!==fileEpoch)return;
  if(!snapshot)throw Error('invalid receipt');
  const signature=JSON.stringify(snapshot);
  if(lastLocal&&Date.parse(snapshot.at)<Date.parse(lastLocal.at))throw Error('older receipt');
  if(lastLocal&&snapshot.at===lastLocal.at){if(signature!==lastLocal.signature)throw Error('changed same timestamp');$('#timeline-local-status').textContent='Same exact worker-reported receipt '+snapshot.sha+' · checked '+new Date().toLocaleTimeString()+' · no new recorded change.';return;}
  lastLocal={at:snapshot.at,signature};observe(snapshot,$('#timeline-local-rows'));
  const age=Math.max(0,Math.round((Date.now()-Date.parse(snapshot.at))/1000));
  $('#timeline-local-status').textContent='Selected worker-reported exact '+snapshot.sha+' · '+snapshot.rows.length+' recorded items · receipt age '+age+'s. Not independently authenticated or live monitor proof.';
 }
 async function pollFile(){
  if(paused||!watchedHandle||fileBusy)return;const epoch=fileEpoch;fileBusy=true;
  try{await acceptFile(await watchedHandle.getFile(),epoch);}
  catch{if(epoch===fileEpoch)stopFile('Local file watch held: unavailable, invalid, older or contradictory receipt. Last evidence retained.');}
  finally{if(epoch===fileEpoch)fileBusy=false;}
 }
 $('#timeline-local-file').onchange=async e=>{
  const file=e.target.files?.[0];e.target.value='';stopFile('Reading explicit file once.');lastLocal=null;
  try{await acceptFile(file,fileEpoch);}catch{$('#timeline-local-status').textContent='Receipt refused: exact supported metadata required.';}
 };
 $('#timeline-follow-file').onclick=async()=>{
  if(typeof win.showOpenFilePicker!=='function'){$('#timeline-local-status').textContent='Automatic same-file watch is unavailable here. Use explicit Load receipt once.';return;}
  stopFile('Selecting a read-only metadata file…');lastLocal=null;
  try{const [handle]=await win.showOpenFilePicker({multiple:false,types:[{description:'TGG review metadata',accept:{'application/json':['.json']}}]});if(!handle||handle.kind!=='file')throw Error();
   watchedHandle=handle;$('#timeline-stop-file').disabled=false;fileTimer=win.setInterval(()=>void pollFile(),fileInterval);await pollFile();
  }catch{stopFile('No read-only local report was selected.');}
 };
 $('#timeline-stop-file').onclick=()=>stopFile();
 $('#timeline-pause-all').onclick=()=>{paused=!paused;if(paused){publicEpoch++;fileEpoch++;publicAbort?.abort();publicAbort=null;publicBusy=false;fileBusy=false;}$('#timeline-pause-all').textContent=paused?'Resume updates':'Pause updates';$('#timeline-pause-state').textContent=paused?'Review updates paused. The game itself is unchanged; active feedback and scroll are preserved.':'Review updates resumed for previously selected sources. No game reload.';if(!paused){void pollPublic();void pollFile();}};

 win.addEventListener('pagehide',()=>{stopPublic();stopFile();});
 renderList($('#timeline-backlog'),[],'No existing local production tasks recorded.');renderHistory();
 renderList($('#timeline-public-rows'),[],'No public workflow receipts observed.');renderList($('#timeline-local-rows'),[],'No local receipt items supplied.');
 return {setBacklog(tasks){renderList($('#timeline-backlog'),backlogRows(tasks),'No existing local production tasks recorded.');},watch,stopPublic};
}
