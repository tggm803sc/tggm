import { readStreetballMerch } from '../streetball-merch.js';

export function openStreetballBoutique({ container = document.body, save, onEquip, onUnequip, onClose, onStyle } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'streetball-boutique';
  dialog.setAttribute('aria-label', 'TGG Boutique');
  dialog.setAttribute('aria-modal','true');
  let current = save;
  let closed = false;
  const append = (parent, tag, value, className) => {
    const node = document.createElement(tag);
    node.textContent = value ?? '';
    if (className) node.className = className;
    parent.append(node);
    return node;
  };
  const button = (parent, value) => {
    const node = append(parent, 'button', value);
    node.type = 'button';
    return node;
  };

  const header = append(dialog, 'header');
  const title = append(header, 'div');
  append(title, 'p', 'TRU GO GETTA  /  STREET DIVISION', 'streetball-boutique__tag');
  append(title, 'h2', 'TGG Boutique');
  const exit = button(header, 'Close');
  const meter = append(dialog, 'p', '', 'streetball-boutique__meter');
  append(dialog, 'p', 'Earn drops through pickup games, in-game releases and Studio 808 music videos. Nothing is bought.');
  const list = append(dialog, 'ul', '', 'streetball-boutique__list');
  const feedback = append(dialog, 'p');
  feedback.setAttribute('role', 'status');
  const close = () => {
    if (closed) return;
    closed = true;
    if (dialog.open) dialog.close();
    dialog.remove();
    onClose?.();
  };
  exit.addEventListener('click', close);
  dialog.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    event.preventDefault();event.stopImmediatePropagation();close();
  });
  dialog.addEventListener('close', close);
  if(onStyle){
    const booth=button(dialog,'Open style booth');
    booth.onclick=()=>{close();onStyle();};
    append(dialog,'p','Try wardrobe, barber and jewelry layers on the same avatar. Earned merch remains separate.');
  }

  function render(focusId) {
    const { rep, clout, items } = readStreetballMerch(current);
    meter.textContent = `Court rep ${rep}  ·  Label clout ${clout}`;
    list.replaceChildren();
    for (const drop of items) {
      const card = append(list, 'li');
      card.dataset.dropId = drop.id;
      const palette = append(card, 'div', '', 'streetball-boutique__palette');
      palette.style.setProperty('--drop-color', drop.color);
      palette.style.setProperty('--drop-trim', drop.trim);
      palette.setAttribute('aria-hidden', 'true');
      const category = drop.video ? 'MUSIC VIDEO EXCLUSIVE' : drop.slot === 'sneakers' ? 'SNEAKER DROP' : 'CREW APPAREL';
      append(card, 'div', category, 'streetball-boutique__tag');
      append(card, 'h3', drop.name);
      append(card, 'p', drop.description);
      append(card, 'p', drop.unlocked ? (drop.equipped ? 'Equipped' : 'Unlocked')
        : drop.unlockHint ? `Locked · ${drop.unlockHint}` : `Locked · ${drop.rep} court rep${drop.clout ? ` + ${drop.clout} label clout` : ''}`);
      if (drop.unlocked) {
        const action = button(card, drop.equipped ? 'Unequip' : 'Equip');
        action.setAttribute('aria-label', `${action.textContent} ${drop.name}`);
        action.onclick = () => {
          const result = drop.equipped ? onUnequip?.(drop.slot) : onEquip?.(drop.id);
          feedback.textContent = result?.message || (result?.ok ? 'Wardrobe saved.' : 'Could not update your gear.');
          if (result?.ok) { current = result.save || current; render(drop.id); }
        };
        if (focusId === drop.id) action.focus();
      }
    }
  }
  render();
  container.append(dialog);
  dialog.showModal();
  exit.focus();
  return { close };
}
