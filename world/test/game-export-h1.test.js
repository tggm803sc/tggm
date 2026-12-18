/**
 * H1 hardening regression: the exported game owns touch gestures, keeps the
 * page still, sizes touch controls for a thumb, and respects safe-area insets.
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
    return 'blob:tgg-game-h1-test';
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
  const captured = await captureExport({ filename: 'h1-test.html' });
  html = captured.html;
  result = captured.result;
});

test('H1-A18 the canvas owns touch gestures and drag ignores HUD controls', () => {
  assert.equal(result.ok, true);
  assert.ok(html.includes('canvas{display:block;touch-action:none;user-select:none'), 'canvas disables browser touch actions');
  assert.ok(html.includes("if(e.target!==renderer.domElement) return;"), 'drag starts only on the canvas');
  assert.ok(html.includes("addEventListener('pointercancel',()=>{dragging=false;})"), 'a cancelled pointer ends the drag');
  assert.ok(html.includes('renderer.domElement.setPointerCapture(e.pointerId)'), 'the drag keeps pointer capture');
  assert.ok(html.includes("joy.setPointerCapture(e.pointerId)"), 'the joystick keeps its capture');
  assert.ok(html.includes("getElementById('jump').addEventListener('click'"), 'the jump control is preserved');
});

test('H1-A19 the exported page blocks scroll and overscroll without a body-wide touch lock', () => {
  assert.equal(result.ok, true);
  assert.match(html, /html,body\{[^}]*overflow:hidden;overscroll-behavior:none/, 'page overscroll is off');
  assert.ok(html.includes('maximum-scale=1'), 'the existing viewport policy is retained');
  assert.ok(!html.includes('html,body{margin:0;height:100%;overflow:hidden;overscroll-behavior:none;touch-action:none'), 'the touch lock stays scoped to the canvas');
});

test('H1-A21 win, pause and error controls meet the 44 px touch target', () => {
  assert.equal(result.ok, true);
  assert.match(html, /#win button\{[^}]*min-width:44px;min-height:44px/, 'win buttons are at least 44 px');
  assert.match(html, /#pause button\{[^}]*min-width:44px;min-height:44px/, 'pause buttons are at least 44 px');
  assert.match(html, /#error button\{[^}]*min-width:44px;min-height:44px/, 'error buttons are at least 44 px');
  assert.match(html, /#pauseBtn\{[^}]*min-width:44px;min-height:44px/, 'the pause chip is at least 44 px');
  assert.match(html, /:focus-visible\{outline:3px solid #fff;outline-offset:3px\}/, 'buttons expose a visible keyboard focus ring');
  assert.ok(html.includes('PLAY AGAIN') && html.includes('KEEP EXPLORING'), 'button labels are unchanged');
});

test('H1-A42 fixed overlays and the HUD consume safe-area insets', () => {
  assert.equal(result.ok, true);
  assert.ok(html.includes('viewport-fit=cover'), 'the viewport opts into the full display');
  assert.match(html, /#hud\{[^}]*env\(safe-area-inset-top\)[^}]*env\(safe-area-inset-bottom\)/, 'HUD padding uses the safe area');
  assert.match(html, /#win\{[^}]*env\(safe-area-inset-top\)[^}]*env\(safe-area-inset-bottom\)/, 'win overlay uses the safe area');
  assert.match(html, /#pause\{[^}]*env\(safe-area-inset-top\)/, 'pause overlay uses the safe area');
  assert.match(html, /#error\{[^}]*env\(safe-area-inset-top\)/, 'error overlay uses the safe area');
  assert.match(html, /#loading\{[^}]*env\(safe-area-inset-top\)/, 'loading overlay uses the safe area');
  assert.match(html, /#interact\{[^}]*env\(safe-area-inset-bottom\)/, 'the interaction prompt clears the bottom inset');
  assert.match(html, /#diag\{[^}]*env\(safe-area-inset-left\)/, 'diagnostics clear the left inset');
});
