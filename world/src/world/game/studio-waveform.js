const yieldTask = () => new Promise(resolve => setTimeout(resolve, 0));

/** Read decoded PCM in fixed-size slices. Signed per-channel extrema are for
 * display; the separately calculated, old Float32 mono peaks still fingerprint
 * the take. We never allocate another track-length buffer. */
export async function analyzeStudioWaveform(channels, {
  buckets = 900, samplesPerSlice = 32768, yieldControl = yieldTask, signal,
} = {}) {
  const count = Math.min(1800, Math.max(1, Math.floor(buckets) || 1));
  const length = channels[0]?.length || 0;
  const low = new Float32Array(count);
  const high = new Float32Array(count);
  const peaks = new Array(count).fill(0);
  const channelCount = channels.length;
  const framesPerSlice = Math.max(1, Math.floor(samplesPerSlice / (channelCount || 1)) || 1);
  const stride = length / count;
  let remaining = framesPerSlice;
  signal?.throwIfAborted();
  for (let bucket = 0; bucket < count && length; bucket += 1) {
    const start = Math.floor(bucket * stride);
    const end = Math.min(length, Math.floor((bucket + 1) * stride));
    let lo = 1, hi = -1, peak = 0;
    for (let frame = start; frame < end; frame += 1) {
      if (remaining === 0) {
        await yieldControl();
        signal?.throwIfAborted();
        remaining = framesPerSlice;
      }
      remaining -= 1;
      let sum = 0;
      for (const channel of channels) {
        const value = channel[frame] || 0;
        lo = Math.min(lo, value);
        hi = Math.max(hi, value);
        sum = Math.fround(sum + value / channelCount);
      }
      peak = Math.max(peak, Math.abs(sum));
    }
    if (end > start) {
      low[bucket] = Math.max(-1, lo);
      high[bucket] = Math.min(1, hi);
      peaks[bucket] = Math.min(1, peak);
    }
  }
  return { low, high, peaks };
}

/** A shorter take occupies only its share of the existing transport timeline. */
export function waveformWidth(trackSeconds, timelineSeconds, width) {
  return trackSeconds > 0 && timelineSeconds > 0 && width > 0 ? trackSeconds / timelineSeconds * width : 0;
}
