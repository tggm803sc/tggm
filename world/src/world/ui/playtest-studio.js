import { h } from '../../ui/dom.js';
import { PLAYTEST_AUDIO_TYPES, PLAYTEST_LIMITS } from '../game/playtest-recorder.js';
import './playtest-studio.css';

const ISSUE_DRAFT = 'https://github.com/tggm803sc/tggm/issues/new';
const PLAYTEST_DOCS = 'https://github.com/tggm803sc/tggm/blob/main/world/docs/tgg-playtest-recorder.md';
const CRASH_MODULE = '/beta/crash-capture.mjs';
const CAPTURE_HINT = 'Capture only the game frame. Review all attachments before sharing.';

export function encodePlaytestFrame(canvas) {
  const scale = Math.min(1, 960 / Math.max(canvas.width, canvas.height));
  if (!scale || !Number.isFinite(scale)) return null;
  const preview = document.createElement('canvas');
  preview.width = Math.max(1, Math.round(canvas.width * scale));
  preview.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = preview.getContext('2d', { alpha: false });
  if (!ctx) return null;
  ctx.drawImage(canvas, 0, 0, preview.width, preview.height);
  return unpack(preview.toDataURL('image/jpeg', 0.8));
}

function unpack(url) {
  const match = /^data:([^;,]+);base64,(.+)$/.exec(url);
  return match ? { mime: match[1], data: match[2] } : null;
}

function mediaFromBlob(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(unpack(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function mountPlaytestStudio({ host, recorder, snapshot, captureFrame, onClose } = {}) {
  const button = (text, onclick, props = {}) => h('button', { type:'button', class:'w-btn', text, onclick, ...props });
  const title = h('input', { maxlength:PLAYTEST_LIMITS.title, placeholder:'Short bug title', autocomplete:'off' });
  const notes = h('textarea', { maxlength:PLAYTEST_LIMITS.notes, rows:3, placeholder:'What happened? How can we reproduce it?' });
  const status = h('p', { class:'tgg-playtest-status', role:'status' });
  const crashStatus = h('p', { class:'tgg-playtest-crash-status', role:'status' });
  const trace = h('div', { class:'tgg-playtest-trace' });
  const perf = h('div', { class:'tgg-playtest-performance' });
  const media = h('div', { class:'tgg-playtest-media' });
  const statusBadge = h('div', { class:'tgg-playtest-live', hidden:true, text:'● Playtest recording · F9 to review' });
  let crashCapture = null;
  let crashEnabled = false;
  let crashBusy = false;
  let voice = null;
  let voiceEpoch = 0;
  let voicePending = false;
  let voiceFinalizing = false;
  let destroyed = false;
  let frameUpdate = 0;
  const downloads = new Set();
  const feedback = () => recorder.feedback(title.value, notes.value);
  const notice = (text) => { status.textContent = text; };

  const dismiss = () => {
    if (dialog.open) dialog.close();
  };
  const start = button('Start trace and play', () => {
    feedback();
    recorder.start(snapshot());
    notice('Recording gameplay actions and performance. Press F9 or use Pause to finish.');
    refresh();
    dismiss();
  }, { class:'w-btn primary' });
  const reportOnly = button('Make report without trace', () => {
    recorder.start(snapshot());
    recorder.stop();
    notice('Report created without gameplay tracing. You can add screenshots or feedback.');
    refresh();
    takePicture.focus();
  });
  const stop = button('Stop trace', () => {
    recorder.stop();
    notice('Trace stopped. Review the report before downloading.');
    refresh();
  });
  const takePicture = button('Capture game screenshot', () => {
    const picture = captureFrame(encodePlaytestFrame);
    if (!recorder.screenshot(picture)) {
      notice('Screenshot not saved. The frame may be unavailable or the two-picture limit was reached.');
      return;
    }
    notice(CAPTURE_HINT);
    refresh();
  });
  const clearPictures = button('Remove screenshots', () => {
    recorder.removeScreenshots();
    refresh();
  });
  const voiceButton = button('Record voice note', toggleVoice);
  const discardVoice = button('Remove voice note', () => {
    recorder.removeVoice();
    refresh();
  });
  const discard = button('Discard report', () => {
    endVoice(false);
    recorder.discard();
    title.value = '';
    notes.value = '';
    notice('Discarded. No report or recording was saved.');
    refresh();
  });
  const download = button('Download local report', () => {
    feedback();
    const envelope = recorder.envelope();
    if (!envelope) return;
    const report = new Blob([JSON.stringify(envelope, null, 2)], { type:'application/json' });
    const url = URL.createObjectURL(report);
    downloads.add(url);
    const link = h('a', { href:url, download:'TGG-Beta-Report-' + envelope.report.id + '.json' });
    dialog.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
      downloads.delete(url);
    }, 1000);
    notice('Local report downloaded (unsigned). Use the TGG Cloud operator review to register and sign it.');
  }, { class:'w-btn primary' });
  const copySummary = button('Copy redacted issue summary', async () => {
    const report = recorder.envelope()?.report;
    if (!report) return;
    const summary = [
      'TGG World playtest', '',
      'Build: ' + report.build,
      'Scene: ' + report.scene,
      'Display: ' + report.device.profile + ' · ' + report.device.width + '×' + report.device.height,
      'Input: ' + report.device.input,
      'Average sampled FPS: ' + (report.metrics.fps ?? 'unavailable'),
      '', 'What happened?', '', 'How can we reproduce it?',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      notice('Redacted summary copied. Paste it into a GitHub issue if you choose.');
    } catch {
      notice('Clipboard unavailable. Download the local report or write the draft directly.');
    }
  });
  const github = h('a', { class:'w-btn', href:ISSUE_DRAFT, target:'_blank', rel:'noopener noreferrer', text:'Open GitHub issue draft ↗' });
  const crashToggle = button('Share crash counts with beta portal', toggleCrash, { 'aria-pressed':'false' });
  const close = button('Back to game', dismiss);
  const dialog = h('dialog', { class:'tgg-playtest-dialog', 'aria-labelledby':'tgg-playtest-title' },
    h('header', {}, h('div', { class:'tgg-playtest-kicker', text:'TGG WORLD · QA STUDIO' }),
      h('h2', { id:'tgg-playtest-title', text:'TGG Playtest' }),
      h('p', { text:'Start an opt-in trace for up to 5 minutes. Only gameplay action labels and performance are sampled. Your report stays in this tab unless you download and share it.' })),
    h('div', { class:'tgg-playtest-actions' }, start, reportOnly, stop, close), trace, perf,
    h('div', { class:'tgg-playtest-actions' }, takePicture, clearPictures, voiceButton, discardVoice),
    media,
    h('label', {}, h('span', { text:'Report title' }), title),
    h('label', {}, h('span', { text:'Feedback notes (optional)' }), notes),
    status,
    h('div', { class:'tgg-playtest-actions' }, download, copySummary, github, discard),
    h('small', {}, 'Voice requires microphone permission and stops after 15 seconds. GitHub opens a blank draft with no report data. Only attach evidence after reviewing it. ',
      h('a', { href:PLAYTEST_DOCS, target:'_blank', rel:'noopener noreferrer', text:'Review and signing guide ↗' })),
    h('section', { class:'tgg-playtest-crashes', 'aria-label':'Optional crash counts' },
      h('p', { text:'Optional crash counts share only the type of runtime error, unhandled rejection, or lost WebGL context. Requires sign-in on this same beta host. Off by default.' }),
      crashToggle, crashStatus),
  );

  function releaseCrashCapture(capture) {
    capture?.dispose();
    return capture?.setEnabled(false).catch(() => {});
  }

  async function toggleCrash() {
    if (crashBusy || destroyed) return;
    crashBusy = true;
    refresh();
    if (crashEnabled) {
      crashEnabled = false;
      crashStatus.textContent = 'Crash sharing is off in this game.';
      await releaseCrashCapture(crashCapture);
    } else {
      try {
        // Loading this audited, same-origin module is itself opt-in. Do not
        // discover hosts or send consent to GitHub Pages or another site.
        if (!crashCapture) {
          const { createCrashCapture } = await import(/* @vite-ignore */ CRASH_MODULE);
          if (destroyed) return;
          crashCapture = createCrashCapture({ target:window, release:null });
        }
        const next = crashCapture;
        try {
          await next.setEnabled(true);
        } catch (error) {
          next.dispose();
          throw error;
        }
        if (destroyed) {
          await releaseCrashCapture(next);
          return;
        }
        crashEnabled = true;
        crashStatus.textContent = 'Crash counts are shared for this game session. No report details are sent.';
      } catch {
        crashStatus.textContent = 'Crash sharing is unavailable. Use a signed-in, same-origin TGG beta host; offline reports still work.';
      }
    }
    crashBusy = false;
    if (!destroyed) refresh();
  }

  function endVoice(keep) {
    if (!keep || voicePending) {
      ++voiceEpoch;
      voicePending = false;
      voiceFinalizing = false;
    }
    if (!voice) return;
    voiceFinalizing = keep;
    const active = voice;
    voice = null;
    clearTimeout(active.timer);
    if (active.media.state !== 'inactive') active.media.stop();
    active.stream.getTracks().forEach(track => track.stop());
    if (dialog.open) refresh();
  }

  async function toggleVoice() {
    if (voice) { endVoice(true); return; }
    const VoiceRecorder = window.MediaRecorder;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !VoiceRecorder) {
      notice('Voice notes need a supported browser on HTTPS or localhost. Text notes still work.');
      return;
    }
    const mimeType = PLAYTEST_AUDIO_TYPES.find(type => VoiceRecorder.isTypeSupported?.(type));
    if (!mimeType) {
      notice('This browser cannot save a supported voice note. Try typing your feedback instead.');
      return;
    }
    const epoch = ++voiceEpoch;
    voicePending = true;
    notice('Waiting for microphone permission…');
    refresh();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (epoch !== voiceEpoch || destroyed || !dialog.open) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const media = new VoiceRecorder(stream, { mimeType, audioBitsPerSecond: 24_000 });
      voicePending = false;
      let size = 0;
      const chunks = [];
      media.ondataavailable = (event) => {
        if (epoch !== voiceEpoch || !event.data.size) return;
        size += event.data.size;
        if (size <= PLAYTEST_LIMITS.audioBytes) chunks.push(event.data);
        else endVoice(true);
      };
      media.onstop = async () => {
        if (epoch !== voiceEpoch || destroyed || !dialog.open) return;
        if (size > PLAYTEST_LIMITS.audioBytes || !chunks.length) {
          voiceFinalizing = false;
          notice('Voice note was empty or too large. Try a short clip.');
          refresh();
          return;
        }
        try {
          const clip = await mediaFromBlob(new Blob(chunks, { type:mimeType }));
          if (epoch === voiceEpoch) {
            notice(recorder.voice(clip) ? 'Voice note saved locally for review.' : 'Could not prepare the voice note.');
          }
        } catch {
          if (epoch === voiceEpoch) notice('Could not prepare the voice note.');
        } finally {
          if (epoch === voiceEpoch) {
            voiceFinalizing = false;
            refresh();
          }
        }
      };
      media.onerror = () => {
        if (epoch !== voiceEpoch) return;
        endVoice(false);
        notice('Could not record a voice note.');
      };
      voice = { media, stream, timer:window.setTimeout(() => endVoice(true), PLAYTEST_LIMITS.audioMs) };
      media.start(500);
      notice('Microphone is on · recording a short voice note.');
    } catch {
      stream?.getTracks().forEach(track => track.stop());
      if (epoch !== voiceEpoch) return;
      endVoice(false);
      notice('Microphone was unavailable or permission was declined.');
    }
    refresh();
  }

  function refresh() {
    crashToggle.disabled = crashBusy;
    crashToggle.setAttribute('aria-pressed', String(crashEnabled));
    crashToggle.textContent = crashEnabled ? 'Turn off crash sharing' : 'Share crash counts with beta portal';
    const active = recorder.active;
    const hasReport = recorder.hasTrace;
    statusBadge.hidden = !active || dialog.open;
    const metrics = recorder.metrics;
    trace.textContent = hasReport
      ? (active ? 'Trace running' : 'Trace ready') + ' · ' + Math.round(metrics.durationMs / 1000) + 's · ' +
        recorder.eventCount + ' / ' + PLAYTEST_LIMITS.events + ' action changes'
      : 'No evidence captured yet.';
    perf.hidden = !hasReport;
    perf.textContent = metrics.fps == null ? 'FPS not sampled'
      : 'Avg ' + metrics.fps + ' FPS · low ' + metrics.minFps + ' FPS';
    perf.textContent += metrics.heapBytes == null ? ' · JS heap unavailable'
      : ' · ' + Math.round(metrics.heapBytes / (1024 * 1024)) + ' MiB JS heap';
    start.hidden = reportOnly.hidden = hasReport;
    stop.hidden = !active;
    takePicture.disabled = !hasReport || recorder.screenshotCount >= PLAYTEST_LIMITS.screenshots;
    clearPictures.hidden = !recorder.screenshotCount;
    discardVoice.hidden = !recorder.audio;
    voiceButton.disabled = !hasReport || voicePending || voiceFinalizing;
    voiceButton.textContent = voice ? 'Stop recording voice' : 'Record voice note';
    discard.disabled = !hasReport && !title.value && !notes.value;
    download.disabled = !hasReport || active || Boolean(voice) || voicePending || voiceFinalizing;
    github.hidden = copySummary.hidden = !hasReport || active;
    media.replaceChildren(...recorder.screenshots.map((attachment, i) => h('img', {
      src:'data:' + attachment.mime + ';base64,' + attachment.data, alt:'Gameplay screenshot ' + (i + 1),
    })));
    const clip = recorder.audio;
    if (clip) media.append(h('audio', { controls:true, src:'data:' + clip.mime + ';base64,' + clip.data, 'aria-label':'Voice note preview' }));
  }

  dialog.addEventListener('input', () => { discard.disabled = !recorder.hasTrace && !title.value && !notes.value; });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape' || event.key === 'F9') {
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    }
  });
  dialog.addEventListener('close', () => {
    endVoice(false);
    if (destroyed) return;
    feedback();
    refresh();
    onClose?.();
  });
  const visibility = () => {
    if (document.hidden) {
      recorder.releaseKeyboard();
      recorder.pad([]);
      endVoice(false);
    }
  };
  document.addEventListener('visibilitychange', visibility);
  host.append(statusBadge, dialog);
  return {
    get open() { return dialog.open; },
    show() {
      if (dialog.open || destroyed) return;
      refresh();
      dialog.showModal();
      statusBadge.hidden = true;
      (recorder.active ? stop : recorder.hasTrace ? close : start).focus();
    },
    heartbeat() {
      if (frameUpdate < performance.now() - 1000) {
        frameUpdate = performance.now();
        statusBadge.hidden = dialog.open || !recorder.active;
      }
    },
    destroy() {
      destroyed = true;
      endVoice(false);
      if (crashEnabled || crashBusy) void releaseCrashCapture(crashCapture);
      crashCapture = null;
      document.removeEventListener('visibilitychange', visibility);
      downloads.forEach(url => URL.revokeObjectURL(url));
      dialog.remove();
      statusBadge.remove();
      recorder.discard();
    },
  };
}
