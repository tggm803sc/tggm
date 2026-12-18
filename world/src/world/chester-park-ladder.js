/** Chester's local three-round tournament. No timers, accounts, or network
 * opponents: the career ledger is the only source of progress. */
export const CHESTER_PARK_ROUNDS = Object.freeze([
  Object.freeze({ name:'Park Regulars', round:'Quarterfinal', pace:1 }),
  Object.freeze({ name:'Main Street Crew', round:'Semifinal', pace:1.055 }),
  Object.freeze({ name:'County Line Three', round:'Final', pace:1.10 }),
]);

const count = (value,max) => Number.isFinite(value) ? Math.min(max,Math.max(0,Math.floor(value))) : 0;
export function chesterParkLadder(save) {
  const ladder=save?.world?.streetball?.chesterParkLadder;
  const won=count(ladder?.won,CHESTER_PARK_ROUNDS.length);
  return { won, losses:count(ladder?.losses,9999), draws:count(ladder?.draws,9999),
    champion:won===CHESTER_PARK_ROUNDS.length, next:CHESTER_PARK_ROUNDS[won]??null };
}

export function chesterTournamentRound(courtId,mode,round) {
  return courtId==='chester'&&mode==='3v3'&&Number.isInteger(round)&&round>=0&&round<CHESTER_PARK_ROUNDS.length ? round : null;
}

export function applyChesterParkResult(save,game,played) {
  const round=chesterTournamentRound(game.courtId,game.mode,game.chesterParkRound);
  if(!played||round===null||game.phase!=='finished')return null;
  const current=chesterParkLadder(save);
  if(current.champion||round!==current.won)return null;
  const winner=game.result?.winner;
  if(winner!=='home'&&winner!=='away'&&winner!==null)return null;
  return {
    won: current.won+Number(winner==='home'),
    losses: Math.min(9999,current.losses+Number(winner==='away')),
    draws: Math.min(9999,current.draws+Number(winner===null)),
  };
}
