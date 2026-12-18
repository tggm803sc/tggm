import { h } from '../../ui/dom.js';

// In-page modal: an Xbox or keyboard user can back out without ever invoking
// a native browser prompt or changing the existing slot.
export function confirmNewLife(root, onContinue) {
  if(root.querySelector('.w-new-life-confirm[open]'))return;
  const previous=document.activeElement;
  let closed=false;
  const finish=confirmed=>{
    if(closed)return;
    closed=true;
    try{dialog.close?.();}catch{}
    dialog.remove();
    if(confirmed)onContinue?.();
    else if(previous?.isConnected)previous.focus?.();
  };
  const cancel=h('button',{type:'button',class:'w-btn ghost',text:'Keep my career',onclick:()=>finish(false)});
  const next=h('button',{type:'button',class:'w-btn',text:'Continue to Character Studio',onclick:()=>finish(true)});
  const dialog=h('dialog',{class:'w-new-life-confirm',role:'dialog','aria-modal':'true','aria-label':'Start a new life?'},[
    h('h2',{text:'Start a new life?'}),
    h('p',{text:'Your saved career stays until you finish creating the new profile.'}),
    h('div',{class:'w-new-life-actions'},cancel,next),
  ]);
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
  dialog.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish(false);}
    if(e.key==='Tab'){
      const destination=e.shiftKey?(document.activeElement===cancel?next:cancel)
        :(document.activeElement===next?cancel:next);
      e.preventDefault();destination.focus();
    }
  });
  root.append(dialog);
  if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
  cancel.focus({preventScroll:true});
}
