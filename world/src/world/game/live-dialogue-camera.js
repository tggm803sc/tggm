import { resolveCameraCollision } from './vehicle-camera.js';

const point = value => value && [value.x, value.y, value.z].every(Number.isFinite);
const lerp = (a,b,t) => a+(b-a)*t;
const planar = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

/** Frame the actual actors on their current floor. Hold one screen side unless a
 * wall forces the alternate; if neither face has a clear view, retain gameplay
 * framing rather than put the camera inside a wall or teleport either actor. */
export function liveDialogueShot({ listener, speaker, colliders = [], side = 1,
  age = 0, portrait = false, playerSpeaking = false } = {}) {
  if (!point(listener)||!point(speaker)) return null;
  const gap=planar(listener,speaker);
  if(gap<.42||gap>4.4) return null;
  const subject=playerSpeaking?listener:speaker;
  const partner=playerSpeaking?speaker:listener;
  const dx=(speaker.x-listener.x)/gap,dz=(speaker.z-listener.z)/gap;
  const mid={x:lerp(listener.x,speaker.x,.5),z:lerp(listener.z,speaker.z,.5)};
  const both=age>=1.85&&age<3.45;
  const close=age>=3.45;
  const framing=both?.5:close?.92:.76;
  const fov=portrait?(both?68:close?55:60):(both?53:close?42:46);
  const aim={x:lerp(partner.x,subject.x,framing),y:lerp(partner.y,subject.y,framing)-(both?.13:.09),
    z:lerp(partner.z,subject.z,framing)};
  const frame=sign=>{
    const lateral=both?Math.max(1.62,gap*(portrait?1.54:1.16)):portrait?.91:.77;
    const back=(both?gap*.20:close?gap*.12+.43:gap*.50+.65)*(playerSpeaking?-1:1);
    const lens={x:mid.x-dx*back+dz*lateral*sign,y:Math.max(listener.y,speaker.y)+.16,
      z:mid.z-dz*back-dx*lateral*sign};
    const pos=resolveCameraCollision(aim,lens,colliders);
    if(planar(pos,aim)<.76||planar(pos,listener)<.55||planar(pos,speaker)<.63) return null;
    if(resolveCameraCollision(subject,pos,colliders).fraction<.94) return null;
    if(both&&resolveCameraCollision(partner,pos,colliders).fraction<.94) return null;
    return {position:pos,aim,fov,side:sign,kind:both?'two-shot':close?'reaction-close':playerSpeaking?'reverse-shoulder':'over-the-shoulder'};
  };
  return frame(side<0?-1:1)??frame(side<0?1:-1);
}

export function dialogueGestures({age=0, duration=4, speaking=false, reduced=false, expression=''}={}) {
  if(reduced) return {nod:0, jaw:0, lip:false, shoulder:0};
  const t=Math.max(0,age);
  const envelope=Math.min(1,t*5,Math.max(0,(duration-t)*4));
  const nod=(!speaking&&t>1.1&&t<1.95)?Math.sin((t-1.1)/.85*Math.PI)*.11
    :speaking?Math.sin(t*5)*.028:0;
  const lip=speaking&&t<duration-.32;
  const emphatic=/pitch|focus|excit|firm|confiden|challenge/i.test(expression);
  const shoulder=speaking?Math.sin(t*3.2)*envelope*(emphatic?.095:.045):0;
  return {shoulder,nod:nod*envelope,jaw:lip?(Math.sin(t*13)*.5+.5)*.14*envelope:0,lip};
}
