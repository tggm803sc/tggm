import { INVITE, FOLLOW_UP, ARTIST_CREDIT, TRACK_HASHES, missionState } from '../digital-mindset.js';
import './digital-mindset.css';

export function mountMindset({ root, getSave, place, transition, route }) {
  const controller = new AbortController();
  const { signal } = controller;
  const audio = document.createElement('audio');
  let hash, url, context, low, high, active = true, loadId = 0;
  let heard = false, loop, cue = 0, lowDb = 0, highDb = 0;
  let musicVolume = 0.8, replayOnEntry = false, wasInStudio = false, fade = 0, playbackId = 0;
  const playingInStudio = () => {
    const { insideStudio, onFoot, inMission } = place();
    return insideStudio && onFoot && !inMission && ['listen', 'mix'].includes(missionState(getSave()).step);
  };
  function adjustVolume(duration = 280) {
    cancelAnimationFrame(fade);
    const target = musicVolume * (panel.open && missionState(getSave()).step === 'listen' ? 0.28 : 1);
    const from = audio.volume;
    if (Math.abs(from - target) < 0.005) { audio.volume = target; return; }
    const start = performance.now();
    const tick = now => {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      audio.volume = from + (target - from) * t;
      if (t < 1) fade = requestAnimationFrame(tick);
    };
    fade = requestAnimationFrame(tick);
  }
  function stopPlayback() {
    ++playbackId; cancelAnimationFrame(fade); audio.pause(); loop = false;
  }
  async function playInStudio({ fadeIn = false } = {}) {
    if (!active || !hash || !playingInStudio()) return false;
    const attempt = ++playbackId;
    if (fadeIn) { cancelAnimationFrame(fade); audio.volume = 0; }
    if (context) await context.resume();
    if (!active || attempt !== playbackId || !playingInStudio()) return false;
    await audio.play();
    if (!active || attempt !== playbackId || !playingInStudio()) return false;
    adjustVolume(fadeIn ? 900 : 280);
    return true;
  }
  const opener = document.createElement('button');
  opener.type = 'button';
  opener.className = 'mindset-opener';
  const panel = document.createElement('dialog');
  panel.className = 'mindset-panel';
  panel.setAttribute('aria-label', 'Digital Mindset');
  root.append(opener, panel);
  function make(tag, text, parent = panel) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  }
  function button(label, fn) {
    const el = make('button', label);
    el.type = 'button';
    el.onclick = fn;
    return el;
  }
  function sync() {
    const { step } = missionState(getSave());
    const here = place();
    opener.hidden = here.inMission || (step === 'invite' && (!here.inChester || !here.onFoot));
    opener.textContent = step === 'invite' ? 'Studio text · Digital Mindset'
      : step === 'complete' ? 'Digital Mindset · saved' : here.atDesk ? 'Digital Mindset · open desk' : 'Digital Mindset';
    const inStudio = playingInStudio();
    if (!inStudio && wasInStudio) stopPlayback();
    else if (inStudio && !wasInStudio && hash && replayOnEntry) void playInStudio({ fadeIn: true }).catch(() => {});
    wasInStudio = inStudio;
    if (panel.open && (here.inMission || !here.onFoot)) panel.close();
  }
  function render() {
    const run = missionState(getSave());
    const here = place();
    panel.replaceChildren();
    make('h2', 'Digital Mindset');
    const status = make('p', '');
    status.setAttribute('role', 'status');
    const act = (action, extra = {}) => {
      if (transition({ action, ...extra })) { render(); if (!audio.paused) adjustVolume(); }
      else status.textContent = 'That step could not be saved. Your previous progress is intact.';
    };
    if (run.step === 'invite') {
      make('p', 'Maya · Studio 808');
      make('blockquote', INVITE);
      make('p', 'Another message asks Jordan to pull up at the old spot. Going to the studio is his choice.');
      button('Accept studio invite', () => {
        if (transition({ action: 'accept' })) { route(); render(); }
        else status.textContent = 'Your previous progress is intact. Try again when standing in Chester.';
      });
    }
    if (run.step === 'drive') {
      make('p', 'Take SC‑9 to I‑77 North. At 721 East, stay in the car and take the east exit to Main City / Meridian. Park at Studio 808 and walk inside.');
      if (here.atDesk) button('Sit at the desk', () => act('arrive'));
      else button('Pin Studio 808', () => { panel.close(); route(); });
    }
    if (run.step === 'listen' || run.step === 'mix') {
      if (!here.atDesk) {
        make('p', 'Your session is saved. Return to the Studio 808 desk.');
        button('Pin Studio 808', () => { panel.close(); route(); });
      } else {
        make('p', run.step === 'listen' ? 'Maya: What were you trying not to go back to?' : 'Set the cue and shape the playback EQ. Your recording stays unchanged.');
        if (run.step === 'listen') {
          make('p', 'Maya: You came all this way with one idea. What are you trying to leave behind?');
          for (const [label, choice] of [['Tell her: I know what happens when I go back', 'tell'],
            ['Keep it in the work: Let me show you what I kept', 'keep']]) {
            button(label, () => { replayOnEntry = false; stopPlayback(); act('story-answer', { choice }); });
          }
          make('p', 'The story can be completed without playing the song.');
        }
        const label = make('label', 'Select your Digital Mindset MP3 ');
        const file = make('input', null, label);
        file.type = 'file'; file.accept = '.mp3,audio/mpeg';
        const playing = button('Play Digital Mindset', async () => {
          if (!hash) return;
          try {
            if (await playInStudio({ fadeIn: audio.paused })) {
              replayOnEntry = true;
              status.textContent = 'Playing your recording. It can fade back in when you re-enter Studio 808.';
            }
          } catch { status.textContent = 'Playback could not start. Re-select your MP3 and try again.'; }
        });
        playing.disabled = !hash;
        button('Pause', () => { replayOnEntry = false; stopPlayback(); });
        const volumeLabel = make('label', 'Studio music volume ');
        const volume = make('input', null, volumeLabel);
        volume.type = 'range'; volume.min = '0'; volume.max = '100';
        volume.value = String(Math.round(musicVolume * 100));
        volume.oninput = () => { musicVolume = Number(volume.value) / 100; adjustVolume(); };
        file.onchange = async () => {
          const f = file.files[0];
          const attempt = ++loadId;
          if (!f) return;
          replayOnEntry = false; stopPlayback(); audio.removeAttribute('src'); audio.load(); heard = false; hash = null; playing.disabled = true;
          if (url) URL.revokeObjectURL(url);
          if (f.size > 20 * 1024 * 1024 || !crypto.subtle) {
            status.textContent = 'Use the original MP3 (up to 20 MB) on HTTPS or localhost.';
            return;
          }
          try {
            const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()));
            if (!active || attempt !== loadId || !file.isConnected) return;
            const id = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
            if (!TRACK_HASHES.has(id)) { status.textContent = 'That file does not match either approved Digital Mindset recording.'; return; }
            hash = id; url = URL.createObjectURL(f); audio.src = url;
            status.textContent = 'Track matched. No upload needed.'; playing.disabled = false;
          } catch { status.textContent = 'Could not open this file.'; }
        };
        if (run.step === 'listen') {
          button('Tell Maya what it means', () => heard ? act('answer', { choice: 'tell', heard }) : status.textContent = 'Play your track for Maya first.');
          button('Let the record answer', () => heard ? act('answer', { choice: 'play', heard }) : status.textContent = 'Play your track for Maya first.');
        } else {
          button('Mark this cue', () => { cue = Math.min(Math.floor(audio.currentTime), 900); status.textContent = 'Cue set at ' + cue + 's.'; });
          button('Loop cue', () => { if (hash) { audio.currentTime = cue; loop = true; playing.click(); } });
          button('Stop looping', () => { loop = false; });
          const apply = (a, b) => {
            try {
              if (!context) {
                context = new AudioContext();
                const source = context.createMediaElementSource(audio);
                low = context.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 250;
                high = context.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 3200;
                source.connect(low).connect(high).connect(context.destination);
              }
              low.gain.value = a; high.gain.value = b;
              void context.resume().catch(() => {});
              return true;
            } catch { status.textContent = 'This device could not start playback EQ.'; return false; }
          };
          for (const [name, value, change] of [['Low EQ', lowDb, v => { if (apply(v, highDb)) lowDb = v; }], ['High EQ', highDb, v => { if (apply(lowDb, v)) highDb = v; }]]) {
            const label = make('label', name + ' (dB) ');
            const knob = make('input', null, label);
            knob.type = 'range'; knob.min = '-9'; knob.max = '9'; knob.value = String(value);
            knob.setAttribute('aria-label', name); knob.oninput = () => change(Number(knob.value));
          }
          button('Hear original EQ', () => apply(0, 0));
          button('Hear my EQ', () => apply(lowDb, highDb));
          button('Save mix', () => {
            if (!heard || !hash) { status.textContent = 'Play the approved track before saving.'; return; }
            act('save', { heard, mix: { track: hash, cue, lowDb, highDb } });
          });
        }
      }
    }
    if (run.step === 'arrange') {
      if (!here.atDesk) {
        make('p', 'Return to the Studio 808 desk to finish your session.');
        button('Pin Studio 808', () => { panel.close(); route(); });
      } else {
        make('p', 'Maya: Pick the part worth keeping. Save that under your name.');
        const markerLabel = make('label', 'Session cue in seconds ');
        const marker = make('input', null, markerLabel);
        marker.type = 'number'; marker.min = '0'; marker.max = '197'; marker.step = '1'; marker.value = '36';
        const directionLabel = make('label', 'Session direction ');
        const direction = make('select', null, directionLabel);
        for (const [value, label] of [['raw', 'Keep it raw'], ['clean', 'Clean it up']]) {
          make('option', label, direction).value = value;
        }
        button('Save Session', () => {
          if (!marker.value || !marker.checkValidity()) { status.textContent = 'Choose a cue from 0 to 197 seconds.'; return; }
          act('save-session', { mix: { cue: Number(marker.value), direction: direction.value } });
        });
      }
    }
    if (run.step === 'complete') {
      replayOnEntry = false; stopPlayback();
      make('p', 'Mix saved · Maya Osei added to your phone');
      if (run.session) {
        make('p', run.session.title);
        make('p', 'Cue ' + run.session.cue + 's · ' + (run.session.direction === 'raw' ? 'Keep it raw' : 'Clean it up'));
      } else {
        make('blockquote', FOLLOW_UP[run.choice]);
        make('p', 'Cue ' + run.mix.cue + 's · Low EQ ' + run.mix.lowDb + ' dB · High EQ ' + run.mix.highDb + ' dB');
      }
      make('p', 'Original track: ' + ARTIST_CREDIT + ' · Production and engineering credits retained with the original recording.');
    }
    button('Close', () => panel.close());
  }
  audio.addEventListener('playing', () => { heard = true; }, { signal });
  audio.addEventListener('timeupdate', () => {
    if (loop && audio.currentTime > cue + 8) audio.currentTime = cue;
  }, { signal });
  panel.addEventListener('close', () => {
    if (!panel.open && playingInStudio() && !audio.paused) adjustVolume();
    loop = false; opener.focus();
  }, { signal });
  opener.onclick = () => {
    const here = place();
    if (!here.onFoot) return;
    render(); panel.showModal();
    if (!audio.paused) adjustVolume();
  };
  sync();
  const interval = setInterval(sync, 500);
  return () => {
    active = false; controller.abort(); clearInterval(interval);
    stopPlayback(); audio.removeAttribute('src'); audio.load();
    if (url) URL.revokeObjectURL(url);
    if (context) void context.close().catch(() => {});
    panel.remove(); opener.remove();
  };
}
