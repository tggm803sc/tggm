/** Design Bible §9. Deterministic, offline one-on-one plaza battle.
 *  No microphone/LLM, network opponent, live ratings, or real-money stakes. */
import { readSlice, writeSlice } from './world/life/life-save.js';

export const CYPHER_TURN_MS = 45000;
export const CYPHER_BAR_MS = 5000;
export const CYPHER_BEAT_OFFSET_MS = 1100;
export const CYPHER_MATCH_ROUNDS = 3;
export const CYPHER_BARS_PER_TURN = 8;
export const CYPHER_RECONNECT_MS = 15000;
export const CYPHER_ELO_BASE = 1000;
export const CYPHER_ELO_K = 32;
export const CYPHER_SCORE_WEIGHTS = Object.freeze({pocket:.40,delivery:.30,crowd:.30});
export const CYPHER_REP_STAKES = Object.freeze([0,5,10,20]);
export const CYPHER_OPPONENT = Object.freeze({name:'Cedar',mode:'local AI',rating:CYPHER_ELO_BASE});

const card=(id,topic,text,delivery,crowd,rebuttal=null)=>Object.freeze({id,topic,text,delivery,crowd,rebuttal});
export const CYPHER_BAR_CARDS=Object.freeze([
  card('brick-one','roots','I learned to keep time with rain on the brick.',93,84),
  card('two-lanes','roots','Two lanes out of Chester, every mile had a rhyme.',82,87),
  card('train-window','roots','Train window shining, I kept the block in the glass.',84,83),
  card('yard-light','roots','Front-yard light burned while the rest of the street slept.',91,86),
  card('church-steps','roots','Church steps taught me to leave a little space in a line.',89,81),
  card('map-fold','roots','Folded up the map, but the old route still plays.',86,85),
  card('work-order','craft','My notebook got wear that a plaque cannot show.',88,86),
  card('count-in','craft','Count me in quiet, let the last drum speak.',91,88),
  card('late-tape','craft','Swept the floor late, then I picked up the take.',95,84),
  card('fader','craft','Steady on the fader, never leaning on the lights.',85,85),
  card('room-tone','craft','Left room tone in so you can hear where I stood.',90,82),
  card('needle','craft','Needle found the groove I had to carve by hand.',91,86),
  card('calm-hand','composure','You don’t have to shout when the whole room turns.',90,82),
  card('street-clock','composure','Street clock rushed, but I never chased its hand.',94,80),
  card('still-water','composure','Still water kept the clearest picture of the stage.',87,83),
  card('hold-rest','composure','The rest in my verse is part of the rhythm.',91,85),
  card('night-seat','composure','I sat in the dark till the right words came.',86,86),
  card('low-light','composure','Dim the house lights; my timing still shows.',90,84),
  card('front-row','crowd','Front row counted every breath with me.',82,94),
  card('back-row','crowd','The back row leaned in before the bass dropped.',87,92),
  card('pass-mic','crowd','I pass the mic, and the circle gets wider.',87,94),
  card('hands','crowd','No cue cards needed when their hands keep time.',88,92),
  card('room-answer','crowd','I ask one line, and the whole room answers.',86,95),
  card('rail','crowd','Even by the rail they can hear the small words.',87,91),
  card('answer-roots','roots','You called this home? Tell me which porch kept you warm.',83,83,'roots'),
  card('answer-craft','craft','You talk about takes; show me one you didn’t cut around.',82,84,'craft'),
  card('answer-composure','composure','You’re holding your breath; that is not holding time.',84,83,'composure'),
  card('answer-crowd','crowd','Those claps came on my beat; count them again.',83,84,'crowd'),
]);

// Each opponent line is scored against its timing and authored delivery/crowd
// base exactly as player lines are. The opponent does not read player scores.
const opponentBars=Object.freeze([
  ['roots','That two-lane road raised my voice before the plaza.'],
  ['roots','My feet know every board on the oldest porch.'],
  ['craft','I cut one clean take while your clock kept spinning.'],
  ['composure','Wait for the drum; I don’t race the echo.'],
  ['crowd','These shoulders in the circle already know my hook.'],
  ['craft','A drum break can tell you who held the room together.'],
  ['roots','Every crack in the sidewalk joins my line.'],
  ['crowd','The crowd carries a chorus better than a flyer.'],
  ['craft','Eight bars of work before they open the door.'],
  ['composure','I keep the same pulse whether it rains or shines.'],
  ['craft','You can hear the hours in which consonant lands.'],
  ['roots','The attic kept the reel when nobody kept score.'],
  ['composure','The pause belongs to me as much as the rhyme.'],
  ['crowd','When the room goes still, give them a real word.'],
  ['craft','I don’t move the fader to cover a missed beat.'],
  ['roots','I carried the porch story into a bigger room.'],
  ['crowd','Ask them to clap twice if the last line stayed.'],
  ['craft','I left the click on; you can check every corner.'],
  ['roots','The block took my rent long before it took my name.'],
  ['composure','Breathe once, then let the last drum through.'],
  ['crowd','I saw the kids by the fence mouthing the hook.'],
  ['roots','Trains wrote their own rhythm over our roof.'],
  ['craft','I earned both sides of this clean little record.'],
  ['composure','The room knows who stayed steady through the break.'],
].map(([topic,text],i)=>card('cedar-'+i,topic,text,78+(i*7)%14,76+(i*11)%17)));
const aiOffsets=Object.freeze([0,-440,260,0,340,170,-530,220]);
const byPlayerId=new Map(CYPHER_BAR_CARDS.map(v=>[v.id,v]));
const authored=new WeakSet();
const MATCH_ID=/^plaza-([1-9]\d{0,15})$/;
const bounded=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const count=(v,max=1_000_000_000)=>Number.isSafeInteger(v)&&v>=0?Math.min(v,max):0;
const validDate=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const serialOf=id=>{
  const match=typeof id==='string'?MATCH_ID.exec(id):null;
  const number=match?Number(match[1]):NaN;
  return Number.isSafeInteger(number)?number:0;
};
const asRating=(n)=>Number.isSafeInteger(n)&&n>=0&&n<=5000?n:CYPHER_ELO_BASE;
const safeClock=(given,current)=>validDate(given)?Math.max(given,current):current;
const meter=(n)=>Math.round(bounded(n,0,100)*100)/100;

export function cypherWeightedScore({pocket=0,delivery=0,crowd=0}={}){
  return meter(meter(Number(pocket)||0)*CYPHER_SCORE_WEIGHTS.pocket+
    meter(Number(delivery)||0)*CYPHER_SCORE_WEIGHTS.delivery+
    meter(Number(crowd)||0)*CYPHER_SCORE_WEIGHTS.crowd);
}

function freezeBuilt(state){
  // Only internally produced in-memory sessions settle. This is not a
  // multiplayer trust boundary; local saves cannot be a ranked authority.
  authored.add(Object.freeze(state));
  return state;
}
const known=state=>authored.has(state);
const EMPTY=Object.freeze([]);
const EMPTY_METERS=Object.freeze({pocket:0,delivery:0,crowd:0,score:0});
const clockedBar=(age)=>bounded(Math.floor(age/CYPHER_BAR_MS),0,CYPHER_BARS_PER_TURN-1);
const ageFor=(s,now)=>Math.max(0,safeClock(now,s.turnStartedAt)-s.turnStartedAt);
const lockedEvent=(kind,text,side)=>Object.freeze({kind,text,side});

function summarizeTurn(records){
  if(!records.length)return EMPTY_METERS;
  const result={pocket:meter(records.reduce((total,b)=>total+b.pocket,0)/CYPHER_BARS_PER_TURN),
    delivery:meter(records.reduce((total,b)=>total+b.delivery,0)/CYPHER_BARS_PER_TURN),
    crowd:meter(records.reduce((total,b)=>total+b.crowd,0)/CYPHER_BARS_PER_TURN)};
  return Object.freeze({...result,score:cypherWeightedScore(result)});
}

function scoreLine(line,index,offset,seen,counterTopic,rebuttalGrace=0){
  const repeat=seen.includes(line.id), pocket=meter(100-Math.abs(offset)/22);
  const correct=!repeat&&index<4&&Math.abs(offset)<=330+rebuttalGrace&&counterTopic!==null&&line.rebuttal===counterTopic;
  const timingDrag=Math.abs(offset)/70;
  return Object.freeze({id:line.id,line:line.text,topic:line.topic,index,offsetMs:offset,pocket,
    delivery:meter(line.delivery-timingDrag-(repeat?32:0)+(correct?9:0)),
    crowd:meter(line.crowd-timingDrag-(repeat?35:0)+(correct?20:0)),
    repeated:repeat,rebuttal:correct});
}

function matchVerdict(rounds){
  const wins=rounds.filter(r=>r.winner==='player').length;
  const losses=rounds.filter(r=>r.winner==='opponent').length;
  return Object.freeze({verdict:wins>losses?'win':wins<losses?'loss':'draw',
    wins,losses,draws:rounds.length-wins-losses});
}

export function createCypherBattle({id,now=0,stake=0,availableRep=0,rating=CYPHER_ELO_BASE,profileId=null,masteryGrace=0}={}){
  if(!serialOf(id)||!validDate(now)||!CYPHER_REP_STAKES.includes(stake)||stake>count(availableRep))return null;
  return freezeBuilt({id,serial:serialOf(id),stake,rating:asRating(rating),
    ...(stake===0&&count(masteryGrace,30)?{masteryGrace:count(masteryGrace,30)}:{}),
    profileId:typeof profileId==='string'&&profileId.length<=80?profileId:null,stage:'opponent',round:1,
    turnStartedAt:now,lastNow:now,used:EMPTY,playerBars:EMPTY,opponentBars:EMPTY,rounds:EMPTY,
    lastEvent:null,result:null,connectUntil:null});
}

function recordRound(state,now,forfeit=null){
  const player=summarizeTurn(state.playerBars);
  const opponent=summarizeTurn(state.opponentBars);
  const winner=forfeit?(forfeit==='player'?'opponent':'player'):
    player.score>opponent.score?'player':player.score<opponent.score?'opponent':'draw';
  const round=Object.freeze({round:state.round,player,opponent,winner,forfeit});
  const rounds=Object.freeze([...state.rounds,round]);
  const done=rounds.length>=CYPHER_MATCH_ROUNDS;
  return freezeBuilt({...state,rounds,stage:done?'complete':'round-result',lastNow:now,
    result:done?matchVerdict(rounds):null});
}

function startAiBars(state,now){
  const elapsed=now-state.turnStartedAt;
  let bars=state.opponentBars, used=state.used;
  const first=(state.round-1)*CYPHER_BARS_PER_TURN;
  const previousOpponentTopic=state.previousPlayerTopic??null;
  while(bars.length<CYPHER_BARS_PER_TURN){
    const n=bars.length, offset=aiOffsets[n];
    const t=n*CYPHER_BAR_MS+CYPHER_BEAT_OFFSET_MS+offset;
    if(elapsed<t)break;
    const source=opponentBars[first+n];
    // The same authored topic card can serve as a reply, but only the opener
    // with a matching topic earns the same first-four-bars scoring bonus.
    const line=n===0?{...source,rebuttal:source.topic}:source;
    const next=scoreLine(line,n,offset,used,previousOpponentTopic);
    bars=Object.freeze([...bars,next]);used=Object.freeze([...used,next.id]);
  }
  if(bars.length===CYPHER_BARS_PER_TURN){
    return freezeBuilt({...state,stage:'player',opponentBars:bars,used,turnStartedAt:now,lastNow:now,
      lastEvent:lockedEvent('turn','Your turn. Answer the opener or set your own pocket.','player')});
  }
  if(bars===state.opponentBars)return state;
  return freezeBuilt({...state,used,opponentBars:bars,lastNow:now,lastEvent:lockedEvent('opponent-line',bars.at(-1).line,'opponent')});
}

export function advanceCypherBattle(state,now){
  if(!known(state))return state;
  const time=safeClock(now,state.lastNow);
  if(state.stage==='connecting'){
    if(time<=state.connectUntil)return state;
    return freezeBuilt({...state,stage:'closed',lastNow:time,result:null,lastEvent:lockedEvent('expired','Reconnect window expired. No REP was settled.','local')});
  }
  if(state.stage==='opponent')return startAiBars(state,time);
  if(state.stage==='player'&&ageFor(state,time)>=CYPHER_TURN_MS)return recordRound(state,time);
  return state;
}

export function submitCypherBar(state,barId,now){
  if(!known(state)||state.stage!=='player'||!validDate(now)||now<state.lastNow)return state;
  const age=ageFor(state,now);
  if(age>=CYPHER_TURN_MS)return advanceCypherBattle(state,now);
  if(age>=CYPHER_BARS_PER_TURN*CYPHER_BAR_MS)return state;
  const selected=byPlayerId.get(barId);
  if(!selected)return state;
  const index=clockedBar(age);
  if(state.playerBars.some(b=>b.index===index))return state;
  const result=scoreLine(selected,index,age-(index*CYPHER_BAR_MS+CYPHER_BEAT_OFFSET_MS),state.used,state.opponentBars[0]?.topic??null,state.stake===0?count(state.masteryGrace,30):0);
  const kind=result.repeated?'repeat':result.rebuttal?'rebuttal':Math.abs(result.offsetMs)<=330?'on-beat':'off-beat';
  const notice={repeat:'Repeated bar · delivery and crowd penalty',rebuttal:'Clean early rebuttal · bonus',
    'on-beat':'In the pocket','off-beat':'Off the pocket'};
  const next=freezeBuilt({...state,playerBars:Object.freeze([...state.playerBars,result]),used:Object.freeze([...state.used,result.id]),
    lastNow:now,lastEvent:lockedEvent(kind,notice[kind],'player')});
  return index===CYPHER_BARS_PER_TURN-1?recordRound(next,now):next;
}

export function startNextCypherRound(state,now){
  if(!known(state)||state.stage!=='round-result')return state;
  const time=safeClock(now,state.lastNow);
  return freezeBuilt({...state,round:state.round+1,stage:'opponent',turnStartedAt:time,lastNow:time,
    previousPlayerTopic:state.playerBars[0]?.topic??null,playerBars:EMPTY,opponentBars:EMPTY,
    lastEvent:null,connectUntil:null});
}

/** Lifecycle contract only; the shipped opponent is offline. A view closing
 * normally is not a network failure, and closing before three rounds saves no REP. */
export function disconnectCypherBattle(state,now){
  if(!known(state)||!['player','opponent'].includes(state.stage))return state;
  const time=safeClock(now,state.lastNow);
  const forfeited=recordRound(state,time,state.stage);
  return freezeBuilt({...forfeited,stage:'connecting',resumeStage:forfeited.stage,
    connectUntil:time+CYPHER_RECONNECT_MS,lastEvent:lockedEvent('forfeit','Connection interrupted. Only this round is forfeited.',state.stage)});
}

export function reconnectCypherBattle(state,now){
  if(!known(state)||state.stage!=='connecting')return state;
  const time=safeClock(now,state.lastNow);
  const checked=advanceCypherBattle(state,time);
  if(checked.stage==='closed')return checked;
  return freezeBuilt({...state,stage:state.resumeStage,connectUntil:null,resumeStage:null,lastNow:time,
    lastEvent:lockedEvent('reconnected','Connection resumed at the round result.','local')});
}

export function cypherBattleView(state,now){
  if(!known(state))return null;
  const timed=['player','opponent'].includes(state.stage);
  const elapsed=timed?ageFor(state,now):0;
  const bar=clockedBar(elapsed)+1;
  const usedCurrent=state.playerBars.some(v=>v.index===bar-1);
  const chosen=state.playerBars.at(-1);
  const orator=state.opponentBars.at(-1);
  return {id:state.id,stage:state.stage,round:state.round,bar,stake:state.stake,
    timed,turnMsLeft:timed?Math.max(0,CYPHER_TURN_MS-elapsed):0,barMsLeft:timed?Math.max(0,bar*CYPHER_BAR_MS-elapsed):0,
    nextBeatInMs:timed?(bar-1)*CYPHER_BAR_MS+CYPHER_BEAT_OFFSET_MS-elapsed:0,
    canSubmit:state.stage==='player'&&elapsed<CYPHER_BAR_MS*CYPHER_BARS_PER_TURN&&!usedCurrent,
    playerMeters:summarizeTurn(state.playerBars),opponentMeters:summarizeTurn(state.opponentBars),
    opponentLine:orator?.line??null,opponentTopic:state.opponentBars[0]?.topic??null,
    playerLine:chosen?.line??null,lastEvent:state.lastEvent,
    rounds:state.rounds,result:state.stage==='complete'?state.result:null,
    reconnectMsLeft:state.stage==='connecting'?Math.max(0,state.connectUntil-safeClock(now,state.lastNow)):null};
}

export function readCypherBattleCareer(save){
  const raw=readSlice(save,'plazaCypher');
  return {rating:asRating(raw.rating),plays:count(raw.plays),wins:count(raw.wins),losses:count(raw.losses),
    draws:count(raw.draws),lastSerial:count(raw.lastSerial,Number.MAX_SAFE_INTEGER),
    last:raw.last&&typeof raw.last==='object'?{...raw.last}:null,wonPlaza:raw.wonPlaza===true};
}
export const cypherCareerRating=save=>readCypherBattleCareer(save).rating;
export function cypherElo(rating,opponentRating,verdict){
  const player=asRating(rating), opponent=asRating(opponentRating);
  const points=verdict==='win' ? 1 : verdict==='draw' ? .5 : 0;
  const expected=1/(1+10**((opponent-player)/400));
  return bounded(Math.round(player+CYPHER_ELO_K*(points-expected)),0,5000);
}

export function settleCypherBattle(save,state,{at=Date.now()}={}){
  if(!known(state)||state.stage!=='complete'||!state.result||state.rounds.length!==CYPHER_MATCH_ROUNDS||!save?.profile)
    return {ok:false,save,reason:'Finish the three-round battle first.'};
  if(state.profileId!==null&&save.profile.id!==state.profileId)return {ok:false,save,reason:'The battle belongs to another career.'};
  const prior=readCypherBattleCareer(save);
  if(state.serial<=prior.lastSerial)return {ok:false,save,reason:'That battle was already settled.'};
  if(prior.rating!==state.rating)return {ok:false,save,reason:'Career rating changed during the battle.'};
  const rep=count(save.profile.reputation);
  if(rep<state.stake)return {ok:false,save,reason:'The locked REP is no longer available.'};
  const {verdict,wins,losses,draws}=state.result;
  // Zero-stake losses must persist as canonical +0, not JavaScript -0.
  const repDelta=state.stake===0?0:verdict==='win'?state.stake:verdict==='loss'?-state.stake:0;
  const rating=cypherElo(prior.rating,CYPHER_OPPONENT.rating,verdict);
  const receipt={id:state.id,verdict,wins,losses,draws,rating,repDelta,stake:state.stake};
  const next={...prior,rating,plays:prior.plays+1,wins:prior.wins+Number(verdict==='win'),
    losses:prior.losses+Number(verdict==='loss'),draws:prior.draws+Number(verdict==='draw'),
    lastSerial:state.serial,wonPlaza:prior.wonPlaza||verdict==='win',last:receipt};
  const updated={...save,profile:{...save.profile,reputation:rep+repDelta}};
  return {ok:true,save:writeSlice(updated,'plazaCypher',next,'cypher-plaza:'+verdict,at),
    verdict,repDelta,rating,receipt};
}
