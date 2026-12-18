/** An optional, temporary attachment in the user's own browser. No uploads, save writes,
 * inferred asset names, or request before an explicit play action. */
export function mountDarkDaysLocalAudio(doc) {
  const wrap=doc.createElement('section');
  const label=doc.createElement('label');
  label.append('Attach one local audio file for this session ');
  const input=doc.createElement('input');
  input.type='file';
  input.accept='audio/*,.mp3,.wav,.m4a,.flac,.ogg,.opus';
  label.append(input);
  const media=doc.createElement('audio');
  media.controls=true;
  media.preload='none';
  media.hidden=true;
  const note=doc.createElement('p');
  note.textContent='Optional. No upload or recording is required to play the chapter.';
  let active=null, watcher=null;
  function clear(){
    media.pause();media.removeAttribute('src');media.hidden=true;
    if(active)URL.revokeObjectURL(active);
    active=null;watcher?.disconnect();watcher=null;
  }
  input.addEventListener('change',()=>{
    clear();
    const pick=input.files?.[0];
    if(!pick)return;
    if(!pick.size||pick.size>256*1024*1024||!(/\.(?:mp3|wav|m4a|aac|flac|ogg|opus)$/i.test(pick.name))) {
      note.textContent='Choose a supported audio file under 256 MB.';return;
    }
    active=URL.createObjectURL(pick);
    media.src=active;media.hidden=false;
    note.textContent='Ready. Use Play to listen locally.';
    watcher=new MutationObserver(()=>{if(!wrap.isConnected)clear();});
    watcher.observe(doc.body,{childList:true,subtree:true});
  });
  media.addEventListener('error',()=>{note.textContent='This recording could not be played in this browser.';});
  wrap.append(label,media,note);
  return wrap;
}
