import * as THREE from 'three';
import { box, material } from './meshes.js';

const SLOTS = Object.freeze({ left: -7.75, right: -4.25 });
const allowed = value => value === 'none' || Object.hasOwn(SLOTS, value);
export const starterShelf = save => {
  const slot = save?.world?.life?.starterBedroom?.shelf;
  return allowed(slot) ? slot : 'none';
};
export function withStarterShelf(save, slot) {
  if (!save?.profile?.id || !allowed(slot)) return null;
  const life = save.world?.life || {};
  return { ...save, world: { ...save.world, life: {
    ...life, starterBedroom: { ...life.starterBedroom, shelf: slot },
  } } };
}

export function showStarterShelf(scene, slot, dispose) {
  if (!scene?.root || !allowed(slot)) return;
  if (scene.starterShelf?.slot === slot) return;
  if (scene.starterShelf?.object) {
    scene.root.remove(scene.starterShelf.object);
    dispose(scene.starterShelf.object);
  }
  if (slot === 'none') { scene.starterShelf = { slot }; return; }
  const shelf = new THREE.Group();
  shelf.name = 'chester-starter-bedroom-shelf';
  shelf.position.set(SLOTS[slot], 1.45, -6.87);
  const wood = material('#72503a');
  const support = material('#32343a');
  shelf.add(box(.74,.06,.24,wood), box(.04,.13,.11,support,[-.24,-.09,-.07]),
    box(.04,.13,.11,support,[.24,-.09,-.07]),
    box(.12,.19,.12,material('#597067'),[-.19,.125,-.04]),
    box(.07,.14,.10,material('#9a623b'),[-.05,.10,-.04]));
  scene.root.add(shelf);
  scene.starterShelf = { slot, object: shelf };
}

export function openStarterBuild({ initial, onPreview, onApply, onClose }) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', 'Chester bedroom Build Mode');
  Object.assign(dialog.style,{maxWidth:'min(90vw, 420px)',padding:'10px 14px',color:'#f2f4f7',background:'#141d29',position:'fixed',inset:'auto 0 2vh 0'});
  let slot = initial;
  const add = (tag, text) => {const el=document.createElement(tag);el.textContent=text;dialog.append(el);return el;};
  const button = (text, act) => {const el=add('button',text);el.type='button';el.onclick=act;el.style.minHeight='44px';return el;};
  add('h2','Chester bedroom · Build Mode');
  add('p','Preview a free shelf. Apply, then walk around your room.');
  const status=add('p','');status.setAttribute('role','status');
  function preview(value,label) { slot=value; onPreview(value); status.textContent=label+' · preview only'; }
  button('Left of window',()=>preview('left','Left of window'));
  button('Right of window',()=>preview('right','Right of window'));
  button('No shelf',()=>preview('none','No shelf'));
  button('Apply layout',()=>{
    if (!onApply(slot)) {status.textContent='Could not save. The previous layout is still safe.';return;}
    finish();
  });
  let closed=false;
  function finish(){
    if (closed) return;
    closed=true;
    if (dialog.open) dialog.close();
    dialog.remove();
    onClose();
  }
  button('Cancel',finish);
  dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});
  dialog.addEventListener('close',finish,{once:true});
  document.body.append(dialog);dialog.showModal();
  return {close:finish};
}
