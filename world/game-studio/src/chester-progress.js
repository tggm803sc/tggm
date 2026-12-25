/** Local-only read-only status display. No worker control, writes, telemetry
 * or inferred progress. A local viewer must explicitly enable refresh. */
const keys=(v,required,allowed=required)=>v&&typeof v==='object'&&!Array.isArray(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>allowed.includes(k));
const text=(v,max=300)=>typeof v==='string'&&v.length>0&&v.length<=max;
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const iso=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
const githubPR=v=>typeof v==='string'&&/^https:\/\/github\.com\/tggm803sc\/tggm\/pull\/[1-9]\d{0,8}$/.test(v);
export function validateChesterProgress(d){
 if(!keys(d,['schema','updatedAt','startedAt','nextCheckAt','tracker','tasks','native','notes'])||d.schema!=='tgg.chester-progress.v1'||
  ![d.updatedAt,d.startedAt,d.nextCheckAt].every(iso)||Date.parse(d.startedAt)>Date.parse(d.updatedAt))return null;
 const t=d.tracker,n=d.native;
 if(!keys(t,['live','total','inDevelopment'])||!integer(t.total,1,100000)||!integer(t.live,0,t.total)||!integer(t.inDevelopment,0,t.total))return null;
 if(!keys(n,['state','laps','distanceMeters','lastReceiptAt','physicalKeyboardVerified'])||!['receipts-current','stale','unavailable'].includes(n.state)||
  !integer(n.laps,0,1000000)||typeof n.distanceMeters!=='number'||!Number.isFinite(n.distanceMeters)||n.distanceMeters<0||n.distanceMeters>1000000000||
  !(n.lastReceiptAt===null||iso(n.lastReceiptAt))||n.physicalKeyboardVerified!==false||
  (n.state==='receipts-current'&&n.lastReceiptAt===null))return null;
 if(!Array.isArray(d.tasks)||d.tasks.length>80||!Array.isArray(d.notes)||d.notes.length>50||d.notes.some(x=>!text(x,600)))return null;
 const ids=new Set();
 for(const task of d.tasks){
  if(!keys(task,['id','label','state','detail'],['id','label','state','detail','prUrl','estimate'])||
   !text(task.id,100)||ids.has(task.id)||!text(task.label,180)||!text(task.detail,700)||!['working','verified','queued','blocked'].includes(task.state)||
   (Object.hasOwn(task,'prUrl')&&!githubPR(task.prUrl))||(Object.hasOwn(task,'estimate')&&!text(task.estimate,160)))return null;
  ids.add(task.id);
 }
 return d;
}
export function localStatusPath(raw,locationLike){
 if(!['127.0.0.1','localhost','[::1]'].includes(locationLike?.hostname)||locationLike?.protocol!=='http:'&&locationLike?.protocol!=='https:')return null;
 if(typeof raw!=='string'||!/^\/[A-Za-z0-9_-][A-Za-z0-9_./-]{0,159}$/.test(raw)||raw.includes('..')||raw.includes('//'))return null;
 const path=new URL(raw,locationLike.origin);return path.origin===locationLike.origin?path.href:null;
}
export const elapsedSince=(stamp,now=Date.now())=>{
 const minutes=Math.floor((now-Date.parse(stamp))/60000);
 return !Number.isFinite(minutes)||minutes<0?'unavailable':Math.floor(minutes/60)+'h '+minutes%60+'m';
};
const make=(tag,content)=>{const n=document.createElement(tag);if(content!==undefined)n.textContent=content;return n;};
const date=v=>new Date(v).toLocaleString();
export function mountLiveProgress(host){
 const panel=make('section');panel.className='tgg-workstation-progress tgg-live-progress';panel.setAttribute('aria-labelledby','chester-progress-title');
 const title=make('h3','Live Chester sprint checklist');title.id='chester-progress-title';
 const status=make('p','Live status unavailable. Configure a local source and start read-only refresh.');
 status.setAttribute('role','status');status.setAttribute('aria-label','Live status source');
 const rows=make('div');rows.setAttribute('aria-label','Live task checklist');
 panel.append(title,status);
 const input=make('input');input.value='/__tgg_chester_progress';input.setAttribute('aria-label','Local progress endpoint path');input.maxLength=160;
 const start=make('button','Start local status refresh');start.type='button';start.className='button secondary';
 const stop=make('button','Stop local status refresh');stop.type='button';stop.className='button secondary';stop.disabled=true;
 const local=!!localStatusPath(input.value,window.location);
 if(!local){input.disabled=start.disabled=true;status.textContent='Live status unavailable on non-loopback pages. Local opt-in only.';}
 let interval=0,seq=0,controller=null;
 function stopRefresh(message='Live status refresh stopped. No live task state verified.'){
  ++seq;clearInterval(interval);interval=0;controller?.abort();controller=null;start.disabled=!local;stop.disabled=true;input.disabled=!local;rows.replaceChildren();status.textContent=message;
 }
 function render(proof){
  const now=Date.now(),age=now-Date.parse(proof.updatedAt),pastCheck=now-Date.parse(proof.nextCheckAt);
  status.textContent=(age<0?'Source clock ahead; check timestamp.':age>900000||pastCheck>120000?'Source report stale; last received details below.':'Read-only local status received.')+' Last report '+date(proof.updatedAt)+'.';
  const details=make('div');details.className='tgg-progress-summary';
  details.append(make('p','Elapsed since reported start: '+elapsedSince(proof.startedAt,now)+' · next scheduled check: '+date(proof.nextCheckAt)),
   make('p','World tracker: '+proof.tracker.live+'/'+proof.tracker.total+' verified live · '+proof.tracker.inDevelopment+' in development (as reported).'),
   make('p','Native evidence: '+proof.native.state+' · '+proof.native.laps+' laps · '+proof.native.distanceMeters.toFixed(2)+'m · physical keyboard NOT verified'+(proof.native.lastReceiptAt?' · last receipt '+date(proof.native.lastReceiptAt):'')));
  const list=make('ul');list.className='tgg-progress-list';
  for(const t of proof.tasks){
   const li=make('li');li.dataset.state=t.state;
   const state=make('strong',t.state.toUpperCase()+' · '+t.label);li.append(state,make('p',t.detail));
   if(t.estimate)li.append(make('p','Human estimate: '+t.estimate));
   else if(t.state==='working'||t.state==='queued')li.append(make('p','Time remaining: not estimated.'));
   if(t.prUrl){const a=make('a','Evidence PR');a.href=t.prUrl;a.target='_blank';a.rel='noopener';li.append(a);}
   list.append(li);
  }
  details.append(list);for(const note of proof.notes)details.append(make('p',note));
  rows.replaceChildren(details);
 }
 async function refresh(url){
  if(controller||document.hidden)return;
  const id=++seq,request=new AbortController();controller=request;
  const timer=setTimeout(()=>request.abort(),5000);
  try{
   const response=await fetch(url,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',signal:request.signal});
   if(!response.ok)throw Error('Status endpoint unavailable.');
   if(!response.headers.get('content-type')?.includes('application/json'))throw Error('Status source is not JSON.');
   const declared=Number(response.headers.get('content-length'));if(declared>128*1024)throw Error('Status response too large.');
   const reader=response.body.getReader();let size=0,chunks=[];
   while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>128*1024){await reader.cancel();throw Error('Status response too large.');}chunks.push(value);}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
   const proof=validateChesterProgress(JSON.parse(new TextDecoder().decode(bytes)));
   if(!proof)throw Error('Status schema or fields invalid.');
   if(id===seq)render(proof);
  }catch(err){if(id===seq){rows.replaceChildren();status.textContent='Live status unavailable: '+(err.name==='AbortError'?'request timed out':err.message);}}
  finally{clearTimeout(timer);if(controller===request)controller=null;}
 }
 start.addEventListener('click',()=>{
  const url=localStatusPath(input.value,window.location);
  if(!url){status.textContent='Invalid local endpoint. Use a relative same-origin path.';return;}
  start.disabled=true;stop.disabled=false;input.disabled=true;
  status.textContent='Requesting local read-only status…';void refresh(url);
  interval=setInterval(()=>void refresh(url),15000);
 });
 stop.addEventListener('click',()=>stopRefresh());
 window.addEventListener('pagehide',()=>stopRefresh(),{once:true});
 panel.append(input,start,stop,rows);host.append(panel);return panel;
}
