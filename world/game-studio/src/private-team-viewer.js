const API='/__tgg/team-view/';
const ID=/^[a-f0-9]{32}$/;
const INTERVAL=300;
const CONNECT_MS=1200;
const PICTURE_WAIT_MS=8000;
const FRESH_PICTURE_MS=2000;
const UNREACHABLE='Cannot reach the private Studio viewer. Check your approved private connection.';
function failure(response,fallback){
  if([404,502,503,504].includes(response.status))return UNREACHABLE;
  if(response.status===401||response.status===403)return 'Private Studio access is required. Sign in on the approved connection.';
  return fallback;
}
const validOrigin=loc=>(loc.protocol==='http:'&&loc.hostname==='127.0.0.1')||
  (loc.protocol==='https:'&&loc.hostname.endsWith('.ts.net'));
export const isPrivateViewerConnection=(loc, optIn)=>optIn==='enabled'&&validOrigin(loc);
function rpc(op,body,{keepalive=false,signal}={}){
  const deadline=AbortSignal.timeout(CONNECT_MS);
  return fetch(API+op,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{'content-type':'application/json'},body:JSON.stringify(body),keepalive,
    signal:signal?AbortSignal.any([signal,deadline]):deadline});
}
function validReply(reply,id='id'){return reply?.ok===true&&typeof reply[id]==='string'&&ID.test(reply[id]);}
function jpeg(doc,source){
  if(!source?.videoWidth||!source?.videoHeight||source.readyState<2)return null;
  const canvas=doc.createElement('canvas');canvas.width=320;canvas.height=Math.max(1,Math.min(320,Math.round(source.videoHeight/source.videoWidth*320)));
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return null;
  ctx.drawImage(source,0,0,canvas.width,canvas.height);
  const image=canvas.toDataURL('image/jpeg',.55).split(',')[1];
  return image&&image.length<=Math.ceil(65536/3)*4?image:null;
}
export function mountPrivateTeamViewerHost(panel,getCanvas){
  const doc=panel?.ownerDocument,win=doc?.defaultView;
  const noop={setReady(){},stop(){}};
  if(!win||!validOrigin(win.location))return noop;
  const start=panel.querySelector('[data-private-view-start]'),end=panel.querySelector('[data-private-view-stop]');
  const invite=panel.querySelector('[data-private-view-invite]'),status=panel.querySelector('[data-private-view-status]');
  const label=panel.querySelector('[data-private-view-invite-label]');
  function showInvite(value=''){invite.value=value;invite.hidden=!value;if(label)label.hidden=invite.hidden;}
  if(!start||!end||!invite||!status)return noop;
  panel.hidden=false;
  let ready=false,active=null;
  function render(){start.disabled=!ready||!!active;end.disabled=!active;}
  function stop(reason='Private share stopped.'){
    const old=active;active=null;
    if(old){clearTimeout(old.timer);old.cancel.abort();for(const track of old.stream?.getTracks()??[])track.stop();if(old.video){old.video.pause();old.video.srcObject=null;}if(old.id)void rpc('revoke',{id:old.id},{keepalive:true}).catch(()=>{});}
    showInvite();status.textContent=reason;render();
  }
  async function tick(s){
    if(active!==s)return;
    if(!ready||doc.hidden||!getCanvas())return stop('Private share ended with the game feed.');
    try{
      if(!s.paired){
        if(Date.now()>=s.expiresAt)return stop('The invite expired. Start again to share.');
        const response=await rpc('status',{id:s.id},{signal:s.cancel.signal});
        if(active!==s)return;
        if(!response.ok)return stop(failure(response,'The invitation ended. Use Start Private Share to create a fresh link.'));
        const info=await response.json();if(active!==s)return;
        if(Date.now()>=s.expiresAt)return stop('The invite expired. Start again to share.');
        if(info?.ok!==true||typeof info.paired!=='boolean')throw Error();
        s.paired=info.paired;
        if(s.paired){showInvite();status.textContent='Live privately · game picture only.';}
      }
      if(s.paired){
        const source=getCanvas();if(!source||doc.hidden)return stop('Private share ended with the game feed.');
        if(!s.video){
          // Match the proved local viewer path. A WebGL canvas without a
          // preserved drawing buffer is not read directly between frames.
          if(!source.captureStream)throw Error();
          s.source=source;s.stream=source.captureStream(5);
          const tracks=s.stream.getTracks();
          if(tracks.length!==1||tracks[0].kind!=='video')throw Error();
          tracks[0].addEventListener('ended',()=>{if(active===s)stop('Private share ended with the game feed.');},{once:true});
          s.video=doc.createElement('video');s.video.muted=true;s.video.playsInline=true;s.video.srcObject=s.stream;
          s.startupDeadline=Date.now()+5000;
          void s.video.play().catch(()=>{if(active===s)stop('Private video feed unavailable.');});
        }
        if(source!==s.source)throw Error();
        const image=jpeg(doc,s.video);
        if(!image){
          if(Date.now()>=s.startupDeadline)throw Error();
          s.timer=setTimeout(()=>void tick(s),INTERVAL);return;
        }
        const reply=await rpc('frame',{id:s.id,sequence:++s.sequence,jpeg:image},{signal:s.cancel.signal});
        if(active!==s)return;
        if(!reply.ok&&reply.status!==429)return stop(failure(reply,'The private viewing session ended. Use Start Private Share to create a fresh link.'));
      }
      s.timer=setTimeout(()=>void tick(s),INTERVAL);
    }catch(error){if(active===s)stop(['TimeoutError','TypeError'].includes(error?.name)?UNREACHABLE:'Private game picture unavailable. Start again to retry.');}
  }
  start.addEventListener('click',async()=>{
    if(!ready||active||doc.hidden||!getCanvas())return;
    const s={sequence:0,id:null,paired:false,cancel:new AbortController()};active=s;status.textContent='Preparing one-use invitation…';render();
    try{
      // Do not cancel an already-issued offer on Stop: if its bounded reply arrives,
      // the old offer is explicitly revoked below, without surfacing a link.
      const r=await rpc('offer',{});
      if(!r.ok){if(active===s)stop(failure(r,'Private viewer access is not available. Nothing was shared.'));return;}
      const data=await r.json();
      if(!validReply(data)||!validReply(data,'code')||!Number.isSafeInteger(data.expiresAt))throw Error();
      s.id=data.id;s.expiresAt=data.expiresAt;
      if(active!==s){void rpc('revoke',{id:s.id},{keepalive:true}).catch(()=>{});return;}
      if(Date.now()>=s.expiresAt)return stop('The invite expired. Start again to share.');
      const url=new URL(win.location.href);url.search='';url.hash='team-watch='+data.code;
      showInvite(url.href);
      status.textContent='Waiting for pairing (up to one minute). Open the one-use link in a separate approved session on the same account. No video has been sent.';
      s.timer=setTimeout(()=>void tick(s),0);
    }catch(error){if(active===s)stop(['TimeoutError','TypeError'].includes(error?.name)?UNREACHABLE:'Private viewer access is not available. Nothing was shared.');}
  });
  end.addEventListener('click',()=>stop());
  win.addEventListener('pagehide',()=>stop());
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden&&active)stop('Private share stopped when Studio was hidden.');});
  render();
  return {setReady(value){ready=!!value;if(!ready&&active)stop('Private share ended with the game feed.');else render();},stop};
}
export function mountPrivateTeamViewerWatch(host,enabled){
  const doc=host.ownerDocument,win=doc.defaultView;
  const fragment=win.location.hash;
  if(!fragment.startsWith('#team-watch='))return false;
  win.history.replaceState(win.history.state,'',win.location.pathname);
  host.innerHTML='<h2>Private Game Viewer</h2><p role="status"></p><img hidden alt="Shared disposable game picture" style="max-width:100%"><button type="button" class="button secondary">Stop Watching</button>';
  const code=fragment.slice('#team-watch='.length),status=host.querySelector('[role=status]'),
    picture=host.querySelector('img'),end=host.querySelector('button');
  let alive=false,timer,freshTimer,waitTimer,waitUntil,objectUrl,candidateUrl;
  const cancel=new AbortController();
  function clear(){
    clearTimeout(freshTimer);
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl=null;picture.hidden=true;picture.removeAttribute('src');
  }
  function stop(message='Private viewing stopped.'){
    alive=false;cancel.abort();clearTimeout(timer);clearTimeout(waitTimer);clear();
    if(candidateUrl)URL.revokeObjectURL(candidateUrl);
    candidateUrl=null;end.disabled=true;status.textContent=message;
  }
  const noPicture='Paired, but no fresh game picture arrived. Ask the owner to use Start Private Share for a new link.';
  function waitForPicture(){
    if(waitUntil!==undefined)return;
    waitUntil=performance.now()+PICTURE_WAIT_MS;
    status.textContent='Paired · waiting for a fresh game picture…';
    waitTimer=setTimeout(()=>stop(noPicture),PICTURE_WAIT_MS);
  }
  function overdue(){
    if(waitUntil!==undefined&&performance.now()>=waitUntil){stop(noPicture);return true;}
    return false;
  }
  end.addEventListener('click',()=>stop());
  win.addEventListener('pagehide',()=>stop());
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop();});
  if(!enabled||!validOrigin(win.location)||!ID.test(code)||doc.hidden){stop('Private viewer is not enabled on this connection.');return true;}
  alive=true;
  async function poll(id){
    if(!alive||overdue())return;
    try{
      const r=await rpc('watch',{id},{signal:cancel.signal});
      if(!alive||overdue())return;
      if(r.status===204){clear();waitForPicture();}
      else if(r.status===200&&r.headers.get('content-type')==='image/jpeg'){
        const blob=await r.blob();if(!alive||overdue())return;
        if(!blob.size||blob.size>65536)throw Error();
        candidateUrl=URL.createObjectURL(blob);
        const probe=doc.createElement('img');probe.src=candidateUrl;
        await probe.decode();if(!alive||overdue())return;
        clear();objectUrl=candidateUrl;candidateUrl=null;picture.src=objectUrl;picture.hidden=false;
        clearTimeout(waitTimer);waitUntil=undefined;
        status.textContent='Viewing · game picture only.';
        freshTimer=setTimeout(()=>{clear();if(alive)waitForPicture();},FRESH_PICTURE_MS);
      }else if(r.status!==429)return stop(failure(r,'Private share ended or is unavailable.'));
      timer=setTimeout(()=>void poll(id),INTERVAL);
    }catch(error){if(alive)stop(['TimeoutError','TypeError'].includes(error?.name)?UNREACHABLE:'Private share ended or is unavailable.');}
  }
  status.textContent='Connecting to the private Studio viewer…';
  void (async()=>{
    try{
      const r=await rpc('claim',{code},{signal:cancel.signal});
      if(!alive)return;
      if(!r.ok)return stop(failure(r,'Invitation unavailable. Request a new link and use a different approved session on the same account.'));
      const data=await r.json();
      if(!alive)return;
      if(!validReply(data))throw Error();
      waitForPicture();void poll(data.id);
    }catch(error){if(alive)stop(['TimeoutError','TypeError'].includes(error?.name)?UNREACHABLE:'Invitation unavailable. Request a new link.');}
  })();
  return true;
}
