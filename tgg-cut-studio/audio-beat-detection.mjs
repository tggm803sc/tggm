// Real audio beat detection (Web Audio where available; offline fallback)
export async function decodeAudio(arrayBuffer) {
  if (typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined') return null;
  const Ctx = typeof AudioContext !== 'undefined' ? AudioContext : webkitAudioContext;
  const ctx = new Ctx();
  try { const buf = await ctx.decodeAudioData(arrayBuffer.slice(0)); return { buffer: buf, ctx }; }
  catch (e) { return null; }
}

export function analyzeBuffer(audioBuffer) {
  const channel = audioBuffer.getChannelData(0);
  const sampleRate = audioBuffer.sampleRate;
  const windowSize = Math.floor(sampleRate * 0.05);
  const envelope = [];
  for (let i = 0; i < channel.length; i += windowSize) {
    let sum = 0;
    const end = Math.min(i + windowSize, channel.length);
    for (let j = i; j < end; j++) sum += Math.abs(channel[j]);
    envelope.push(sum / (end - i));
  }
  // adaptive threshold
  const avg = envelope.reduce((a, b) => a + b, 0) / envelope.length;
  const thr = avg * 1.5;
  const beats = [];
  let last = -1;
  const minGapFrames = Math.ceil(0.25 * sampleRate / windowSize);
  for (let i = 1; i < envelope.length; i++) {
    if (envelope[i] > thr && envelope[i] > envelope[i - 1] && i - last >= minGapFrames) {
      beats.push(i * windowSize / sampleRate);
      last = i;
    }
  }
  return { beats, envelope, sampleRate };
}

export async function detectBeatsFromFile(file) {
  const buf = await file.arrayBuffer();
  const decoded = await decodeAudio(buf);
  if (!decoded) return { beats: [], supported: false, method: 'none' };
  const res = analyzeBuffer(decoded.buffer);
  return { beats: res.beats, supported: true, method: 'web-audio', sampleRate: res.sampleRate };
}

export default { decodeAudio, analyzeBuffer, detectBeatsFromFile };
