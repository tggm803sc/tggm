/** Separate provisional bonus episode. Source: docs/TGG-WORLD-STORY-BIBLE.md §10,
 * chapters 1–4 only. These action beats do not add names, prophecy text, or canon endings. */
export const LOST_HEIR_SAVE_KEY = 'tgg-world:bonus:lost-heir:v1';

export const LOST_HEIR_CHAPTERS = [
  {
    id:'prophecy', title:'The Prophecy', location:'Palace · the night of the crisis',
    intro:'A warning of betrayal hangs over the royal family. Then the palace falls into confusion.',
    clues:[
      {id:'window', label:'Look out over the palace', x:28, y:44,
        text:'The king and queen have heard a warning of betrayal. No one in this room knows what shape it will take.'},
      {id:'cradle', label:'Check the empty cradle', x:73, y:66,
        text:'The baby is gone. The kingdom is told the child is dead. The queen is lost, and the king is left with the princess.'},
    ],
    prompt:'What will the princess hold on to from this night?',
    choices:[
      {id:'absence',label:'Remember the empty cradle',outcome:'She holds on to what was missing, not what the palace claimed.'},
      {id:'warning',label:'Remember the warning',outcome:'She remembers that the warning came before the palace fell silent.'},
    ],
  },
  {
    id:'silence', title:'The Years of Silence', location:'Palace gallery · seventeen years later',
    intro:'The princess has grown up inside the palace. Expectations crowd every doorway, and her stepmother keeps tightening her hold.',
    clues:[
      {id:'gallery',label:'Walk the portrait gallery',x:27,y:51,
        text:'Seventeen years have passed. The palace has learned to speak carefully around the subject of the missing child.'},
      {id:'soldier',label:'Approach the loyal soldier',x:75,y:62,
        text:'The soldier is still loyal, but he has not told the princess everything he knows about the missing child.'},
    ],
    prompt:'How will the princess handle the soldier’s silence?',
    choices:[
      {id:'patience',label:'Give the soldier time',outcome:'She lets him decide when to speak and keeps watching what the palace tries to hide.'},
      {id:'question',label:'Ask about the missing child',outcome:'Her question goes unanswered. She leaves it open rather than accepting the palace account.'},
    ],
  },
  {
    id:'letter', title:'The Broken Letter', location:'Palace archive · after dark',
    intro:'An old letter leaves just enough of its message intact to reopen a question the court considers settled.',
    clues:[
      {id:'fragments',label:'Piece together the letter',x:34,y:66,
        text:'A fragment points to an old promise. Together, the pieces suggest the baby might have survived; they do not prove it.'},
      {id:'shadow',label:'Watch the passage',x:78,y:40,
        text:'The princess’s investigation has been spotted. The stepmother moves to keep the findings from reaching the king.'},
    ],
    prompt:'How will the princess protect what she found?',
    choices:[
      {id:'hide',label:'Hide the fragments',outcome:'She keeps the letter out of sight, preserving the pieces for another chance to act.'},
      {id:'memorize',label:'Memorize the surviving clues',outcome:'She carries the surviving clues in memory rather than risking another open search.'},
    ],
  },
  {
    id:'grief', title:'The King’s Grief', location:'Throne room · a kingdom dividing',
    intro:'The king’s grief has weakened his ability to govern. The princess tries to reach him as the kingdom begins to fracture.',
    clues:[
      {id:'throne',label:'Approach the king',x:52,y:45,
        text:'The king refuses to believe that his own family could have betrayed him. The evidence has not reached him in a way he can accept.'},
      {id:'court',label:'Look back toward the court',x:22,y:71,
        text:'The kingdom is beginning to fracture. The princess cannot fix that by asking the king to accept an answer he is not ready to hear.'},
    ],
    prompt:'What does the princess do before leaving the throne room?',
    choices:[
      {id:'stay',label:'Stay beside the king for a moment',outcome:'She stays close without demanding an answer. The mystery remains open.'},
      {id:'leave',label:'Give the king space',outcome:'She leaves without giving up her search. The mystery remains open.'},
    ],
  },
];

const choiceFor = (chapter, id) => chapter.choices.find(choice => choice.id === id);
const trail = (chapter, entry) => ({
  clues:chapter.clues.filter(clue => entry?.clues?.includes?.(clue.id)).map(clue => clue.id),
  choice:choiceFor(chapter,entry?.choice)?.id ?? null,
});
const empty = () => ({version:1,index:0,steps:[{clues:[],choice:null}],complete:false});
const error = reason => ({ok:false,reason});

export function normalizeLostHeir(raw){
  if(raw?.version!==1 || !Array.isArray(raw.steps) || !Number.isInteger(raw.index) ||
      raw.index<0 || raw.index>=LOST_HEIR_CHAPTERS.length || raw.steps.length!==raw.index+1 ||
      raw.steps.some(step=>!Array.isArray(step?.clues))) return null;
  const steps=raw.steps.map((step,i)=>trail(LOST_HEIR_CHAPTERS[i],step));
  for(const [i,step] of steps.entries()){
    const all=step.clues.length===LOST_HEIR_CHAPTERS[i].clues.length;
    if((step.choice&&!all) || (i<raw.index&&!step.choice))return null;
  }
  const complete=raw.complete===true;
  if(complete && (raw.index!==LOST_HEIR_CHAPTERS.length-1 || !steps.at(-1).choice))return null;
  return {version:1,index:raw.index,steps,complete};
}

export function advanceLostHeir(previous,action){
  if(action?.kind==='start')return previous?error('This episode has a checkpoint.'): {ok:true,state:empty()};
  if(action?.kind==='restart')return {ok:true,state:empty()};
  const state=normalizeLostHeir(previous);
  if(!state || state.complete)return error('Start or continue the episode first.');
  const chapter=LOST_HEIR_CHAPTERS[state.index], step=state.steps[state.index];
  if(action?.kind==='inspect' && chapter.clues.some(clue=>clue.id===action.id)){
    if(!step.clues.includes(action.id))step.clues.push(action.id);
  }else if(action?.kind==='choose'&&step.clues.length===chapter.clues.length&&!step.choice&&choiceFor(chapter,action.id)){
    step.choice=action.id;
  }else if(action?.kind==='next'&&step.choice){
    if(state.index===LOST_HEIR_CHAPTERS.length-1)state.complete=true;
    else {state.index+=1;state.steps.push({clues:[],choice:null});}
  }else return error('Inspect both clues, then make your choice.');
  return {ok:true,state:normalizeLostHeir(state)};
}

// Resolve storage lazily: even getting window.localStorage can throw.
// Never enumerate, migrate, normalize, open, or write any other save key.
export function readLostHeir(storage){
  try{
    const value=(storage??globalThis.localStorage).getItem(LOST_HEIR_SAVE_KEY);
    if(value===null)return {ok:true,state:null};
    const state=normalizeLostHeir(JSON.parse(value));
    return state ? {ok:true,state} : error('This bonus checkpoint was not readable.');
  }catch{return error('This bonus checkpoint is unavailable.');}
}

export function writeLostHeir(state,storage){
  const value=normalizeLostHeir(state);
  if(!value)return error('This checkpoint is not valid.');
  try{
    (storage??globalThis.localStorage).setItem(LOST_HEIR_SAVE_KEY,JSON.stringify(value));
    return {ok:true,state:value};
  }catch{return error('Bonus progress could not be saved. You can still play this visit.');}
}
