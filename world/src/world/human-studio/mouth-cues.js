// Local signal cues, not a phoneme recognizer or a speech transcript.
export const QUIET_MOUTH=Object.freeze({open:0,round:0,spread:0,level:0});
export const MAX_JAW=.55;
const clamp=(n,max=1)=>Math.max(0,Math.min(max,Number.isFinite(n)?n:0));

export function sampleMouthSignal(time,spectrum,sampleRate=48000) {
  let energy=0;
  for(const value of time){
    const amplitude=(value-128)/128;
    energy+=amplitude*amplitude;
  }
  const rms=Math.sqrt(energy/Math.max(1,time.length));
  const weight=clamp((rms-.014)/.24);
  if(weight<=.005)return QUIET_MOUTH;
  let low=0, high=0, lowN=0, highN=0;
  for(let i=1;i<spectrum.length;i++){
    const hz=i*(sampleRate/2)/spectrum.length;
    if(hz<170)continue; // Do not use sub-bass to guess a mouth shape.
    if(hz>3900)break;
    const strength=clamp((spectrum[i]-35)/220);
    if(hz<1100){low+=strength;lowN++;}
    else {high+=strength;highN++;}
  }
  low/=Math.max(1,lowN); high/=Math.max(1,highN);
  const tilt=high/(high+low+.001);
  return {
    open:MAX_JAW*Math.pow(weight,.68),
    round:clamp((.62-tilt)*1.7)*weight*.76,
    spread:clamp((tilt-.33)*1.6)*weight*.72,
    level:weight,
  };
}

export function smoothMouthCues(previous=QUIET_MOUTH,next=QUIET_MOUTH,dt=0) {
  const stepped=Math.max(0,Math.min(.25,Number(dt)||0));
  const result={};
  for(const [key,max] of Object.entries({open:MAX_JAW,round:1,spread:1,level:1})){
    const current=clamp(previous[key],max),wanted=clamp(next[key],max);
    const amount=1-Math.exp(-stepped*(wanted>current?27:12));
    const value=current+(wanted-current)*amount;
    result[key]=value<.0005?0:value;
  }
  return result;
}
