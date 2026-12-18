/** Tiny DOM toolkit — no framework, no dependencies. */

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  if (props) {
    Object.entries(props).forEach(([key, value]) => {
      if (value == null || value === false) return;
      if (key === 'class' || key === 'className') el.className = value;
      else if (key === 'text') el.textContent = value;
      else if (key === 'html') el.innerHTML = value;
      else if (key === 'dataset') Object.assign(el.dataset, value);
      else if (key === 'style' && typeof value === 'object') Object.assign(el.style, value);
      else if (key.startsWith('on') && typeof value === 'function') {
        el.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (key === 'value') el.value = value;
      else if (key === 'checked') el.checked = !!value;
      else if (key === 'disabled') el.disabled = !!value;
      else el.setAttribute(key, value === true ? '' : value);
    });
  }
  append(el, children);
  return el;
}

export function append(el, children) {
  const list = Array.isArray(children) ? children : [children];
  list.forEach((child) => {
    if (child == null || child === false) return;
    if (Array.isArray(child)) append(el, child);
    else if (typeof child === 'string' || typeof child === 'number') {
      el.appendChild(document.createTextNode(String(child)));
    } else if (child instanceof Node) el.appendChild(child);
  });
  return el;
}

export function clear(el) {
  if (!el) return el;
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

export function btn(label, onClick, { variant = 'ghost', icon = '', title = '', disabled = false, class: extra = '' } = {}) {
  const el = h(
    'button',
    {
      class: `btn ${variant} ${extra}`.trim(),
      type: 'button',
      title: title || label,
      disabled,
      onclick: onClick,
    },
    icon ? h('span', { class: 'btn-icon', text: icon }) : null,
    label ? h('span', { text: label }) : null,
  );
  return el;
}

export function iconBtn(glyph, title, onClick, { active = false, class: extra = '' } = {}) {
  return h('button', {
    class: `icon-btn ${active ? 'active' : ''} ${extra}`.trim(),
    type: 'button',
    title,
    'aria-label': title,
    onclick: onClick,
    text: glyph,
  });
}

export function section(title, children, { open = true, right = null, key = '' } = {}) {
  const details = h(
    'details',
    { class: 'section', open: open ? true : null, 'data-section': key },
    h('summary', { class: 'section-head' }, h('span', { class: 'section-title', text: title }), right),
  );
  const body = h('div', { class: 'section-body' });
  append(body, Array.isArray(children) ? children : [children]);
  details.appendChild(body);
  return details;
}

export function field(label, control, hint = '') {
  return h(
    'label',
    { class: 'field' },
    h('span', { class: 'field-label', text: label }),
    control,
    hint ? h('span', { class: 'field-hint', text: hint }) : null,
  );
}

export function slider({
  label,
  min = 0,
  max = 1,
  step = 0.01,
  value = 0,
  onInput,
  onChange,
  format = (v) => Number(v).toFixed(2),
  hint = '',
}) {
  const valueEl = h('span', { class: 'slider-value', text: format(value) });
  const input = h('input', {
    type: 'range',
    min,
    max,
    step,
    value,
    class: 'range',
    oninput: (e) => {
      valueEl.textContent = format(e.target.value);
      onInput?.(Number(e.target.value), e);
    },
    onchange: (e) => onChange?.(Number(e.target.value), e),
  });
  return h(
    'div',
    { class: 'slider-row' },
    h('div', { class: 'slider-top' }, h('span', { class: 'field-label', text: label }), valueEl),
    input,
    hint ? h('span', { class: 'field-hint', text: hint }) : null,
  );
}

export function colorField({ label, value = '#ffffff', onInput, onChange }) {
  const input = h('input', {
    type: 'color',
    value: normalizeHex(value),
    class: 'color-input',
    oninput: (e) => onInput?.(e.target.value, e),
    onchange: (e) => onChange?.(e.target.value, e),
  });
  return h('label', { class: 'field inline' }, h('span', { class: 'field-label', text: label }), input);
}

export function selectField({ label, options = [], value, onChange, hint = '' }) {
  const select = h(
    'select',
    { class: 'select', onchange: (e) => onChange?.(e.target.value, e) },
    options.map((opt) =>
      h('option', { value: opt.value ?? opt.id ?? opt, selected: (opt.value ?? opt.id ?? opt) === value }, opt.label ?? opt),
    ),
  );
  return field(label, select, hint);
}

export function textField({ label, value = '', placeholder = '', onChange, hint = '', mono = false }) {
  return field(
    label,
    h('input', {
      type: 'text',
      class: `input ${mono ? 'mono' : ''}`,
      value,
      placeholder,
      onchange: (e) => onChange?.(e.target.value, e),
      onkeydown: (e) => {
        if (e.key === 'Enter') e.target.blur();
      },
    }),
    hint,
  );
}

export function numberField({ label, value = 0, step = 0.01, onChange, min, max, suffix = '' }) {
  return field(
    label,
    h('input', {
      type: 'number',
      class: 'input mono',
      value: Number(value).toFixed(2),
      step,
      min,
      max,
      onchange: (e) => onChange?.(Number(e.target.value), e),
    }),
    suffix,
  );
}

export function toggle({ label, checked = false, onChange, hint = '' }) {
  const input = h('input', {
    type: 'checkbox',
    class: 'switch-input',
    checked,
    onchange: (e) => onChange?.(e.target.checked, e),
  });
  return h(
    'label',
    { class: 'toggle-row' },
    h('span', { class: 'field-label', text: label }),
    h('span', { class: 'switch' }, input, h('span', { class: 'switch-track' })),
    hint ? h('span', { class: 'field-hint', text: hint }) : null,
  );
}

export function segmented(items, active, onChange) {
  return h(
    'div',
    { class: 'segmented' },
    items.map((item) =>
      h('button', {
        type: 'button',
        class: `seg ${item.id === active ? 'active' : ''}`,
        onclick: () => onChange(item.id),
        text: item.label,
        title: item.title || '',
      }),
    ),
  );
}

export function tabs(items, active, onChange, { class: extra = '' } = {}) {
  return h(
    'div',
    { class: `tabs ${extra}` },
    items.map((item) =>
      h('button', {
        type: 'button',
        class: `tab ${item.id === active ? 'active' : ''}`,
        onclick: () => onChange(item.id),
      }, item.icon ? h('span', { class: 'tab-icon', text: item.icon }) : null, h('span', { text: item.label })),
    ),
  );
}

export function chip(label, { tone = '', title = '' } = {}) {
  return h('span', { class: `chip ${tone}`, text: label, title });
}

export function emptyState(text, sub = '') {
  return h('div', { class: 'empty' }, h('p', { text }), sub ? h('span', { text: sub }) : null);
}

export function spacer() {
  return h('div', { class: 'spacer' });
}

export function normalizeHex(value) {
  if (!value) return '#ffffff';
  if (value.startsWith('#')) return value.length === 4 ? expand(value) : value.slice(0, 7);
  if (value.startsWith('rgb')) {
    const nums = value.match(/\d+/g);
    if (nums?.length >= 3) {
      return `#${nums
        .slice(0, 3)
        .map((n) => Number(n).toString(16).padStart(2, '0'))
        .join('')}`;
    }
  }
  return `#${value}`.slice(0, 7);
}

function expand(hex) {
  return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
}

export function debounce(fn, ms = 180) {
  let timer = null;
  return (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export function formatTime(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${m}:${sec.toFixed(2).padStart(5, '0')}`;
}

export function guard(el, fn) {
  return (...args) => {
    if (!el?.isConnected) return;
    fn(...args);
  };
}

export function fileInput({ accept = 'image/*', multiple = false, onFiles }) {
  const input = h('input', {
    type: 'file',
    accept,
    multiple: multiple ? true : null,
    class: 'hidden-input',
    onchange: (e) => {
      const files = [...e.target.files];
      if (files.length) onFiles(files);
      e.target.value = '';
    },
  });
  return input;
}

export function openFilePicker(opts) {
  const input = fileInput(opts);
  document.body.appendChild(input);
  input.click();
  setTimeout(() => input.remove(), 60000);
}
