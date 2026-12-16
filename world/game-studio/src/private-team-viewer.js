const API='/__tgg/team-view/';
const ID=/^[a-f0-9]{32}$/;
const INTERVAL=300;
const validOrigin=loc=>(loc.protocol==='http:'&&loc.hostname==='127.0.0.1')||
  (loc.protocol==='https:'&&loc.hostname.endsWith('.ts.net'));
function rpc(op,body,{keepalive=false}={}){
  return fetch(API+op,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{'content-type':'application/json'},body:JSON.stringify(body),keepalive,
    signal:AbortSignal.timeout(1200)});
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
  if(!start||!end||!invite||!status)return noop;
  panel.hidden=false;
  let ready=false,active=null;
  function render(){start.disabled=!ready||!!active;end.disabled=!active;}
  function stop(reason='Private share stopped.'){
    const old=active;active=null;
    if(old){clearTimeout(old.timer);for(const track of old.stream?.getTracks()??[])track.stop();if(old.video){old.video.pause();old.video.srcObject=null;}if(old.id)void rpc('revoke',{id:old.id},{keepalive:true}).catch(()=>{});}
    invite.value='';invite.hidden=true;status.textContent=reason;render();
  }
  async function tick(s){
    if(active!==s)return;
    if(!ready||doc.hidden||!getCanvas())return stop('Private share ended with the game feed.');
    try{
      if(!s.paired){
        if(Date.now()>=s.expiresAt)return stop('The invite expired. Start again to share.');
        const response=await rpc('status',{id:s.id});
        if(active!==s)return;
        if(!response.ok)throw Error();
        const info=await response.json();if(active!==s)return;
        if(info?.ok!==true||typeof info.paired!=='boolean')throw Error();
        s.paired=info.paired;
        if(s.paired){invite.value='';invite.hidden=true;status.textContent='Live privately · game picture only.';}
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
        const reply=await rpc('frame',{id:s.id,sequence:++s.sequence,jpeg:image});
        if(active!==s)return;
        if(!reply.ok&&reply.status!==429)throw Error();
      }
      s.timer=setTimeout(()=>void tick(s),INTERVAL);
    }catch{if(active===s)stop('Private share unavailable or ended. Start again to retry.');}
  }
  start.addEventListener('click',async()=>{
    if(!ready||active||doc.hidden||!getCanvas())return;
    const s={sequence:0,id:null,paired:false};active=s;status.textContent='Preparing one-use invitation…';render();
    try{
      const r=await rpc('offer',{}),data=r.ok&&await r.json();
      if(!validReply(data)||!validReply(data,'code')||!Number.isSafeInteger(data.expiresAt))throw Error();
      s.id=data.id;s.expiresAt=data.expiresAt;
      if(active!==s){void rpc('revoke',{id:s.id},{keepalive:true}).catch(()=>{});return;}
      const url=new URL(win.location.href);url.search='';url.hash='team-watch='+data.code;
      invite.value=url.href;invite.hidden=false;
      status.textContent='Waiting for the same account in a separate approved session. No video has been sent.';
      s.timer=setTimeout(()=>void tick(s),0);
    }catch{if(active===s)stop('Private viewer access is not available. Nothing was shared.');}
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
  let alive=false,timer,deadline,objectUrl;
  function clear(){clearTimeout(deadline);if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;picture.hidden=true;picture.removeAttribute('src');}
  function stop(message='Private viewing stopped.'){alive=false;clearTimeout(timer);clear();end.disabled=true;status.textContent=message;}
  end.addEventListener('click',()=>stop());
  win.addEventListener('pagehide',()=>stop());
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop();});
  if(!enabled||!validOrigin(win.location)||!ID.test(code)||doc.hidden){stop('Private viewer is not enabled on this connection.');return true;}
  alive=true;
  async function poll(id){
    if(!alive)return;
    try{
      const r=await rpc('watch',{id});
      if(!alive)return;
      if(r.status===204){clear();status.textContent='Waiting for fresh game picture…';}
      else if(r.status===200&&r.headers.get('content-type')==='image/jpeg'){
        const blob=await r.blob();if(!alive)return;
        if(!blob.size||blob.size>65536)throw Error();
        clear();objectUrl=URL.createObjectURL(blob);picture.src=objectUrl;picture.hidden=false;status.textContent='Viewing · game picture only.';
        deadline=setTimeout(()=>{clear();if(alive)status.textContent='Waiting for fresh game picture…';},2000);
      }else if(r.status!==429)throw Error();
      timer=setTimeout(()=>void poll(id),INTERVAL);
    }catch{if(alive)stop('Private share ended or is unavailable.');}
  }
  status.textContent='Checking the single-use invitation…';
  void (async()=>{
    try{
      const r=await rpc('claim',{code}),data=r.ok&&await r.json();
      if(!alive)return;
      if(!validReply(data))throw Error();
      status.textContent='Waiting for fresh game picture…';void poll(data.id);
    }catch{if(alive)stop('Invitation unavailable. Sign in to the same account from a different approved session.');}
  })();
  return true;
}
