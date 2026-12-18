/** Game-world transit fixtures, not an external timetable or surveyed routes.
 * All coordinates are the existing playable world scene's frame. */
const point = (x,z) => Object.freeze({x,z});
const stop = (id,name,x,z,curbX,curbZ) =>
  Object.freeze({ id,name,x,z,curb:point(curbX,curbZ) });

function straight(from,to) {
  const dx=to.x-from.x, dz=to.z-from.z;
  const heading=Math.atan2(dx,dz);
  return Object.freeze({length:Math.hypot(dx,dz),at:t=>({x:from.x+dx*t,z:from.z+dz*t,heading})});
}

// Arc tangent, not path chord: the physical route doesn't snap the cabin
// heading at each intersection or pivot a full-size bus across the curb.
function bend(cx,cz,radius,start,sweep) {
  return Object.freeze({
    length:Math.abs(sweep)*radius,
    at:t=>{
      const a=start+sweep*t, direction=Math.sign(sweep);
      return {x:cx+Math.cos(a)*radius,z:cz+Math.sin(a)*radius,
        heading:Math.atan2(-Math.sin(a)*direction,Math.cos(a)*direction)};
    },
  });
}

const RH_EAST=-33.4, RH_WEST=-37.55, RH_TURN_X=(RH_EAST+RH_WEST)/2;
const RH_R=(RH_EAST-RH_WEST)/2, RH_NORTH=585.7, RH_SOUTH=622.3;
const ROCK_HILL_STOPS=Object.freeze([
  stop('travel-center','Fuel & Go Center',RH_EAST,615.1,-31.85,615.0),
  stop('exit-82','Exit 82 North Approach',RH_WEST,589.7,-40.1,589.7),
]);
export const ROCK_HILL_BUS=Object.freeze({
  id:'rock-hill-local',label:'Rock Hill Local',scene:'scene-corridor',
  stops:ROCK_HILL_STOPS,
  legs:Object.freeze([
    Object.freeze([
      straight(ROCK_HILL_STOPS[0],point(RH_EAST,RH_SOUTH)),
      bend(RH_TURN_X,RH_SOUTH,RH_R,0,Math.PI),
      straight(point(RH_WEST,RH_SOUTH),ROCK_HILL_STOPS[1]),
    ]),
    Object.freeze([
      straight(ROCK_HILL_STOPS[1],point(RH_WEST,RH_NORTH)),
      bend(RH_TURN_X,RH_NORTH,RH_R,Math.PI,Math.PI),
      straight(point(RH_EAST,RH_NORTH),ROCK_HILL_STOPS[0]),
    ]),
  ]),
});

// The active lanes are on Studio Row, Meridian Avenue, 8th and West End.
// Radius stays within the intersections instead of turning into grass.
const CLT_W=-97, CLT_E=7.4, CLT_N=-98.2, CLT_S=-13, R=6.3;
const CHARLOTTE_STOPS=Object.freeze([
  stop('studio-row','Studio Row',-57,CLT_N,-57,-106.2),
  stop('meridian-avenue','Meridian Avenue',CLT_E,-55,14.1,-55),
  stop('eighth-street','8th Street',-44,CLT_S,-44,-7.9),
  stop('west-end','West End',CLT_W,-63,-102.35,-63),
]);
export const CHARLOTTE_BUS=Object.freeze({
  id:'charlotte-local',label:'Charlotte Local',scene:'scene-district',
  stops:CHARLOTTE_STOPS,
  legs:Object.freeze([
    Object.freeze([
      straight(CHARLOTTE_STOPS[0],point(CLT_E-R,CLT_N)),
      bend(CLT_E-R,CLT_N+R,R,-Math.PI/2,Math.PI/2),
      straight(point(CLT_E,CLT_N+R),CHARLOTTE_STOPS[1]),
    ]),
    Object.freeze([
      straight(CHARLOTTE_STOPS[1],point(CLT_E,CLT_S-R)),
      bend(CLT_E-R,CLT_S-R,R,0,Math.PI/2),
      straight(point(CLT_E-R,CLT_S),CHARLOTTE_STOPS[2]),
    ]),
    Object.freeze([
      straight(CHARLOTTE_STOPS[2],point(CLT_W+R,CLT_S)),
      bend(CLT_W+R,CLT_S-R,R,Math.PI/2,Math.PI/2),
      straight(point(CLT_W,CLT_S-R),CHARLOTTE_STOPS[3]),
    ]),
    Object.freeze([
      straight(CHARLOTTE_STOPS[3],point(CLT_W,CLT_N+R)),
      bend(CLT_W+R,CLT_N+R,R,Math.PI,Math.PI/2),
      straight(point(CLT_W+R,CLT_N),CHARLOTTE_STOPS[0]),
    ]),
  ]),
});
export const CAROLINAS_LOCAL_BUSES=Object.freeze([ROCK_HILL_BUS,CHARLOTTE_BUS]);

export function localBusRouteForScene(id) {
  return CAROLINAS_LOCAL_BUSES.find(route=>route.scene===id) || null;
}
