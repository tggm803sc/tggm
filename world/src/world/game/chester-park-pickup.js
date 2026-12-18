import { STREETBALL_BOUNDS, STREETBALL_HOOPS } from '../streetball.js';

/** The rendered slab is flatter/wider than the simulation plane. Match the
 * painted sidelines and rims, not the outer concrete. Positive X is to
 * Jordan's right while the camera faces the home rim (negative court Z). */
export function chesterCourtLocal(x,z,{length,width}) {
  return {
    x: z/Math.abs(STREETBALL_HOOPS.home.z)*(length/2-1.70),
    z: -x/STREETBALL_BOUNDS.maxX*(width/2-.56),
  };
}

export function chesterBaseline(player,rim,portrait=false) {
  const back=portrait?5.4:4.35;
  const right=portrait?.08:.42;
  const lead=Math.max(-1.1,Math.min(1.1,(rim.z-player.z)*.21));
  return {
    position:{x:player.x+back,y:player.y+(portrait?3.18:2.7),z:player.z-right},
    target:{x:player.x-4,y:player.y+1.40,z:player.z+lead},
    hero:player, hoop:rim, fov:portrait?67:57,
  };
}

export function chesterCourtPad(pad) {
  const axis=index=>{
    const value=Math.max(-1,Math.min(1,Number(pad?.axes?.[index])||0));
    return Math.abs(value)>.16?value:0;
  };
  const pressed=index=>Boolean(pad?.buttons?.[index]?.pressed);
  return {
    x:axis(0), z:axis(1), shoot:pressed(2), pass:pressed(0),
    crossover:pressed(4), steal:pressed(5), back:pressed(1), menu:pressed(9),
    up:pressed(12)||axis(1)<-.65, down:pressed(13)||axis(1)>.65,
    left:pressed(14)||axis(0)<-.65,right:pressed(15)||axis(0)>.65,
  };
}
