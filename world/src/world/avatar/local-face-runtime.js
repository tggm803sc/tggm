import { FACE_SANDBOX_SOURCE } from './local-face-sandbox-source.js';

// Setup is explicit: runtime never reaches out for a missing kit. Reviewed
// bytes must match the exact fingerprints before any camera control enables.
export const FACE_KIT_FILES = Object.freeze([
  Object.freeze({ file:'vision_bundle.mjs', size:137735, mime:'text/javascript', sha256:'40f4123dfcd75cfa58add046919cc6f52fde66f009ff582997c09ba54c6ba27c' }),
  Object.freeze({ file:'vision_wasm_nosimd_internal.js', size:204137, mime:'text/javascript', sha256:'927def7b465c51b86e4b3060f93646aca4e27121f4b8fc0483786e407ea9cf1f' }),
  Object.freeze({ file:'vision_wasm_nosimd_internal.wasm', size:9448638, mime:'application/wasm', sha256:'3821ea9b1f7fb8c549ef2a064ef5c85750bf375c545a49fd6eea0df44a95f1f4' }),
  Object.freeze({ file:'face_landmarker.task', size:3758596, mime:'application/octet-stream', sha256:'64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff' }),
]);

export async function loadFaceKit({ signal } = {}) {
  if (!globalThis.crypto?.subtle || !globalThis.createImageBitmap || !globalThis.WebAssembly) throw new Error('Local scan requires a secure browser with WASM and image support.');
  const base = new URL('face-scan-kit/', location.href);
  // Sequential validation makes a completely absent kit a single small GET.
  const assets = [];
  for (const entry of FACE_KIT_FILES) {
    const response = await fetch(new URL(entry.file, base), { signal, mode:'same-origin', redirect:'error', credentials:'omit', referrerPolicy:'no-referrer' });
    if (!response.ok || Number(response.headers.get('content-length')) > entry.size) throw new Error('Verified local scan kit is not installed.');
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength !== entry.size) throw new Error('Verified local scan kit is not installed.');
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2,'0')).join('');
    if (entry.sha256 !== hex) throw new Error('The local scan kit failed verification.');
    assets.push({ bytes, mime:entry.mime });
  }
  return assets;
}


export function localFaceDetect(assets, bitmap, { signal } = {}) {
  return new Promise((resolve,reject) => {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.title = 'Private face landmark processor';
    frame.setAttribute('sandbox','allow-scripts');
    frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'");
    frame.referrerPolicy = 'no-referrer';
    const policy = "default-src 'none'; script-src 'nonce-face-scan-bootstrap' blob: 'wasm-unsafe-eval'; connect-src blob:; worker-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'";
    frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${policy}"><script nonce="face-scan-bootstrap">${FACE_SANDBOX_SOURCE}</script>`;
    let transferred = false;
    let finished = false;
    const timer = setTimeout(() => finish(new Error('Local analysis did not finish. Try another image or use manual sculpting.')), 20000);
    function finish(error, faces) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      signal?.removeEventListener('abort', aborted);
      frame.remove();
      if (!transferred) bitmap.close();
      if (error) reject(error); else resolve(faces);
    }
    function aborted() { finish(new DOMException('Scan closed','AbortError')); }
    function receive(event) {
      if (event.source !== frame.contentWindow || event.origin !== 'null') return;
      if (event.data?.kind === 'tgg-face-ready' && !transferred) {
        try {
          frame.contentWindow.postMessage({ kind:'tgg-face-input', assets, image:bitmap }, '*', [bitmap]);
          transferred = true;
        } catch (error) { finish(error); }
      } else if (event.data?.kind === 'tgg-face-result' && transferred) {
        finish(null,event.data.faces);
      } else if (event.data?.kind === 'tgg-face-error') {
        finish(new Error('Local face analysis is unavailable on this browser.'));
      }
    }
    if (signal?.aborted) { aborted(); return; }
    window.addEventListener('message', receive);
    signal?.addEventListener('abort', aborted, { once:true });
    document.body.append(frame);
  });
}
