import { BOOTH_TITLE, BOOTH_CUES, BOOTH_INVITE, readBooth } from '../trippin-booth.js';
import './trippin-booth.css';

export function mountBooth({ root, getSave, place, route, transition, enabled = () => true }) {
  const opener = document.createElement('button');
  const dialog = document.createElement('dialog');
  opener.type = 'button';
  opener.className = 'tgg-booth-opener';
  dialog.className = 'tgg-booth-card';
  dialog.setAttribute('aria-label', BOOTH_TITLE);
  root.append(opener, dialog);
  const add = (tag, text, parent = dialog) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    parent.append(element);
    return element;
  };
  function button(label, callback, parent = dialog) {
    const element = add('button', label, parent);
    element.type = 'button';
    element.onclick = callback;
    return element;
  }
  function sync() {
    const { step } = readBooth(getSave());
    const here = place();
    opener.hidden = !enabled() || here.inMission || !here.onFoot ||
      (step === 'invite' && !here.inChester && !(here.campaignFollowOn && here.atDesk));
    opener.textContent = step === 'invite' ? 'Maya’s call · Trippin’'
      : step === 'complete' ? 'Trippin’ · Run sheet filed'
      : here.atDesk ? 'Trippin’ · Open booth desk' : 'Trippin’ · Find Studio 808';
    if (dialog.open && (!enabled() || here.inMission || !here.onFoot)) dialog.close();
  }
  function render() {
    const { step, cues } = readBooth(getSave());
    const here = place();
    dialog.replaceChildren();
    add('p','TGG MUSIC MISSIONS / STUDIO 808').className = 'tgg-booth-kicker';
    add('h2', BOOTH_TITLE);
    const status = add('p', '');
    status.setAttribute('role','status');
    const run = (action, args = {}, then = null) => {
      const result = transition({ action, ...args });
      if (!result.ok) { status.textContent = result.reason; return; }
      then?.();
      render(); sync();
      dialog.querySelector('h2').tabIndex = -1;
      dialog.querySelector('h2').focus();
    };
    if (step === 'invite') {
      add('p','Maya · Late Session');
      add('blockquote',BOOTH_INVITE);
      button('Accept booth call', () => run('accept',{},here.atDesk ? null : route));
    } else if (step === 'complete') {
      add('p','Run sheet filed');
      add('blockquote','Maya: That’s a quiet room and a clean handoff. I’ll take it from here.');
    } else if (!here.atDesk || !here.insideStudio) {
      add('p', 'Go to Studio Row, use Studio 808’s front door, and walk to Maya’s desk.');
      button('Pin Studio 808', () => { dialog.close(); route(); });
    } else if (step === 'travel') {
      add('p','Maya: No speakers. Check input, send the artist a headphone line, then call ready.');
      button('Start booth check', () => run('arrive'));
    } else if (step === 'check') {
      add('p','Maya: Test the input first. Headphones only. Call ready after the signal is routed.');
      const pad = add('div','');
      pad.className = 'tgg-booth-pad';
      for (const { id,label } of BOOTH_CUES) {
        const el = button(label, () => run('cue',{cue:id}), pad);
        el.disabled = cues.includes(id);
      }
      button('Open room speakers', () => run('cue',{cue:'speakers'}),pad);
    } else if (step === 'review') {
      add('p','Review: three checks clear. Filing only saves the run sheet. It doesn’t record, charge or publish anything.');
      button('File run sheet', () => run('file'));
    }
    if (['check','review','complete'].includes(step)) {
      const list = add('ol','');
      list.className = 'tgg-booth-cues';
      for (const {id, note} of BOOTH_CUES) {
        const item = add('li',(cues.includes(id) ? '✓ ' : '○ ')+note,list);
        item.dataset.checked=String(cues.includes(id));
      }
    }
    button('Close', () => dialog.close());
  }
  opener.onclick = () => { render(); dialog.showModal(); };
  dialog.addEventListener('close',()=>{ if(!opener.hidden)opener.focus(); });
  const poll = setInterval(sync, 450);
  sync();
  return () => { clearInterval(poll); if(dialog.open)dialog.close(); opener.remove(); dialog.remove(); };
}
