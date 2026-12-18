import './panel.css';
import { POPULATION_REGIONS, generateHumanPopulation, populationLimit } from './population.js';
import { isLocalPerformanceAudio, createHumanPerformanceAudio } from './performance-audio.js';
import { HUMAN_MOTIONS } from './pose-preview.js';
export { applyHumanPerformanceFrame } from './pose-preview.js';

function make(doc,tag,text){
  const el=doc.createElement(tag);
  if(text)el.textContent=text;
  return el;
}
function item(doc,value,label){
  const el=make(doc,'option',label);el.value=value;return el;
}
function field(doc,label,input){
  const box=make(doc,'label',label+' ');
  input.setAttribute('aria-label',label);
  box.append(input);return box;
}
function button(doc,label,act){
  const el=make(doc,'button',label);
  el.type='button';el.className='w-btn';el.addEventListener('click',act);return el;
}

/** Uses the host's one existing Avatar Maker canvas; no new renderer or save. */
export function mountHumanPerformance(host,{
  onPose=()=>{}, onMouth=()=>{},onAvatar=()=>{},mobile=false,
}={}){
  if(!host?.ownerDocument)throw new TypeError('A Human Studio panel host is required.');
  const doc=host.ownerDocument,browser=doc.defaultView;
  const root=make(doc,'section');
  root.className='tgg-human-performance';
  root.dataset.humanPerformance='';
  root.setAttribute('aria-label','Human Studio population and performance');
  const crowd=make(doc,'fieldset');crowd.append(make(doc,'legend','Seeded population'));
  const area=make(doc,'select');area.name='human-population-region';
  for(const row of POPULATION_REGIONS)area.append(item(doc,row.id,row.label));
  const seed=make(doc,'input');seed.name='human-population-seed';seed.maxLength=64;seed.value='TGG 803';
  const count=make(doc,'input');count.type='number';count.min='1';count.max=String(populationLimit(mobile));
  count.name='human-population-count';count.value=mobile?'6':'8';
  const audience=make(doc,'select');audience.name='human-population-character';
  const crowdMessage=make(doc,'p');crowdMessage.setAttribute('role','status');
  let population=[];
  function regenerate(){
    population=generateHumanPopulation({region:area.value,seed:seed.value,count:count.value,mobile});
    audience.replaceChildren(...population.map(({id,label,avatar})=>
      item(doc,id,label+' · '+avatar.face+' / '+avatar.drip.hair)));
    crowdMessage.textContent=population.length+' fictional characters · '+population[0].regionalStyle+
      ' · preview one at a time; no world NPCs spawned.';
  }
  const shuffle=button(doc,'Generate seeded group',regenerate);
  const use=button(doc,'Preview generated character',()=>{
    const entry=population.find(row=>row.id===audience.value);
    if(!entry)return;
    const avatar={...entry.avatar,faceRig:{...entry.avatar.faceRig},drip:{...entry.avatar.drip}};
    onAvatar(avatar,entry);
    crowdMessage.textContent=entry.label+' preview selected. Nothing was saved automatically.';
  });
  crowd.append(field(doc,'Region',area),field(doc,'Seed',seed),field(doc,'Number',count),shuffle,
    field(doc,'Generated character',audience),use,crowdMessage);
  regenerate();

  const shows=make(doc,'fieldset');shows.append(make(doc,'legend','Live performance preview'));
  const poses=make(doc,'select');poses.name='human-performance-motion';poses.append(item(doc,'','Normal pose'));
  for(const clip of HUMAN_MOTIONS)poses.append(item(doc,clip.id,clip.label));
  const credit=make(doc,'p','Game pose previews, not motion capture.');
  poses.addEventListener('change',()=>{
    const id=poses.value||null;
    const clip=HUMAN_MOTIONS.find(row=>row.id===id);
    credit.textContent=clip?clip.credit+' · game pose preview, not motion capture.':'Game pose previews, not motion capture.';
    onPose(id);
  });
  const file=make(doc,'input');file.type='file';file.name='human-performance-track';
  file.accept='audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.webm';
  const status=make(doc,'p','Audio off. Choose a track and press Play, or ask to use the microphone.');
  status.setAttribute('role','status');status.dataset.humanAudioState='idle';
  const level=make(doc,'meter');level.min=0;level.max=1;level.value=0;level.setAttribute('aria-label','Local audio activity');
  const note=make(doc,'p','Preview-only mouth movement follows audio level and tone. It does not identify words or phonemes. Use a generated procedural character to see the cues. No audio is recorded or uploaded.');
  const audio=createHumanPerformanceAudio({browser,mobile,
    onMouth:cues=>{level.value=cues.level;onMouth(cues);},
    onStatus:({status:stage,message})=>{status.dataset.humanAudioState=stage;status.textContent=message;},
  });
  const play=button(doc,'Play local track',()=>{void audio.startFile(file.files?.[0]);});
  play.disabled=true;
  file.addEventListener('change',()=>{
    audio.stop();
    play.disabled=!isLocalPerformanceAudio(file.files?.[0]);
    status.textContent=play.disabled?'Choose a supported audio file up to 128 MB.':'Track selected. Press Play to listen locally.';
  });
  const mic=button(doc,'Enable microphone preview',()=>{void audio.startMicrophone();});
  const halt=button(doc,'Stop audio',()=>audio.stop());
  shows.append(field(doc,'Motion',poses),credit,field(doc,'Local audio file',file),play,mic,halt,level,note,status);
  root.append(crowd,shows);
  host.append(root);
  let disposed=false;
  function visibility(){if(doc.hidden&&audio.source())audio.stop('Audio stopped when the tab became hidden.');}
  doc.addEventListener('visibilitychange',visibility);
  browser.addEventListener('pagehide',dispose);
  const watcher=new browser.MutationObserver(()=>{if(!root.isConnected)dispose();});
  watcher.observe(doc.body,{childList:true,subtree:true});
  function dispose(){
    if(disposed)return;
    disposed=true;watcher.disconnect();doc.removeEventListener('visibilitychange',visibility);
    browser.removeEventListener('pagehide',dispose);
    audio.dispose();onPose(null);root.remove();
  }
  return {dispose,stopAudio:()=>audio.stop()};
}
