/**
 * H2/H3 hardening regression: the exported game refuses to start without
 * WebGL, recovers safely from context loss, guards an active run on Back, and
 * honors reduced-motion preferences.
 */
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupStudio } from '../test-support/studio-harness.js';
import { exportGameHTML } from '../src/game/exporter.js';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
  };
}

let html = '';
let result = null;

async function captureExport(options) {
  const originalDocument = globalThis.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalSetTimeout = globalThis.setTimeout;
  let capturedBlob = null;
  globalThis.document = {
    createElement: () => ({ click() {}, remove() {} }),
    body: { appendChild() {} },
  };
  URL.createObjectURL = (blob) => {
    capturedBlob = blob;
    return 'blob:tgg-game-h2h3-test';
  };
  URL.revokeObjectURL = () => {};
  globalThis.setTimeout = () => 0;
  try {
    const exported = await exportGameHTML(options);
    return { result: exported, html: capturedBlob ? await capturedBlob.text() : '' };
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL;
    else delete URL.createObjectURL;
    if (originalRevokeObjectURL) URL.revokeObjectURL = originalRevokeObjectURL;
    else delete URL.revokeObjectURL;
    globalThis.setTimeout = originalSetTimeout;
  }
}

before(async () => {
  setupStudio();
  const captured = await captureExport({ filename: 'h2h3-test.html' });
  html = captured.html;
  result = captured.result;
});

test('H2-A9 the game probes WebGL and shows a clear unsupported-device fallback', () => {
  assert.equal(result.ok, true);
  assert.ok(html.includes('const WEBGL_AVAILABLE=(()=>{'), 'startup probes for a WebGL context');
  assert.ok(html.includes("probe.getContext('webgl2')"), 'WebGL 2 is preferred');
  assert.ok(html.includes("probe.getContext('webgl')"), 'WebGL 1 is accepted as a fallback');
  assert.ok(html.includes("showFatal('Graphics not available'"), 'unsupported devices get a named, readable fallback');
  assert.ok(html.includes("const titleEl=document.getElementById('errorTitle'); if(titleEl) titleEl.textContent=title;"), 'the fallback updates the error title');
  assert.ok(html.includes("document.getElementById('continueBtn'); if(cont) cont.style.display=continueAllowed?'':'none';"), 'the fatal fallback hides CONTINUE ANYWAY');
  assert.ok(html.includes('} else {\ntry {\nconst renderer = new THREE.WebGLRenderer'), 'renderer construction is guarded');
  assert.ok(html.indexOf("retryBtn.addEventListener('click',()=>location.reload())") < html.indexOf('if(!WEBGL_AVAILABLE)'), 'Retry works even when the renderer branch never starts');
  assert.ok(html.includes("console.error('TGG game start failed', error)"), 'a renderer startup failure is caught, not thrown uncaught');
});

test('H2-A29 context loss pauses rendering and restore reloads into a clean scene', () => {
  assert.equal(result.ok, true);
  assert.ok(html.includes("addEventListener('webglcontextlost'"), 'the canvas listens for context loss');
  assert.ok(html.includes('event.preventDefault()'), 'the default loss is cancelled so restoration can happen');
  assert.ok(html.includes('contextLost=true'), 'loss latches a recovery state');
  assert.ok(html.includes("showFatal('Graphics context lost'"), 'loss shows a clear recovery message');
  assert.ok(html.includes("if(contextLost) return;"), 'the render loop stops while the context is lost');
  assert.ok(html.includes("addEventListener('webglcontextrestored'"), 'the canvas listens for restoration');
  assert.ok(html.includes('Graphics restored. Reloading the game'), 'restoration reports its recovery action');
  assert.ok(html.includes('location.reload();'), 'restoration rebuilds renderer resources by reloading');
});

test('H2-A29 failed restoration leaves a visible Retry path and no silent continue', () => {
  assert.equal(result.ok, true);
  assert.ok(html.includes("{continueAllowed:false}"), 'context loss cannot continue into a broken renderer');
  assert.ok(html.includes("document.getElementById('retryBtn')"), 'the recovery card keeps a Retry control');
  assert.ok(html.includes("location.reload()"), 'Retry and restoration both rebuild the page');
  assert.ok(!html.includes("showFatal('Graphics context lost','The browser lost the WebGL context. Reload the game to continue. Your run is paused.',{continueAllowed:true}"), 'loss never offers the broken-world escape hatch');
});

test('H3-A22 Back pauses an active run before navigation can discard it', () => {
  assert.equal(result.ok, true);
  assert.ok(html.includes('history.pushState({tggRun:true}'), 'the exported game owns a Back guard entry');
  assert.ok(html.includes("addEventListener('popstate'"), 'Back is observed without reloading the page');
  assert.ok(html.includes('backPaused=true;'), 'the first Back latches the pause');
  assert.ok(html.includes('setPaused(true);'), 'Back opens the pause state');
  assert.ok(html.includes('showBackNotice(true);'), 'Back explains the second-press exit');
  assert.ok(html.includes("Press Back again to leave the run."), 'the pause card carries the exit warning');
  assert.ok(html.includes('if(wasBackPaused){ backPaused=false; showBackNotice(false); armBackHistory(); }'), 'resuming re-arms the guard for the next Back');
});

test('H3-A45 reduced motion follows the OS, can be overridden, and persists', () => {
  assert.equal(result.ok, true);
  assert.ok(html.includes("matchMedia('(prefers-reduced-motion: reduce)').matches"), 'the OS preference is the default');
  assert.ok(html.includes("const REDUCE_KEY='tggcu:game:reduce-motion:'"), 'the choice has a per-game key');
  assert.ok(html.includes("localStorage.getItem(REDUCE_KEY)"), 'a saved choice wins over the OS default');
  assert.ok(html.indexOf('const REDUCE_KEY') < html.indexOf('let reduceMotion'), 'the key is declared before its first use');
  assert.ok(html.includes("localStorage.setItem(REDUCE_KEY,reduceMotion?'1':'0')"), 'the pause-menu choice is saved');
  assert.ok(html.includes('id="reduceMotion"'), 'the pause menu exposes a Reduce motion control');
  assert.ok(html.includes('if(reduceMotion){ g.position.y=g.userData.baseY; }'), 'pickup bob stops under reduced motion');
  assert.ok(html.includes('if(!reduceMotion) ring.rotation.z+=dt*.5;'), 'the marker ring stops spinning under reduced motion');
  assert.ok(html.includes('vfxTime+=dt*(reduceMotion?0.25:1);'), 'particle motion is slowed, not removed');
  assert.match(html, /@media \(prefers-reduced-motion: reduce\)\{#loading\{transition:none\}#loading \.bar i\{animation:none;width:100%\}\}/, 'the loading animation respects reduced motion');
});
