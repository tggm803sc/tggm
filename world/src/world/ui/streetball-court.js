import { createStreetballGame, readStreetball, stepStreetballGame, STREETBALL_BADGES, STREETBALL_BOUNDS, STREETBALL_ENTRY_CASH } from '../streetball.js';
import { pickupMadeShot } from '../game/world-foley.js';
import { resolveDrip } from '../avatar/drip.js';
import { connectedGamepad } from '../game/controller.js';
import { courtPadInput } from '../game/on-court-camera.js';
import { withStreetballGearAppearance } from '../streetball-merch.js';

const node = (tag, text, attrs = {}) => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
};
const svg = (tag, attrs) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
};
const MODE_ICONS = {
  solo:'M4 13l3-3 3 3m2 5H2m20-8-3 3-3-3m-2 8h8M6 6h.01m12 0h.01',
  crew:'M3 16a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3M4 9h.01M12 7h.01M20 9h.01M8 19h8',
  cash:'M1 6h22v12H1zM4 9h2m12 6h2M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
};
const modeTile = (text,label,detail,icon,attributes) => {
  const tile=node('button','',{type:'button','aria-label':label,class:'s4-mode-tile',...attributes});
  const glyph=svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'});
  glyph.append(svg('path',{d:MODE_ICONS[icon],fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'}));
  const copy=node('span','',{class:'s4-tile-copy'});
  copy.append(node('strong',text),node('small',detail));
  tile.append(glyph,copy);
  return tile;
};
const bound = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function openStreetballCourt({ courtId, label, save, onFinish, onClose, onStake, onPreview, onMatch, onMadeShot, live3d=false, crewGuest=null }) {
  const dialog = node('dialog', '', { class: 's4-court', 'aria-label': label });
  if(live3d)dialog.classList.add('s4-console-court');
  dialog.append(node('p', 'TGG WORLD / PICKUP', { class: 's4-kicker' }), node('h2', label));
  const status = node('p', 'Choose a matchup.', { role: 'status', 'data-streetball-status': '' });
  const score = node('p', 'HOME 0 · 0 AWAY', { class: 's4-score', 'aria-label': 'Match score' });
  const meter = node('progress', '', { max: '1', value: '0', 'aria-label': 'Shot meter' });
  const meterLabel = node('span', 'SHOT METER');
  const readout = node('p', '', { class: 's4-readout' });
  const shotClock=node('span','14s Shot Clock',{class:'s4-live-clock'});
  const homeScore=node('span','',{class:'s4-broadcast-side s4-broadcast-home'});
  const awayScore=node('span','',{class:'s4-broadcast-side s4-broadcast-away'});
  const clockScore=node('span','14',{class:'s4-broadcast-clock','aria-hidden':'true'});
  const homePoints=node('strong','0'),awayPoints=node('strong','0');
  homeScore.append(node('span','HOME'),homePoints);
  awayScore.append(awayPoints,node('span','AWAY'));
  const feedback=node('span','',{class:'s4-shot-feedback','role':'status'});
  const liveMeter=node('div','',{class:'s4-hand-meter',hidden:''});
  const meterArc=svg('svg',{viewBox:'0 0 36 62','aria-hidden':'true'});
  const arc='M8 54C28 47 31 21 12 7';
  meterArc.append(svg('path',{d:arc,class:'s4-meter-rail'}));
  const sweetArc=svg('path',{d:arc,pathLength:100,class:'s4-meter-sweet'});
  const chargeArc=svg('path',{d:arc,pathLength:100,class:'s4-meter-charge'});
  meterArc.append(sweetArc,chargeArc);liveMeter.append(meterArc);
  const legend=node('div','WASD Move · Space Shoot · J Combo · K Pass · U Lob/Rebound',{class:'s4-live-legend',hidden:''});
  const board = svg('svg', { viewBox: '0 0 600 368', role: 'img', tabindex: '-1', 'aria-label': 'Overhead pickup court', 'data-streetball-board': '' });
  board.append(svg('rect', { x:0,y:0,width:600,height:368,rx:14,fill:'#232b31' }),
    svg('path',{ d:'M27 28H573V340H27Z M300 28V340 M27 124H128V244H27 M573 124H472V244H573 M27 63C254 63 254 305 27 305 M573 63C346 63 346 305 573 305',fill:'none',stroke:'#e3c488','stroke-width':3 }),
    svg('circle',{ cx:300,cy:184,r:49,fill:'none',stroke:'#e3c488','stroke-width':3 }),
    svg('path',{ d:'M39 165V203 M561 165V203',stroke:'#ff994b','stroke-width':5 }));
  const mark = svg('text',{ x:300,y:190,'text-anchor':'middle',fill:'#fff3cc','font-size':16,'font-weight':700 });
  mark.textContent = 'TGG'; board.append(mark);
  const actors = svg('g', {});
  board.append(actors);
  const setup = node('div', '', { class: 's4-mode' });
  const controls = node('div', '', { class: 's4-controls' });
  controls.hidden = true;
  const keys = new Set();
  const pointers = new Map();
  const bindings = { arrowleft:'legacy-left',a:'left',arrowright:'legacy-right',d:'right',arrowup:'legacy-up',w:'up',arrowdown:'legacy-down',s:'down',
    j:'dribble',k:'pass',i:'steal',u:'special',' ':'shoot',l:'shoot' };
  const oneshots=['pass','dribble','steal','special'];
  let pending = {},wasFlick=false,wasExit=false,waitForShotUp=false,waitForPassUp=false;
  let lastLegendPad=null, meterAnchor=null;
  let game = null, frame = 0, last = null, closed = false, settled = false, lastStatus;
  const saved = readStreetball(save);
  const avatar = withStreetballGearAppearance(save?.profile?.avatar, save);
  const drip = resolveDrip(avatar.drip);
  const worn = [drip.top, drip.sneakers, drip.chain, drip.hat, drip.hair, drip.hairColor]
    .filter(item => item.id !== 'none' && item.id !== 'original').map(item => item.label);
  const topColor = drip.top.color || avatar.streetballGear?.jacketColor || '#f5cb65';
  const sneakerColor = drip.sneakers.color || avatar.streetballGear?.sneakerColor || '#efecdc';
  const outfit = node('p', worn.length ? 'Your court fit · ' + worn.join(' · ') : '', { 'data-court-fit': '' });
  outfit.hidden = worn.length === 0;
  const achievements = node('p', 'Court rep ' + (saved.rep || 0) + ' · Badges: ' +
    (saved.badges?.map?.(badge => typeof badge === 'string' ? STREETBALL_BADGES[badge] || badge : badge.label || badge.id).join(', ') || 'none yet'));
  const rules = node('p', 'First to 7 · 100 seconds regulation · 14-second shot clock.');
  const intro = node('p', 'WASD or left stick to move. Hold and release Space / X to shoot. Choose Pickup or solo Shootaround.');
  function message(value) {
    if (lastStatus !== value) { status.textContent = value; lastStatus = value; status.removeAttribute('data-idle'); }
  }
  function start(mode, paid = false) {
    const candidate = createStreetballGame({ courtId, mode, seed: globalThis.crypto?.getRandomValues(new Uint32Array(1))[0] ?? Date.now(), crewGuest:paid ? null : crewGuest, live:live3d });
    if (!candidate) { message('Couldn’t open this matchup.'); return; }
    if (paid) {
      const entry = onStake?.(candidate);
      if (!entry?.ok) { message(entry?.reason || 'Could not save your game-cash entry.'); return; }
    }
    game = candidate;
    if(live3d){
      dialog.classList.add('s4-live-3d');
      dialog.dataset.courtPhase='playing';
      document.body.classList.add('w-on-court');
      const buttons=connectedGamepad()?.buttons;
      waitForShotUp=!!buttons?.[2]?.pressed;
      waitForPassUp=!!buttons?.[0]?.pressed;
    }
    setup.hidden = true;
    controls.hidden = false;
    message((mode==='practice'?'Solo shootaround':'Pickup '+mode) + ' started.' + (paid ? ' $' + STREETBALL_ENTRY_CASH + ' game cash entered.' : ''));
    board.focus({ preventScroll:true });
    draw();
    last = null;
    frame = requestAnimationFrame(tick);
  }
  function draw() {
    onMatch?.(game);
    board.dataset.possession = game.possession;
    board.dataset.ballOwner = game.ball.ownerId || '';
    board.dataset.dribbleCooldown = game.dribbleCooldown;
    const practice=game.mode==='practice';
    score.textContent=practice ? 'SHOOTAROUND  '+game.stats.makes+'/'+game.stats.shots :
      'HOME ' + game.score.home + '  –  ' + game.score.away + ' AWAY';
    const seconds=Math.ceil(game.possessionClock);
    shotClock.textContent=practice?'Practice':game.result?'Final':seconds+'s Shot Clock';
    if(live3d){
      homeScore.firstElementChild.textContent=practice?'SOLO':'HOME';
      homePoints.textContent=practice?game.stats.makes:game.score.home;
      awayPoints.textContent=practice?game.stats.shots:game.score.away;
      awayScore.lastElementChild.textContent=practice?'ATT':'AWAY';
      clockScore.textContent=practice?'PRACTICE':game.result?'FINAL':seconds;
      clockScore.classList.toggle('s4-clock-low',!practice&&!game.result&&seconds<=4);
    }
    const toSvg = (x, z) => {
      const dims = STREETBALL_BOUNDS;
      return [27 + 546 * bound((z - dims.minZ) / (dims.maxZ - dims.minZ), 0, 1), 28 + 312 * bound((x - dims.minX) / (dims.maxX - dims.minX), 0, 1)];
    };
    const currentDots=live3d&&actors.children.length===game.actors.length+1;
    const dots = game.actors.map((a,i) => {
      const [cx,cy] = toSvg(a.x,a.z);
      const player = a.id === game.playerId;
      const pos = { 'data-team':a.team, 'data-actor':a.id, 'data-x':a.x.toFixed(3), 'data-z':a.z.toFixed(3) };
      if(currentDots) {
        const dot=actors.children[i];
        const attrs=player ? {...pos,transform:'translate('+cx+' '+cy+')'} : {...pos,cx,cy};
        for(const [key,value] of Object.entries(attrs))if(dot.getAttribute(key)!==String(value))dot.setAttribute(key,value);
        return dot;
      }
      if (!player) {
        const invited=a.id===game.crewGuest?.contactId;
        const dot=svg('circle',{cx,cy,r:invited?11:9,fill:invited?'#efe18a':a.team==='home'?'#57d9ba':'#df7889',stroke:'#101620','stroke-width':2,...pos});
        if(invited){const title=svg('title',{});title.textContent=game.crewGuest.name;dot.append(title);}
        return dot;
      }
      // Keep the overhead marker accurate on both 2D courts and Chester's
      // compact live 3D scoreboard, without touching match simulation.
      const figure = svg('g', { ...pos, transform:`translate(${cx} ${cy})` });
      figure.append(svg('circle', { cx:0,cy:0,r:14,fill:'#101620',stroke:'#f5cb65','stroke-width':2 }),
        svg('rect', { x:-7,y:-1,width:14,height:10,rx:4,fill:topColor,'data-court-top':drip.top.id }),
        svg('path', { d:'M-5 10h3m4 0h3',stroke:sneakerColor,'stroke-width':3,'stroke-linecap':'round','data-court-sneakers':drip.sneakers.id }),
        svg('circle', { cx:0,cy:-6,r:4,fill:drip.hat.color || drip.hairColor.color || '#4c3229' }));
      if (drip.chain.color) figure.append(svg('path', { d:'M-2 1q2 3 4 0',fill:'none',stroke:drip.chain.color,'stroke-width':1.2 }));
      return figure;
    });
    const owner = game.actors.find(a => a.id === game.ball.ownerId);
    const [x,y] = toSvg(owner?.x ?? game.ball.x, owner?.z ?? game.ball.z);
    if(currentDots) {
      const dot=actors.lastElementChild;
      dot.setAttribute('cx',x+7);dot.setAttribute('cy',y-7);
    } else {
      dots.push(svg('circle',{ cx:x+7,cy:y-7,r:5,fill:'#ff994b',stroke:'#101620','stroke-width':1.5 }));
      actors.replaceChildren(...dots);
    }
    meter.value = bound(game.shot?.meter || 0, 0, 1);
    if(live3d) {
      const meter100=Math.round(meter.value*100);
      const sweetPct=Math.round((game.shot?.sweetSpot||.66)*100);
      const shot=game.shotFeedback?.time>0?game.shotFeedback:null;
      chargeArc.style.strokeDasharray=(shot?.green?100:meter100)+' 100';
      sweetArc.style.strokeDasharray='12 100';
      sweetArc.style.strokeDashoffset=6-sweetPct;
      meterArc.classList.toggle('s4-meter-in-window',Math.abs(meter100-sweetPct)<=7);
      meterArc.classList.toggle('s4-meter-perfect',!!shot?.green);
      const line=shot?.message||'';
      if(feedback.textContent!==line)feedback.textContent=line;
      feedback.classList.toggle('s4-green',!!shot?.green);
      showMeterAnchor();
    }
    const sweet = game.shot?.sweetSpot;
    const target = typeof sweet === 'number' ? Math.round(sweet*100) : null;
    readout.textContent = Math.ceil(game.clock) + 's · Shot clock ' + Math.ceil(game.possessionClock) + 's · Stamina ' + Math.round(game.stamina * 100) + '%' +
      (target === null ? '' : ' · Release near ' + target + '%') + ' · ' +
      (game.possession === 'home' ? 'Offense' : 'Defense');
  }
  function showMeterAnchor(){
    liveMeter.hidden=!(meterAnchor&&(game?.shot?.active||game?.shotFeedback?.green&&game.shotFeedback.time>0));
    if(liveMeter.hidden)return;
    liveMeter.style.left=meterAnchor.x+'px';
    liveMeter.style.top=meterAnchor.y+'px';
  }
  function setMeterAnchor(value){meterAnchor=value;showMeterAnchor();}
  function pressed(action) { return keys.has(action) || [...pointers.values()].includes(action); }
  function submit() {
    if (settled || !game?.result) return;
    const result = onFinish?.(game);
    if (!result?.ok) { message(result?.reason || 'Couldn’t save your match. Use Save result to retry.'); retry.hidden = false; return; }
    settled = true; retry.hidden = true;
    const title = game.score.home > game.score.away ? 'You won.' : game.score.home < game.score.away ? 'Away takes it.' : 'Draw.';
    const unlocks = result.unlocked?.map?.(badge => typeof badge === 'string' ? STREETBALL_BADGES[badge] || badge : badge.label || badge.id);
    message(title + ' Match saved.' + (result.paid ? ' Game cash returned: $' + result.cashPayout + '.' : '') + (unlocks?.length ? ' New badges: ' + unlocks.join(', ') : ''));
  }
  function tick(ts) {
    if (closed) return;
    const dt = last == null ? 0 : Math.min(.08, (ts-last)/1000); last = ts;
    if (dt > 0) {
      const scoreBefore=game.score;
      const rawPad=connectedGamepad();
      const pad=courtPadInput(rawPad,wasFlick);
      wasFlick=pad.flickHeld;
      if(pad.exit&&!wasExit){close();return;}
      wasExit=pad.exit;
      if(!pad.shoot)waitForShotUp=false;
      if(!pad.pass)waitForPassUp=false;
      if(lastLegendPad!==!!rawPad){
        lastLegendPad=!!rawPad;
        legend.textContent=rawPad?'Stick Move · X Shoot · A Pass · B Combo · Y Lob/Rebound · Menu Leave':
          'WASD Move · Space Shoot · J Combo · K Pass · U Lob/Rebound · Esc Leave';
      }
      game = stepStreetballGame(game, {
        moveX: pad.moveX+Number(pressed('right')||pressed('legacy-down'))-Number(pressed('left')||pressed('legacy-up')),
        moveZ: pad.moveZ+Number(pressed('down')||pressed('legacy-right'))-Number(pressed('up')||pressed('legacy-left')),
        shoot: pressed('shoot') || pad.shoot&&!waitForShotUp,
        steal: pressed('steal') || pending.steal || pad.steal, pass: pressed('pass') || pending.pass || pad.pass&&!waitForPassUp,
        dribble: pressed('dribble') || pending.dribble || pad.dribble, special: pressed('special') || pending.special || pad.special,
      }, dt);
      pending = {};
      if(onMadeShot){
        const basket=pickupMadeShot(scoreBefore,game.score,courtId);
        if(basket)try{onMadeShot(basket);}catch{ /* Audio is optional; the match never waits for it. */ }
      }
      draw();
      if (game.result) { dialog.dataset.courtPhase='final'; controls.hidden = true; exit.focus({preventScroll:true}); submit(); return; }
      if (game.lastEvent) message(typeof game.lastEvent === 'string' ? game.lastEvent : game.lastEvent.label || game.lastEvent.message || game.lastEvent.type);
    }
    frame = requestAnimationFrame(tick);
  }
  function key(event) {
    if(event.type==='keydown'&&event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
    const action = bindings[event.key.toLowerCase()];
    if (!action || !game || game.result || (event.key === ' ' && event.target === exit)) return;
    event.preventDefault(); event.stopPropagation();
    if (event.type === 'keydown') {
      keys.add(action); if (!event.repeat && oneshots.includes(action)) pending[action] = true;
    } else keys.delete(action);
  }
  function close() {
    if (closed) return;
    closed = true; cancelAnimationFrame(frame); dialog.remove();
    document.body.classList.remove('w-on-court');onMatch?.(null); onClose?.();
  }
  const exit = node('button', 'Leave court', { type:'button',class:'s4-court-exit','aria-label':'Leave court' });
  exit.addEventListener('click', close);
  const retry = node('button', 'Save result', { type:'button' });
  retry.hidden = true; retry.addEventListener('click', submit);
  const practice=node('button','Shootaround / Practice',{type:'button','data-match-mode':'practice',class:'s4-practice-btn'});
  practice.addEventListener('click',()=>start('practice'));
  if(!live3d)setup.append(practice);
  for (const mode of crewGuest ? ['3v3'] : ['1v1','3v3']) {
    const name=crewGuest ? 'Play 3v3 with '+crewGuest.name : 'Play '+mode;
    const b=live3d?modeTile(mode,name,crewGuest?'With '+crewGuest.name:'Pickup',mode==='1v1'?'solo':'crew',{'data-match-mode':mode})
      :node('button',name,{type:'button','data-match-mode':mode});
    b.addEventListener('click',()=>start(mode)); setup.append(b);
  }
  if (onStake && !crewGuest) {
    const name='3v3 cash game · $'+STREETBALL_ENTRY_CASH;
    const b=live3d?modeTile('3v3',name,'$'+STREETBALL_ENTRY_CASH+' GAME CASH','cash',{
      'data-match-cash':'3v3','aria-describedby':'s4-cash-rules',
    }):node('button',name,{type:'button','data-match-cash':'3v3'});
    b.addEventListener('click', () => start('3v3', true));
    const disclosure=node('small','Game cash only. Win $'+(2*STREETBALL_ENTRY_CASH)+
      ' total, draw returns entry. Leaving forfeits entry.',{id:'s4-cash-rules',class:'s4-cash-rules'});
    setup.append(b,disclosure);
  }
  if(live3d){
    const action=node('div','',{class:'s4-mode-footer'});
    action.append(practice,node('span','[A] Tip off',{class:'s4-mode-pad-hint','aria-hidden':'true'}));
    setup.append(action);
  }
  for (const [action,label] of [['left','←'],['up','↑'],['down','↓'],['right','→'],['dribble','Dribble'],['pass','Pass'],['steal','Steal'],['special','Lob'],['shoot','Shoot']]) {
    const b=node('button',label,{type:'button','data-court-control':action,
      'aria-label': action==='shoot'?'Hold to shoot':label});
    b.addEventListener('pointerdown',event=>{
      event.preventDefault(); b.setPointerCapture(event.pointerId); pointers.set(event.pointerId,action);
      if(oneshots.includes(action)) pending[action]=true;
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']) b.addEventListener(type,event=>pointers.delete(event.pointerId));
    b.addEventListener('keydown', event=>{
      if (event.key === 'Enter' && !event.repeat) { event.preventDefault(); keys.add(action); }
    });
    b.addEventListener('keyup', event=>{ if (event.key==='Enter') keys.delete(action); });
    controls.append(b);
  }
  dialog.addEventListener('focusout',e=>{if(!dialog.contains(e.relatedTarget)){keys.clear();pointers.clear();pending={};}});
  dialog.addEventListener('keydown',key);
  dialog.addEventListener('keyup',key);
  dialog.addEventListener('cancel',event=>{ event.preventDefault(); close(); });
  dialog.addEventListener('close',close,{once:true});
  const scoreStrip=node('div','',{class:'s4-score-strip','data-court-scoreboard':''});
  const broadcast=node('div','',{class:'s4-broadcast','aria-hidden':'true'});
  broadcast.append(homeScore,clockScore,awayScore);
  scoreStrip.append(score,shotClock,broadcast);
  meterLabel.className='s4-meter-label';
  dialog.append(achievements,outfit,rules,intro,setup,scoreStrip,board,meterLabel,meter,
    readout,controls,status,retry,exit,liveMeter,legend,feedback);
  if(live3d){
    dialog.dataset.courtPhase='setup';
    status.dataset.idle='';
    document.body.classList.add('w-on-court');
  }
  document.body.append(dialog); dialog.showModal();
  if(live3d){
    (setup.querySelector('[data-match-mode="3v3"]')||practice).focus({preventScroll:true});
    onPreview?.();
  }
  return { close, setMeterAnchor };
}
