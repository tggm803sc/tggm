import { STREETBALL_BOUNDS, STREETBALL_HOOPS } from '../streetball.js';

/** Project the simulation onto the physical paint, matching the actual rim.
 * Mirroring X keeps A/left and D/right intuitive in the baseline camera. */
export function courtLocalPoint(x,z,{length,width}) {
  return { x:z/Math.abs(STREETBALL_HOOPS.home.z)*(length/2-1.70),
    z:-x/STREETBALL_BOUNDS.maxX*(width/2-.56) };
}

export function courtWorldPoint(point,plan,height=0) {
  const local=courtLocalPoint(point.x,point.z,plan);
  const c=Math.cos(plan.turn),s=Math.sin(plan.turn);
  return {x:plan.x+local.x*c+local.z*s,y:plan.y+height,z:plan.z-local.x*s+local.z*c};
}

/** A low baseline camera stays behind Jordan and shades toward the rim
 * without reversing the control axis when possession changes. */
export function baselineCourtCamera(actor,plan,portrait=false) {
  const hero=courtWorldPoint(actor,plan);
  const hoop=courtWorldPoint(STREETBALL_HOOPS.home,plan,3.05);
  const forward={x:-Math.cos(plan.turn),z:Math.sin(plan.turn)};
  const right={x:-Math.sin(plan.turn),z:-Math.cos(plan.turn)};
  const back=portrait?5.4:4.35;
  const side=portrait?.08:.42;
  const towardHoop=(hoop.x-hero.x)*right.x+(hoop.z-hero.z)*right.z;
  const trim=Math.max(-1.1,Math.min(1.1,towardHoop*.21));
  return {
    position:{x:hero.x-forward.x*back+right.x*side,y:hero.y+(portrait?3.18:2.7),z:hero.z-forward.z*back+right.z*side},
    target:{x:hero.x+forward.x*4.0+right.x*trim,y:hero.y+1.4,z:hero.z+forward.z*4.0+right.z*trim},
    hero, hoop, heading:Math.atan2(forward.x,forward.z), fov:portrait?67:57,
  };
}

/** Gate a right-stick flick at a higher threshold than left-stick movement;
 * release through the neutral gate so one flick cannot repeat. */
export function courtPadInput(pad,wasFlick=false) {
  const axes=pad?.axes||[];
  const button=index=>!!pad?.buttons?.[index]?.pressed;
  const axis=value=>{
    const v=Math.max(-1,Math.min(1,Number(value)||0));
    return Math.abs(v)>.16 ? v : 0;
  };
  const flickForce=Math.hypot(axis(axes[2]),axis(axes[3]));
  const flickHeld=flickForce>(wasFlick?.34:.69);
  return {
    moveX:axis(axes[0]),moveZ:axis(axes[1]), shoot:button(2), pass:button(0),
    dribble:button(1)||(flickHeld&&!wasFlick), special:button(3),
    steal:button(6), exit:button(9), flickHeld,
  };
}
