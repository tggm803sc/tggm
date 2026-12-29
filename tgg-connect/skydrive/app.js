const $=id=>document.getElementById(id);
const API='/v1/skydrive';
let password='',epoch=0,folder='root',view=null,detail=null,previewURL=null,installPrompt=null,routeSeq=0,navigating=false;
const requests=new Set();
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function button(text,fn,cls='quiet'){const b=node('button',text,cls);b.type='button';b.addEventListener('click',()=>run(fn));return b;}
function say(message,isError=false){
 $('status').textContent=message;$('status').classList.toggle('error',isError);
 for(const el of document.querySelectorAll('.dialog-error'))el.remove();
 const modal=document.querySelector('dialog[open]');
 if(isError&&modal){const err=node('p',message,'dialog-error');err.setAttribute('role','alert');modal.append(err);}
}
function navigationBusy(busy){
 navigating=busy;for(const id of ['new-folder','upload','agent-access'])$(id).disabled=busy;
 $('search-form').querySelector('button').disabled=busy;
}
function human(error){return {
 skydrive_locked:'That unlock phrase did not match.',unlock_rate_limited:'Too many attempts. Wait one minute.',
 name_conflict:'A file or folder with that name already exists. Use New version to keep its history.',
 invalid_name:'Choose a filename without slashes or reserved characters.',version_conflict:'A newer version exists. Open the file again.',
 file_too_large:'This file exceeds the local upload limit.',storage_quota_exceeded:'SkyDrive storage is full.',
 preview_not_supported:'No safe preview for this format. Download the original instead.',preview_too_large:'Too large for in-app preview. Download the original instead.',
 skydrive_operation_failed:'The operation could not be completed. Your file was not changed.',
 failed_to_fetch:'The local server is unavailable.'
}[error.message]||error.message.replaceAll('_',' ');}
async function run(fn){try{await fn();}catch(error){if(error.name!=='AbortError'&&error.message!=='session_changed')say(human(error),true);}}
async function api(route,{method='GET',body,raw=false,headers={}}={}){
 const started=epoch,secret=password;if(!secret)throw Error('skydrive_locked');
 const ctrl=new AbortController();requests.add(ctrl);
 try{
   const response=await fetch(API+route,{method,body,headers:{...headers,Authorization:'Bearer '+secret},cache:'no-store',credentials:'omit',signal:ctrl.signal});
   if(started!==epoch)throw Error('session_changed');
   if(!response.ok){
     let code='request_failed_'+response.status;try{const result=await response.json();code=result.error||code;}catch{}
     throw Error(code);
   }
   const result=raw?await response.blob():await response.json();
   if(started!==epoch)throw Error('session_changed');return result;
 }finally{requests.delete(ctrl);}
}
function bytes(n){if(n<1024)return n+' B';for(const [scale,unit] of [[1024**3,'GB'],[1024**2,'MB'],[1024,'KB']])if(n>=scale)return (n/scale).toFixed(n/scale<10?1:0)+' '+unit;}
const date=s=>new Date(s).toLocaleString();
const json=body=>({method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}});
function clearPreview(){if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$('preview').replaceChildren();}
function clearGrantCode(){$('pairing-code').value='';$('agent-token').hidden=true;}
function closeDialogs(){for(const id of ['detail','folder-dialog','agent-dialog'])if($(id).open)$(id).close();clearPreview();clearGrantCode();detail=null;}
function reset(){
 epoch++;routeSeq++;navigationBusy(false);password='';for(const c of requests)c.abort();requests.clear();closeDialogs();
 folder='root';view=null;$('passphrase').value='';$('search').value='';$('files').replaceChildren();$('folders').replaceChildren();
 $('breadcrumbs').replaceChildren();$('grants').replaceChildren();$('versions').replaceChildren();$('detail-name').textContent='';
 $('rename-name').value='';$('folder-name').value='';$('usage').textContent='';$('storage-label').textContent='';
 $('drive').hidden=true;$('unlock').hidden=false;$('lock').hidden=true;
}
async function refresh(next=folder){
 const seq=++routeSeq;navigationBusy(true);
 try{
 const result=await api('/list?folder='+encodeURIComponent(next));
 if(seq!==routeSeq)return;folder=next;view=result;
 $('usage').textContent=bytes(result.usage.usedBytes)+' used of '+bytes(result.usage.quotaBytes)+' · Upload limit '+bytes(result.usage.maxFileBytes);
 $('storage-progress').value=result.usage.usedBytes;$('storage-progress').max=result.usage.quotaBytes;$('storage-label').textContent=bytes(result.usage.usedBytes)+' stored, including earlier versions';
 $('results-label').hidden=true;$('search').value='';showBreadcrumbs(result.breadcrumbs);renderRows(result.folders,result.files,false);
 }finally{if(seq===routeSeq)navigationBusy(false);}
}
function showBreadcrumbs(trail){
 const out=$('breadcrumbs');out.replaceChildren();
 trail.forEach((f,index)=>{if(index)out.append(node('span','/'));out.append(button(f.name,()=>refresh(f.id)));});
}
function renderRows(folders,files,search){
 const out=$('folders'),rows=$('files');out.replaceChildren();rows.replaceChildren();
 for(const f of folders){
   const b=button('',()=>refresh(f.id),'folder');b.append(node('strong','▰'),node('span',f.name));
   if(search&&f.path)b.append(node('span',f.path.map(x=>x.name).join(' / '),'file-path'));out.append(b);
 }
 for(const file of files){
   const row=node('div',undefined,'file-row');
   const name=button(file.name,()=>showFile(file.id),'file-name');
   if(search&&file.path)name.append(node('span',file.path.map(x=>x.name).join(' / '),'file-path'));
   const info=node('div',bytes(file.current.size),'file-meta');info.append(node('div','Version '+file.versionCount));
   row.append(name,info,button('Open',()=>showFile(file.id)));rows.append(row);
 }
 $('empty').hidden=Boolean(folders.length||files.length);
}
async function showFile(id){
 clearPreview();const result=await api('/files/'+id+'/versions');detail=result;
 $('detail-name').textContent=result.file.name;$('rename-name').value=result.file.name;
 const out=$('versions');out.replaceChildren();
 result.versions.forEach((v,i)=>{
   const row=node('div',undefined,'version'),label=node('div',i===0?'Latest version':'Earlier version');
   label.append(node('small',bytes(v.size)+' · '+date(v.createdAt)),node('small','SHA-256 '+v.sha256));
   const actions=node('div',undefined,'row');
   actions.append(button('Preview',()=>preview(v)),button('Download',()=>download(v)));
   row.append(label,actions);out.append(row);
 });
 if(!$('detail').open)$('detail').showModal();
}
function resourcePath(v,action){return '/files/'+detail.file.id+'/versions/'+v.id+'/'+action;}
async function preview(v){
 const current=detail.file.id,blob=await api(resourcePath(v,'preview'),{raw:true});
 if(!detail||detail.file.id!==current)return;
 clearPreview();
 if(v.preview==='text'){const text=await blob.text();if(detail?.file.id===current)$('preview').append(node('pre',text));return;}
 previewURL=URL.createObjectURL(blob);
 if(v.preview.startsWith('image/')){const img=node('img');img.src=previewURL;img.alt='Private file preview';$('preview').append(img);}
 else if(v.preview.startsWith('audio/')){const audio=node('audio');audio.src=previewURL;audio.controls=true;$('preview').append(audio);}
 else clearPreview();
}
async function download(v){
 const name=detail.file.name;
 say('Preparing '+name+'…');
 const blob=await api(resourcePath(v,'download'),{raw:true});const url=URL.createObjectURL(blob);
 const a=node('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);say('Downloaded '+name+'.');
}
async function uploadMany(files){
 if(!files.length)return;if(navigating)throw Error('Please wait for the folder to open, then select your files.');const at=folder;let complete=0;
 for(const file of files){
   say('Uploading '+file.name+'…');
   const params=new URLSearchParams({folder:at,name:file.name});
   await api('/files?'+params,{method:'POST',body:file,headers:{'Content-Type':'application/octet-stream'}});complete++;
   await refresh(at);say('Uploaded '+complete+' of '+files.length+' file(s).');
 }
}
async function loadGrants(){
 const data=await api('/agent-grants');const out=$('grants');out.replaceChildren();
 for(const g of data.grants){
   const row=node('div',undefined,'version');
   row.append(node('span','Folder search · expires '+date(g.expiresAt)),button('Revoke',async()=>{
     await api('/agent-grants/'+g.id,{method:'DELETE'});clearGrantCode();await loadGrants();say('Local AI search access revoked.');
   }));out.append(row);
 }
 if(!data.grants.length)out.append(node('p','No active search grants.','hint'));
}
$('unlock-form').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
 password=$('passphrase').value;$('passphrase').value='';epoch++;
 try{await refresh('root');}catch(e){reset();throw e;}
 $('unlock').hidden=true;$('drive').hidden=false;$('lock').hidden=false;say('SkyDrive unlocked.');
});});
$('lock').addEventListener('click',()=>run(async()=>{
 let revoked=true;
 try{for(const g of (await api('/agent-grants')).grants)await api('/agent-grants/'+g.id,{method:'DELETE'});}catch{revoked=false;}
 reset();say(revoked?'SkyDrive locked. AI search grants revoked.':'SkyDrive locked. Any search grants expire within 30 minutes.');
}));
$('home').addEventListener('click',()=>run(()=>refresh('root')));
$('new-folder').addEventListener('click',()=>{$('folder-name').value='';$('folder-dialog').showModal();$('folder-name').focus();});
$('folder-form').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
 await api('/folders',json({parent:folder,name:$('folder-name').value}));$('folder-dialog').close();await refresh();say('Folder created.');
});});
$('upload').addEventListener('click',()=>$('file-input').click());
$('file-input').addEventListener('change',()=>{const files=[...$('file-input').files];$('file-input').value='';run(()=>uploadMany(files));});
$('search-form').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
 const q=$('search').value.trim();if(!q)return refresh();
 const seq=++routeSeq;navigationBusy(true);
 try{
 const data=await api('/search?'+new URLSearchParams({folder:'root',q}));
 if(seq!==routeSeq)return;
 $('results-label').hidden=false;$('results-label').textContent='Search results for '+data.query;renderRows(data.folders,data.files,true);say('Search is limited to uploaded SkyDrive names.');
 }finally{if(seq===routeSeq)navigationBusy(false);}
});});
$('download-current').addEventListener('click',()=>run(()=>download(detail.file.current)));
$('preview-current').addEventListener('click',()=>run(()=>preview(detail.file.current)));
$('rename-form').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
 const id=detail.file.id;await api('/files/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:$('rename-name').value,base:detail.file.current.id})});
 await refresh();await showFile(id);say('File renamed.');
});});
$('upload-version').addEventListener('click',()=>$('version-input').click());
$('version-input').addEventListener('change',()=>{const file=$('version-input').files[0];$('version-input').value='';if(!file)return;
 run(async()=>{
   const old=detail.file;
   if(!confirm('Save '+file.name+' as a new version of '+old.name+'? Earlier versions are retained.'))return;
   await api('/files/'+old.id+'/versions?base='+encodeURIComponent(old.current.id),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file});
   await refresh();await showFile(old.id);say('New version saved; earlier bytes retained.');
 });
});
$('agent-access').addEventListener('click',()=>run(async()=>{clearGrantCode();$('grant-scope').textContent='Approved folder: '+view.breadcrumbs.map(x=>x.name).join(' / ');$('agent-dialog').showModal();await loadGrants();}));
$('grant-search').addEventListener('click',()=>run(async()=>{
 const result=await api('/agent-grants',json({folder,minutes:15}));
 $('pairing-code').value=result.token;$('agent-token').hidden=false;await loadGrants();say('Temporary folder-search grant created. No file bytes are accessible.');
}));
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));
$('detail').addEventListener('close',()=>{clearPreview();detail=null;});
$('agent-dialog').addEventListener('close',clearGrantCode);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('install').hidden=false;});
$('install').addEventListener('click',()=>run(async()=>{
 if(!installPrompt)return;await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('install').hidden=true;
}));
if('serviceWorker' in navigator)navigator.serviceWorker.register('./service-worker.js').catch(()=>{});
