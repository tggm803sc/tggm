const $=id=>document.getElementById(id),token=document.querySelector('meta[name=tgg-token]').content;
const titles={game:'Game-First',qa:'QA Command Center',auto:'Autonomous Testing'};
const stages=['Boot & Load','Free Roam','Town Navigation','Interaction Sweep','Event Triggers','Wrap & Report'];
let state,workspace='game',selected={},busy=false,drawer='evidence',selectedBug='',bugRun=null;
const el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
const url=(r,f)=>'/evidence/'+r.id+'/'+encodeURIComponent(f);
const canRun=()=>!!state&&!state.laneLocked&&!state.active&&!busy;
const active=()=>state?.runs.find(r=>r.id===state.active);
const chooseRun=(kind)=>state?.runs.find(r=>r.id===selected[kind]&&r.kind===kind)||state?.runs.find(r=>r.kind===kind);
function row(name,detail,status){const d=el('div','','row'),a=el('div','');a.append(el('b',name),el('small',detail));d.append(a,el('span',status,'status '+status));return d;}
function stage(name,status,at){const d=el('div','','milestone');d.append(el('b',name),el('span',status,'status '+status));if(at)d.append(el('small',new Date(at).toLocaleTimeString()));return d;}
function report(link,r){link.hidden=!r?.reportWritten;if(r?.reportWritten)link.href=url(r,'run-report.json');else link.removeAttribute('href');}
function showImage(img,empty,source){if(source){if(img.getAttribute('src')!==source)img.src=source;img.hidden=false;empty.hidden=true;}else{img.hidden=true;img.removeAttribute('src');empty.hidden=false;}}
function latestReceipt(r){return r?.scorecard?.rows.find(x=>x.screenshot&&x.status==='failed')||r?.scorecard?.rows.slice().reverse().find(x=>x.screenshot);}
function frames(container,r,entries){container.replaceChildren();for(const item of entries||[]){if(!item.filename)continue;const a=el('a',''),img=document.createElement('img');img.src=url(r,item.filename);img.alt=item.label||'Captured evidence';a.href=img.src;a.target='_blank';a.rel='noopener';a.append(img,el('small',item.label||item.filename));container.append(a);}if(!container.children.length)container.append(el('p','No captures recorded.','muted'));}
function metrics(viewer){
 const list=$('metrics'), samples=viewer?.metrics||[], newest=samples.at(-1),frame=viewer?.frame;
 const fresh=viewer?.ready&&!viewer.paused&&frame&&Date.now()-Date.parse(frame.at)<10000;
 list.replaceChildren();
 for(const [key,label,units] of [['fps','Frame cadence',' fps'],['gpu','GPU','%'],['cpu','CPU','%'],['ram','RAM','%']]){
  const v=fresh?(key==='fps'?frame.cadence:newest?.[key]):null,box=el('div','','metric'),canvas=document.createElement('canvas');
  canvas.width=180;canvas.height=30;canvas.setAttribute('aria-label',label+' measured history');
  box.append(el('span',label),el('b',Number.isFinite(v)?v+units:'—'),canvas);list.append(box);
  const ctx=canvas.getContext('2d'),points=samples.slice(-30).map(x=>x[key]);ctx.strokeStyle='#2b4354';ctx.beginPath();ctx.moveTo(0,26);ctx.lineTo(180,26);ctx.stroke();
  if(points.filter(Number.isFinite).length>1){ctx.strokeStyle='#54e2b0';ctx.lineWidth=1.6;ctx.beginPath();let open=false;points.forEach((n,i)=>{if(!Number.isFinite(n)){open=false;return;}const x=i*180/Math.max(1,points.length-1),y=26-Math.min(n,100)/100*23;if(open)ctx.lineTo(x,y);else ctx.moveTo(x,y);open=true;});ctx.stroke();}
 }
}
function render(){
 if(!state)return;
 const running=active(),viewerRun=chooseRun('viewer'),qaRun=chooseRun($('suite').value),autoRun=chooseRun('autonomous');
 $('lane').textContent=state.coder?.phase==='running'?'Coder active':running?'Lane active':state.laneLocked?'Lane locked':'Lane idle';$('commit').textContent=state.commit?.slice(0,12)||'Unknown';$('preview').textContent=state.preview;
 $('sideTitle').textContent=titles[workspace];document.querySelectorAll('.workspace').forEach(s=>s.hidden=s.id!==workspace);
 document.querySelectorAll('[data-workspace]').forEach(b=>{b.setAttribute('aria-selected',String(b.dataset.workspace===workspace));b.tabIndex=b.dataset.workspace===workspace?0:-1;});
 const lease=state.board?.gpu;$('sharedLane').textContent=lease?.state==='held'?'Reserved by '+lease.owner+(lease.build?' · '+lease.build.slice(0,8):' · local model'):lease?.state==='unclaimed'?'No cooperating reservation; other GPU activity unverified.':'GPU reservation unverified.';
 $('history').replaceChildren(...state.runs.map(r=>{const b=el('button',({viewer:'Game viewer',chester:'Chester landmarks',matrix:'Device playtest','landmark-browser':'Annex + Walnut browser',autonomous:'Autonomous QA'}[r.kind]||r.kind)+' · '+r.phase+' · '+new Date(r.createdAt).toLocaleTimeString());b.onclick=()=>{selected[r.kind]=r.id;workspace=r.kind==='viewer'?'game':r.kind==='autonomous'?'auto':'qa';if(workspace==='qa')$('suite').value=r.kind;render()};return b;}));if(!state.runs.length)$('history').textContent='No runs yet.';
 // GAME-FIRST
 const v=viewerRun?.viewer,live=running?.id===viewerRun?.id&&v?.ready;
 $('viewerStatus').textContent=live?(v.paused?'Viewer paused':'Viewer connected'):viewerRun?.phase==='running'?'Opening viewer':viewerRun?.phase||'No viewer';
 $('frameStamp').textContent=v?.frame?(live&&!v.paused?'Last frame · ':'Captured · ')+new Date(v.frame.at).toLocaleTimeString():'No frame received';
 showImage($('liveFrame'),$('gameEmpty'),v?.frame?url(viewerRun,v.frame.filename):null);
 $('openViewer').disabled=!canRun();$('pauseViewer').disabled=busy||!live;$('pauseViewer').textContent=v?.paused?'Resume viewer':'Pause viewer';
 $('capture').disabled=busy||!live||!v.frame;$('takeBack').disabled=busy||!running;$('gameBug').disabled=busy||!viewerRun;
 $('viewerNote').textContent=v?.error||'Opening the viewer does not send automated input. Play manually in its separate window; Take Back cancels the console-owned lane.';
 metrics(v);frames($('captures'),viewerRun,viewerRun?.captures?.map(c=>({filename:c.filename,label:new Date(c.at).toLocaleTimeString()}))||[]);
 // QA
 const isMatrix=$('suite').value==='matrix',isLandmarkBrowser=$('suite').value==='landmark-browser';
 $('qaMode').textContent=isMatrix?'Chromium emulation':isLandmarkBrowser?'Staged browser acceptance':'Source regressions';$('profile').disabled=!isMatrix;
 $('qaRun').disabled=!canRun();$('qaStop').disabled=busy||!running;
 $('qaStatus').textContent=qaRun?.phase||'Not run';$('qaStatus').className='pill '+(qaRun?.phase||'');
 const checks=isMatrix?(qaRun?.scorecard?.rows.length?qaRun.scorecard.rows.map(x=>({name:x.id,detail:x.reason||x.actions,status:x.status})):['Continue','Family home','Driving'].map(name=>({name,status:qaRun?.phase==='running'?'queued':'untested'}))):
 qaRun?.steps||(isLandmarkBrowser?['Studio 808 Annex · staged entry & console','Walnut Crossing · natural timed phases'].map(name=>({name,status:'untested'})):state.landmarks.map(l=>({name:l.name,status:'untested'})));
 $('checks').replaceChildren(...checks.map(r=>row(r.name,r.detail||(isMatrix?'Disposable Chromium · input emulation':isLandmarkBrowser?'Actual browser · staged disposable checkpoint':'Source regression · visual verification separate'),r.status)));
 $('passed').textContent=checks.filter(r=>r.status==='passed').length;$('failed').textContent=checks.filter(r=>['failed','timeout'].includes(r.status)).length;$('remaining').textContent=checks.filter(r=>!['passed','failed','timeout'].includes(r.status)).length;
 const qaReceipt=latestReceipt(qaRun);const landmarkImages=qaRun?.receipts?.flatMap(x=>x.images)||[];const qaSource=qaReceipt?url(qaRun,qaReceipt.screenshot):landmarkImages.length?url(qaRun,landmarkImages.at(-1).filename):v?.frame?url(viewerRun,v.frame.filename):null;
 showImage($('qaFrame'),$('qaEmpty'),qaSource);$('qaFrameLabel').textContent=qaReceipt||landmarkImages.length?'Test screenshot':v?.frame?'Viewer capture · '+new Date(v.frame.at).toLocaleTimeString():'No evidence';report($('qaReport'),qaRun);$('landmarkReceipts').replaceChildren(...(qaRun?.receipts||[]).map(x=>{const a=el('a',x.filename+' ↗');a.href=url(qaRun,x.filename);return a;}));for(const item of landmarkImages){const a=el('a',''),img=document.createElement('img');img.src=url(qaRun,item.filename);img.alt=item.label;a.href=img.src;a.append(img,el('small',item.label));$('landmarkReceipts').append(a);}
 $('boardTasks').replaceChildren(...(state.board?.tasks||[]).map(t=>row(t.title,t.description+(t.build?' · '+t.build.slice(0,8)+' · '+new Date(t.at).toLocaleTimeString():''),t.state)));
 $('qaTime').textContent=qaRun?new Date(qaRun.createdAt).toLocaleString():'Waiting for a run';
 $('qaTimeline').replaceChildren(...(qaRun?.steps||checks).map(s=>stage(s.name,s.status,s.startedAt)));
 // AUTONOMOUS
 const native=state.board?.superstar; $('nativeTitle').textContent=native?.state==='observed'?'Native F8 observation · '+(native.active?'active':'inactive'):native?.state==='stale'?'Native F8 observation stale':'Native F8 connection unverified';
 $('nativeDetail').textContent=native?.state==='observed'?native.stage+' · '+native.build.slice(0,8)+' · '+new Date(native.at).toLocaleTimeString()+'. Read-only observation; no native input grant.':'Existing disposable QA scripts, not native Superstar movement. Native input remains locked until a dedicated handoff is proven.';
 $('autoStatus').textContent=autoRun?.phase||'Not run';$('autoRun').disabled=!canRun();$('autoTake').disabled=busy||!running;$('autoStop').disabled=busy||!running;$('autoBug').disabled=busy||!autoRun;
 $('autoTimeline').replaceChildren(...(autoRun?.timeline||stages.map(name=>({name,status:'untested'}))).map(x=>stage(x.name,x.status)));
 const autoReceipt=latestReceipt(autoRun);showImage($('autoFrame'),$('autoEmpty'),autoReceipt?url(autoRun,autoReceipt.screenshot):null);$('autoFrameLabel').textContent=autoReceipt?'Test screenshot · '+autoReceipt.status:'No frame received';frames($('autoFrames'),autoRun,autoRun?.scorecard?.rows.filter(x=>x.screenshot).map(x=>({filename:x.screenshot,label:x.id+' · '+x.status}))||[]);report($('autoReport'),autoRun);
 const issues=state.bugs||[];$('bugCount').textContent=issues.length;$('bugSelect').replaceChildren(...(issues.length?issues.map(b=>{const o=el('option',b.title);o.value=b.id;return o;}):[el('option','No recorded issues')]));
 const bug=issues.find(b=>b.id===selectedBug)||issues[0];if(bug){selectedBug=bug.id;$('bugSelect').value=bug.id;}
 const drawerBox=$('bugDrawer');drawerBox.replaceChildren();if(!bug)drawerBox.textContent='Failed checks and owner reports appear here. No AI diagnosis is implied.';else{
  drawerBox.append(el('b',bug.title),el('p',bug.source+' · '+new Date(bug.at).toLocaleString()));
  if(drawer==='details')drawerBox.append(el('p',bug.details||'No details supplied.'));
  if(drawer==='repro')drawerBox.append(el('p',bug.repro||'No reproduction notes supplied.'));
  if(drawer==='evidence'){if(bug.evidence){const img=document.createElement('img');img.src=url({id:bug.runId},bug.evidence);img.alt='Recorded bug evidence';drawerBox.append(img);}else drawerBox.append(el('p','No image attached.'));const run=state.runs.find(r=>r.id===bug.runId);if(run?.reportWritten){const a=el('a','Open run report ↗');a.href=url(run,'run-report.json');drawerBox.append(a);}}
 }
 document.querySelectorAll('[data-drawer]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.drawer===drawer)));
 const coder=state.coder;
 $('coderPhase').textContent=coder?.phase||'disabled';$('coderMessage').textContent=coder?.message||'Local Coder disabled.';
 $('coderModel').disabled=busy||!coder?.enabled||coder.phase==='running';$('coderStatus').disabled=busy||!coder?.enabled||coder.phase==='running';
 $('coderIdle').disabled=busy||!coder?.enabled||!canRun();$('coderVerify').disabled=!coder?.enabled||!canRun()||!$('coderIdle').checked;
 const info=coder?.inventory;$('coderInventory').textContent=info?'Ollama '+(info.ollama||'version unreported')+' · Installed: '+(info.installed.map(x=>x.model).join(', ')||'none of the supported models')+' · Loaded models: '+(info.loadedCount??'unknown'):'No local model check yet.';
 const receipt=coder?.receipt, receiptBox=$('coderReceipt');receiptBox.replaceChildren();
 if(receipt){for(const [label,value] of [['Model',receipt.model],['Prompt / generated tokens',receipt.promptTokens+' / '+receipt.generatedTokens],['Requested / observed context',receipt.requestedContext+' / '+(receipt.observedContext??'unreported')],['GPU',receipt.gpuNames.join(', ')||'Unreported'],['VRAM',Number.isFinite(receipt.vramBytes)?(receipt.vramBytes/2**30).toFixed(2)+' GiB':'Unreported'],['Offload',receipt.gpuOffload],['Observed',new Date(receipt.at).toLocaleString()]]){const item=el('div','','coder-metric');item.append(el('small',label),el('b',value));receiptBox.append(item);}}
 else receiptBox.textContent='No inference receipt in this session.';
 const shown=workspace==='game'?viewerRun:workspace==='qa'?qaRun:autoRun;$('log').textContent=shown?.log||'No tests started.';$('logTime').textContent=shown?new Date(shown.createdAt).toLocaleString():'Waiting for a run';
}
const tabs=[...document.querySelectorAll('[data-workspace]')];tabs.forEach((b,i)=>{
 b.onclick=()=>{workspace=b.dataset.workspace;render()};
 b.onkeydown=e=>{const n=tabs.length,j=e.key==='ArrowRight'?(i+1)%n:e.key==='ArrowLeft'?(i+n-1)%n:e.key==='Home'?0:e.key==='End'?n-1:null;if(j!==null){e.preventDefault();tabs[j].click();tabs[j].focus();}};
});
document.querySelectorAll('[data-drawer]').forEach(b=>b.onclick=()=>{drawer=b.dataset.drawer;render()});
$('bugSelect').onchange=()=>{selectedBug=$('bugSelect').value;render()};$('suite').onchange=render;
function error(msg){$('error').textContent=msg||'';$('error').hidden=!msg;}
async function refresh(){try{const r=await fetch('/api/state');if(!r.ok)throw Error('Console not reachable');state=await r.json();render();}catch(e){state=null;$('lane').textContent='Disconnected';for(const id of ['openViewer','pauseViewer','takeBack','capture','gameBug','qaRun','qaStop','autoRun','autoTake','autoStop','autoBug','coderStatus','coderVerify','coderModel','coderIdle'])$(id).disabled=true;error(e.message);}}
async function action(path,body){busy=true;render();error('');try{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-TGG-Token':token},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Error(j.error);if(j.id&&j.kind)selected[j.kind]=j.id;return j;}catch(e){error(e.message);return null;}finally{busy=false;await refresh();}}
$('coderIdle').onchange=render;
$('coderStatus').onclick=()=>action('/api/coder-status',{model:$('coderModel').value});
$('coderVerify').onclick=()=>{const confirmed=$('coderIdle').checked;$('coderIdle').checked=false;return action('/api/coder-verify',{model:$('coderModel').value,confirmIdle:confirmed});};
$('openViewer').onclick=()=>action('/api/run',{kind:'viewer'});
$('qaRun').onclick=()=>action('/api/run',{kind:$('suite').value,profile:$('profile').value});
$('autoRun').onclick=()=>action('/api/run',{kind:'autonomous',profile:$('autoProfile').value});
for(const id of ['takeBack','autoTake'])$(id).onclick=()=>action('/api/take-back',{runId:state.active});
for(const id of ['qaStop','autoStop'])$(id).onclick=()=>action('/api/stop',{runId:state.active});
$('pauseViewer').onclick=()=>action(active()?.viewer?.paused?'/api/viewer-resume':'/api/viewer-pause',{runId:state.active});
$('capture').onclick=()=>action('/api/capture',{runId:state.active});
function openBug(r){if(!r)return;bugRun=r.id;$('bugForm').reset();const choices=[{filename:'',label:'No attachment'},...r.captures.map(c=>({filename:c.filename,label:c.filename})),...(r.scorecard?.rows||[]).filter(x=>x.screenshot).map(x=>({filename:x.screenshot,label:x.id+' screenshot'}))];$('bugEvidence').replaceChildren(...choices.map(c=>{const o=el('option',c.label);o.value=c.filename;return o;}));$('bugDialog').showModal();}
$('gameBug').onclick=()=>openBug(chooseRun('viewer'));$('autoBug').onclick=()=>openBug(chooseRun('autonomous'));$('closeBug').onclick=()=>$('bugDialog').close();
$('bugForm').onsubmit=async e=>{e.preventDefault();const r=await action('/api/bug',{runId:bugRun,title:$('bugTitle').value,details:$('bugDetails').value,repro:$('bugRepro').value,evidence:$('bugEvidence').value});if(r){selectedBug=r.id;$('bugDialog').close();render();}};
await refresh();setInterval(refresh,1800);
