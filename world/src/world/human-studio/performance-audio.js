import { QUIET_MOUTH, sampleMouthSignal, smoothMouthCues } from './mouth-cues.js';

const MAX_FILE_BYTES=128*1024*1024;
export const isLocalPerformanceAudio=file=>!!file&&file.size>0&&file.size<=MAX_FILE_BYTES&&
  (/^audio\//i.test(file.type||'')||/\.(?:mp3|wav|m4a|aac|flac|ogg|opus|webm)$/i.test(file.name||''));

const ignore=p=>{if(p&&typeof p.catch==='function')p.catch(()=>{});};
const closeContext=context=>{try{if(context?.state!=='closed')ignore(context?.close());}catch{/* closed already */}};
const releaseStream=stream=>{for(const track of stream?.getTracks?.()||[])try{track.stop();}catch{/* already stopped */}};

/**
 * An analyser owned by exactly one panel. Only a mounted trusted UI action
 * should call startFile/startMicrophone. There is no fetch, recorder, upload,
 * autoplay, or mic output connection above zero.
 */
export function createHumanPerformanceAudio({
  browser=globalThis, mobile=false, onMouth=()=>{}, onStatus=()=>{},
}={}) {
  let active=null,disposed=false;
  const every=mobile?50:33;
  const publish=(status,message)=>{if(!disposed)onStatus({status,message});};

  function release(current){
    if(!current)return;
    if(current.frame!=null)browser.cancelAnimationFrame?.(current.frame);
    for(const detach of current.listeners)detach();
    if(current.media){
      current.media.pause();current.media.removeAttribute('src');current.media.load();
    }
    if(current.url)browser.URL.revokeObjectURL(current.url);
    releaseStream(current.stream);
    for(const node of current.nodes)try{node.disconnect();}catch{/* disposed */}
    closeContext(current.context);
  }
  function stop(reason='Stopped. Audio stays on this device.'){
    const current=active;
    active=null;release(current);
    onMouth(QUIET_MOUTH);
    publish('idle',reason);
  }
  function start(kind){
    if(disposed)return null;
    if(active)stop();
    const make=browser.AudioContext||browser.webkitAudioContext;
    if(!make){publish('error','Web Audio is not available in this browser.');return null;}
    try {
      const context=new make();
      const current={kind,context,nodes:[],listeners:[],frame:null};
      active=current;
      current.band=context.createAnalyser();
      current.band.fftSize=mobile?512:1024;
      current.band.smoothingTimeConstant=.25;
      current.time=new Uint8Array(current.band.fftSize);
      current.frequencies=new Uint8Array(current.band.frequencyBinCount);
      current.nodes.push(current.band);
      publish('starting',kind==='mic'?'Waiting for microphone permission…':'Loading the local track…');
      return current;
    }catch(error){fail(active,error);return null;}
  }
  function link(current,node,volume){
    const limiter=current.context.createGain();
    limiter.gain.value=volume;
    current.nodes.push(node,limiter);
    node.connect(current.band);
    current.band.connect(limiter);
    limiter.connect(current.context.destination);
  }
  function animate(current){
    let value=QUIET_MOUTH,last=null;
    const tick=now=>{
      if(active!==current||disposed)return;
      if(last==null||now-last>=every){
        const dt=last==null?every/1000:(now-last)/1000;
        last=now;
        current.band.getByteTimeDomainData(current.time);
        current.band.getByteFrequencyData(current.frequencies);
        value=smoothMouthCues(value,sampleMouthSignal(current.time,current.frequencies,current.context.sampleRate),dt);
        onMouth(value);
      }
      if(active===current&&!disposed)current.frame=browser.requestAnimationFrame(tick);
    };
    current.frame=browser.requestAnimationFrame(tick);
  }
  function fail(current,error){
    if(active!==current)return;
    stop();
    const text=error?.name==='NotAllowedError'
      ? 'Permission was not granted. Nothing is listening or playing.'
      : 'Could not start this local audio source. Check the file or browser permission.';
    publish('error',text);
  }

  async function startFile(file){
    if(disposed)return false;
    if(!isLocalPerformanceAudio(file)){
      if(active)stop();
      publish('error','Choose a local audio file up to 128 MB.');return false;
    }
    const current=start('file');
    if(!current)return false;
    try{
      const media=new browser.Audio();
      const url=browser.URL.createObjectURL(file);
      current.media=media; current.url=url; media.src=url;
      const ended=()=>{if(active===current)stop('Track ended. Audio source released.');};
      const broken=()=>fail(current,new Error('audio decode'));
      media.addEventListener('ended',ended);media.addEventListener('error',broken);
      current.listeners.push(()=>media.removeEventListener('ended',ended),()=>media.removeEventListener('error',broken));
      link(current,current.context.createMediaElementSource(media),.85);
      // Initiate both calls during the same deliberate click; file selection
      // by itself is never permission to begin playback.
      await Promise.all([current.context.resume(),media.play()]);
      if(active!==current)return false;
      publish('file','Local track playing. Shapes follow its level and tone, not exact words.');
      animate(current);return true;
    }catch(error){fail(current,error);return false;}
  }

  async function startMicrophone(){
    if(disposed)return false;
    const get=browser.navigator?.mediaDevices;
    if(!browser.isSecureContext||!get?.getUserMedia){
      if(active)stop();
      publish('error','Microphone preview requires browser permission on HTTPS or localhost.');return false;
    }
    const current=start('mic');
    if(!current)return false;
    try{
      // Stop/dispose can win the permission race. A late stream must still be
      // stopped, even if resume rejects before its permission prompt resolves.
      const permission=Promise.resolve(get.getUserMedia({audio:true,video:false})).then(stream=>{
        if(active!==current||disposed){releaseStream(stream);return null;}
        current.stream=stream;return stream;
      });
      const [,stream]=await Promise.all([current.context.resume(),permission]);
      if(!stream||active!==current)return false;
      for(const track of stream.getAudioTracks?.()||[]){
        const ended=()=>{if(active===current)stop('Microphone ended. Audio source released.');};
        track.addEventListener?.('ended',ended);
        current.listeners.push(()=>track.removeEventListener?.('ended',ended));
      }
      link(current,current.context.createMediaStreamSource(stream),0);
      publish('mic','Microphone is live locally. No recording, upload, or speaker monitoring.');
      animate(current);return true;
    }catch(error){fail(current,error);return false;}
  }

  return {startFile,startMicrophone,stop,
    dispose(){if(disposed)return; stop();disposed=true;},
    source:()=>active?.kind||null};
}
