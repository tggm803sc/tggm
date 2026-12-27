import {CUES, DIRECTIONS, GOALS, REHEARSAL, rehearsalOptions, newMission, transition, checkpoint, resume} from './mission.mjs';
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
  'goals-complete':['Plan saved','Jordan made his next move. The plan is saved to this isolated prototype.',[['Open Got The Time','open-time'],['Restart prototype','restart']]],
  time:['Plan the rehearsal','Two blocks, three useful tasks. Pick what goes first, then a second task. There’s no countdown.',[]],
  'time-complete':['Session sheet saved','You decided what got time today and what waits for the next rehearsal.',[['Restart prototype','restart']]],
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
  const inGoals=state.stage.startsWith('goals'), inTime=state.stage.startsWith('time');
  progress.max=inTime?3:inGoals?3:6;
  progress.value=inTime?(state.stage==='time-complete'?3:state.rehearsal.length+1):inGoals?['goals','goals-review','goals-complete'].indexOf(state.stage)+1:stages.indexOf(state.stage)+1;
  document.querySelector('#chapter').textContent='MISSION '+(inTime?'03':inGoals?'02':'01')+' · PLAYABLE DRAFT';
  document.querySelector('h1').textContent=inTime?'Got The Time':inGoals?'Goals':'Digital Mindset';
  document.querySelector('#credit').textContent=inGoals||inTime?'Song-title inspiration · Original story, no audio':'Original track: Yung Superstar · Story-only prototype';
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
  let options=actions;
  if(inTime){
    add('p','Credits: '+state.goalsReceipt.credits+' · No new charge','feedback');
    add('p',state.goalsReceipt.choice==='listen'?'Goals resource: two listener notes.':'Goals resource: one reserved studio hour.','feedback');
    state.rehearsal.forEach((key,index)=>add('p','Block '+(index+1)+': '+REHEARSAL[key].label,'receipt'));
    if(state.stage==='time'){
      const remaining=rehearsalOptions(state.goalsReceipt.choice).filter(task=>!state.rehearsal.includes(task));
      const open=state.rehearsal.length<2;
      options=open?remaining.map(key=>[REHEARSAL[key].label,'time-task',key]):[['Save session sheet','time-confirm']];
      if(state.rehearsal.length) options=[...options,['Undo last task','time-undo']];
      if(!open)add('p','Moves to next session: '+REHEARSAL[remaining[0]].label,'feedback');
    } else {
      add('p',state.timeReceipt.lead,'feedback');
      add('p','Deferred: '+REHEARSAL[state.timeReceipt.deferred].label,'feedback');
      add('p','Listener notes used: '+state.timeReceipt.listenerNotesUsed+' · Studio hours used: '+state.timeReceipt.studioHoursUsed,'feedback');
      if(state.timeReceipt.listenerFeedback.length){
        add('h3',state.timeReceipt.listenerNotesUsed?'Listener feedback reviewed':'Listener feedback for next time');
        const list=add('ol','');
        for(const note of state.timeReceipt.listenerFeedback){
          const row=document.createElement('li');
          row.textContent=note;
          list.append(row);
        }
      }
    }
  }
  for(const [label,eventName,value] of options){
    const button=add('button',label);
    button.type='button';
    button.addEventListener('click',()=>{
      const next=eventName==='restart'? newMission():transition(state,eventName,value);
      if(next===state)return;
      state=next;
      render(true,checkpoint(storage,state));
    });
  }
  announcement.textContent=!saved?'Checkpoint storage unavailable. Progress lasts until this page closes.':state.stage==='complete'?'Session saved to the isolated mission prototype.':state.stage==='goals-complete'?'Plan saved to the isolated mission prototype.':state.stage==='time-complete'?'Session sheet saved to the isolated mission prototype.':'';
  if(focus) heading.focus();
}
render();
