const $=id=>document.getElementById(id),token=document.querySelector('meta[name=tgg-token]').content;
let state,kind='chester',selected=null,busy=false;
const el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
function row(name,detail,status){const d=el('div','','row'),a=el('div','');a.append(el('b',name),el('small',detail));d.append(a,el('span',status,status));return d;}
function render(){
 if(!state)return;
 const run=state.runs.find(r=>r.id===selected)||state.runs.find(r=>r.kind===kind);
 $('lane').textContent=state.active?'Lane active':'Lane idle';$('commit').textContent=state.commit?.slice(0,12)||'Unknown';
 $('preview').textContent=state.preview;$('run').disabled=busy||!!state.active;$('stop').disabled=busy||!state.active;
 $('profileField').hidden=kind!=='matrix';$('heading').textContent=kind==='chester'?'Chester landmarks':'Device playtest';
 $('description').textContent=kind==='chester'?'Targeted source regression tests; in-game visual verification remains separate.':'Actual disposable Chromium Continue, walking and driving checks.';
 const shown=run?.kind===kind?run:null;
 const steps=shown?.kind==='matrix'&&shown.scorecard?.rows.length?shown.scorecard.rows.map(r=>({name:r.id,status:r.status,detail:r.reason||r.actions})):
 shown?.steps|| (kind==='chester'?state.landmarks.map(l=>({name:l.name,status:'untested'})):[{name:'Continue',status:'untested'},{name:'Family home',status:'untested'},{name:'Driving',status:'untested'}]);
 $('checks').replaceChildren(...steps.map(r=>row(r.name,r.detail||(kind==='chester'?'Source regression · visual sign-off pending':'Disposable Chromium · emulated input'),r.status)));
 $('passed').textContent=steps.filter(r=>r.status==='passed').length;$('failed').textContent=steps.filter(r=>['failed','timeout'].includes(r.status)).length;$('remaining').textContent=steps.filter(r=>!['passed','failed','timeout'].includes(r.status)).length;
 $('status').textContent=shown?.phase||'Not run';$('status').className='pill '+(shown?.phase||'');
 $('log').textContent=shown?.log||'No tests started.';$('runTime').textContent=shown?new Date(shown.createdAt).toLocaleString():'Waiting for a run';
 $('evidence').hidden=!shown?.scorecard;$('frames').replaceChildren();
 if(shown?.scorecard){$('report').href='/evidence/'+shown.id+'/scorecard.json';for(const r of shown.scorecard.rows){if(!r.screenshot)continue;const image=document.createElement('img');image.src='/evidence/'+shown.id+'/'+encodeURIComponent(r.screenshot);image.alt=r.id+' browser evidence';const div=el('div','');div.append(image,el('small',r.id+' · '+r.status));$('frames').append(div);}}
 $('history').replaceChildren(...state.runs.map(r=>{const b=el('button',(r.kind==='chester'?'Chester landmarks':'Device playtest')+' · '+r.phase+' · '+new Date(r.createdAt).toLocaleTimeString());b.onclick=()=>{selected=r.id;kind=r.kind;choose();render()};return b;}));if(!state.runs.length)$('history').textContent='No runs yet.';
}
function choose(){document.querySelectorAll('.suite').forEach(b=>{b.classList.toggle('selected',b.dataset.kind===kind);b.setAttribute('aria-pressed',String(b.dataset.kind===kind));});}
document.querySelectorAll('.suite').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;selected=null;choose();render()});choose();
async function refresh(){try{const r=await fetch('/api/state');if(!r.ok)throw Error('Console not reachable');state=await r.json();render();}catch(e){$('lane').textContent='Disconnected';$('run').disabled=true;$('stop').disabled=true;$('error').textContent=e.message;}}
async function action(path,body){busy=true;render();$('error').textContent='';try{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-TGG-Token':token},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Error(j.error);if(j.id)selected=j.id;}catch(e){$('error').textContent=e.message;}finally{busy=false;await refresh();}}
$('run').onclick=()=>action('/api/run',{kind,profile:$('profile').value});$('stop').onclick=()=>action('/api/stop',{});
await refresh();setInterval(refresh,1500);
