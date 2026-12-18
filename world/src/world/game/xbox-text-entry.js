const XBOX_FIELDS = 'input:not([type]), input[type="text"], input[type="search"], textarea';
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function xboxTextValue(value, key, limit = 120) {
  if (key === 'Delete') return Array.from(value).slice(0,-1).join('');
  if (key === 'Clear') return '';
  const insert = key === 'Space' ? ' ' : key === 'New line' ? '\n' : key;
  return (value + insert).slice(0, limit);
}

export function openXboxTextEntry(field, doc, win) {
  if (!field?.matches?.(XBOX_FIELDS) || field.disabled || field.readOnly || field.closest('.w-xbox-keyboard')) return false;
  if (doc.querySelector('.w-xbox-keyboard')) return false;
  const overlay = doc.createElement('section');
  overlay.className = 'w-xbox-keyboard';
  overlay.setAttribute('role','dialog');
  overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-label','Controller keyboard');
  const title = doc.createElement('h2');
  title.textContent = field.getAttribute('aria-label') || 'Enter text';
  const preview = doc.createElement('output');
  preview.setAttribute('aria-live', 'polite');
  const grid = doc.createElement('div');
  grid.className = 'w-xbox-keys';
  overlay.append(title, preview, grid);
  let upper = false;
  let draft = field.value ?? '';
  const limit = field.maxLength >= 0 ? Math.min(field.maxLength, 500) : 120;
  const discard = () => { overlay.remove(); field.focus?.({preventScroll:true}); };
  const show = () => { preview.textContent = draft || ' '; };
  const add = (label, act, type = '') => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (type) b.dataset.xboxKey = type;
    b.onclick = act;
    grid.append(b);
    return b;
  };
  const letters = [...ALPHABET].map(c => add(c.toLowerCase(), () => {
    draft = xboxTextValue(draft, upper ? c : c.toLowerCase(), limit); show();
  }));
  add('Shift', () => {
    upper = !upper;
    letters.forEach((b,i) => { b.textContent = upper ? ALPHABET[i] : ALPHABET[i].toLowerCase(); });
  });
  for (const key of ['Space', '-', "'", '.', 'Delete', 'Clear', ...(field.tagName === 'TEXTAREA' ? ['New line'] : [])]) {
    add(key, () => { draft = xboxTextValue(draft,key,limit); show(); });
  }
  add('Cancel', discard, 'cancel');
  const done = add('Done', () => {
    if (field.isConnected) {
      field.value = draft;
      field.dispatchEvent(new win.Event('input',{bubbles:true}));
      field.dispatchEvent(new win.Event('change',{bubbles:true}));
    }
    discard();
  }, 'done');
  overlay.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    discard();
  });
  // Keep a game-dialog keyboard within the browser's native top layer so its
  // controls are not inert if the feature owns a showModal() dialog.
  (field.closest('dialog[open]') || doc.body).append(overlay);
  show();
  done.focus({preventScroll:true});
  return true;
}
