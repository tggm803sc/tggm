import {CUES, DIRECTIONS, GOALS, newMission, transition, checkpoint, resume} from './mission.mjs';
const panel = document.querySelector('#panel');
const progress = document.querySelector('#progress');
const announcement = document.querySelector('#announcement');
let storage;
try { storage = globalThis.localStorage; } catch {}
let state = resume(storage);
const screens = {
  arrival:['Studio 808','Jordan arrives with one track idea and a chance to make the room his.',[['Enter Studio 808','enter']]],
  maya:['Meet Maya','Maya: You made it. Before I open a session, tell me what you want this one to say.',[['Tell my story','reply','Tell my story'],['Let the work speak','reply','Let the work speak']]],
  cue:['Mark a cue','Maya: Pick the moment you want us to build the arrangement around.',CUES.map(name=>['Mark '+name,'cue',name])],
  mix:['Choose a mix','Pick raw for a rougher edge or clean for a more polished direction.',DIRECTIONS.map(name=>[name+' direction','direction',name])],
  review:['Name the session','Review the choices and save the session under Jordan’s name.',[['Save session','save']]],
  complete:['Mission complete','Jordan’s first Studio 808 session is saved. Choose what to do next.',[['Open Goals','open-goals'],['Replay this mission','restart']]],
  goals:['Goals','Jordan has 120 prototype credits. Choose whether to get feedback first or pay to reserve more studio time.',Object.entries(GOALS).map(([key, plan])=>[plan.label,'goals-choice',key])],
  'goals-review':['Review the plan','You can change your choice before committing it. No credits are spent until you confirm.',[['Confirm plan','goals-confirm'],...Object.entries(GOALS).map(([key,plan])=>[plan.label,'goals-choice',key])]],
  'goals-complete':['Plan saved','Jordan made his next move. The plan is saved to this isolated prototype.',[['Restart prototype','restart']]],
};
const stages = Object.keys(screens);
function add(tag,text,className){
  const element=document.createElement(tag);
  element.textContent=text;
  if(className) element.className=className;
  panel.append(element);
  return element;
}
function render(focus=false, saved=true){
  const [title,summary,actions]=screens[state.stage];
  const inGoals=state.stage.startsWith('goals');
  progress.max=inGoals?3:6;
  progress.value=inGoals?['goals','goals-review','goals-complete'].indexOf(state.stage)+1:stages.indexOf(state.stage)+1;
  document.querySelector('#chapter').textContent=inGoals?'MISSION 02 · PLAYABLE DRAFT':'MISSION 01 · PLAYABLE DRAFT';
  document.querySelector('h1').textContent=inGoals?'Goals':'Digital Mindset';
  document.querySelector('#credit').textContent=inGoals?'Song-title inspiration · Original story, no audio':'Original track: Yung Superstar · Story-only prototype';
  panel.replaceChildren();
  const heading=add('h2',title);
  heading.tabIndex=-1;
  add('p',summary);
  if(state.stage==='cue') add('p', state.reply==='Tell my story' ? 'Maya: Keep it honest. Let that guide the arrangement.' : 'Maya: Then let’s make the arrangement carry the weight.', 'feedback');
  if(state.stage==='review'||state.stage==='complete'){
    add('strong',state.receipt?.title??'Jordan · Digital Mindset','receipt');
    add('p','Cue: '+state.cue+' / Mix: '+state.direction,'feedback');
  }
  const plan=state.goalsReceipt??GOALS[state.goalsChoice];
  if(inGoals && plan){
    add('strong',plan.label,'receipt');
    add('p','Cost: '+plan.cost+' credits · Remaining: '+plan.credits+' credits','feedback');
    add('p','Listener notes: '+plan.feedback+' · Reserved sessions: '+plan.studioTime,'feedback');
    add('p','Next: '+plan.next,'feedback');
  }
  for(const [label,eventName,value] of actions){
    const button=add('button',label);
    button.type='button';
    button.addEventListener('click',()=>{
      const next=eventName==='restart'? newMission():transition(state,eventName,value);
      if(next===state)return;
      state=next;
      render(true,checkpoint(storage,state));
    });
  }
  announcement.textContent=!saved?'Checkpoint storage unavailable. Progress lasts until this page closes.':state.stage==='complete'?'Session saved to the isolated mission prototype.':state.stage==='goals-complete'?'Plan saved to the isolated mission prototype.':'';
  if(focus) heading.focus();
}
render();
