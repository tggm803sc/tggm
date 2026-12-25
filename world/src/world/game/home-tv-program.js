/** Original, silent fictional TGG TV programming. No real-world feeds or borrowed media. */
export const HOME_TV_CHANNELS=Object.freeze(['STUDIO 808','CHESTER LIVE','TGG HIGHLIGHTS','TGG MOVIES','TGG NEWS','TGG SPORTS']);
const films=Object.freeze(['Amber Highway','The Last Lantern','Midnight Junction','A New Morning']);
const scenes=Object.freeze(['Opening credits','Roadside encounter','City crossing','Final light']);
const sessions=Object.freeze(['Warm-up session','Producer spotlight','Visual meter session','Studio stories']);
const community=Object.freeze(['Front porch stories','Chester neighborhood watch','Community art walk','Downtown spotlight']);
const highlights=Object.freeze(['Court recap','Studio highlights','Chester city scenes','Creator spotlight']);
const headlines=Object.freeze(['Community park update','Downtown arts bulletin','Neighborhood events desk','Studio district spotlight','Local road-watch report','Evening community roundup']);
const matches=Object.freeze([['CHESTER OWLS','MERIDIAN METEORS'],['ROCK HILL COMETS','UPTOWN LANTERNS'],['PALMETTO WAVE','CAROLINA SPARK']]);
function mod(n,m){return ((n%m)+m)%m;}
export function normalizeTvClock(raw={}){
 const day=Number.isSafeInteger(raw?.day)&&raw.day>=0?Math.min(raw.day,999999):0;
 const hour=typeof raw?.hour==='number'&&Number.isFinite(raw.hour)?mod(raw.hour,24):0;
 const minute=Math.min(1439,Math.floor(hour*60+1e-7));
 const clock=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
 const rain=typeof raw?.rain==='number'&&Number.isFinite(raw.rain)&&raw.rain>.1;
 return {day,minute,clock,rain};
}
/** Scheduled metadata changes only with local game time, never wall clock, internet, or save writes. */
export function tvProgramAt(channel,raw={}){
 if(!Number.isInteger(channel)||channel<0||channel>=HOME_TV_CHANNELS.length)throw Error('Invalid TGG TV channel.');
 const {day,minute,clock,rain}=normalizeTvClock(raw);
 const slot=Math.floor(minute/20),part=Math.floor(minute/5);
 const standard={channel:channel+1,title:HOME_TV_CHANNELS[channel],gameDay:day,gameMinute:minute,clock,source:'IN-GAME · FICTIONAL',programId:'',program:'',detail:'',next:'',score:null};
 let p;
 if(channel===0){
  const i=mod(day+slot,sessions.length);p={programId:'studio-'+i,program:'Studio 808 · '+sessions[i],detail:'Original silent visual session',next:sessions[(i+1)%sessions.length]};
 }else if(channel===1){
  const i=mod(day+slot,community.length);p={programId:'community-'+i,program:community[i],detail:rain?'Game weather: rain':'Game weather: dry',next:community[(i+1)%community.length]};
 }else if(channel===2){
  const i=mod(day+slot,highlights.length);p={programId:'highlights-'+i,program:highlights[i],detail:'Original fictional recap',next:highlights[(i+1)%highlights.length]};
 }else if(channel===3){
  const filmSlot=Math.floor(minute/90),i=mod(day+filmSlot,films.length),elapsed=minute%90;
  const scene=Math.min(scenes.length-1,Math.floor(elapsed/23));
  p={programId:'movie-'+i+'-scene-'+scene,program:films[i],detail:scenes[scene]+' · '+elapsed+' / 90 min',next:films[(i+1)%films.length]};
 }else if(channel===4){
  const i=mod(day+part,headlines.length);
  p={programId:'news-'+day+'-'+part,program:headlines[i],detail:'Game weather: '+(rain?'rain':'dry')+' · fictional community bulletin',next:headlines[(i+1)%headlines.length]};
 }else{
  const fixture=Math.floor(minute/40),i=mod(day+fixture,matches.length),elapsed=minute%40;
  const [home,away]=matches[i],quarter=Math.floor(elapsed/10)+1;
  // Deterministic toy scoreboard: integer totals increase inside a fixture; never real scores or wagering.
  const homeScore=elapsed*2+Math.floor(elapsed/3),awayScore=elapsed*2-Math.floor(elapsed/5)+Math.floor(elapsed/4);
  p={programId:'sports-'+day+'-'+fixture,program:home+' vs '+away,detail:'Q'+quarter+' · simulated basketball · '+elapsed+' min',next:matches[(i+1)%matches.length].join(' vs '),
    score:{home,away,homeScore,awayScore,quarter,matchMinute:elapsed}};
 }
 const dialogue=channel===4?'TGG News. '+p.program+'. '+(rain?'Rain in our game world.':'Dry weather in our game world.'):
 channel===5?'On TGG Sports, '+p.score.home+' '+p.score.homeScore+', '+p.score.away+' '+p.score.awayScore+'. Quarter '+p.score.quarter+'.':
 channel===3?['We have a long road ahead.','The lights will lead us home.','Keep moving; the city is waiting.','Tomorrow is another beginning.'][mod(Math.floor((minute%90)/23),4)]:
 channel===0?'Welcome to Studio 808. Here is our original session update.':channel===1?'Welcome to our fictional Chester community bulletin.':'Here are today’s original TGG highlights.';
 return {...standard,...p,dialogue,revision:day+':'+minute+':'+channel+':'+Number(rain)};
}
export function tvGuide(raw={}){
 return HOME_TV_CHANNELS.map((_,channel)=>{
  const p=tvProgramAt(channel,raw);
  return {channel:p.channel,title:p.title,program:p.program,next:p.next};
 });
}
