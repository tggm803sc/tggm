import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { mountLocalFacePanel } from '../src/world/ui/local-face-panel.js';

test('private manual sculpt controls mount only while both disclosures are open', () => {
  const dom = installDom();
  const { document } = dom;
  const originalCreateElement = document.createElement;
  const originalObserver = globalThis.MutationObserver;
  document.createElement = tag => {
    const node = originalCreateElement(tag);
    node.replaceChildren = (...children) => {
      for (const child of [...node.children]) child.remove();
      node.append(...children);
    };
    if (tag === 'video') node.pause = () => {};
    return node;
  };
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  let facePanel;
  let previewed, applied;
  const toggle = (element, open) => {
    element.open = open;
    element.dispatchEvent({ type:'toggle' });
  };
  try {
    facePanel = mountLocalFacePanel({
      avatar: defaultAvatarConfig(),
      onPreview: draft => { previewed = draft; },
      onApply: draft => { applied = draft; },
      onPlayLook() {},
    }, { media: {} });
    const { surface } = facePanel;
    document.body.append(surface);
    const manual = surface.children.find(child => child.tagName === 'DETAILS');
    const hair = () => surface.querySelectorAll('select')
      .filter(control => control.getAttribute('aria-label') === 'Hair style');
    const jaw = () => surface.querySelectorAll('input')
      .find(control => control.getAttribute('data-face-rig') === 'jawWidth');

    assert.equal(hair().length, 0);
    toggle(surface,true);
    assert.equal(hair().length, 0);
    toggle(manual,true);
    assert.equal(hair().length, 1);
    jaw().value = 1.2;
    jaw().dispatchEvent({ type:'input' });
    assert.equal(previewed.faceRig.jawWidth,1.2);
    toggle(manual,false);
    assert.equal(hair().length,0);
    assert.equal(jaw(),undefined);
    toggle(manual,true);
    assert.equal(jaw().value,1.2);
    const apply = surface.querySelectorAll('button').find(button => button.getAttribute('data-face-action')==='apply');
    apply.click();
    assert.equal(applied.faceRig.jawWidth,1.2);
    toggle(surface,false);
    assert.equal(hair().length,0);
    toggle(surface,true);
    assert.equal(jaw().value,1.2);
    facePanel.dispose();
    toggle(manual,true); // queued native toggle cannot revive a disposed panel
    assert.equal(hair().length,0);
  } finally {
    facePanel?.dispose();
    if (originalObserver) globalThis.MutationObserver = originalObserver;
    else delete globalThis.MutationObserver;
    dom.restore();
  }
});
