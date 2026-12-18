import { writeFile } from 'node:fs/promises';

const PNG_DATA_URL = 'data:image/png;base64,';
const EVIDENCE_TIMEOUT_MS = 45_000;

/** Keep full-browser evidence when available, but bypass stalled compositor readback. */
export async function captureCinematicEvidence(page, path) {
  try {
    await page.screenshot({ path, animations: 'allow', timeout: EVIDENCE_TIMEOUT_MS });
    return path;
  } catch (error) {
    if (error?.name !== 'TimeoutError') throw error;
    console.warn(`[cinematic evidence] ${path}: browser screenshot timed out; trying a scene-only frame`);
    const fallbackPath = path.replace(/\.png$/, '-canvas.png');
    let timer;
    try {
      // Render and read in the same task. Reading the WebGL canvas later would
      // return its cleared buffer (the game does not preserveDrawingBuffer).
      const dataUrl = await Promise.race([
        page.evaluate(() => window.__TGG_WORLD__?.session?.captureFrame?.((source) => {
          if (source.width < 2 || source.height < 2) return null;
          const sample = document.createElement('canvas');
          sample.width = sample.height = 16;
          const ctx = sample.getContext('2d', { willReadFrequently: true });
          if (!ctx) return null;
          ctx.drawImage(source, 0, 0, 16, 16);
          const pixels = ctx.getImageData(0, 0, 16, 16).data;
          // Refuse an empty/cleared buffer or a uniform placeholder rather
          // than presenting it as evidence of this live scene.
          for (let i = 4; i < pixels.length; i += 4) {
            if (pixels[i + 3] && (pixels[i] !== pixels[0] ||
                pixels[i + 1] !== pixels[1] || pixels[i + 2] !== pixels[2])) {
              return source.toDataURL('image/png');
            }
          }
          return null;
        }) ?? null),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('live canvas readback timed out')), EVIDENCE_TIMEOUT_MS);
        }),
      ]);
      if (!dataUrl?.startsWith(PNG_DATA_URL)) throw new Error('live canvas did not return a nonblank PNG');
      const png = Buffer.from(dataUrl.slice(PNG_DATA_URL.length), 'base64');
      if (png.length < 8 || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
        throw new Error('live canvas result is not a PNG');
      }
      // The suffix makes it explicit this does not prove the DOM overlay.
      await writeFile(fallbackPath, png);
      console.log(`[cinematic evidence] Saved scene-only frame: ${fallbackPath}`);
      return fallbackPath;
    } catch (fallbackError) {
      throw new AggregateError([error, fallbackError], `Could not capture cinematic evidence for ${path}`);
    } finally {
      clearTimeout(timer);
    }
  }
}
