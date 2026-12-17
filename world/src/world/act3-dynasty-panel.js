import { DYNASTY_LESSONS, DYNASTY_LOCATION, DYNASTY_MOGUL_REPUTATION, DYNASTY_PROTEGES } from './act3-dynasty.js';

const h = (tag, text, props = {}) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  for (const [key, value] of Object.entries(props)) node.setAttribute(key, value);
  return node;
};
function card(title, detail) {
  const el = h('section', null, { class: 'w-phone-card act3-card' });
  el.append(h('h3', title));
  if (detail) el.append(h('p', detail, { class: 'w-fineprint' }));
  return el;
}

export function renderDynastyPanel({ data, act }) {
  const root = h('div', null, { class: 'act3-panel dynasty-panel', 'data-act3-dynasty': '' });
  const view = data.dynasty;
  if (!view) return root;
  const status = h('p', '', { role: 'status', class: 'w-fineprint' });
  root.append(status);
  const fire = (kind, payload) => {
    const result = act('dynasty', { kind, ...payload });
    status.textContent = result?.line || result?.reason || '';
    return result;
  };
  const button = (label, key, handler) => {
    const el = h('button', label, { type: 'button', class: 'w-phone-action', 'data-dynasty-action': key });
    el.addEventListener('click', handler);
    return el;
  };
  const badge = view.legacy ? `Next generation · ${view.legacy.completed.length}/${DYNASTY_LESSONS.length} sessions`
    : view.mogul.earned ? 'TGG Mogul · legacy unlocked' : 'TGG Mogul · legacy locked';
  const overview = card('Dynasty · New Game+', `${DYNASTY_LOCATION} · ${badge}`);
  overview.append(h('p', `${view.inventory.properties} properties or leases · ${view.inventory.vehicles} vehicles · ${view.inventory.gear} pieces of studio gear`, {
    class: 'w-fineprint', 'data-dynasty-inventory': '',
  }));
  root.append(overview);
  if (!view.storageReady) {
    root.append(card('Career slots unavailable', 'Your career slots could not be read safely. No data was changed.'));
    return root;
  }
  if (view.legacy) {
    const protege = DYNASTY_PROTEGES.find(row => row.id === view.legacy.protegeId);
    const mentor = view.legacy.original.name || 'Jordan';
    const session = card(`Playing as ${protege.name}`, `Mentor: ${mentor} · ${protege.sound}. Your original career is separate.`);
    if (view.nextLesson) {
      if (!view.atHome) session.append(h('p', 'Return to Chester before starting the next mentorship session.'));
      else {
        const lesson = view.nextLesson;
        session.append(h('h4', lesson.title), h('p', lesson.mentor, { class: 'w-fineprint' }));
        for (const [id, label] of lesson.choices) session.append(button(label, `mentor-${id}`,
          () => fire('mentor', { lessonId: lesson.id, choice: id })));
      }
    } else {
      session.append(h('strong', '29706 mentorship complete', { 'data-dynasty-complete': '' }),
        h('p', 'The hometown set earned 120 XP and 2 reputation once. Leave town or keep building the new career at your own pace.', { class: 'w-fineprint' }));
    }
    root.append(session);
  } else if (!view.mogul.earned) {
    const gate = card('Earn TGG Mogul status', 'Build a real label catalogue and close a paid arena date.');
    const checklist = h('ul');
    for (const [done, label] of [
      [view.mogul.mastered, 'Master and release a signed artist’s debut'],
      [view.mogul.arena, 'Settle a signed artist’s paid arena show at The Crown'],
      [view.mogul.reputation >= DYNASTY_MOGUL_REPUTATION, `Reach ${DYNASTY_MOGUL_REPUTATION} reputation (${view.mogul.reputation} today)`],
    ]) checklist.append(h('li', `${done ? 'Complete' : 'Open'} · ${label}`));
    gate.append(checklist, button('Open Label', 'label', () => act('openApp', { id: 'mogul' })));
    root.append(gate);
  } else if (view.canStart) {
    const handoff = card('Choose your Chester protégé',
      'Start a fresh playable career in another slot. Your unlocked properties, cars and studio gear carry over. Cash, releases and payout history do not.');
    const field = h('label', 'Protégé', { class: 'act3-field' });
    const pick = h('select', null, { name: 'dynasty-protege' });
    for (const row of DYNASTY_PROTEGES) pick.append(h('option', `${row.name} · ${row.sound}`, { value: row.id }));
    field.append(pick);
    const confirmLabel = h('label', null, { class: 'act3-dynasty-confirm' });
    const confirm = h('input', null, { type: 'checkbox', name: 'dynasty-confirm' });
    confirmLabel.append(confirm, ' Confirm a separate New Game+ slot');
    const start = button('Start New Game+ in Chester', 'start', () => fire('start', { protegeId: pick.value, confirm: confirm.checked }));
    start.disabled = true;
    confirm.addEventListener('change', () => { start.disabled = !confirm.checked; });
    handoff.append(field, confirmLabel, start);
    root.append(handoff);
  } else if (!view.link && !view.slotAvailable) {
    root.append(card('No empty legacy slot', 'Dynasty will not overwrite a career. Finish in your current slot.'));
  }
  if (view.link) {
    const select = card('Switch careers', `${view.link.name} has a separate save, progress and wallet.`);
    select.append(button(view.link.label, 'switch', () => fire('switch')));
    root.append(select);
  }
  return root;
}
