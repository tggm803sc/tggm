export const KEY = 'tgg:music-missions:pilot:v1';
export const CUES = ['Opening', 'Turn', 'Finale'];
export const DIRECTIONS = ['Raw', 'Clean'];
const initial = () => ({stage:'arrival', reply:null, cue:null, direction:null, receipt:null});
const valid = (value, values) => values.includes(value);
export const GOALS = Object.freeze({
  listen:Object.freeze({label:'Host a listening session', startingCredits:120, cost:0, credits:120, feedback:2, studioTime:0, next:'Bring two listener notes to Maya before booking studio time.'}),
  invest:Object.freeze({label:'Book another studio session', startingCredits:120, cost:80, credits:40, feedback:0, studioTime:1, next:'Return to Studio 808 with one reserved session and a revised cue.'}),
});
export const REHEARSAL = Object.freeze({
  warmup:Object.freeze({label:'Warm up the room',detail:'Set a comfortable performance pace.'}),
  cues:Object.freeze({label:'Rehearse the cue',detail:'Practice the key transition from Digital Mindset.'}),
  notes:Object.freeze({label:'Work through listener notes',detail:'Use the two notes you earned in Goals.'}),
  booth:Object.freeze({label:'Run a take in the booth',detail:'Use your reserved prototype studio hour.'}),
});
export function rehearsalOptions(choice) {
  return choice==='listen' ? ['warmup','cues','notes'] : choice==='invest' ? ['warmup','cues','booth'] : [];
}
export const LISTENER_FEEDBACK=Object.freeze([
  'Give the opening a clear count-in before the first cue.',
  'Leave a short breath before the final transition.',
]);
const firstEffects=Object.freeze({
  warmup:'The rehearsal begins steady and relaxed.',
  cues:'The transition gets the first fresh run.',
  notes:'Listener feedback sets the direction from the first block.',
  booth:'The first booth take sets the direction for the session.',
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
    case 'open-time': return s.stage==='goals-complete' && s.goalsReceipt
      ? {...s,stage:'time',rehearsal:[]} : s;
    case 'time-task': return s.stage==='time' && s.rehearsal.length<2 &&
      rehearsalOptions(s.goalsReceipt.choice).includes(value) && !s.rehearsal.includes(value)
      ? {...s,rehearsal:[...s.rehearsal,value]} : s;
    case 'time-undo': return s.stage==='time' && s.rehearsal.length
      ? {...s,rehearsal:s.rehearsal.slice(0,-1)} : s;
    case 'time-confirm': {
      if(s.stage!=='time' || s.rehearsal.length!==2) return s;
      const [first,second]=s.rehearsal;
      const deferred=rehearsalOptions(s.goalsReceipt.choice).find(task=>!s.rehearsal.includes(task));
      return {...s,stage:'time-complete',timeReceipt:{
        order:[first,second],deferred,lead:firstEffects[first],
        credits:s.goalsReceipt.credits,
        listenerNotesUsed:s.rehearsal.includes('notes')?s.goalsReceipt.feedback:0,
        studioHoursUsed:s.rehearsal.includes('booth')?s.goalsReceipt.studioTime:0,
        listenerFeedback:s.goalsReceipt.choice==='listen'?[...LISTENER_FEEDBACK]:[],
      }};
    }
    default: return s;
  }
}
export function resume(storage) {
  try {
    const record = JSON.parse(storage.getItem(KEY));
    if (record?.version !== 1) return initial();
    const s = record.state;
    if (!s || !['arrival','maya','cue','mix','review','complete','goals','goals-review','goals-complete','time','time-complete'].includes(s.stage)) return initial();
    let t = initial();
    const hasTime = s.stage==='time' || s.stage==='time-complete';
    for (const [type,value] of [['enter'],['reply',s.reply],['cue',s.cue],['direction',s.direction],['save'],['open-goals'],['goals-choice',s.goalsChoice],['goals-confirm'],['open-time']]) {
      if (t.stage === s.stage && !hasTime) return t;
      t = transition(t,type,value);
    }
    if(!hasTime) return t.stage === s.stage ? t : initial();
    if(t.stage!=='time'||!Array.isArray(s.rehearsal)||s.rehearsal.length>2)return initial();
    for(const task of s.rehearsal){
      const next=transition(t,'time-task',task);
      if(next===t)return initial();
      t=next;
    }
    if(s.stage==='time-complete')t=transition(t,'time-confirm');
    return t.stage===s.stage?t:initial();
  } catch { return initial(); }
}
export function checkpoint(storage, state) {
  try { storage.setItem(KEY, JSON.stringify({version:1,state})); return true; } catch { return false; }
}
