/**
 * TGG World 2027 — adaptive menu score and interface cues.
 *
 * Original, synthesized, and no files: a slow four-chord pad with a filtered
 * shimmer that opens up while the player moves through the menu, plus short
 * selection cues. The AudioContext is only built after a real gesture, so the
 * browser autoplay policy is respected and a silent tab never pretends to play.
 *
 * `setEnabled(false)` (the Sound setting) ramps the score down immediately.
 * Gameplay keeps its own procedural audio; this bed stops when the world starts.
 */

const CHORDS = Object.freeze([
  { root: 110, notes: [220, 261.63, 329.63, 392], label: 'Am9' },
  { root: 87.31, notes: [174.61, 220, 261.63, 329.63], label: 'Fmaj7' },
  { root: 130.81, notes: [261.63, 329.63, 392, 493.88], label: 'Cmaj7' },
  { root: 98, notes: [196, 246.94, 293.66, 392], label: 'G6' },
]);

/** Device-only playlist. Files are held in memory, not uploaded or saved. */
export function createLocalMenuPlaylist({makeAudio, makeUrl, revokeUrl, canPlay, beforePlay, onFailure}){
  const listeners = new Set();
  let files = [], index = 0, audio = null, url = null, epoch = 0, message = '', volume = .45;
  const snapshot = () => ({count:files.length,index,name:files[index]?.name || '',tracks:files.map(f=>f.name),volume,playing:!!audio&&!audio.paused,message});
  const emit = () => listeners.forEach(fn => fn(snapshot()));
  function stop(){
    epoch++;
    if(audio){audio.onended=null;audio.onerror=null;audio.pause();audio.removeAttribute('src');}
    audio=null;
    if(url)revokeUrl(url);
    url=null;
    emit();
  }
  function load(list){
    stop();
    files=Array.from(list||[]).filter(f=>Number.isFinite(f.size)&&f.size>0&&f.size<=50*1024*1024&&(/^(audio\/)/i.test(f.type)||(!f.type&&/\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(f.name)))).slice(0,12);
    index=0;
    message=files.length?'Playlist loaded for this tab. Press Play.':'No supported audio files selected.';
    emit();return files.length;
  }
  async function play(i=index){
    if(!files.length||!canPlay())return false;
    stop();
    index=(i+files.length)%files.length;
    const now=epoch;
    const fail=()=>{
      if(now!==epoch)return;
      stop();message='Could not play this song. Try Next or use the default score.';emit();onFailure?.();
    };
    try{
      beforePlay?.();
      url=makeUrl(files[index]);
      audio=makeAudio(url);
      audio.volume=volume;
      audio.onended=()=>{if(now===epoch)void play(index+1);};
      audio.onerror=fail;
      await audio.play();
      if(now!==epoch)return false;
      message='Playing on this device only.';emit();return true;
    }catch{fail();return false;}
  }
  function select(i){
    if(!Number.isInteger(i)||i<0||i>=files.length)return false;
    if(audio)return play(i);
    index=i;message='Track selected. Press Play.';emit();return true;
  }
  function setVolume(value){
    if(!Number.isFinite(value))return volume;
    volume=Math.min(1,Math.max(0,value));
    if(audio)audio.volume=volume;
    emit();return volume;
  }
  return {load,play,select,setVolume,next:()=>play(index+1),stop,clear(){load([]);message='Using the default score.';emit();},snapshot,
    subscribe(fn){listeners.add(fn);fn(snapshot());return ()=>listeners.delete(fn);}};
}

function createMenuScore() {
  let ctx = null;
  let master = null;
  let padFilter = null;
  let padGain = null;
  let chordTimer = null;
  let pulseTimer = null;
  let chordIndex = 0;
  let wanted = false;
  let enabled = true;
  let gestureBound = false;
  let lastBlip = 0;
  let intensity = 0.62;
  let unlocked = false;
  let nodes = [];
  let visibilityBound = false;
  let localSelected = false;
  const playlist = createLocalMenuPlaylist({makeAudio:url=>new Audio(url),makeUrl:f=>URL.createObjectURL(f),revokeUrl:url=>URL.revokeObjectURL(url),canPlay:()=>wanted&&enabled&&!document.hidden,beforePlay:()=>{localSelected=true;stopPads();}});

  function ensure() {
    if (!enabled) return null;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AudioCtor = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!AudioCtor) return null;
    try {
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = 0.0001;
      padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 900;
      padFilter.Q.value = 0.6;
      padGain = ctx.createGain();
      padGain.gain.value = 0.001;
      padGain.connect(padFilter).connect(master).connect(ctx.destination);
      if (!visibilityBound && typeof document !== 'undefined') {
        visibilityBound = true;
        document.addEventListener('visibilitychange', () => {
          if (!ctx) return;
          if (document.hidden) ctx.suspend?.().catch(() => {});
          else if (wanted && enabled) ctx.resume?.().catch(() => {});
        });
      }
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function blip(frequency = 760, duration = 0.055, volume = 0.05) {
    if (!enabled) return;
    const now = Date.now();
    if (now - lastBlip < 70) return;
    // Before a real gesture the page is not allowed to make sound. Do not build
    // a suspended context just because the menu focused its first row.
    if (!ctx && !unlocked) return;
    lastBlip = now;
    const context = ensure();
    if (!context) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'triangle';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(volume, context.currentTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    osc.connect(gain).connect(master);
    osc.start();
    osc.stop(context.currentTime + duration + 0.02);
  }

  function playChord(index = 0) {
    const context = ensure();
    if (!context || !enabled) return;
    const chord = CHORDS[index % CHORDS.length];
    const when = context.currentTime + 0.02;
    const hold = 7.6;
    const voiceGain = context.createGain();
    voiceGain.gain.setValueAtTime(0.0001, when);
    voiceGain.gain.linearRampToValueAtTime(0.05 * intensity, when + 1.4);
    voiceGain.gain.linearRampToValueAtTime(0.0001, when + hold);
    voiceGain.connect(padGain);
    const voices = chord.notes.map((frequency, i) => {
      const osc = context.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = frequency;
      osc.detune.value = (i - 1.5) * 3;
      osc.connect(voiceGain);
      osc.start(when);
      osc.stop(when + hold + 0.1);
      return osc;
    });
    const sub = context.createOscillator();
    const subGain = context.createGain();
    sub.type = 'sine';
    sub.frequency.value = chord.root / 2;
    subGain.gain.setValueAtTime(0.0001, when);
    subGain.gain.linearRampToValueAtTime(0.045 * intensity, when + 1.8);
    subGain.gain.linearRampToValueAtTime(0.0001, when + hold);
    sub.connect(subGain).connect(padGain);
    sub.start(when);
    sub.stop(when + hold + 0.1);
    nodes.push(...voices, sub);
    // Keep the graph tidy on long menu sessions.
    if (nodes.length > 24) nodes = nodes.slice(-24);
    if (padFilter) {
      padFilter.frequency.cancelScheduledValues(when);
      padFilter.frequency.setTargetAtTime(780 + intensity * 900, when, 0.8);
    }
  }

  function bindGesture() {
    if (gestureBound || typeof window === 'undefined') return;
    gestureBound = true;
    const unlock = () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      unlocked = true;
      if (!wanted || !enabled) return;
      const context = ensure();
      context?.resume?.().catch(() => {});
      beginPads();
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }

  function beginPads() {
    if (!ctx || !enabled || !wanted || localSelected) return;
    if (!chordTimer) {
      playChord(chordIndex);
      chordIndex += 1;
      chordTimer = setInterval(() => {
        if (!wanted || !enabled) return;
        playChord(chordIndex);
        chordIndex += 1;
      }, 7600);
    }
    if (!pulseTimer) {
      pulseTimer = setInterval(() => {
        if (!wanted || !enabled) return;
        // A soft heartbeat under the pad, at the edge of hearing.
        blip(146.83, 0.5, 0.018);
      }, 3800);
    }
    if (master && ctx) master.gain.setTargetAtTime(0.5, ctx.currentTime, 1.6);
    if (padGain && ctx) padGain.gain.setTargetAtTime(0.8 * playlist.snapshot().volume / .45, ctx.currentTime, 1.2);
  }

  function stopPads({ keepContext = true } = {}) {
    if (chordTimer) clearInterval(chordTimer);
    if (pulseTimer) clearInterval(pulseTimer);
    chordTimer = null;
    pulseTimer = null;
    if (ctx && master) master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.35);
    for (const node of nodes) {
      try {
        node.stop();
      } catch {
        // already stopped
      }
    }
    nodes = [];
    if (!keepContext && ctx) {
      try {
        ctx.close();
      } catch {
        // ignore
      }
      ctx = null;
      master = null;
      padFilter = null;
      padGain = null;
    }
  }

  return {
    /** Begin the bed on the menu. Silent until the first gesture. */
    start() {
      wanted = true;
      if (!enabled) return;
      bindGesture();
      if (ctx) beginPads();
    },
    /** Leave the menu for the world. */
    stop() {
      wanted = false;
      playlist.stop();
      stopPads();
    },
    setEnabled(value) {
      enabled = !!value;
      if (!enabled) {
        playlist.stop();
        stopPads();
        if (master && ctx) master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
        return false;
      }
      if (wanted) {
        const context = ensure();
        context?.resume?.().catch(() => {});
        beginPads();
      }
      return true;
    },
    playlist,
    setMusicVolume(value){
      const volume=playlist.setVolume(value);
      if(padGain&&ctx)padGain.gain.setTargetAtTime(.8*volume/.45,ctx.currentTime,.08);
      return volume;
    },
    chooseLocal(files){
      const count=playlist.load(files);
      localSelected=count>0;
      if(localSelected)stopPads();
      else if(enabled&&wanted&&unlocked){ensure();beginPads();}
    },
    chooseScore(){
      playlist.clear();
      localSelected=false;
      if(enabled&&wanted&&unlocked){ensure();beginPads();}
    },
    /** Menu movement briefly opens the pad instead of adding a second loop. */
    focus() {
      intensity = Math.min(1, intensity + 0.08);
      if (padFilter && ctx) padFilter.frequency.setTargetAtTime(900 + intensity * 700, ctx.currentTime, 0.5);
      blip(880, 0.045, 0.035);
    },
    /** Selection cue, also used by the pause and settings menus. */
    select() {
      blip(660, 0.07, 0.05);
    },
    blip,
    get enabled() {
      return enabled;
    },
    get running() {
      return !!ctx && !!chordTimer && ctx.state === 'running';
    },
    get chord() {
      return CHORDS[(chordIndex + CHORDS.length - 1) % CHORDS.length].label;
    },
  };
}

export const menuScore = createMenuScore();

const wiredRoots = new WeakSet();

/** Delegated selection cues for a menu root; safe to call on every remount. */
export function attachMenuAudio(root) {
  if (!root) return;
  mountMenuPlaylist(root);
  if (wiredRoots.has(root)) return;
  wiredRoots.add(root);
  root.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target?.closest?.('button, a');
      if (!target || target.disabled) return;
      if (target.classList.contains('tgg-nav-item')) menuScore.focus();
      else menuScore.select();
    },
    true,
  );
  root.addEventListener('focusin', (event) => {
    const target = event.target;
    if (target?.classList?.contains('tgg-nav-item')) menuScore.focus();
  });
}

const menuPlaylistMounts = new WeakMap();
function mountMenuPlaylist(root){
  const host=root.querySelector('.w-game-front .tgg-top-actions');
  if(!host||host.querySelector('[data-local-menu-playlist]'))return;
  menuPlaylistMounts.get(root)?.();
  const doc=root.ownerDocument;
  const toggle=doc.createElement('button');toggle.type='button';toggle.className='tgg-top-btn';
  toggle.dataset.localMenuPlaylist='';toggle.textContent='Menu music';
  const dialog=doc.createElement('dialog');dialog.setAttribute('aria-label','Menu music');
  Object.assign(dialog.style,{background:'#17242f',color:'#f1f5f8',border:'1px solid #748698',borderRadius:'12px',padding:'18px',maxWidth:'min(90vw,36rem)'});
  const info=doc.createElement('p');info.textContent='Choose up to 12 audio files for the title menu only. Files stay on your device and are forgotten when you reload.';
  const file=doc.createElement('input');file.type='file';file.multiple=true;file.accept='audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac';
  file.setAttribute('aria-label','Choose local menu songs');
  file.addEventListener('change',()=>{menuScore.chooseLocal(file.files);file.value='';});
  const song=doc.createElement('select');song.setAttribute('aria-label','Select menu song');
  song.onchange=()=>void menuScore.playlist.select(Number(song.value));
  const volumeLabel=doc.createElement('label');volumeLabel.textContent='Menu music volume ';
  const volume=doc.createElement('input');volume.type='range';volume.min='0';volume.max='100';volume.step='1';volume.setAttribute('aria-label','Menu music volume');
  const volumeValue=doc.createElement('span');
  volume.oninput=()=>menuScore.setMusicVolume(Number(volume.value)/100);
  volumeLabel.append(volume,volumeValue);
  let lastTracks='';
  const status=doc.createElement('p');status.setAttribute('role','status');
  function button(label,fn){const b=doc.createElement('button');b.type='button';b.className='tgg-top-btn';b.textContent=label;b.onclick=fn;return b;}
  const play=button('Play playlist',()=>void menuScore.playlist.play());
  const next=button('Next song',()=>void menuScore.playlist.next());
  const pause=button('Stop track',()=>menuScore.playlist.stop());
  const unsub=menuScore.playlist.subscribe(s=>{
    status.textContent=s.count?(s.index+1)+' / '+s.count+' · '+s.name+' · '+(s.playing?'Playing':s.message):s.message||'Default score selected.';
    const trackKey=JSON.stringify(s.tracks);
    if(trackKey!==lastTracks){
      lastTracks=trackKey;song.replaceChildren();
      s.tracks.forEach((name,i)=>{const o=doc.createElement('option');o.value=String(i);o.textContent=name;song.append(o);});
    }
    song.disabled=!s.count;song.value=String(s.index);
    volume.value=String(Math.round(s.volume*100));volumeValue.textContent=volume.value+'%';
    play.disabled=!s.count;next.disabled=s.count<2;pause.disabled=!s.playing;
  });
  menuPlaylistMounts.set(root,unsub);
  toggle.onclick=()=>dialog.showModal();
  dialog.append(info,file,song,volumeLabel,status,play,next,pause,button('Use default score',()=>menuScore.chooseScore()),button('Close',()=>dialog.close()));
  host.append(toggle,dialog);
}
