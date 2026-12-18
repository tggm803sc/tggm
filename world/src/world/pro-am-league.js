/** Career-local, fictional SC 3v3 league. Matches reuse the two existing live
 * courts. Only completed player fixtures are persisted; other scores follow a
 * deterministic, season-dependent round robin. No online service or stakes. */
export const PRO_AM_TEAMS=Object.freeze([
  ['tgg-three','TGG Three',null],
  ['columbia-capitals','Columbia Capitals','Move the ball twice. Their first defender loves to overcommit.'],
  ['florence-railrunners','Florence Railrunners','Take away their first step and make them shoot over a hand.'],
  ['spartanburg-spokes','Spartanburg Spokes','Switch quickly after a pass. Their wings cut behind you.'],
  ['greenville-upstate','Greenville Upstate','Make the next pass rather than settling for a contested jumper.'],
  ['rock-hill-foundry','Rock Hill Foundry','Keep a wide lane. Their frontcourt closes down drives.'],
].map(([id,name,coach])=>Object.freeze({id,name,coach})));
export const PRO_AM_PLAYOFF_SLOTS=4;
const [player,...opponents]=PRO_AM_TEAMS;
const MAX_SEASON=9999;
const MAX_ARCHIVE=8;
const MAX_SCORE=99;
const ROUND_COUNT=opponents.length;
const ownCount=(n,max)=>Number.isSafeInteger(n)&&n>=0?Math.min(max,n):0;
const courtFor=index=>index%2===0?'chester':'west-end';
const scoreValue=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_SCORE;
const winnerFor=(home,away)=> home===away?null:home>away?'home':'away';
const finishOutcome=new Set(['champions','eliminated','missed-postseason']);
const teamById=id=>PRO_AM_TEAMS.find(team=>team.id===id);

function regularRound(index) {
  const order=opponents.map((_,slot)=>opponents[(slot+index)%ROUND_COUNT]);
  return [[player,order.at(-1)],[order[0],order[3]],[order[1],order[2]]];
}
function botResult(season,index,home,away){
  // All NPC scores are deterministic and only take effect after that round's
  // human match. No clock or random state can change a restored table.
  const a=PRO_AM_TEAMS.indexOf(home),b=PRO_AM_TEAMS.indexOf(away);
  const homeWins=(season*17+index*13+a*7+b*3)%11<5+a%2;
  const margin=1+(season+a*3+b+index)%4;
  return homeWins?[7,7-margin]:[7-margin,7];
}
function fixtureFor(season,index,phase,opponent){
  const number=index+1;
  const stage={regular:'League fixture',semifinal:'Pro-Am semifinal',final:'Pro-Am final'}[phase];
  const courtId=courtFor(index);
  return {id:`pro-am:${season}:${number}`,courtId,opponent:opponent.name,
    opponentId:opponent.id,label:`${stage} vs ${opponent.name}`,coach:opponent.coach,
    phase,season,number};
}
function standingsFor(season,regularHistory) {
  const table=new Map(PRO_AM_TEAMS.map(team=>[team.id,{id:team.id,name:team.name,played:0,
    wins:0,losses:0,draws:0,points:0,differential:0}]));
  function add(home,away,homeScore,awayScore){
    for(const [team,own,other] of [[home,homeScore,awayScore],[away,awayScore,homeScore]]){
      const row=table.get(team.id);
      row.played++;
      row.wins+=Number(own>other);
      row.losses+=Number(own<other);
      row.draws+=Number(own===other);
      row.points+=own>other?3:own===other?1:0;
      row.differential+=own-other;
    }
  }
  regularHistory.forEach((result,index)=>{
    const [[home,away],...otherGames]=regularRound(index);
    add(home,away,result.score.home,result.score.away);
    for(const [a,b] of otherGames)add(a,b,...botResult(season,index,a,b));
  });
  return [...table.values()].sort((a,b)=>b.points-a.points||b.differential-a.differential||
    b.wins-a.wins||a.id.localeCompare(b.id)).map((row,index)=>({...row,rank:index+1}));
}
function nextAfter(season,history){
  if(history.length<ROUND_COUNT){
    return {fixture:fixtureFor(season,history.length,'regular',regularRound(history.length)[0][1]),outcome:null};
  }
  const seeds=standingsFor(season,history.slice(0,ROUND_COUNT)).slice(0,PRO_AM_PLAYOFF_SLOTS);
  const playerIndex=seeds.findIndex(team=>team.id===player.id);
  if(playerIndex<0)return {fixture:null,outcome:'missed-postseason'};
  if(history.length===ROUND_COUNT){
    return {fixture:fixtureFor(season,history.length,'semifinal',teamById(seeds[3-playerIndex].id)),outcome:null};
  }
  if(history[ROUND_COUNT].winner!=='home')return {fixture:null,outcome:'eliminated'};
  if(history.length===ROUND_COUNT+1){
    const remaining=seeds.filter((_,i)=>i!==playerIndex&&i!==3-playerIndex);
    const other=remaining.map(row=>teamById(row.id));
    const simulation=botResult(season,ROUND_COUNT,...other);
    const opponent=other[simulation[0]>simulation[1]?0:1];
    return {fixture:fixtureFor(season,history.length,'final',opponent),outcome:null};
  }
  return {fixture:null,outcome:history[ROUND_COUNT+1].winner==='home'?'champions':'eliminated'};
}

function normalizeScore(record){
  const {home,away}=record?.score??{};
  if(!scoreValue(home)||!scoreValue(away)||record.winner!==winnerFor(home,away))return null;
  return {score:{home,away},winner:record.winner};
}
function leagueFrom(save){
  const raw=save?.world?.streetball?.proAmLeague;
  const season=ownCount(raw?.season,MAX_SEASON)||1;
  const archive=Array.isArray(raw?.archive)?raw.archive.slice(-MAX_ARCHIVE).flatMap(row=>{
    if(!Number.isSafeInteger(row?.season)||row.season<1||row.season>=season||!finishOutcome.has(row.outcome))return [];
    return [{season:row.season,outcome:row.outcome,wins:ownCount(row.wins,7),losses:ownCount(row.losses,7),draws:ownCount(row.draws,7)}];
  }):[];
  const history=[];
  if(Array.isArray(raw?.history))for(const row of raw.history.slice(0,ROUND_COUNT+2)){
    const {fixture}=nextAfter(season,history);
    const result=normalizeScore(row);
    // Only a contiguous valid prefix can restore, and the next fixture is
    // always derived from the calendar, never trusted from storage.
    if(!fixture||fixture.id!==row?.fixtureId||!result)break;
    history.push({...result,fixtureId:fixture.id,courtId:fixture.courtId,opponent:fixture.opponent,phase:fixture.phase});
  }
  return {season,history,archive,priorChampionships:ownCount(raw?.priorChampionships,MAX_SEASON-1)};
}

export function readProAmLeague(save){
  const state=leagueFrom(save);
  const {season,history,archive,priorChampionships}=state;
  const {fixture,outcome}=nextAfter(season,history);
  const standings=standingsFor(season,history.slice(0,ROUND_COUNT));
  return {season,phase:fixture?.phase??'complete',outcome,fixture,history,standings,archive,
    wins:history.filter(row=>row.winner==='home').length,
    losses:history.filter(row=>row.winner==='away').length,
    draws:history.filter(row=>row.winner===null).length,
    qualified:history.length>=ROUND_COUNT&&standings.find(row=>row.id===player.id).rank<=PRO_AM_PLAYOFF_SLOTS,
    championships:priorChampionships+Number(outcome==='champions')};
}
export const proAmNextFixture=save=>readProAmLeague(save).fixture;

function withLeague(save,state){
  return {...save,world:{...save.world,streetball:{...save.world.streetball,proAmLeague:state}}};
}
const denied=(save,reason)=>({ok:false,save,reason});
export function applyProAmGame(save,game){
  if(!save?.world||game?.phase!=='finished'||game.mode!=='3v3')return denied(save,'Finish the scheduled 3v3 fixture first.');
  const state=leagueFrom(save);
  const {fixture}=nextAfter(state.season,state.history);
  if(!fixture||game.proAmFixtureId!==fixture.id||game.courtId!==fixture.courtId){
    return denied(save,'That fixture is no longer scheduled or was played on the wrong court.');
  }
  const result=normalizeScore(game.result);
  if(!result||(typeof game.result.won==='boolean'&&game.result.won!==(result.winner==='home'))){
    return denied(save,'The match did not report a consistent final score.');
  }
  if(fixture.phase!=='regular'&&result.winner===null)return denied(save,'This playoff match finished tied. Replay the fixture to advance.');
  if(!['shots','passes','breakers','steals'].some(k=>ownCount(game.result.stats?.[k],100)>0)){
    return denied(save,'Play a possession to record a Pro-Am result.');
  }
  const next=withLeague(save,{...state,history:[...state.history,{...result,fixtureId:fixture.id}]});
  return {ok:true,save:next,fixture,league:readProAmLeague(next)};
}
export function startNextProAmSeason(save){
  const state=leagueFrom(save);
  const current=readProAmLeague(save);
  if(!save?.world||current.phase!=='complete'||state.season>=MAX_SEASON){
    return denied(save,'Finish this season before starting a new one.');
  }
  const {season,outcome,wins,losses,draws,championships}=current;
  const next=withLeague(save,{season:season+1,history:[],priorChampionships:championships,
    archive:[...state.archive,{season,outcome,wins,losses,draws}].slice(-MAX_ARCHIVE)});
  return {ok:true,save:next,league:readProAmLeague(next)};
}
