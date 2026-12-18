import { proAmNextFixture, readProAmLeague } from '../pro-am-league.js';
import { courtBodyBenefits } from '../avatar/body-sculpt.js';
import { masteryPerk } from '../life/mastery.js';
import { createStreetballGame, readStreetball, stepStreetballGame, STREETBALL_BADGES, STREETBALL_BOUNDS, STREETBALL_ENTRY_CASH } from '../streetball.js';
import { chesterParkLadder } from '../chester-park-ladder.js';
import { connectedGamepad } from '../game/controller.js';
import { chesterCourtPad } from '../game/chester-park-pickup.js';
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

export function openStreetballCourt({ courtId, label, save, onFinish, onClose, onStake, onMatch, onMadeShot, live3d=false, crewGuest=null, instantTip=false, chesterLive=false, onLeagueRestart }) {
  const park=chesterLive&&live3d&&courtId==='chester';
  const leagueEnabled=Boolean(onLeagueRestart)&&!crewGuest;
  const padEnabled=park||leagueEnabled;
  const dialog = node('dialog', '', { class: 's4-court', 'aria-label': label });
  if(park){dialog.classList.add('s4-chester-live');dialog.tabIndex=-1;}
  dialog.append(node('p', 'TGG WORLD / PICKUP', { class: 's4-kicker' }), node('h2', label));
  const status = node('p', 'Choose a matchup.', { role: 'status', 'data-streetball-status': '' });
  const score = node('p', 'HOME 0 · 0 AWAY', { class: 's4-score', 'aria-label': 'Match score' });
  const meter = node('progress', '', { max: '1', value: '0', 'aria-label': 'Shot meter' });
  const meterLabel = node('span', 'SHOT METER', {class:'s4-meter-label'});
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
  const bindings = { arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowup:'up',w:'up',arrowdown:'down',s:'down',j:'dribble',k:'pass',i:'steal',' ':'shoot',l:'shoot' };
  let pending = {};
  let game = null, frame = 0, last = null, closed = false, settled = false, lastStatus;
  let currentSave=save, paidMatch=false;
  let previousPad=chesterCourtPad(padEnabled ? connectedGamepad() : null), padCanShoot=false;
  const ladderButton=park?node('button','Play next tournament round',{type:'button','data-match-tournament':''}):null;
  const ledger=park?node('small','',{class:'s4-ladder','data-chester-ladder':''}):null;
  const hint=park?node('span','X shoot · A pass · LB/RB moves · Menu formats',{class:'s4-park-hint'}):null;
  function updateLadder(){
    if(!ladderButton)return;
    const ladder=chesterParkLadder(currentSave);
    ledger.textContent=ladder.champion?'Chester champions · 3/3 wins':
      '3v3 ladder · '+ladder.next.round+' · '+ladder.won+'/3 wins';
    ladderButton.disabled=ladder.champion;
    ladderButton.textContent=ladder.champion?'Ladder complete':
      '3v3 tournament · '+ladder.next.name;
  }
  const leaguePlay=node('button','Play Pro-Am 3v3',{type:'button','data-proam-play':''});
  const leagueReset=node('button','Start next Pro-Am season',{type:'button','data-proam-next-season':''});
  const leagueInfo=node('small','',{'data-proam-status':'',class:'s4-ladder'});
  const leagueToggle=node('button','League standings',{type:'button','aria-expanded':'false','aria-controls':'s4-proam-standings'});
  const leagueTable=node('ol','',{id:'s4-proam-standings',class:'s4-proam-standings','aria-label':'Pro-Am team standings'});
  leagueTable.hidden=true;
  leagueToggle.addEventListener('click',()=>{
    leagueTable.hidden=!leagueTable.hidden;
    leagueToggle.setAttribute('aria-expanded',String(!leagueTable.hidden));
  });
  function updateLeague(){
    if(!leagueEnabled)return;
    const league=readProAmLeague(currentSave);
    const next=proAmNextFixture(currentSave);
    const court=next?.courtId==='chester'?'Chester Park':'West End';
    leaguePlay.disabled=!next||next.courtId!==courtId;
    leaguePlay.textContent=next?'Pro-Am 3v3 vs '+next.opponent:'Pro-Am season complete';
    leaguePlay.hidden=!next;
    leagueReset.hidden=league.phase!=='complete';
    leagueTable.replaceChildren(...league.standings.map(team=>node('li',
      team.name+' · '+team.wins+'W '+team.draws+'D '+team.losses+'L · '+team.points+' pts')));
    const rank=league.standings.find(team=>team.id==='tgg-three')?.rank;
    leagueInfo.textContent='Season '+league.season+' · '+league.wins+'–'+league.losses+' · '+
      (next ? next.phase+' at '+court+(next.coach?' · '+next.coach:'') : (league.outcome||'complete'))+
      (rank?' · Seed '+rank+' of '+league.standings.length:'');
  }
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
  const intro = node('p', 'WASD / arrows to move · J to dribble · K to pass · I to steal · hold and release Space to shoot. On touch, hold the arrows and use the action buttons.');
  function message(value) {
    if (lastStatus !== value) { status.textContent = value; lastStatus = value; }
  }
  function start(mode, paid = false, tournament=false, fixture=null) {
    if(game?.phase==='playing'||(game?.result&&!settled))return;
    const round=tournament?chesterParkLadder(currentSave).won:null;
    if(tournament&&chesterParkLadder(currentSave).champion)return;
    if(fixture&&(!leagueEnabled||fixture.courtId!==courtId||fixture.id!==proAmNextFixture(currentSave)?.id))return;
    // Keep competitive Chester rounds and paid games on their established
    // reach/recovery rules; appearance-driven tuning is for casual pickup.
    const body=courtBodyBenefits(currentSave?.profile?.avatar,{paid:paid||tournament||Boolean(fixture)});
    const candidate = createStreetballGame({ courtId, mode,
      seed: globalThis.crypto?.getRandomValues(new Uint32Array(1))[0] ?? Date.now(),
      crewGuest:paid||fixture ? null : crewGuest,recoveryBoost:paid||fixture?0:masteryPerk(currentSave,'streetball')*.02,
      chesterParkRound:round,bodyReach:body.reach,bodyRecovery:body.recovery });
    if (!candidate) { message('Couldn’t open this matchup.'); return; }
    if(fixture)candidate.proAmFixtureId=fixture.id;
    if (paid) {
      const entry = onStake?.(candidate);
      if (!entry?.ok) { message(entry?.reason || 'Could not save your game-cash entry.'); return; }
      currentSave=entry.save||currentSave;
    }
    game = candidate;
    paidMatch=paid; settled=false; retry.hidden=true; options.hidden=true;
    padCanShoot=false;
    if(park)dialog.dataset.matchPhase='live';
    if(live3d)dialog.classList.add('s4-live-3d');
    setup.hidden = true;
    controls.hidden = false;
    message((fixture?'Pro-Am vs '+fixture.opponent+' started.':mode+' pickup started.') + (paid ? ' $' + STREETBALL_ENTRY_CASH + ' game cash entered.' : ''));
    (park?dialog:board).focus({ preventScroll:true });
    draw();
    last = null;
    if(!padEnabled)frame = requestAnimationFrame(tick);
  }
  function draw() {
    onMatch?.(game);
    board.dataset.possession = game.possession;
    board.dataset.ballOwner = game.ball.ownerId || '';
    board.dataset.dribbleCooldown = game.dribbleCooldown;
    const gameScore='HOME ' + game.score.home + ' · ' + game.score.away + ' AWAY';
    score.textContent = park?gameScore+'  /  '+Math.ceil(game.clock)+'s · Shot '+Math.ceil(game.possessionClock):gameScore;
    if(park) {
      // The World already draws actors, ball and real scoreboard.
      meter.value=bound(game.shot?.meter||0,0,1);
      meter.hidden=!game.shot?.active;
      return;
    }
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
    if(result.save)currentSave=result.save;
    updateLadder();
    updateLeague();
    const title = game.score.home > game.score.away ? 'You won.' : game.score.home < game.score.away ? 'Away takes it.' : 'Draw.';
    const unlocks = result.unlocked?.map?.(badge => typeof badge === 'string' ? STREETBALL_BADGES[badge] || badge : badge.label || badge.id);
    const advancement=result.ladder?.won===3?' Chester champions!':
      game.chesterParkRound!=null&&result.ladder?.won>game.chesterParkRound?' Next ladder round unlocked.':'';
    message(title + ' Match saved.' + (result.paid ? ' Game cash returned: $' + result.cashPayout + '.' : '') + advancement + (game.proAmFixtureId?' Pro-Am standings updated.':'') + (unlocks?.length ? ' New badges: ' + unlocks.join(', ') : ''));
    if(park||game.proAmFixtureId)options.hidden=false;
  }
  function chooseModes() {
    if((!park&&!game?.proAmFixtureId)||game?.result&&!settled||(game?.phase==='playing'&&paidMatch))return;
    game=null;paidMatch=false;keys.clear();pointers.clear();pending={};
    controls.hidden=true;meter.hidden=true;options.hidden=true;
    setup.hidden=false;dialog.dataset.matchPhase='setup';
    message(leagueEnabled?'Choose pickup or the Pro-Am League.':'Choose free pickup, a virtual-cash match, or the 3v3 ladder.');
    updateLadder();
    onMatch?.(null);
    setup.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }
  function tick(ts) {
    if (closed) return;
    const hardware=padEnabled?connectedGamepad():null;
    const pad=chesterCourtPad(hardware);
    if(padEnabled){
      const edge=name=>pad[name]&&!previousPad[name];
      dialog.classList.toggle('s4-with-controller',Boolean(hardware));
      if(edge('back')){close();return;}
      if(!pad.shoot&&hardware)padCanShoot=true;
      if(edge('menu')){
        if(game?.result&&!settled)submit();
        else chooseModes();
      }
      if(!game&&!setup.hidden){
        const available=[...setup.querySelectorAll('button:not(:disabled):not([hidden])')];
        if(available.length){
          const index=Math.max(0,available.indexOf(document.activeElement));
          if(['up','down','left','right'].some(edge)){
            const shift=edge('up')||edge('left')?-1:1;
            available[(index+shift+available.length)%available.length].focus();
          }
          if(edge('pass')||edge('shoot')){
            (available.includes(document.activeElement)?document.activeElement:available[0]).click();
          }
        }
      }
      previousPad=pad;
      if(!game||game.result){
        last=null;frame=requestAnimationFrame(tick);return;
      }
    }
    const dt = last == null ? 0 : Math.min(.08, (ts-last)/1000); last = ts;
    if (dt > 0) {
      const scoreBefore=game.score;
      game = stepStreetballGame(game, {
        moveX: park ? (pad.x||Number(pressed('right'))-Number(pressed('left'))) : (-pad.z||Number(pressed('down'))-Number(pressed('up'))),
        moveZ: park ? (pad.z||Number(pressed('down'))-Number(pressed('up'))) : (pad.x||Number(pressed('right'))-Number(pressed('left'))),
        shoot: pressed('shoot') || (padEnabled&&padCanShoot&&pad.shoot),
        steal: pressed('steal') || pending.steal || (padEnabled&&pad.steal),
        pass: pressed('pass') || pending.pass || (padEnabled&&pad.pass),
        dribble: pressed('dribble') || pending.dribble || (padEnabled&&pad.crossover),
      }, dt);
      pending = {};
      if(onMadeShot){
        const basket=pickupMadeShot(scoreBefore,game.score,courtId);
        if(basket)try{onMadeShot(basket);}catch{ /* Audio is optional; the match never waits for it. */ }
      }
      draw();
      if (game.result) {
        controls.hidden = true;
        if(park)dialog.dataset.matchPhase='final';
        submit();
        if(padEnabled)frame=requestAnimationFrame(tick);
        return;
      }
      if(park&&!paidMatch)options.hidden=false;
      if (game.lastEvent) message(typeof game.lastEvent === 'string' ? game.lastEvent : game.lastEvent.label || game.lastEvent.message || game.lastEvent.type);
    }
    frame = requestAnimationFrame(tick);
  }
  function key(event) {
    const action = bindings[event.key.toLowerCase()];
    if (!action || !game || game.result || (event.key === ' ' && event.target === exit)) return;
    event.preventDefault(); event.stopPropagation();
    if (event.type === 'keydown') {
      keys.add(action); if (!event.repeat && (['pass','dribble','steal'].includes(action))) pending[action] = true;
    } else keys.delete(action);
  }
  function close() {
    if (closed) return;
    closed = true; cancelAnimationFrame(frame); dialog.remove(); onMatch?.(null); onClose?.();
  }
  const exit = node('button', 'Leave court', { type:'button' });
  exit.addEventListener('click', close);
  const options=node('button','Match options',{type:'button','data-chester-options':''});
  options.hidden=true;options.addEventListener('click',chooseModes);
  const retry = node('button', 'Save result', { type:'button' });
  retry.hidden = true; retry.addEventListener('click', submit);
  for (const mode of crewGuest ? ['3v3'] : ['1v1','3v3']) {
    const b = node('button', crewGuest ? 'Play 3v3 with '+crewGuest.name : 'Play ' + mode, { type:'button', 'data-match-mode':mode });
    b.addEventListener('click',()=>start(mode)); setup.append(b);
  }
  if (onStake && !crewGuest) {
    for (const mode of park?['1v1','3v3']:['3v3']){
      const b=node('button', mode+' cash game · $'+STREETBALL_ENTRY_CASH,{type:'button','data-match-cash':mode});
      b.addEventListener('click',()=>start(mode,true));
      setup.append(b);
    }
    setup.append(node('small','Game cash only. Win $'+(2*STREETBALL_ENTRY_CASH)+
      ' total, draw returns the entry. Leaving forfeits your entry.'));
  }
  if(park){
    ladderButton.addEventListener('click',()=>start('3v3',false,true));
    setup.append(ladderButton,ledger);updateLadder();
  }
  if(leagueEnabled){
    leaguePlay.addEventListener('click',()=>{const next=proAmNextFixture(currentSave);if(next)start('3v3',false,false,next);});
    leagueReset.addEventListener('click',()=>{
      const result=onLeagueRestart();
      if(!result?.ok){message(result?.reason||'Could not start the next season.');return;}
      currentSave=result.save;updateLeague();message('New Pro-Am schedule ready.');
    });
    setup.append(leaguePlay,leagueReset,leagueToggle,leagueInfo,leagueTable);updateLeague();
  }
  for (const [action,label] of [['left','←'],['up','↑'],['down','↓'],['right','→'],['dribble','Dribble'],['pass','Pass'],['steal','Steal'],['shoot','Hold to shoot']]) {
    const b=node('button',label,{type:'button','data-court-control':action});
    b.addEventListener('pointerdown',event=>{
      event.preventDefault(); b.setPointerCapture(event.pointerId); pointers.set(event.pointerId,action);
      if (['pass','dribble','steal'].includes(action)) pending[action]=true;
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
  if(park){
    const dock=node('div','',{class:'s4-park-dock'});
    dock.append(status,hint,options,retry,exit);
    dialog.append(setup,score,meter,controls,dock);
    meter.hidden=true;dialog.dataset.matchPhase='setup';
  }else dialog.append(achievements,outfit,rules,intro,setup,score,board,meterLabel,meter,readout,controls,status,options,retry,exit);
  document.body.append(dialog); dialog.showModal();
  if(padEnabled){
    if(park&&instantTip)start('1v1');
    else setup.querySelector('button')?.focus({preventScroll:true});
    frame=requestAnimationFrame(tick);
  }
  return { close };
}
