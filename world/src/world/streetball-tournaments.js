/** A save-slot bracket layered over the real pickup game, without a wager. */
const bracket=(opponents,cash,rep,trophy)=>Object.freeze({opponents:Object.freeze(opponents),cash,rep,trophy});
export const STREETBALL_BRACKETS=Object.freeze({
  chester:bracket(['Main Street Runners','Palmetto Flyers','Chester Crown'],350,8,'Chester Court Cup'),
  'west-end':bracket(['West End Wolves','Uptown Lights','Queen City Flight'],550,12,'Charlotte Court Cup'),
});
const number=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const has=(id)=>Object.hasOwn(STREETBALL_BRACKETS,id);
export function tournamentView(save,courtId) {
  if(!has(courtId))return null;
  const spec=STREETBALL_BRACKETS[courtId];
  const raw=save?.world?.streetballTournaments?.[courtId] || {};
  const round=Math.min(number(raw.round),spec.opponents.length);
  const attempts=number(raw.attempts);
  const champion=round===spec.opponents.length;
  return {...spec,courtId,round,attempts,champion,rival:spec.opponents[round]??null,
    matchId:champion?null:`bracket:${courtId}:${round}:${attempts}`};
}
export function settleTournamentGame(save,game,ticket) {
  const view=tournamentView(save,game?.courtId);
  if(!save?.profile||!view||!view.matchId||ticket!==view.matchId||game.id!==ticket||
      game.mode!=='3v3'||game.phase!=='finished'||!game.result)return {ok:false,save};
  const score=game.result.score;
  const played=['shots','passes','breakers','steals'].some(key=>number(game.result.stats?.[key])>0);
  if(!score||!Number.isSafeInteger(score.home)||!Number.isSafeInteger(score.away)||!played)
    return {ok:false,save,reason:'Play the round to complete a bracket receipt.'};
  const won=score.home>score.away&&game.result.won===true;
  const round=view.round+Number(won);
  const champion=round===view.opponents.length;
  const cash=champion?view.cash:0, rep=champion?view.rep:0;
  const next={...save,
    profile:{...save.profile,cash:number(save.profile.cash)+cash,reputation:number(save.profile.reputation)+rep},
    world:{...save.world,streetballTournaments:{...save.world.streetballTournaments,
      [view.courtId]:{round,attempts:view.attempts+1,trophy:champion?view.trophy:null}}},
  };
  return {ok:true,save:next,champion,cash,rep,line:champion?`${view.trophy} won · +$${cash} · +${rep} REP`:
    won?`Advanced · next: ${view.opponents[round]}`:`Not eliminated. Rematch ${view.rival} from the court menu.`};
}
