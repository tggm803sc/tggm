import { createStreetballGame, readStreetball, stepStreetballGame, STREETBALL_BADGES, STREETBALL_BOUNDS, STREETBALL_ENTRY_CASH } from '../streetball.js';
import { proBadgeCard, PRO_SIGNATURES } from '../streetball-pro.js';
import { pickupMadeShot } from '../game/world-foley.js';
import { resolveDrip } from '../avatar/drip.js';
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
const bound = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function openStreetballCourt({ courtId, label, save, onFinish, onClose, onStake, onMatch, onMadeShot, live3d=false, crewGuest=null }) {
  const dialog = node('dialog', '', { class: 's4-court', 'aria-label': label });
  dialog.append(node('p', 'TGG WORLD / PICKUP', { class: 's4-kicker' }), node('h2', label));
  const status = node('p', 'Choose a matchup.', { role: 'status', 'data-streetball-status': '' });
  const score = node('p', 'HOME 0 · 0 AWAY', { class: 's4-score', 'aria-label': 'Match score' });
  const meter = node('progress', '', { max: '1', value: '0', 'aria-label': 'Shot meter' });
  const meterLabel = node('span', 'SHOT METER');
  const release = node('p', '', { class:'s4-release', 'data-streetball-release':'', 'aria-live':'polite' });
  release.hidden = true;
  const readout = node('p', '', { class: 's4-readout' });
  const board = svg('svg', { viewBox: '0 0 600 368', role: 'img', tabindex: '0', 'aria-label': 'Overhead pickup court', 'data-streetball-board': '' });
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
  const bindings = { arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowup:'up',w:'up',arrowdown:'down',s:'down',j:'dribble',k:'pass',i:'steal',u:'block',' ':'shoot',l:'shoot',q:'behind',z:'euro',x:'spin',f:'dunk',o:'lob',shift:'guard' };
  let pending = {};
  let game = null, frame = 0, last = null, closed = false, settled = false, lastStatus;
  let saved = readStreetball(save);
  const avatar = withStreetballGearAppearance(save?.profile?.avatar, save);
  const drip = resolveDrip(avatar.drip);
  const worn = [drip.top, drip.sneakers, drip.chain, drip.hat, drip.hair, drip.hairColor]
    .filter(item => item.id !== 'none' && item.id !== 'original').map(item => item.label);
  const topColor = drip.top.color || avatar.streetballGear?.jacketColor || '#f5cb65';
  const sneakerColor = drip.sneakers.color || avatar.streetballGear?.sneakerColor || '#efecdc';
  const outfit = node('p', worn.length ? 'Your court fit · ' + worn.join(' · ') : '', { 'data-court-fit': '' });
  outfit.hidden = worn.length === 0;
  const career = node('details','',{class:'s4-career'});
  const careerSummary = node('summary','MyCareer · Badges and rep');
  const careerStats = node('p','',{class:'s4-career-stats'});
  const careerBadges = node('ul','',{class:'s4-career-badges'});
  career.append(careerSummary,careerStats,careerBadges);
  function drawCareer() {
    const card=proBadgeCard(saved);
    careerStats.textContent=card.rank+' · '+saved.rep+' rep · '+saved.wins+'/'+saved.games+' wins'+(card.next ? ' · next rank at '+card.next+' rep':'');
    careerBadges.replaceChildren(...card.badges.map(badge=>{
      const item=node('li','',{'data-court-badge':badge.id});
      item.append(node('strong',badge.label),node('span',badge.earned?'Earned':badge.progress+' / '+badge.target),node('small',badge.hint));
      return item;
    }));
  }
  drawCareer();
  const rules = node('p', 'First to 7 · 100 seconds regulation · 14-second shot clock.');
  const signature = node('select','',{id:'s4-court-signature'});
  for(const [id,style] of Object.entries(PRO_SIGNATURES)) {
    signature.append(node('option',style.label,{value:id}));
  }
  signature.value='carolina';
  setup.append(node('label','Signature moves ',{for:'s4-court-signature'}),signature);
  const guide = node('details','',{class:'s4-guide'});
  guide.append(node('summary','Pro pickup controls'),node('p','Move: WASD/arrows. Hold and release Space in the green window. J crossover · Q behind-the-back · Z Eurostep · X spin (then shoot for a layup) · F dunk · O alley-oop (3v3) · K pass · Shift guard · I steal · U block. Touch: hold an arrow or Guard and tap a move. The defender must be leaning before a dribble breaks their ankles.'));
  function message(value) {
    if (lastStatus !== value) { status.textContent = value; lastStatus = value; }
  }
  function start(mode, paid = false) {
    const candidate = createStreetballGame({ courtId, mode, seed: globalThis.crypto?.getRandomValues(new Uint32Array(1))[0] ?? Date.now(), crewGuest:paid ? null : crewGuest, rules:'pro', badges:saved.badges, signature:signature.value });
    if (!candidate) { message('Couldn’t open this matchup.'); return; }
    if (paid) {
      const entry = onStake?.(candidate);
      if (!entry?.ok) { message(entry?.reason || 'Could not save your game-cash entry.'); return; }
    }
    game = candidate;
    if(live3d)dialog.classList.add('s4-live-3d');
    career.open=false; career.hidden=true; guide.open=false; guide.hidden=true;
    setup.hidden = true;
    controls.hidden = false;
    message(mode + ' pickup started.' + (paid ? ' $' + STREETBALL_ENTRY_CASH + ' game cash entered.' : ''));
    board.focus({ preventScroll:true });
    draw(0);
    last = null;
    frame = requestAnimationFrame(tick);
  }
  function draw(delta) {
    onMatch?.(game,delta);
    const shot=game.feedback;
    release.hidden=!shot;
    if(shot){
      const text=shot.label+' · '+shot.contestLabel+' ('+Math.round(shot.pressure*100)+'%) · '+shot.distance.toFixed(1)+'m';
      if(release.textContent!==text)release.textContent=text;
      release.dataset.grade=shot.key;
    }

    board.dataset.possession = game.possession;
    board.dataset.ballOwner = game.ball.ownerId || '';
    board.dataset.dribbleCooldown = game.dribbleCooldown;
    score.textContent = 'HOME ' + game.score.home + ' · ' + game.score.away + ' AWAY';
    const toSvg = (x, z) => {
      const dims = STREETBALL_BOUNDS;
      return [27 + 546 * bound((z - dims.minZ) / (dims.maxZ - dims.minZ), 0, 1), 28 + 312 * bound((x - dims.minX) / (dims.maxX - dims.minX), 0, 1)];
    };
    const dots = game.actors.map(a => {
      const [cx,cy] = toSvg(a.x,a.z);
      const player = a.id === game.playerId;
      const pos = { 'data-team':a.team, 'data-actor':a.id, 'data-x':a.x.toFixed(3), 'data-z':a.z.toFixed(3) };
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
    dots.push(svg('circle',{ cx:x+7,cy:y-7,r:5,fill:'#ff994b',stroke:'#101620','stroke-width':1.5 }));
    actors.replaceChildren(...dots);
    meter.value = bound(game.shot?.meter || 0, 0, 1);
    const sweet = game.shot?.sweetSpot;
    const target = typeof sweet === 'number' ? Math.round(sweet*100) : null;
    const slotted = Math.round((game.shot?.sweetWidth || 0)*50);
    meter.style.setProperty('--court-green-start', (target-slotted)+'%');
    meter.style.setProperty('--court-green-end', (target+slotted)+'%');
    meterLabel.textContent=game.guard?'GUARD STANCE':'SHOT METER';
    readout.textContent = Math.ceil(game.clock) + 's · Shot clock ' + Math.ceil(game.possessionClock) + 's · Stamina ' + Math.round(game.stamina * 100) + '%' +
      (target === null ? '' : ' · Release near ' + target + '%') + ' · ' +
      (game.possession === 'home' ? 'Offense' : 'Defense');
  }
  function pressed(action) { return keys.has(action) || [...pointers.values()].includes(action); }
  function submit() {
    if (settled || !game?.result) return;
    const result = onFinish?.(game);
    if (!result?.ok) { message(result?.reason || 'Couldn’t save your match. Use Save result to retry.'); retry.hidden = false; return; }
    settled = true; retry.hidden = true;
    if(result.save) saved=readStreetball(result.save);
    drawCareer();
    career.hidden=false;
    const title = game.score.home > game.score.away ? 'You won.' : game.score.home < game.score.away ? 'Away takes it.' : 'Draw.';
    const unlocks = result.unlocked?.map?.(badge => typeof badge === 'string' ? STREETBALL_BADGES[badge] || badge : badge.label || badge.id);
    message(title + ' Match saved.' + (result.paid ? ' Game cash returned: $' + result.cashPayout + '.' : '') + (unlocks?.length ? ' New badges: ' + unlocks.join(', ') : ''));
  }
  function tick(ts) {
    if (closed) return;
    const dt = last == null ? 0 : Math.min(.08, (ts-last)/1000); last = ts;
    if (dt > 0) {
      const scoreBefore=game.score;
      game = stepStreetballGame(game, {
        moveX: Number(pressed('down'))-Number(pressed('up')),
        moveZ: Number(pressed('right'))-Number(pressed('left')),
        shoot: pressed('shoot'), guard:pressed('guard'),
        ...Object.fromEntries(['steal','pass','dribble','behind','euro','spin','dunk','lob','block'].map(action=>[action,pressed(action)||pending[action]])),

      }, dt);
      pending = {};
      if(onMadeShot){
        const basket=pickupMadeShot(scoreBefore,game.score,courtId);
        if(basket)try{onMadeShot(basket);}catch{ /* Audio is optional; the match never waits for it. */ }
      }
      draw(dt);
      if (game.result) { controls.hidden = true; submit(); return; }
      if (game.lastEvent) message(typeof game.lastEvent === 'string' ? game.lastEvent : game.lastEvent.label || game.lastEvent.message || game.lastEvent.type);
    }
    frame = requestAnimationFrame(tick);
  }
  function key(event) {
    const action = bindings[event.key.toLowerCase()];
    if (!action || !game || game.result || (event.key === ' ' && event.target === exit)) return;
    event.preventDefault(); event.stopPropagation();
    if (event.type === 'keydown') {
      keys.add(action); if (!event.repeat && (['pass','dribble','steal','behind','euro','spin','dunk','lob','block'].includes(action))) pending[action] = true;
    } else keys.delete(action);
  }
  function close() {
    if (closed) return;
    closed = true; cancelAnimationFrame(frame); dialog.remove(); onMatch?.(null); onClose?.();
  }
  const exit = node('button', 'Leave court', { type:'button' });
  exit.addEventListener('click', close);
  const retry = node('button', 'Save result', { type:'button' });
  retry.hidden = true; retry.addEventListener('click', submit);
  for (const mode of crewGuest ? ['3v3'] : ['1v1','3v3']) {
    const b = node('button', crewGuest ? 'Play 3v3 with '+crewGuest.name : 'Play ' + mode, { type:'button', 'data-match-mode':mode });
    b.addEventListener('click',()=>start(mode)); setup.append(b);
  }
  if (onStake && !crewGuest) {
    const b = node('button', '3v3 cash game · $' + STREETBALL_ENTRY_CASH,
      { type:'button', 'data-match-cash':'3v3' });
    b.addEventListener('click', () => start('3v3', true));
    setup.append(b, node('small', 'Game cash only. Win $' + (2*STREETBALL_ENTRY_CASH) +
      ' total, draw returns the entry. Leaving forfeits your entry.'));
  }
  for (const [action,label] of [['left','←'],['up','↑'],['down','↓'],['right','→'],['dribble','Crossover'],['behind','Behind-back'],['euro','Eurostep'],['spin','Spin'],['pass','Pass'],['lob','Lob'],['guard','Guard'],['steal','Steal'],['block','Block'],['dunk','Dunk'],['shoot','Hold to shoot']]) {
    const b=node('button',label,{type:'button','data-court-control':action});
    b.addEventListener('pointerdown',event=>{
      event.preventDefault(); b.setPointerCapture?.(event.pointerId); pointers.set(event.pointerId,action);
      if (['pass','dribble','steal','behind','euro','spin','dunk','lob','block'].includes(action)) pending[action]=true;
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
  dialog.append(career,outfit,rules,guide,setup,score,board,meterLabel,meter,readout,release,controls,status,retry,exit);
  document.body.append(dialog); dialog.showModal();
  return { close };
}
