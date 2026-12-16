import {CUES, DIRECTIONS, newMission, transition, checkpoint, resume} from './mission.mjs';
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
  complete:['Mission complete','Jordan’s first Studio 808 session is ready for the next chapter.',[['Replay this mission','restart']]],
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
  progress.value=stages.indexOf(state.stage)+1;
  panel.replaceChildren();
  const heading=add('h2',title);
  heading.tabIndex=-1;
  add('p',summary);
  if(state.stage==='cue') add('p', state.reply==='Tell my story' ? 'Maya: Keep it honest. Let that guide the arrangement.' : 'Maya: Then let’s make the arrangement carry the weight.', 'feedback');
  if(state.stage==='review'||state.stage==='complete'){
    add('strong',state.receipt?.title??'Jordan · Digital Mindset','receipt');
    add('p','Cue: '+state.cue+' / Mix: '+state.direction,'feedback');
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
  announcement.textContent=!saved?'Checkpoint storage unavailable. Progress lasts until this page closes.':state.stage==='complete'?'Session saved to the isolated mission prototype.':'';
  if(focus) heading.focus();
}
render();
