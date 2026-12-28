/**
 * Studio 808 recording room. A local microphone is armed only by a direct
 * player action. The room clock synchronizes cues, not an audio stream; take
 * files remain local until the owner explicitly chooses Share take.
 */
const MAX_BYTES=1024*1024,CHUNK_BYTES=12*1024;
const STUDIO='scene-venue-studio-808';
const MIME_CHOICES=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4;codecs=mp4a.40.2','audio/webm','audio/ogg','audio/mp4'];
const validMime=m=>MIME_CHOICES.includes(m);
const safeName=s=>String(s||'Studio-808').replace(/[^A-Za-z0-9_-]+/g,'-').slice(0,40)||'Studio-808';
const ext=m=>m?.startsWith('audio/mp4')?'m4a':m?.startsWith('audio/ogg')?'ogg':'webm';
function authenticatedPose(p){return p?.scene===STUDIO&&p.onFoot===true;}
function encode(bytes){let result='';for(let i=0;i<bytes.length;i++)result+=String.fromCharCode(bytes[i]);return btoa(result);}
function decode(value){return Uint8Array.from(atob(value),c=>c.charCodeAt(0));}
function saveBlob(blob,name){
  const url=URL.createObjectURL(blob), link=document.createElement('a');
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function mountStudioRecordingPanel(container,{transport,pose}){
  const panel=document.createElement('section');panel.className='w-studio-coop-recording';panel.hidden=true;
  panel.innerHTML='<h3>Studio 808 · Group recording</h3>'+
    '<p>Invite up to four players. Enter the walk-in studio together. Each performer controls their own microphone.</p>'+
    '<p data-studio-status role="status">Enter Studio 808</p>'+
    '<div data-studio-controls hidden><label>Take name <input maxlength="40" value="Studio 808 Session" data-studio-title></label>'+
    '<label>Tempo <input type="number" min="40" max="220" value="92" data-studio-bpm></label>'+
    '<label>Take length <select data-studio-length><option value="10000">10 seconds</option><option value="20000">20 seconds</option><option value="30000">30 seconds</option></select></label>'+
    '<p data-studio-roster></p><button type="button" data-studio-arm>Arm microphone</button>'+
    '<small>Arm enables your mic for the next shared count-in. Only you can share your completed take. No live voice chat.</small>'+
    '<div data-studio-host hidden><button type="button" data-studio-start>Start group take</button>'+
    '<button type="button" data-studio-finish hidden>End group take</button><button type="button" data-studio-cancel hidden>Cancel take</button></div>'+
    '<p data-studio-countdown aria-live="polite"></p>'+
    '<div data-studio-local hidden><h4>Your local take</h4><audio controls preload="none"></audio>'+
    '<button type="button" data-studio-save>Save local take</button><button type="button" data-studio-share>Share take with this room</button>'+
    '<small>Shared clips are temporary; download them before leaving or starting a new take.</small></div>'+
    '<div data-studio-clips><h4>Shared takes</h4><ul></ul></div></div>'+
    '<p data-studio-feedback aria-live="polite"></p>';
  container.append(panel);
  const q=s=>panel.querySelector(s),status=q('[data-studio-status]'),controls=q('[data-studio-controls]'),
    arm=q('[data-studio-arm]'),start=q('[data-studio-start]'),finish=q('[data-studio-finish]'),cancel=q('[data-studio-cancel]'),
    countdown=q('[data-studio-countdown]'),feedback=q('[data-studio-feedback]'),recorders=q('[data-studio-roster]'),
    local=q('[data-studio-local]'),audio=local.querySelector('audio'),share=q('[data-studio-share]'),
    clips=q('[data-studio-clips] ul');
  let view=null,stream=null,recorder=null,recordingId=null,localTake=null,localUrl=null,epoch=0,
    armedAt=0,latestSync=0,busy=false,clipKey='',closed=false,watchdog=null,countTimer=null,finishedId=null;
  let ownedClip=null;
  function note(message){feedback.textContent=message;}
  function stopTracks(){if(stream){for(const t of stream.getTracks())t.stop();stream=null;}armedAt=0;}
  function stopCapture(discard=false){
    const current=recorder;
    if(current){if(discard)current.discard=true;if(current.rec.state!=='inactive')try{current.rec.stop();}catch{}}
    stopTracks();clearTimeout(countTimer);countTimer=null;
    clearTimeout(watchdog);watchdog=null;
  }
  function clearLocal(){
    localTake=null; if(localUrl)URL.revokeObjectURL(localUrl);localUrl=null;
    audio.pause();audio.removeAttribute('src');audio.load();local.hidden=true;
  }
  function reset(){
    epoch++;view=null;latestSync=0;finishedId=null;recordingId=null;
    stopCapture(true);recorder=null;clearLocal();busy=false;clipKey='';ownedClip=null;
    clips.replaceChildren();panel.hidden=true;controls.hidden=true;note('');
  }
  async function act(op,payload){const current=epoch;const result=await transport(op,payload);if(closed||epoch!==current)throw Error('The recording room changed.');return result;}
  function showTake(blob,meta){
    clearLocal();localTake={blob,...meta};localUrl=URL.createObjectURL(blob);
    audio.src=localUrl;local.hidden=false;note('Local take captured. Only you can choose to share it.');paint();
  }
  function frameCapture(snapshot){
    if(!stream||recorder||!snapshot?.take?.recordingForYou||snapshot.take.id===finishedId)return;
    if(!authenticatedPose(pose())||performance.now()-latestSync>1000)return;
    const currentEpoch=epoch, id=snapshot.take.id;
    try{
      const selected=MIME_CHOICES.find(m=>MediaRecorder.isTypeSupported?.(m));
      const rec=new MediaRecorder(stream,selected?{mimeType:selected,audioBitsPerSecond:64000}:undefined);
      const actual=rec.mimeType||selected;
      if(!validMime(actual)){stopTracks();note('This browser uses an unsupported recording format.');return;}
      const parts=[];let bytes=0;
      const started=performance.now(),offsetMs=Math.round(snapshot.phase==='recording'?snapshot.take.elapsedMs:0);
      const capture={rec,discard:false,id};recorder=capture;recordingId=id;
      rec.ondataavailable=e=>{
        if(capture.discard||!e.data?.size)return;
        bytes+=e.data.size;
        if(bytes>MAX_BYTES){capture.discard=true;note('Take exceeded the 1 MB temporary limit.');stopCapture(true);return;}
        parts.push(e.data);
      };
      rec.onerror=()=>{capture.discard=true;stopCapture(true);note('Recording failed.');};
      rec.onstop=()=>{
        if(recorder===capture)recorder=null;
        finishedId=id;
        const durationMs=Math.max(1,Math.min(32000,Math.round(performance.now()-started)));
        stopTracks();
        if(!capture.discard&&epoch===currentEpoch&&!closed&&bytes&&authenticatedPose(pose())){
          showTake(new Blob(parts,{type:actual}),{take:id,durationMs,offsetMs,mime:actual});
        }
        paint();
      };
      rec.start(250);
      note('RECORDING · your microphone is active.');
      clearTimeout(watchdog);
      watchdog=setTimeout(()=>stopCapture(false),Math.max(1,Math.min(30000,snapshot.take.remainingMs||30000)));
      paint();
    }catch(e){stopCapture(true);note('Cannot start recording: '+String(e.message||e));paint();}
  }
  function paint(){
    const here=Boolean(view?.here&&authenticatedPose(pose()));
    controls.hidden=!here;
    if(!view){status.textContent='Not connected';return;}
    status.textContent=here?'Private recording room · '+view.presentCount+' in studio':'Enter the free-roam Studio 808 on foot.';
    if(!here)return;
    const active=view.phase==='count-in'||view.phase==='recording';
    recorders.textContent=view.readyCount+' performer(s) armed · '+view.presentCount+' present';
    arm.textContent=stream?(recorder?'Stop my recording':'Disarm microphone'):'Arm microphone';
    arm.disabled=busy||(!stream&&active);
    q('[data-studio-host]').hidden=!view.host;
    start.hidden=active;start.disabled=busy||view.presentCount<2||view.readyCount<1;
    finish.hidden=view.phase!=='recording';finish.disabled=busy;
    cancel.hidden=!active;cancel.disabled=busy;
    for(const el of [q('[data-studio-title]'),q('[data-studio-bpm]'),q('[data-studio-length]')])el.disabled=!view.host||active||busy;
    countdown.textContent=view.phase==='count-in'?'Count-in · '+Math.ceil(view.take.untilStartMs/1000)+' s':
      view.phase==='recording'?'REC · '+Math.ceil(view.take.remainingMs/1000)+' s left'+(recorder?' · microphone active':''):
      view.phase==='review'?'Review · '+view.take.title:'Waiting for performers';
    share.disabled=busy||!localTake||view.phase!=='review'||localTake.take!==view.take?.id;
    if(localTake&&view.take?.id!==localTake.take)share.title='This local take belongs to an earlier session; save it locally.';
    else share.title='';
  }
  function drawClips(rows){
    const key=JSON.stringify(rows);
    if(key===clipKey)return;
    clipKey=key;ownedClip=rows.find(r=>r.owned)||null;
    clips.replaceChildren(...rows.map(clip=>{
      const li=document.createElement('li'),label=document.createElement('span');
      label.textContent=clip.alias+' · '+(clip.durationMs/1000).toFixed(1)+'s · offset '+clip.offsetMs+'ms';
      li.append(label);
      const download=document.createElement('button');download.type='button';download.textContent='Download';
      download.onclick=()=>void downloadClip(clip);li.append(download);
      if(clip.owned){const remove=document.createElement('button');remove.type='button';remove.textContent='Remove shared copy';remove.onclick=()=>void removeClip(clip);li.append(remove);}
      return li;
    }));
  }
  function sync(next){
    if(closed)return;
    if(!next){if(!panel.hidden)reset();return;}
    panel.hidden=false;view=next;latestSync=performance.now();
    if(!next.here||!authenticatedPose(pose())){
      stopCapture(true);recordingId=null;clearTimeout(countTimer);countTimer=null;
    }else{
      const active=next.phase==='count-in'||next.phase==='recording';
      if(recorder&&(!next.take||recordingId!==next.take.id||!next.take.recordingForYou))stopCapture(true);
      else if(recorder&&next.phase==='review')stopCapture(false);
      if(!active&&stream&&!recorder&&!next.armed)stopTracks();
      if(stream&&!recorder&&!active&&armedAt&&performance.now()-armedAt>60000){stopTracks();void act('studio',{action:'arm',enabled:false}).catch(()=>{});note('Microphone arm expired.');}
      if(stream&&next.take?.recordingForYou&&next.take.id!==finishedId){
        if(next.phase==='recording')frameCapture(next);
        else if(next.phase==='count-in'&&!recorder){
          clearTimeout(countTimer);
          countTimer=setTimeout(()=>{if(view?.take?.id===next.take.id&&view.phase==='count-in')frameCapture(view);},Math.max(0,next.take.untilStartMs));
        }
      }
    }
    drawClips(next.clips||[]);paint();
  }
  async function command(action,payload={}){
    if(busy)return;
    busy=true;paint();
    try{const r=await act('studio',{action,...payload});if(r.studio)sync(r.studio);}
    catch(e){note(e.message||String(e));}
    finally{busy=false;paint();}
  }
  arm.onclick=async()=>{
    if(busy||!view?.here||!authenticatedPose(pose()))return;
    if(stream||recorder){
      stopCapture(true);await command('arm',{enabled:false});return;
    }
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){note('Microphone recording needs a supported secure browser.');return;}
    const current=epoch;busy=true;paint();
    try{
      const opened=await navigator.mediaDevices.getUserMedia({audio:true});
      if(closed||current!==epoch||!authenticatedPose(pose())){opened.getTracks().forEach(t=>t.stop());return;}
      stream=opened;armedAt=performance.now();
      const r=await act('studio',{action:'arm',enabled:true});if(r.studio)sync(r.studio);
      note('Microphone armed. It will record only during the next group take.');
    }catch(e){stopTracks();note('Could not arm microphone: '+(e.message||e));}
    finally{busy=false;paint();}
  };
  start.onclick=()=>command('start',{title:q('[data-studio-title]').value.trim(),bpm:Number(q('[data-studio-bpm]').value),durationMs:Number(q('[data-studio-length]').value)});
  finish.onclick=()=>command('finish');cancel.onclick=()=>command('cancel');
  q('[data-studio-save]').onclick=()=>{if(localTake)saveBlob(localTake.blob,'Studio-808-local.'+ext(localTake.mime));};
  share.onclick=async()=>{
    if(busy||!localTake||view?.phase!=='review'||localTake.take!==view.take?.id)return;
    const take=localTake;busy=true;paint();
    try{
      const bytes=new Uint8Array(await take.blob.arrayBuffer());
      if(bytes.length>MAX_BYTES)throw Error('Take exceeds the 1 MB sharing limit.');
      const begin=await act('studio-audio',{action:'begin',take:take.take,mime:take.mime,bytes:bytes.length,durationMs:take.durationMs,offsetMs:take.offsetMs});
      for(let i=0,index=0;i<bytes.length;i+=CHUNK_BYTES,index++){
        await act('studio-audio',{action:'chunk',take:take.take,id:begin.id,index,data:encode(bytes.subarray(i,i+CHUNK_BYTES))});
      }
      const done=await act('studio-audio',{action:'publish',take:take.take,id:begin.id});
      if(done.studio)sync(done.studio);note('Shared with the current recording room.');
    }catch(e){note('Share failed: '+(e.message||e));}
    finally{busy=false;paint();}
  };
  async function downloadClip(clip){
    const takeId=view?.take?.id;if(busy||!takeId||view.phase!=='review'||clip.bytes>MAX_BYTES)return;
    busy=true;paint();
    try{
      const blocks=[],count=Math.ceil(clip.bytes/CHUNK_BYTES);let size=0;
      for(let index=0;index<count;index++){
        const response=await act('studio-audio',{action:'download',take:takeId,id:clip.id,index});
        const block=decode(response.data);
        if(response.index!==index||response.total!==count||block.length!==Math.min(CHUNK_BYTES,clip.bytes-size))throw Error('Unexpected audio chunk.');
        size+=block.length;blocks.push(block);
      }
      if(size!==clip.bytes)throw Error('Incomplete audio take.');
      saveBlob(new Blob(blocks,{type:clip.mime}),safeName(clip.alias)+'-Studio808-'+clip.offsetMs+'ms.'+ext(clip.mime));
      note('Take downloaded. Offset is an approximate alignment guide.');
    }catch(e){note('Download failed: '+(e.message||e));}
    finally{busy=false;paint();}
  }
  async function removeClip(clip){
    if(busy||!view?.take||!clip.owned)return;
    busy=true;paint();
    try{const r=await act('studio-audio',{action:'delete',take:view.take.id,id:clip.id});if(r.studio)sync(r.studio);note('Your shared copy was removed.');}
    catch(e){note(e.message||String(e));}
    finally{busy=false;paint();}
  }
  // A stalled poll, closed tab, loss of the studio, or room disconnect must
  // stop every local track. Do not silently continue a group recording.
  const lease=setInterval(()=>{
    if(stream&&(!authenticatedPose(pose())||performance.now()-latestSync>1200)){stopCapture(true);note('Microphone released: session connection lost.');paint();}
  },200);
  function visibility(){if(document.hidden&&stream){stopCapture(true);if(view?.here)void act('studio',{action:'arm',enabled:false}).catch(()=>{});note('Microphone released while the game was hidden.');paint();}}
  document.addEventListener('visibilitychange',visibility);
  return {sync,reset,destroy(){closed=true;reset();clearInterval(lease);document.removeEventListener('visibilitychange',visibility);panel.remove();}};
}
