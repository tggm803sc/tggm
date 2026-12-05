/**
 * Camera capture for the scan studios. Front/back camera, still grabs,
 * turntable auto-capture and file import. The UI never needs to touch the
 * MediaStream directly.
 */
import { newId } from '../core/state.js';

let stream = null;
let activeVideo = null;

/** Cheap 32×32 luminance fingerprint used to reject duplicate frames. */
export function frameFingerprint(pixels, width, height) {
  const count = Math.max(1, width * height);
  const gray = new Float32Array(count);
  let sum = 0;
  for (let i = 0; i < count; i += 1) {
    const p = i * 4;
    const value = (pixels[p] + pixels[p + 1] + pixels[p + 2]) / 3;
    gray[i] = value;
    sum += value;
  }
  const mean = sum / count;
  let variance = 0;
  for (let i = 0; i < count; i += 1) {
    const delta = gray[i] - mean;
    variance += delta * delta;
  }
  return { gray, mean, stdev: Math.sqrt(variance / count) };
}

export function frameIsUnusable(fingerprint, { minStdDev = 5 } = {}) {
  return !fingerprint?.gray?.length || !(fingerprint.stdev >= minStdDev);
}

export function framesAreDuplicates(a, b, { threshold = 1 } = {}) {
  if (!a?.gray?.length || !b?.gray?.length || a.gray.length !== b.gray.length) return false;
  let difference = 0;
  for (let i = 0; i < a.gray.length; i += 1) difference += Math.abs(a.gray[i] - b.gray[i]);
  return difference / a.gray.length < threshold;
}

function canvasFingerprint(canvas) {
  if (typeof document === 'undefined' || !canvas) return null;
  const size = 32;
  const small = document.createElement('canvas');
  small.width = size;
  small.height = size;
  const ctx = small.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(canvas, 0, 0, size, size);
  return frameFingerprint(ctx.getImageData(0, 0, size, size).data, size, size);
}

export function cameraCapabilities(nav = globalThis.navigator, context = globalThis) {
  const camera = !!nav?.mediaDevices?.getUserMedia;
  const secure =
    typeof context?.isSecureContext === 'boolean'
      ? context.isSecureContext
      : context?.location?.protocol === 'https:' ||
        context?.location?.hostname === 'localhost' ||
        context?.location?.hostname === '127.0.0.1';
  let reason = '';
  if (!camera) reason = 'This browser or device does not expose camera capture. Import photos instead.';
  else if (!secure) reason = 'Camera access requires HTTPS or localhost. Import photos instead.';
  return { supported: camera && secure, camera, secureContext: secure, reason };
}

export async function startCamera(videoEl, { facing = 'environment', width = 960, height = 720 } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser does not expose a camera. Import photos instead.');
  }
  stopCamera();
  stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: facing,
      width: { ideal: width },
      height: { ideal: height },
    },
    audio: false,
  });
  activeVideo = videoEl;
  videoEl.srcObject = stream;
  videoEl.setAttribute('playsinline', 'true');
  videoEl.muted = true;
  await videoEl.play().catch(() => {});
  return { stream, settings: stream.getVideoTracks()[0]?.getSettings?.() || {} };
}

export function stopCamera() {
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
  }
  stream = null;
  if (activeVideo) activeVideo.srcObject = null;
  activeVideo = null;
}

export function cameraActive() {
  return !!stream;
}

export async function switchCamera(videoEl, facing) {
  return startCamera(videoEl, { facing });
}

export function captureVideoFrame(videoEl, { size = 640, mirrored = false } = {}) {
  if (!videoEl || !videoEl.videoWidth) {
    throw new Error('Camera is not ready yet.');
  }
  const canvas = document.createElement('canvas');
  const side = Math.min(videoEl.videoWidth, videoEl.videoHeight);
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const sx = (videoEl.videoWidth - side) / 2;
  const sy = (videoEl.videoHeight - side) / 2;
  if (mirrored) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(videoEl, sx, sy, side, side, 0, 0, canvas.width, canvas.height);
  return {
    id: newId('shot'),
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    canvas,
    createdAt: Date.now(),
  };
}

export async function autoCaptureTurntable(videoEl, { count = 12, interval = 550, onShot, signal } = {}) {
  const shots = [];
  for (let i = 0; i < count; i += 1) {
    if (signal?.aborted) break;
    const shot = captureVideoFrame(videoEl, { size: 640 });
    shot.angle = (i / count) * Math.PI * 2;
    shot.index = i;
    shots.push(shot);
    await onShot?.(shot, i, count);
    if (i < count - 1) await new Promise((resolve) => setTimeout(resolve, interval));
  }
  return shots;
}

export function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image could not be decoded.'));
    img.src = dataUrl;
  });
}

export function loadVideo(src) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.onloadedmetadata = () => resolve(video);
    video.onerror = () => reject(new Error('Video could not be decoded. Use MP4, WebM or MOV with a browser-supported codec.'));
    video.src = src;
  });
}

/**
 * Sample real frames from an uploaded orbit/object video. This is deliberately
 * separate from synthetic turntable capture: each returned image is decoded
 * from the user's video at a timestamp the reconstruction can use.
 */
export async function videoToShots(file, { count = 12, size = 720 } = {}) {
  if (!file) throw new Error('Choose a video first.');
  if (!file.type?.startsWith('video/') && !/\.(mp4|webm|mov|m4v)$/i.test(file.name || '')) {
    throw new Error('That file is not a supported video.');
  }
  const url = URL.createObjectURL(file);
  let video;
  try {
    video = await loadVideo(url);
    // MediaRecorder WebM often exposes Infinity/NaN until the browser seeks.
    // Resolve a finite duration when possible, without inventing timestamps.
    let duration = Number(video.duration);
    if (!Number.isFinite(duration) || duration <= 0) {
      await new Promise((resolve) => {
        const finish = () => {
          video.removeEventListener('durationchange', finish);
          video.removeEventListener('timeupdate', finish);
          clearTimeout(timer);
          resolve();
        };
        const timer = setTimeout(finish, 1600);
        video.addEventListener('durationchange', finish);
        video.addEventListener('timeupdate', finish);
        try {
          video.currentTime = 1e7;
        } catch {
          finish();
        }
      });
      duration = Number(video.duration);
      try {
        video.currentTime = 0;
      } catch {
        // ignore; the seek loop below will set a real timestamp
      }
    }
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error('The video has no readable duration. Export it as MP4 or WebM with timestamps and try again.');
    }
    if (video.readyState < 2) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 2500);
        video.addEventListener('loadeddata', () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
      });
    }
    const total = Math.max(4, Math.min(24, Math.round(count)));
    const shots = [];
    const rejections = [];
    const fingerprints = [];
    for (let i = 0; i < total; i += 1) {
      const fraction = total === 1 ? 0.5 : 0.04 + (i / (total - 1)) * 0.92;
      const time = Math.min(duration - 0.02, Math.max(0, duration * fraction));
      if (Math.abs((video.currentTime || 0) - time) > 0.01) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            video.removeEventListener('seeked', onSeeked);
            reject(new Error(`Could not read video frame at ${time.toFixed(2)}s.`));
          }, 5000);
          const onSeeked = () => {
            clearTimeout(timer);
            video.removeEventListener('seeked', onSeeked);
            resolve();
          };
          video.addEventListener('seeked', onSeeked, { once: true });
          video.currentTime = time;
        });
      }
      const shot = captureVideoFrame(video, { size });
      const fingerprint = canvasFingerprint(shot.canvas);
      if (frameIsUnusable(fingerprint)) {
        rejections.push({ time, reason: 'unusable', file: file.name });
        continue;
      }
      if (fingerprints.some((previous) => framesAreDuplicates(previous, fingerprint))) {
        rejections.push({ time, reason: 'duplicate', file: file.name });
        continue;
      }
      fingerprints.push(fingerprint);
      shot.name = file.name;
      shot.source = 'video';
      shot.videoTime = time;
      shots.push(shot);
    }
    if (shots.length < 4) {
      throw Object.assign(
        new Error(
          `Only ${shots.length} usable frame${shots.length === 1 ? '' : 's'} were extracted. The video needs at least 4 distinct, non-blank orbit frames.`,
        ),
        { rejections, sampled: total },
      );
    }
    shots.rejections = rejections;
    shots.sampled = total;
    return shots;
  } finally {
    URL.revokeObjectURL(url);
    if (video) {
      video.removeAttribute('src');
      video.load?.();
    }
  }
}

export async function filesToScanShots(files, { videoFrames = 12 } = {}) {
  const all = [...files];
  const images = all.filter((file) => file.type.startsWith('image/'));
  const videos = all.filter((file) => file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name || ''));
  const shots = await filesToShots(images);
  const rejections = [];
  let sampled = images.length;
  for (const video of videos.slice(0, 2)) {
    const frames = await videoToShots(video, { count: videoFrames });
    sampled += frames.sampled ?? frames.length;
    rejections.push(...(frames.rejections || []));
    shots.push(...frames);
  }
  shots.sampled = sampled;
  shots.rejections = rejections;
  return shots;
}

export async function filesToShots(files) {
  const shots = [];
  const list = [...files].filter((f) => f.type.startsWith('image/'));
  for (const file of list.slice(0, 24)) {
    const dataUrl = await fileToDataUrl(file);
    const image = await loadImage(dataUrl);
    shots.push({
      id: newId('shot'),
      name: file.name,
      dataUrl,
      image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      createdAt: Date.now(),
    });
  }
  return shots;
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function downloadBlob(blob, filename, { onError } = {}) {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { ok: true };
  } catch (err) {
    const message = err?.message || 'The browser could not start the download.';
    onError?.(message);
    return { ok: false, message };
  }
}

export function downloadDataUrl(dataUrl, filename, { onError } = {}) {
  try {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return { ok: true };
  } catch (err) {
    const message = err?.message || 'The browser could not start the download.';
    onError?.(message);
    return { ok: false, message };
  }
}
