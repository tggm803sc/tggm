import { h } from '../../ui/dom.js';
import { ACTIVE_FIT_TARGET_METERS, ACTIVE_FIT_WORKOUT_CUES, meaningfulMotion, motionFrameLuma } from '../life/active-fit.js';

// The stream only ever points to this visible muted video and this small
// in-memory canvas. Never make recordings, screenshots, uploads, or pixel saves.
export function mountActiveFitPanel(root,{onComplete,onClose,title='TGG Active Fit'}={}){
  let mode=null,cues=0,lastCue=-Infinity,priorFrame=null,stream=null,interval=null,generation=0,closed=false;
  const video=h('video',{muted:true,playsinline:true,autoplay:true}); video.muted=true; video.hidden=true;
  const canvas=h('canvas',{width:32,height:24}); canvas.hidden=true;
  const btn=(text,onclick)=>h('button',{type:'button',text,onclick});
  const status=h('p',{role:'status',text:'Choose a local webcam session or the no-camera routine.'});
  const counter=h('p',{class:'active-fit-counter',text:'0 / '+ACTIVE_FIT_WORKOUT_CUES+' activity cues'});
  const startCamera=btn('Enable camera for this workout',()=>enableCamera());
  const startManual=btn('Start no-camera workout',()=>beginManual());
  const stop=btn('Stop camera',()=>haltCamera('Camera stopped. Continue with a new manual or camera session.'));
  stop.hidden=true;
  const manual=btn('Mark one activity cue',()=>mark('self-paced'));
  manual.hidden=true;
  const dialog=h('dialog',{class:'active-fit-dialog','aria-labelledby':'active-fit-title'},
    h('header',{},h('h2',{id:'active-fit-title',text:title}),btn('Close Active Fit',()=>close())),
    h('p',{text:'Camera is off by default. If enabled, video is processed in this tab only, with no microphone, recordings, or uploads. The counter senses broad picture changes; it does not judge movement form or measure exercise.'}),
    h('p',{text:'The no-camera routine uses your own keyboard or touch confirmations. You can stop at any time.'}),
    h('div',{class:'active-fit-actions'},startCamera,startManual,stop,manual),video,canvas,counter,status);
  function release(media){for(const track of media?.getTracks?.()||[])try{track.stop();}catch{/* stop all remaining tracks */}}
  function haltCamera(message){
    generation++;
    if(interval!==null){clearInterval(interval);interval=null;}
    release(stream);stream=null;priorFrame=null;
    video.pause();video.srcObject=null;video.hidden=true;
    canvas.width=32;
    stop.hidden=true;
    if(mode==='camera-motion'||mode==='requesting')mode=null;
    if(message)status.textContent=message;
  }
  function visuallyRefresh(){
    counter.textContent=cues+' / '+ACTIVE_FIT_WORKOUT_CUES+' activity cues';
  }
  function start(modeId,text){
    mode=modeId;cues=0;lastCue=-Infinity;
    visuallyRefresh();status.textContent=text;
  }
  function beginManual(){
    if(closed)return;
    haltCamera();
    start('self-paced','Move at your own pace, then press or tap to mark each cue.');
    manual.hidden=false;
    manual.focus();
  }
  function mark(forMode){
    if(mode!==forMode||closed)return;
    const now=performance.now();
    if(now-lastCue<(forMode==='self-paced'?550:900))return;
    lastCue=now;cues+=1;visuallyRefresh();
    if(cues<ACTIVE_FIT_WORKOUT_CUES)return;
    const receiptMode=mode;
    haltCamera();
    mode=null;manual.hidden=true;
    let result;
    try{result=onComplete?.({mode:receiptMode,cues});}catch{/* show unsaved below */}
    status.textContent=result?.ok?'Workout saved.':'Workout complete. No save was written.';
  }
  function sample(){
    if(mode!=='camera-motion'||video.readyState<2)return;
    try{
      const painter=canvas.getContext('2d',{willReadFrequently:true});
      if(!painter)throw Error('Canvas unavailable');
      painter.drawImage(video,0,0,32,24);
      const frame=motionFrameLuma(painter.getImageData(0,0,32,24).data);
      const signal=meaningfulMotion(priorFrame,frame);
      priorFrame=frame;
      if(signal)mark('camera-motion');
    }catch{haltCamera('Camera motion is unavailable. Use the no-camera routine.');}
  }
  async function enableCamera(){
    if(closed||mode==='requesting')return;
    haltCamera();
    start('requesting','Waiting for camera permission. The microphone is not requested.');
    manual.hidden=true;stop.hidden=false;
    const own=generation;
    let chosen;
    try{
      if(!globalThis.isSecureContext||typeof navigator.mediaDevices?.getUserMedia!=='function')
        throw Error('Camera not available here');
      chosen=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:320},height:{ideal:240},frameRate:{ideal:12,max:15}}});
      if(closed||own!==generation||document.hidden){release(chosen);return;}
      stream=chosen;
      for(const track of chosen.getTracks()){
        if(track.kind!=='video'){track.stop();continue;}
        track.addEventListener('ended',()=>{if(own===generation)haltCamera('Camera disconnected. Use the no-camera routine.');},{once:true});
      }
      video.srcObject=chosen;video.hidden=false;
      await video.play();
      if(closed||own!==generation||document.hidden){release(chosen);return;}
      start('camera-motion','Camera active locally. Broad changes in the frame can mark activity cues.');
      interval=setInterval(sample,185);
    }catch{
      release(chosen);
      if(!closed&&own===generation)haltCamera('Camera unavailable or permission wasn’t granted. Use the no-camera routine.');
    }
  }
  function blur(){if(stream||mode==='requesting')haltCamera('Camera stopped when this page lost focus.');}
  function visibility(){if(document.hidden)blur();}
  let removals;
  function close(){
    if(closed)return;
    closed=true;
    haltCamera();
    removals?.disconnect();
    window.removeEventListener('blur',blur);
    window.removeEventListener('pagehide',blur);
    document.removeEventListener('visibilitychange',visibility);
    dialog.remove();
    onClose?.();
  }
  // The native modal receives keyboard activation and Escape. Do not let the
  // World key router also close the phone, move the avatar, or flip the camera.
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  dialog.addEventListener('close',close);
  video.addEventListener('error',()=>{if(stream||mode==='requesting')haltCamera('Camera playback stopped. Use the no-camera routine.');});
  window.addEventListener('blur',blur);
  window.addEventListener('pagehide',blur);
  document.addEventListener('visibilitychange',visibility);
  root.append(dialog);
  removals=new MutationObserver(()=>{if(!dialog.isConnected)close();});
  removals.observe(document.documentElement,{childList:true,subtree:true});
  try{dialog.showModal();}catch(error){close();throw error;}
  return {close,root:dialog};
}

export function activeFitCityLabel(record){
  if(!record?.city)return 'On foot in Meridian: opt in to the City 100 m.';
  if(record.city.stage==='done')return 'City 100 m complete.';
  return record.city.meters+' / '+ACTIVE_FIT_TARGET_METERS+' m walked or jogged · saves every 5 m.';
}
