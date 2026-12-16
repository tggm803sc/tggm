export const KEY = 'tgg:music-missions:pilot:v1';
export const CUES = ['Opening', 'Turn', 'Finale'];
export const DIRECTIONS = ['Raw', 'Clean'];
const initial = () => ({stage:'arrival', reply:null, cue:null, direction:null, receipt:null});
const valid = (value, values) => values.includes(value);
export const GOALS = Object.freeze({
  listen:Object.freeze({label:'Host a listening session', startingCredits:120, cost:0, credits:120, feedback:2, studioTime:0, next:'Bring two listener notes to Maya before booking studio time.'}),
  invest:Object.freeze({label:'Book another studio session', startingCredits:120, cost:80, credits:40, feedback:0, studioTime:1, next:'Return to Studio 808 with one reserved session and a revised cue.'}),
});
const replies = ['Tell my story', 'Let the work speak'];
export function newMission(){ return initial(); }
export function transition(s, type, value) {
  switch(type) {
    case 'enter': return s.stage === 'arrival' ? {...s, stage:'maya'} : s;
    case 'reply': return s.stage === 'maya' && valid(value,replies) ? {...s, reply:value,stage:'cue'} : s;
    case 'cue': return s.stage === 'cue' && valid(value,CUES) ? {...s, cue:value,stage:'mix'} : s;
    case 'direction': return s.stage === 'mix' && valid(value,DIRECTIONS) ? {...s,direction:value,stage:'review'} : s;
    case 'save': return s.stage === 'review' && valid(s.reply,replies) && valid(s.cue,CUES) && valid(s.direction,DIRECTIONS)
      ? {...s,stage:'complete',receipt:{title:'Jordan · Digital Mindset',artist:'Yung Superstar',reply:s.reply,cue:s.cue,direction:s.direction}} : s;
    case 'open-goals': return s.stage==='complete' && s.receipt ? {...s,stage:'goals'} : s;
    case 'goals-choice': return ['goals','goals-review'].includes(s.stage) && Object.hasOwn(GOALS,value)
      ? {...s,stage:'goals-review',goalsChoice:value} : s;
    case 'goals-confirm': return s.stage==='goals-review' && Object.hasOwn(GOALS,s.goalsChoice)
      ? {...s,stage:'goals-complete',goalsReceipt:{choice:s.goalsChoice,...GOALS[s.goalsChoice]}} : s;
    default: return s;
  }
}
export function resume(storage) {
  try {
    const record = JSON.parse(storage.getItem(KEY));
    if (record?.version !== 1) return initial();
    const s = record.state;
    if (!s || !['arrival','maya','cue','mix','review','complete','goals','goals-review','goals-complete'].includes(s.stage)) return initial();
    let t = initial();
    for (const [type,value] of [['enter'],['reply',s.reply],['cue',s.cue],['direction',s.direction],['save'],['open-goals'],['goals-choice',s.goalsChoice],['goals-confirm']]) {
      if (t.stage === s.stage) return t;
      t = transition(t,type,value);
    }
    return t.stage === s.stage ? t : initial();
  } catch { return initial(); }
}
export function checkpoint(storage, state) {
  try { storage.setItem(KEY, JSON.stringify({version:1,state})); return true; } catch { return false; }
}
