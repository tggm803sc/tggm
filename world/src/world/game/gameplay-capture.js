/** Explicit local silent capture of the actual game canvas, not the desktop
 * or personal microphone. Stops on game teardown/visibility loss. */
export function mountGameplayCapture(container,canvasHost){
 const panel=document.createElement('details');panel.className='w-coop-panel w-gameplay-capture';
 panel.innerHTML='<summary>Video capture</summary><div><p>Record your game canvas only (silent, up to 30 seconds). Your file stays local.</p><button data-start type="button">Record gameplay</button><button data-stop type="button" disabled>Finish recording</button><p data-status role="status">Ready</p><a data-download hidden download="TGG-Gameplay.webm">Save clip</a><p><a href="./film-studio/studio-clips.html" target="_blank" rel="noopener">Open Video Creator</a></p></div>';
 container.append(panel);
 const get=q=>panel.querySelector(q),start=get('[data-start]'),stop=get('[data-stop]'),status=get('[data-status]'),download=get('[data-download]');
 let rec=null,stream=null,timer=null,blobUrl=null,discard=false,closed=false;
 function release(){clearTimeout(timer);timer=null;stream?.getTracks().forEach(t=>t.stop());stream=null;rec=null;start.disabled=false;stop.disabled=true;}
 function finish(cancel=false){if(!rec)return;discard=cancel;clearTimeout(timer);if(rec.state!=='inactive')rec.stop();}
 function onHidden(){if(document.hidden){finish(true);status.textContent='Recording stopped because the game lost focus.';}}
 function onPageHide(){finish(true);}
 start.onclick=()=>{if(rec||closed)return;const canvas=canvasHost.querySelector('canvas');if(!canvas?.captureStream||!window.MediaRecorder){status.textContent='Canvas recording is not available in this browser.';return;}
  if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null;}download.hidden=true;discard=false;
  try{stream=canvas.captureStream(24);const mime=['video/webm;codecs=vp8','video/webm','video/mp4'].find(m=>MediaRecorder.isTypeSupported(m));rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:1800000}:{videoBitsPerSecond:1800000});const chunks=[];
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};rec.onerror=()=>{discard=true;status.textContent='Capture failed.';finish(true);};
   rec.onstop=()=>{const type=rec?.mimeType||'video/webm';if(!discard&&!closed){const b=new Blob(chunks,{type});if(b.size){blobUrl=URL.createObjectURL(b);download.href=blobUrl;download.download='TGG-Gameplay.'+(type.includes('mp4')?'mp4':'webm');download.hidden=false;status.textContent='Clip ready · '+Math.round(b.size/1024)+' KB';}else status.textContent='No video frames captured.';}release();};
   rec.start(500);start.disabled=true;stop.disabled=false;status.textContent='Recording video only…';timer=setTimeout(()=>finish(false),30000);
  }catch(e){release();status.textContent='Capture unavailable: '+e.message;}};
 stop.onclick=()=>finish(false);document.addEventListener('visibilitychange',onHidden);window.addEventListener('pagehide',onPageHide);
 return ()=>{closed=true;finish(true);release();if(blobUrl)URL.revokeObjectURL(blobUrl);document.removeEventListener('visibilitychange',onHidden);window.removeEventListener('pagehide',onPageHide);panel.remove();};
}
