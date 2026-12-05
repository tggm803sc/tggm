let container = null;

/**
 * Live toasts keyed by kind and message. Repeating the same message while a
 * toast is still on screen refreshes that toast and counts the repeats instead
 * of stacking duplicates that say exactly the same thing.
 */
const live = new Map();

function ensureContainer() {
  if (container) return container;
  container = document.createElement('div');
  container.className = 'toast-stack';
  container.setAttribute('role', 'status');
  container.setAttribute('aria-live', 'polite');
  document.body.appendChild(container);
  return container;
}

function fadeOut(el) {
  el.classList.remove('in');
  setTimeout(() => el.remove(), 220);
}

function dismiss(key) {
  const record = live.get(key);
  if (!record) return;
  live.delete(key);
  clearTimeout(record.timer);
  fadeOut(record.el);
}

export function toast(message, kind = 'info', ms = 3600, action = null) {
  const text = String(message ?? '');
  const actionLabel = action?.label ? String(action.label) : '';
  const key = `${kind}\u0000${text}\u0000${actionLabel}`;
  let record = live.get(key);
  if (!record) {
    const host = ensureContainer();
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    const label = document.createElement('span');
    label.className = 'toast-text';
    label.textContent = text;
    el.append(dot, label);
    if (action?.label) {
      const actionButton = document.createElement('button');
      actionButton.type = 'button';
      actionButton.className = 'toast-action';
      actionButton.textContent = action.label;
      actionButton.addEventListener('click', (event) => {
        event.stopPropagation();
        dismiss(key);
        action.onClick?.();
      });
      el.append(actionButton);
    }
    el.addEventListener('click', () => dismiss(key));
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    record = { el, badge: null, count: 0, timer: null };
    live.set(key, record);
  }
  record.count += 1;
  if (record.count > 1) {
    if (!record.badge) {
      record.badge = document.createElement('span');
      record.badge.className = 'toast-count';
      record.el.appendChild(record.badge);
    }
    record.badge.textContent = `×${record.count}`;
    record.badge.title = `${record.count} identical messages`;
  }
  clearTimeout(record.timer);
  record.timer = setTimeout(() => dismiss(key), ms);
  return record.el;
}

export function progressToast(message) {
  const host = ensureContainer();
  const el = document.createElement('div');
  el.className = 'toast progress in';
  el.innerHTML = `<span class="toast-dot"></span><span class="toast-text"></span><span class="toast-bar"><i></i></span>`;
  el.querySelector('.toast-text').textContent = message;
  host.appendChild(el);
  return {
    update(text, value = 0) {
      el.querySelector('.toast-text').textContent = text;
      el.querySelector('.toast-bar i').style.width = `${Math.round(value * 100)}%`;
    },
    close() {
      fadeOut(el);
    },
  };
}
