import { BOXING_ACTIONS } from '../game/street-sparring.js';

export function mountSparringPanel({ host, game, close }) {
  const doc = host?.ownerDocument || globalThis.document;
  if (!doc) return null;
  const make = (tag, text, style) => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    Object.assign(node.style, style || {});
    return node;
  };
  const panel = make('section', '', { position:'absolute', bottom:'max(12px, env(safe-area-inset-bottom))',
    left:'50%', transform:'translateX(-50%)', width:'min(540px, calc(100% - 20px))', zIndex:55,
    padding:'.72rem', border:'1px solid #506872', borderRadius:'.6rem', background:'#121e29f5', color:'#eef5fe',
    font:'600 13px/1.5 system-ui', pointerEvents:'auto', boxSizing:'border-box' });
  panel.className = 'w-sparring';
  panel.setAttribute('aria-label', game.snapshot().title);
  const title = make('strong', game.snapshot().title);
  const timer = make('span','',{float:'right'});
  const scores = make('div', '', { display:'flex', gap:'1rem', marginTop:'.22rem' });
  const health = label => {
    const cell = make('label', label, { flex:1 });
    const bar = make('progress','',{ display:'block', width:'100%', height:'.7rem', accentColor:'#ee9e72' });
    bar.max = 100;
    cell.append(bar); scores.append(cell); return bar;
  };
  const player = health('Jordan');
  const opponent = health(game.snapshot().opponentName);
  const notice = make('div', '', { marginTop:'.3rem',minHeight:'1.7em',color:'#ffe6a8' });
  notice.setAttribute('role','status');
  const buttons = make('div','',{ display:'flex', gap:'.35rem', flexWrap:'wrap', marginTop:'.3rem' });
  const makeButton = (label, callback) => {
    const button = make('button',label,{ color:'#eff8fc',background:'#263949',border:'1px solid #5b7485',
      borderRadius:'.3rem',padding:'.37rem .45rem',font:'inherit', cursor:'pointer' });
    button.type='button'; button.addEventListener('click',callback); buttons.append(button); return button;
  };
  const actions = BOXING_ACTIONS.map(move => makeButton(move.button+' · '+move.label+' ('+move.key.toUpperCase()+')', () => game.press(move.id)));
  makeButton('Leave', close);
  panel.append(title,timer,scores,notice,buttons);
  host.append(panel);
  let last = '';
  return {
    update(state) {
      const key = [Math.ceil(state.seconds),state.player,state.opponent,state.note].join('|');
      if (key === last) return;
      last = key;
      timer.textContent = state.result ? 'Final' : Math.ceil(state.seconds)+'s';
      player.value=state.player; opponent.value=state.opponent;
      notice.textContent=state.note;
      actions.forEach(button=>{button.disabled=!!state.result;});
    },
    remove() { panel.remove(); },
  };
}
