/**
 * A tiny DOM for headless tests.
 *
 * The project ships no DOM implementation, and these tests need two things from
 * one: `mountMenu` builds elements through `src/ui/dom.js` (createElement,
 * appendChild, textContent, class selectors), and the airport scene paints its
 * signs on a 2D canvas. Both are covered here without a browser or a renderer.
 */

class FakeNode {}

class FakeText extends FakeNode {
  constructor(data) {
    super();
    this.nodeType = 3;
    this.data = String(data);
    this.parentNode = null;
  }

  get textContent() {
    return this.data;
  }
}

/** Class and tag selectors only: that is all the UI under test uses. */
function matchOne(element, selector) {
  if (selector === '*') return true;
  const compound = selector.match(/^([a-zA-Z][\w-]*)?((?:\.[\w-]+)+)?$/);
  if (!compound) return false;
  const [, tag, classes] = compound;
  if (!tag && !classes) return false;
  if (tag && element.tagName !== tag.toUpperCase()) return false;
  if (classes) {
    const present = new Set(element.className.split(/\s+/).filter(Boolean));
    if (!classes.split('.').filter(Boolean).every((name) => present.has(name))) return false;
  }
  return true;
}

class FakeElement extends FakeNode {
  constructor(tagName) {
    super();
    this.nodeType = 1;
    this.tagName = String(tagName || 'div').toUpperCase();
    this.childNodes = [];
    this.parentNode = null;
    this.attributes = new Map();
    this.dataset = {};
    this.style = {};
    this._text = '';
    this._html = '';
    this._listeners = new Map();
    if (this.tagName === 'CANVAS') {
      this.width = 0;
      this.height = 0;
      this.getContext = () => canvasContext(this);
    }
  }

  get children() {
    return this.childNodes.filter((child) => child instanceof FakeElement);
  }

  get className() {
    return this.attributes.get('class') || '';
  }

  set className(value) {
    this.attributes.set('class', String(value));
  }

  get classList() {
    const element = this;
    const names = () => new Set(element.className.split(/\s+/).filter(Boolean));
    return {
      add: (...added) => {
        const set = names();
        added.forEach((name) => set.add(name));
        element.className = [...set].join(' ');
      },
      remove: (...removed) => {
        const set = names();
        removed.forEach((name) => set.delete(name));
        element.className = [...set].join(' ');
      },
      contains: (name) => names().has(name),
      toggle: (name, force) => {
        const set = names();
        const present = force === undefined ? !set.has(name) : Boolean(force);
        if (present) set.add(name); else set.delete(name);
        element.className = [...set].join(' ');
        return present;
      },
    };
  }

  get textContent() {
    return this._text + this.childNodes.map((child) => child.textContent).join('');
  }

  set textContent(value) {
    this._text = value == null ? '' : String(value);
    this.childNodes = [];
  }

  get innerHTML() {
    return this._html;
  }

  set innerHTML(value) {
    this._html = value == null ? '' : String(value);
    this.childNodes = [];
  }

  get isConnected() {
    return true;
  }

  appendChild(child) {
    if (!child) return child;
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  append(...nodes) {
    nodes.forEach((node) => this.appendChild(typeof node === 'string' ? new FakeText(node) : node));
  }

  removeChild(child) {
    const index = this.childNodes.indexOf(child);
    if (index >= 0) {
      this.childNodes.splice(index, 1);
      child.parentNode = null;
    }
    return child;
  }

  remove() {
    this.parentNode?.removeChild(this);
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  addEventListener(type, handler) {
    const list = this._listeners.get(type) || [];
    list.push(handler);
    this._listeners.set(type, list);
  }

  removeEventListener(type, handler) {
    const list = this._listeners.get(type) || [];
    this._listeners.set(type, list.filter((entry) => entry !== handler));
  }

  click() {
    (this._listeners.get('click') || []).forEach((handler) => handler({ type: 'click', target: this }));
  }

  dispatchEvent(event) {
    if (!event.target) event.target = this;
    (this._listeners.get(event.type) || []).forEach((handler) => handler(event));
    return true;
  }

  focus() {}
  setPointerCapture() {}
  releasePointerCapture() {}

  matches(selector) {
    return matchOne(this, selector);
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  querySelectorAll(selector) {
    const found = [];
    const walk = (node) => {
      node.children.forEach((child) => {
        if (matchOne(child, selector)) found.push(child);
        walk(child);
      });
    };
    walk(this);
    return found;
  }
}

/** A 2D context good enough for sign painting: state reads, drawing no-ops. */
function canvasContext(canvas) {
  const gradient = () => ({ addColorStop() {} });
  return new Proxy(
    {},
    {
      get(target, property) {
        if (property === 'canvas') return canvas;
        if (property === 'measureText') return () => ({ width: 8 });
        if (property === 'createLinearGradient' || property === 'createRadialGradient') return gradient;
        if (property === 'createPattern') return () => ({});
        if (property === 'getImageData') return () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
        if (property in target) return target[property];
        return () => {};
      },
      set(target, property, value) {
        target[property] = value;
        return true;
      },
    },
  );
}

/**
 * Install the fixture as the global DOM. Returns a handle with `restore()`.
 * Node has no `window` or `document`; `navigator` is a configurable global, so
 * every value is installed with defineProperty and removed the same way.
 */
export function installDom() {
  const make = (tag) => new FakeElement(tag);
  const document = {
    createElement: (tag) => make(tag),
    createTextNode: (text) => new FakeText(text),
    addEventListener() {},
    removeEventListener() {},
    getElementById: () => null,
    querySelector: () => null,
    fullscreenElement: null,
    fullscreenEnabled: false,
  };
  document.documentElement = make('html');
  document.body = make('body');

  const window = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    getGamepads: () => [],
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    confirm: () => true,
    alert: () => {},
    location: { reload() {} },
  };

  const navigator = { getGamepads: () => [], userAgent: 'headless' };
  const applied = [
    ['document', document],
    ['window', window],
    ['navigator', navigator],
    ['Node', FakeNode],
  ];
  const previous = applied.map(([name]) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  applied.forEach(([name, value]) => {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  });

  return {
    document,
    window,
    Node: FakeNode,
    createElement: (tag) => make(tag),
    restore() {
      previous.forEach(([name, descriptor]) => {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else delete globalThis[name];
      });
    },
  };
}
