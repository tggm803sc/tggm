import { makeAct2RadioAudio } from './act2-radio-audio.js';
import { RADIO_CITIES } from './act2-radio-state.js';
import {
  CYPHER_BAR_CARDS,CYPHER_REP_STAKES,CYPHER_BEAT_OFFSET_MS,CYPHER_OPPONENT,
  advanceCypherBattle,createCypherBattle,cypherBattleView,startNextCypherRound,submitCypherBar,
} from './act2-cypher-battle-state.js';

const clamp=n=>Math.max(0,Math.min(100,Number(n)||0));
function node(tag,text='',name=''){
  const el=document.createElement(tag);
  el.className=name;
  el.textContent=text;
  return el;
}
function button(text,press){
  const el=node('button',text);
  el.type='button';el.addEventListener('click',press);
  return el;
}
function assign(el,text){if(el.textContent!==text)el.textContent=text;}
const labels={pocket:'Pocket',delivery:'Delivery',crowd:'Crowd'};
const weights={pocket:40,delivery:30,crowd:30};

export function selectDuelCards(cards,{used=new Set(),round=1,bar=1,topic}={}){
  const offered=[];
  const add=card=>{if(card&&!offered.includes(card))offered.push(card);};
  if(bar<=4&&topic)add(cards.find(c=>c.rebuttal===topic&&!used.has(c.id)));
  const fresh=cards.filter(c=>!used.has(c.id));
  const offset=(round*7+bar*3)%Math.max(1,fresh.length);
  for(let i=0;i<fresh.length&&offered.length<(used.size?5:6);i++)add(fresh[(offset+i)%fresh.length]);
  add(cards.find(c=>used.has(c.id)));
  for(const card of cards){if(offered.length>=6)break;add(card);}
  return offered.slice(0,6);
}

/** The new rules match lives beside, not on top of, the old rhythm rehearsal. */
export function openCypherBattlePanel({
  spot,availableRep=0,rating=1000,serialFloor=0,profileId,masteryGrace=0,onFinish,onClose,onFrame,container=document.body,
}={}){
  const city=RADIO_CITIES[spot?.id]||RADIO_CITIES.chester;
  const root=node('section','', 'act2-radio-overlay act2-cypher-duel');
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');
  root.setAttribute('aria-label',spot?.flash?'Courthouse Flash Cypher 1v1':'Cypher Street Plaza 1v1');
  const panel=node('article','','act2-radio-panel');
  const head=node('header','','act2-radio-head');
  const tag=node('div',spot?.flash?'COURTHOUSE SQUARE · FLASH CYPHER · LOCAL AI':'CYPHER STREET PLAZA · LOCAL AI');
  tag.className='cypher-mast';
  const title=node('h2',`Jordan vs. ${CYPHER_OPPONENT.name}`);
  const closeButton=button('Leave 1v1',()=>requestClose());
  head.append(tag,title,closeButton);
  const flow=node('div','','cypher-flow');panel.append(head,flow);root.append(panel);container.append(root);
  const oldFocus=document.activeElement;
  const localAudio=makeAct2RadioAudio(),used=new Set();
  let open=true,state=null,frame=null,phaseKey='',stake=0,audioOn=false,settled=null,confirming=false;
  let phaseLine=null,opponentLine=null,playerLine=null,beat=null,notice=null,meterWidgets={},barControls=[],currentView=null;
  let acceptedBar='',serial=Math.max(Date.now(),(Number(serialFloor)||0)+1);
  let startFocus=null;
  const rep=Math.max(0,Math.floor(Number(availableRep)||0));
  const idFor=()=>`plaza-${serial++}`;

  function requestClose(){
    if(!state||currentView?.stage==='complete'||currentView?.stage==='closed'){close();return;}
    // No REP charges or settlements until a complete match.
    if(confirming){close();return;}
    confirming=true;
    const box=node('div','','cypher-stakes');
    box.append(node('p','Leave this unfinished match? No REP will change.'),
      button('Keep playing',()=>{confirming=false;box.remove();closeButton.focus();}),
      button('Leave without saving',close));
    head.after(box);box.querySelector('button')?.focus();
  }
  function close(){
    if(!open)return;
    open=false;
    if(frame!==null)cancelAnimationFrame(frame);
    localAudio.stop();
    document.removeEventListener('keydown',keyboard,true);
    root.remove();
    if(oldFocus?.isConnected)oldFocus.focus?.();
    onClose?.();
  }
  function keyboard(event){
    if(!open)return;
    if(event.key==='Escape'){
      event.preventDefault();event.stopImmediatePropagation();requestClose();return;
    }
    if(event.key==='Tab'){
      const buttons=[...root.querySelectorAll('button:not(:disabled)')];
      const idx=buttons.indexOf(document.activeElement);
      if(buttons.length&&(idx<0||(idx===0&&event.shiftKey)||(idx===buttons.length-1&&!event.shiftKey))){
        event.preventDefault();buttons[event.shiftKey?buttons.length-1:0].focus();
      }
      event.stopImmediatePropagation();return;
    }
    if(/^[1-6]$/.test(event.key)&&currentView?.stage==='player'){
      event.preventDefault();event.stopImmediatePropagation();
      if(!event.repeat&&!confirming)barControls[Number(event.key)-1]?.click();
      return;
    }
    // World shortcuts must not move, drive or open another app under the modal.
    if(!['Enter',' '].includes(event.key))event.stopImmediatePropagation();
  }
  document.addEventListener('keydown',keyboard,true);

  function syncAudio(view){
    if(!audioOn||!['player','opponent'].includes(view?.stage)){localAudio.stop();return;}
    // The rules bar runs 5s: two measures at 96 BPM. Align its downbeat
    // with the visible cue; the rule clock is still authoritative while muted.
    const nextBeat=Number.isFinite(view.nextBeatInMs)?view.nextBeatInMs:CYPHER_BEAT_OFFSET_MS;
    const delayMs=((nextBeat%625)+625)%625;
    localAudio.start({city:spot?.id||'chester',bpm:96,notes:city.minor},{delayMs,
      onFailure:()=>{audioOn=false;audioToggle.textContent='Beat unavailable · muted';}});
  }
  const audioToggle=button('Beat: off',()=>{
    audioOn=!audioOn;
    audioToggle.textContent=audioOn?'Beat: on':'Beat: off';
    syncAudio(currentView);
  });
  function renderSetup(){
    phaseKey='setup';
    const intro=node('p','Three rounds, eight bars each. Each side gets up to 45 seconds. Play a card on the beat; reuse costs points, and a matching rebuttal pays off in the first four bars.');
    const rank=node('p',`Your rating ${rating} · ${rep} career REP available`);
    const choices=node('div','','cypher-stakes');
    choices.setAttribute('role','group');choices.setAttribute('aria-label','Choose a REP stake');
    const stakeButtons=[];
    for(const amount of CYPHER_REP_STAKES){
      const control=button(`${amount} REP`,()=>{
        stake=amount;
        stakeButtons.forEach((entry)=>entry.control.setAttribute('aria-pressed',String(entry.amount===stake)));
      });
      control.disabled=amount>rep;control.setAttribute('aria-pressed',String(amount===stake));
      stakeButtons.push({amount,control});choices.append(control);
    }
    const start=button('Lock REP and start',()=>{
      const next=createCypherBattle({id:idFor(),now:performance.now(),stake,availableRep:rep,rating,profileId,masteryGrace});
      if(!next){assign(rank,'That stake is not available in this career.');return;}
      state=next; acceptedBar=''; used.clear(); settled=null; refresh(performance.now());
      frame=requestAnimationFrame(tick);
    });
    flow.replaceChildren(intro,rank,choices,start,audioToggle);
    startFocus=start;
  }
  function makeMeters(){
    const row=node('div','','cypher-meter-row');meterWidgets={};
    for(const k of Object.keys(labels)){
      const meter=node('div','','cypher-meter'),label=node('label'),caption=node('span',`${labels[k]} ${weights[k]}%`),out=node('output','0');
      const progress=node('progress');progress.max=100;progress.value=0;
      progress.setAttribute('aria-label',`${labels[k]} ${weights[k]} percent weight`);
      label.append(caption,out);meter.append(label,progress);row.append(meter);
      meterWidgets[k]={progress,out};
    }
    return row;
  }
  function makeControls(view){
    const cards=node('div','','cypher-cards');barControls=[];
    const lineId=`${view.round}:${view.bar}`;
    selectDuelCards(CYPHER_BAR_CARDS,{used,round:view.round,bar:view.bar,topic:view.opponentTopic}).forEach((card,i)=>{
      const control=button('',()=>{
        const now=performance.now();
        const live=cypherBattleView(state,now);
        if(!live.canSubmit||`${live.round}:${live.bar}`!==lineId||acceptedBar===lineId||confirming)return;
        const next=submitCypherBar(state,card.id,now);
        if(next&&next!==state){used.add(card.id);acceptedBar=lineId;state=next;}
        refresh(now);
      });
      const canRebuttal=Boolean(card.rebuttal&&card.rebuttal===view.opponentTopic&&view.bar<=4&&!used.has(card.id));
      control.dataset.cardId=card.id;
      control.dataset.rebuttal=String(canRebuttal);
      control.dataset.played=String(used.has(card.id));
      control.disabled=!view.canSubmit||acceptedBar===lineId;
      control.append(node('span',`${i+1}. ${card.text}`,'cypher-card-text'),
        node('span',used.has(card.id)?'Already used · repeat penalty':canRebuttal?'Matching rebuttal':card.topic,'cypher-card-tag'));
      barControls.push(control);cards.append(control);
    });
    return cards;
  }
  function drawTurn(view){
    phaseLine=node('p','','cypher-phase');
    opponentLine=node('p','','cypher-opponent');
    playerLine=node('p','','cypher-player');
    beat=node('div','','cypher-beat');beat.setAttribute('aria-hidden','true');
    notice=node('p','','cypher-notice');notice.setAttribute('role','status');
    const meters=makeMeters();
    const rows=[phaseLine,opponentLine,playerLine,meters,beat,notice];
    if(view.stage==='player'){
      const controls=makeControls(view);
      rows.push(controls);
      if(!confirming&&(!root.contains(document.activeElement)||document.activeElement===audioToggle))
        queueMicrotask(()=>controls.querySelector('button:not(:disabled)')?.focus({preventScroll:true}));
    }else barControls=[];
    rows.push(audioToggle);
    flow.replaceChildren(...rows);
  }
  function renderRound(view){
    onFrame?.(view);
    const row=view.rounds.at(-1);
    const score=(x)=>Math.round(clamp(x?.score));
    const outcome=row?.winner==='player'?'Jordan takes the round':row?.winner==='opponent'?`${CYPHER_OPPONENT.name} takes the round`:'Round drawn';
    const next=button('Next round',()=>{state=startNextCypherRound(state,performance.now());refresh(performance.now());});
    flow.replaceChildren(node('h3',outcome),node('p',`Jordan ${score(row?.player)} · ${CYPHER_OPPONENT.name} ${score(row?.opponent)} · ${stake} REP locked`),next);
    if(!confirming)next.focus();
  }
  function renderComplete(view){
    const score=(x)=>Math.round(clamp(x?.score));
    const list=node('ol','','cypher-result');
    for(const row of view.rounds)list.append(node('li',`Jordan ${score(row.player)} · ${CYPHER_OPPONENT.name} ${score(row.opponent)}`));
    const verdict=view.result?.verdict||'draw';
    const header=verdict==='win'?'Jordan wins':verdict==='loss'||verdict==='lose'?`${CYPHER_OPPONENT.name} wins`:'Match drawn';
    const nodes=[node('h3',header),list];
    if(settled?.ok){
      const delta=settled.repDelta||0;
      nodes.push(node('p',`Saved · ${delta>=0?'+':''}${delta} REP · rating ${settled.rating} · no cash or XP`));
    }else{
      const retry=button('Retry save',()=>{settled=onFinish?.(state);renderComplete(view);});
      nodes.push(node('p','The match could not be saved. Your career was not changed.'),retry);
    }
    flow.replaceChildren(...nodes);
    closeButton.focus();
  }
  function refresh(now){
    const view=cypherBattleView(state,now),priorStage=currentView?.stage;
    currentView=view;
    onFrame?.(view);
    if(priorStage!==view.stage)syncAudio(view);
    const key=`${view.stage}:${view.round}:${view.stage==='player'?view.bar:0}`;
    if(key!==phaseKey){
      phaseKey=key;
      if(view.stage==='round-result')renderRound(view);
      else if(view.stage==='complete'){
        settled=onFinish?.(state);renderComplete(view);
      }else if(view.stage==='closed'){
        flow.replaceChildren(node('p','This session ended without settling REP.'));
      }else drawTurn(view);
    }
    if(!['player','opponent','connecting'].includes(view.stage)||!phaseLine)return;
    const ms=Math.max(0,view.turnMsLeft||0),secs=Math.ceil(ms/1000);
    assign(phaseLine,view.stage==='connecting'?'CONNECTING · no REP settled':
      `Round ${view.round}/3 · ${view.stage==='player'?'YOUR TURN':CYPHER_OPPONENT.name.toUpperCase()} · Bar ${view.bar}/8 · ${secs}s · ${stake} REP`);
    const line=typeof view.opponentLine==='string'?view.opponentLine:'';
    assign(opponentLine,line?`“${line}”${view.opponentTopic?` · Topic: ${view.opponentTopic}`:''}`:'Listen for the opening topic.');
    assign(playerLine,view.stage==='player'&&view.playerLine?`Jordan: “${view.playerLine}”`:'');
    playerLine.hidden=!playerLine.textContent;
    const meters=view.stage==='opponent'?view.opponentMeters:view.playerMeters;
    for(const[k,w] of Object.entries(meterWidgets)){
      const val=Math.round(clamp(meters?.[k]));w.progress.value=val;assign(w.out,String(val));
    }
    const active=view.stage==='player'&&Number.isFinite(view.nextBeatInMs)&&Math.abs(view.nextBeatInMs)<=190;
    beat.dataset.live=String(active);
    assign(beat,active?'NOW · HIT THE BEAT':'Listen for the next beat cue');
    assign(notice,view.lastEvent?.text||'');
    if(!view.canSubmit||acceptedBar===`${view.round}:${view.bar}`)for(const b of barControls)b.disabled=true;
  }
  function tick(now){
    if(!open||!state)return;
    state=advanceCypherBattle(state,now);
    refresh(now);
    if(currentView.stage!=='complete'&&currentView.stage!=='closed')frame=requestAnimationFrame(tick);
    else frame=null;
  }
  renderSetup();startFocus?.focus();
  return {close,snapshot:()=>currentView};
}
