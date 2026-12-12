/**
 * Just enough DOM for the cinematic editor's own handlers to run in Node.
 *
 * The editor is real code: it builds elements, listens for events and keeps a
 * working timeline. What the browser gives it that this does not is layout,
 * focus rings and the clipboard; the editor does not depend on any of those to
 * load a sequence, parse a paste or render an export, which is what these
 * fixtures exist to prove.
 */

class ClassList {
  constructor() {
    this.set = new Set();
  }

  add(...names) {
    names.forEach((name) => this.set.add(name));
  }

  remove(...names) {
    names.forEach((name) => this.set.delete(name));
  }

  toggle(name, force) {
    const on = force === undefined ? !this.set.has(name) : Boolean(force);
    if (on) this.set.add(name);
    else this.set.delete(name);
    return on;
  }

  contains(name) {
    return this.set.has(name);
  }

  toString() {
    return [...this.set].join(' ');
  }
}

export class MiniNode {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.listeners = new Map();
    this.attributes = new Map();
    this.classList = new ClassList();
    this._className = '';
    this._text = '';
    this.value = '';
    this.hidden = false;
    this.disabled = false;
    this.dataset = {};
    this.options = [];
  }

  set textContent(value) {
    // Writing textContent replaces the element's children, which is how the
    // editor empties its shot list before re-rendering it. A non-empty string
    // becomes the element's only content.
    this.children = [];
    this._text = String(value ?? '');
  }

  get textContent() {
    return this._text ?? '';
  }

  set className(value) {
    this._className = String(value || '');
    this.classList = new ClassList();
    this.classList.add(...this._className.split(/\s+/).filter(Boolean));
  }

  get className() {
    return this.classList.toString();
  }

  append(...nodes) {
    for (const node of nodes) {
      if (node == null) continue;
      node.parentNode = this;
      this.children.push(node);
    }
    // `options` is derived on read rather than pushed, so a child replaced by
    // textContent or replaceChildren cannot leave a stale entry behind.
    if (this.tagName === 'SELECT') {
      this.options = this.children.filter((child) => child.tagName === 'OPTION');
      this.options.forEach((option, index) => {
        option.index = index;
      });
    }
    // The editor labels a field with a span inside its <label>, so an input
    // carries the label it was given for lookup in a test.

  }

  appendChild(node) {
    this.append(node);
    return node;
  }

  /** The editor appends <option>s through `append`; a select keeps them too. */
  insertBefore(node, before) {
    const at = this.children.indexOf(before);
    node.parentNode = this;
    if (at === -1) this.children.push(node);
    else this.children.splice(at, 0, node);
    return node;
  }

  replaceChildren(...nodes) {
    this.children = [];
    this._text = '';
    this.append(...nodes);
  }


  remove() {
    if (!this.parentNode) return;
    const at = this.parentNode.children.indexOf(this);
    if (at !== -1) this.parentNode.children.splice(at, 1);
    this.parentNode = null;
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(handler);
  }

  removeEventListener(type, handler) {
    const list = this.listeners.get(type) || [];
    const at = list.indexOf(handler);
    if (at !== -1) list.splice(at, 1);
  }

  /** Fire an event the way the browser would, bubbling up to the parents. */
  dispatch(type, event = {}) {
    let node = this;
    const detail = { type, target: this, preventDefault() {}, stopPropagation() {}, ...event };
    while (node) {
      for (const handler of node.listeners.get(type) || []) handler(detail);
      node = node.parentNode;
    }
    return detail;
  }

  click() {
    if (this.disabled) return;
    this.dispatch('click');
  }

  focus() {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }

  select() {}

  all() {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }

  /** Only the selectors the editor actually queries. */
  querySelector(selector) {
    if (selector === 'input') return this.all().find((node) => node.tagName === 'INPUT') || null;
    if (selector === 'textarea') return this.all().find((node) => node.tagName === 'TEXTAREA') || null;
    if (selector.startsWith('.')) {
      const name = selector.slice(1);
      return this.all().find((node) => node.classList.contains(name)) || null;
    }
    if (selector.startsWith('#')) {
      const id = selector.slice(1);
      return this.all().find((node) => node.getAttribute('id') === id) || null;
    }
    const tag = selector.toUpperCase();
    return this.all().find((node) => node.tagName === tag) || null;
  }

  querySelectorAll(selector) {
    if (selector.startsWith('.')) {
      const name = selector.slice(1);
      return this.all().filter((node) => node.classList.contains(name));
    }
    const tag = selector.toUpperCase();
    return this.all().filter((node) => node.tagName === tag);
  }

  /** The text a reader would see, with attributes the editor sets. */
  get text() {
    return [this.textContent, ...this.children.map((child) => child.text)].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }

  /** Find a control by the label the editor gives it. */
  find(predicate) {
    return this.all().find(predicate) || null;
  }

  /**
   * The field name an input was given: the caption of the <label> it sits in.
   * Resolved on read, because the caption span is filled in after the control
   * is appended.
   */
  get labelText() {
    const label = this.parentNode?.tagName === 'LABEL' ? this.parentNode : null;
    return label?.children.find((child) => child.tagName === 'SPAN')?.textContent || '';
  }

  /** Editors often describe a control with a title when it has no text. */
  findControl(label) {
    return this.find((node) => (node.textContent === label || node.title === label) && !node.disabled) || null;
  }

  button(text) {
    return this.find((node) => node.tagName === 'BUTTON' && node.textContent === text);
  }

  field(labelText) {
    return this.all().find((node) => node.tagName === 'INPUT' && node.labelText === labelText) || null;
  }
}

export class MiniTextNode extends MiniNode {
  constructor(text) {
    super('#text');
    this.textContent = String(text);
  }
}

/** Install a document on `globalThis`; returns a teardown. */
export function installDocument() {
  const body = new MiniNode('body');
  const document = {
    body,
    documentElement: new MiniNode('html'),
    activeElement: null,
    createElement: (tag) => new MiniNode(tag),
    querySelector: (selector) => (selector === '.tgg-timeline' ? body.querySelector('.tgg-timeline') : null),
    querySelectorAll: () => [],
  };
  body.ownerDocument = document;
  // The editor builds options with `new Option(text, value)`, so this has to
  // be a constructor and not a factory.
  class MiniOption extends MiniNode {
    constructor(text = '', value = '') {
      super('option');
      this.textContent = String(text);
      this.value = String(value);
    }
  }
  globalThis.document = document;
  globalThis.Option = MiniOption;
  globalThis.window = globalThis.window || {};
  const previousWindow = globalThis.window;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  return {
    document,
    body,
    teardown() {
      delete globalThis.document;
      delete globalThis.Option;
      globalThis.window = previousWindow;
    },
  };
}
