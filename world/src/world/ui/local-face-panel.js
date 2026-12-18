import { h } from '../../ui/dom.js';
import { APPEARANCE, FACE_RIG_CONTROLS, resolveFaceRig, STUDIO_APPEARANCE } from '../avatar-config.js';
import { loadFaceKit, localFaceDetect } from '../avatar/local-face-runtime.js';
import { scanFaceRig } from '../avatar/local-face-map.js';

/** UI lifetime is shorter than the creation step; no pixel crosses this boundary. */
export function mountLocalFacePanel({ avatar, onPreview, onApply, onPlayLook }, deps = {}) {
  const kitLoader = deps.kitLoader || loadFaceKit;
  const detect = deps.detect || localFaceDetect;
  const media = deps.media || navigator.mediaDevices;
  const bitmapFor = deps.bitmapFor || globalThis.createImageBitmap;
  const scope = new AbortController();
  let stream, kit, analysis, disposal = false, deviceEpoch = 0;
  let processed = { ...avatar, faceRig:resolveFaceRig(avatar) };
  let applied = { ...processed };
  let kitLoading = false;
  let cameraBusy = false;
  let acquiring = false;
  const surface = h('details', { class:'w-face-scan', 'data-face-studio':'' });
  const status = h('p', { class:'w-fineprint', role:'status', 'aria-live':'polite', text:'Manual sculpting is always available.' });
  const choices = h('div', { class:'w-face-grid' });
  const manual = h('details', {}, h('summary',{text:'Manual controls and fine-tuning'}));
  const video = h('video',{ hidden:true, muted:true, autoplay:true, playsinline:true, 'aria-label':'Private camera preview' });
  const cameraFrame=h('div',{class:'w-face-camera',hidden:true},video,
    h('div',{class:'w-face-camera-oval','aria-hidden':'true'}));
  video.muted = true;
  const button = (label, key, onclick) => h('button',{ class:'w-btn', type:'button', 'data-face-action':key, text:label, onclick });
  const file = h('input',{ type:'file', accept:'image/jpeg,image/png,image/webp', 'aria-label':'Choose a local face photo' });

  function stopCamera() {
    deviceEpoch++;
    acquiring = false;
    if (stream) for (const track of stream.getTracks()) track.stop();
    stream = null;
    video.pause();
    video.srcObject = null;
    video.hidden = true;
    cameraFrame.hidden = true;
    sync();
  }
  function abortAnalysis() {
    analysis?.abort();
    analysis = null;
    cameraBusy = false;
  }
  function sync() {
    check.disabled = kitLoading || !!kit;
    camera.disabled = !kit || cameraBusy || acquiring || !!stream || !media?.getUserMedia;
    capture.disabled = !stream || cameraBusy || video.readyState < 2;
    stop.disabled = !stream && !acquiring;
    file.disabled = !kit || cameraBusy;
  }
  function manualChoice(field, label, values) {
    const input = h('select',{ class:'w-input', 'aria-label':label },
      values.map(row => h('option',{ value:row.id,text:row.label })));
    input.value = processed[field] || values[0].id;
    input.addEventListener('change',()=>{ processed = { ...processed, [field]:input.value }; onPreview(processed); });
    return h('label',{},h('span',{text:label}),input);
  }
  function renderChoices() {
    // Expose these fields only in the opt-in editor, not the default creator.
    // Processed values are retained outside the DOM and restored on reopen.
    if (disposal || !surface.open || !manual.open) {
      choices.remove();
      return;
    }
    choices.replaceChildren(
      manualChoice('skin','Skin tone',APPEARANCE.skinTones),
      manualChoice('hair','Hair style',APPEARANCE.hairStyles),
      manualChoice('hairColor','Hair colour',APPEARANCE.hairColors),
      manualChoice('facialHair','Beard and moustache',STUDIO_APPEARANCE.facialHair),
    );
    for (const [id,{ label,min,max,step }] of Object.entries(FACE_RIG_CONTROLS)) {
      const position = h('output',{ text:processed.faceRig[id].toFixed(2) });
      const slider = h('input',{ type:'range', min,max,step, value:processed.faceRig[id], 'aria-label':label, 'data-face-rig':id });
      slider.addEventListener('input',()=>{
        processed = { ...processed, faceRig:{ ...processed.faceRig, [id]:Number(slider.value) } };
        position.value = Number(slider.value).toFixed(2);
        onPreview(processed);
      });
      choices.append(h('label',{},h('span',{text:label}),slider,position));
    }
    if (!choices.parentNode) manual.append(choices);
  }
  async function analyze(source, localFile = false) {
    if (!kit || cameraBusy) return;
    cameraBusy = true;
    const current = new AbortController();
    analysis = current;
    status.textContent = 'Measuring face landmarks on this device…';
    sync();
    try {
      const bitmap = await bitmapFor(source, localFile ? { resizeWidth:960 } : undefined);
      const { width,height } = bitmap;
      stopCamera();
      if (disposal || current.signal.aborted) { bitmap.close(); return; }
      const measured = scanFaceRig(await detect(kit,bitmap,{ signal:current.signal }),width,height);
      if (disposal || current.signal.aborted) return;
      if (!measured.rig) { status.textContent = measured.reason; return; }
      processed = { ...processed, faceRig:{ ...processed.faceRig, ...measured.rig } };
      renderChoices();
      onPreview(processed);
      status.textContent = 'Face shape previewed. Fine-tune it, choose your complexion and style separately, then Apply.';
    } catch {
      if (!disposal && !current.signal.aborted) status.textContent = 'Could not read this frame. Try a clear photo or use manual sculpting.';
    } finally {
      if (analysis === current) {
        analysis = null;
        cameraBusy = false;
        stopCamera();
      }
    }
  }
  const check = button('Check local scan kit','kit',async ()=>{
    if (kitLoading || kit) return;
    kitLoading = true; sync();
    status.textContent = 'Checking pinned local files. Camera stays off.';
    try {
      const verified = await kitLoader({ signal:scope.signal });
      if (disposal) return;
      kit = verified;
      status.textContent = 'Verified local scan is available. Camera starts only if you select Enable camera. Use only your own image or one you have permission to use.';
    } catch {
      if (!disposal) status.textContent = 'Verified local scan kit is unavailable. Use manual sculpting. No camera was requested.';
    } finally { kitLoading = false; sync(); }
  });
  const camera = button('Enable camera','camera',async()=>{
    if (!kit || acquiring || stream || !media?.getUserMedia) return;
    const ticket = ++deviceEpoch;
    acquiring = true;
    sync();
    try {
      const next = await media.getUserMedia({ audio:false, video:{ facingMode:'user', width:{ ideal:960 }, height:{ ideal:720 } } });
      if (disposal || ticket !== deviceEpoch || !surface.open) {
        next.getTracks().forEach(track => track.stop());
        return;
      }
      stream = next;
      for (const track of stream.getTracks()) track.addEventListener('ended', ()=>{ if (ticket === deviceEpoch) stopCamera(); }, { once:true });
      video.srcObject = stream;
      video.hidden = false;
      cameraFrame.hidden = false;
      await video.play();
      if (ticket === deviceEpoch) status.textContent = 'Center your face in the oval, look straight ahead, then capture.';
    } catch {
      if (ticket === deviceEpoch) {
        stopCamera();
        status.textContent = 'Camera could not start. You can still choose a photo or sculpt manually.';
      }
    } finally { if (ticket === deviceEpoch) acquiring = false; sync(); }
  });
  const capture = button('Capture and analyze','capture',()=>{ if (stream && video.readyState >= 2) void analyze(video); });
  const stop = button('Stop camera','stop',()=>{ stopCamera(); status.textContent = 'Camera is off.'; });
  video.addEventListener('loadeddata',sync);
  file.addEventListener('change',()=>{
    const image = file.files?.[0];
    file.value = '';
    stopCamera();
    if (!image || !kit) return;
    if (!/^image\/(?:jpeg|png|webp)$/.test(image.type) || image.size > 12*1024*1024) {
      status.textContent = 'Choose a JPEG, PNG or WebP of 12 MB or less.';
      return;
    }
    void analyze(image,true);
  });
  surface.append(
    h('summary',{text:'Face Scan & Sculpt'}),
    h('p',{class:'w-fineprint',text:'Optional, local-only. No photos, camera frames or landmarks are saved or exported. Only face slider values and appearance choices you apply are saved. This preview sculpts the editor avatar, not the licensed gameplay model.'}),
    status,
    h('div',{class:'w-face-actions'},check,camera,capture,stop),
    h('label',{},h('span',{text:'Use a local photo'}),file),
    cameraFrame,
    manual,
    h('div',{class:'w-face-actions'},
      button('Preview sculpted face','preview',()=>onPreview(processed)),
      button('Apply appearance','apply',()=>{
        abortAnalysis(); stopCamera();
        applied = { ...processed, faceRig:{ ...processed.faceRig } };
        onApply(applied);
        status.textContent = 'Appearance applied to this profile. Original image and landmarks were not saved.';
      }),
      button('Discard unapplied changes','discard',()=>{
        abortAnalysis(); stopCamera();
        processed = { ...applied, faceRig:{ ...applied.faceRig } };
        renderChoices();
        onPlayLook();
        status.textContent = 'Unapplied changes discarded.';
      }),
    ),
  );
  const closed = () => { stopCamera(); abortAnalysis(); };
  function escape(event) {
    if (event.key !== 'Escape' || !surface.open) return;
    closed(); surface.open = false; renderChoices(); onPlayLook();
    event.preventDefault(); event.stopImmediatePropagation();
    surface.querySelector('summary')?.focus();
  }
  function visibility() { if (document.hidden) closed(); }
  window.addEventListener('keydown',escape,true);
  window.addEventListener('pagehide',closed);
  document.addEventListener('visibilitychange',visibility);
  manual.addEventListener('toggle',renderChoices);
  surface.addEventListener('toggle',()=>{
    if (!surface.open) { closed(); onPlayLook(); }
    renderChoices();
  });
  const observer = new MutationObserver(()=>{ if (!surface.isConnected) dispose(); });
  observer.observe(document.body,{ childList:true,subtree:true });
  function dispose() {
    if (disposal) return;
    disposal = true;
    closed(); scope.abort(); kit = null; choices.remove();
    window.removeEventListener('keydown',escape,true);
    window.removeEventListener('pagehide',closed);
    document.removeEventListener('visibilitychange',visibility);
    observer.disconnect();
  }
  sync();
  return { surface,dispose };
}
