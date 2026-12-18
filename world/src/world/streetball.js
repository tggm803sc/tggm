/** Deterministic street pickup rules on a two-basket court. Coordinates are
 * metres in the court's own plane, independent of the surrounding district. */
export const STREETBALL_COURTS = Object.freeze({
  chester: Object.freeze({ id: 'chester', label: 'Chester Outdoor Court', targetScore: 7 }),
  'west-end': Object.freeze({ id: 'west-end', label: 'West End Outdoor Court', targetScore: 7 }),
});
export const STREETBALL_BOUNDS = Object.freeze({ minX: -7.5, maxX: 7.5, minZ: -14, maxZ: 14 });
export const STREETBALL_HOOPS = Object.freeze({ home: Object.freeze({ x: 0, z: -12.7 }), away: Object.freeze({ x: 0, z: 12.7 }) });
export const STREETBALL_BADGES = Object.freeze({
  'corner-specialist': 'Corner Specialist',
  'ankle-breaker': 'Ankle Breaker',
  'floor-general': 'Floor General',
});
// Credits are fictional save-game cash, never a real-money stake.
export const STREETBALL_ENTRY_CASH = 25;
const validMatchId = id => typeof id === 'string' && id.length > 0 && id.length <= 96;
const SHOT_CLOCK = 14;
const MATCH_CLOCK = 100;
const SHOT_CHARGE = 0.95;
const REBOUND_WINDOW = 1.28;
const REBOUND_REACH = 1.55;
const STEP_BACK_DISTANCE = 1.28;
const STEP_BACK_SECONDS = 0.26;
const MAX_REP = 9999;
const CARRY_TIME = 180;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const counter = (n, max = MAX_REP) => Math.floor(clamp(finite(n), 0, max));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const opposite = (team) => team === 'home' ? 'away' : 'home';
const own = (obj, key) => Object.hasOwn(obj, key);
const point = (x, z) => ({ x, z });
const actorFor = (g, id) => g.actors.find((a) => a.id === id);
const hoopFor = (team) => STREETBALL_HOOPS[team];
const direction = (team) => team === 'home' ? -1 : 1;
const event = (g, kind, message) => { g.lastEvent = { kind, message }; };
const courtPoint = (a) => point(
  clamp(a.x, STREETBALL_BOUNDS.minX + 0.35, STREETBALL_BOUNDS.maxX - 0.35),
  clamp(a.z, STREETBALL_BOUNDS.minZ + 0.35, STREETBALL_BOUNDS.maxZ - 0.35),
);
const position = (a, x, z) => Object.assign(a, courtPoint(point(x, z)));
const makeShot = () => ({ active: false, meter: 0, sweetSpot: 0.66, sweetWidth: 0.13 });
const makeStats = () => ({ shots: 0, makes: 0, cornerMakes: 0, passes: 0, assists: 0, breakers: 0, steals: 0, defensiveStops: 0, rebounds: 0 });
const START = [[0, 0], [-5, -4], [5, -4]];
const DEFEND = [[0, -4.6], [-4, -7], [4, -7]];

function roll(g) {
  g.random = (Math.imul(g.random, 1664525) + 1013904223) >>> 0;
  return g.random / 4294967296;
}

function ballAt(g, a) {
  g.ball = { ownerId: a.id, x: a.x, z: a.z, height: 0.65 };
}

function newPossession(g, team) {
  g.possession = team;
  g.possessionClock = SHOT_CLOCK;
  g.elapsedPossession = 0;
  g.assist = null;
  g.shot = makeShot();
  g.flight = null;
  g.rebound = null;
  g.stepBack = null;
  for (const a of g.actors) {
    const [x, z] = (a.team === team ? START : DEFEND)[a.slot];
    position(a, x, z * (team === 'home' ? 1 : -1));
    a.stun = 0;
    a.actionTime = a.slot * 0.13 + 0.12;
  }
  ballAt(g, actorFor(g, g.teams[team][0]));
}

export function createStreetballGame({ courtId = 'chester', mode = '1v1', seed = Date.now(), id, crewGuest } = {}) {
  if (!own(STREETBALL_COURTS, courtId)) throw new RangeError('Unknown streetball court');
  if (mode !== '1v1' && mode !== '3v3') throw new RangeError('Unknown pickup format');
  const random = Math.floor(finite(seed, 1)) >>> 0;
  const count = mode === '1v1' ? 1 : 3;
  const guest=mode==='3v3' && courtId==='west-end' && typeof crewGuest?.id==='string' && /^[a-z]+-[a-z]+$/.test(crewGuest?.contactId)
    ? {...crewGuest} : null;
  const teams = {
    home: Array.from({ length: count }, (_, i) => i === 0 ? 'jordan' : i===1 && guest ? guest.contactId : `home-${i}`),
    away: Array.from({ length: count }, (_, i) => `away-${i}`),
  };
  const g = {
    id: typeof id === 'string' && id.length > 0 ? id : `${courtId}:${mode}:${random.toString(36)}`,
    courtId, mode, random, teams,
    ...(guest ? {crewGuest:guest} : {}),
    actors: ['home', 'away'].flatMap((team) => teams[team].map((actorId, slot) => ({
      id: actorId, team, slot, x: 0, z: 0, stun: 0, actionTime: 0,
    }))),
    playerId: 'jordan', ball: null, score: { home: 0, away: 0 }, possession: 'home',
    phase: 'playing', clock: MATCH_CLOCK, possessionClock: SHOT_CLOCK, elapsedPossession: 0, overtime: false,
    stamina: 1, dribbleCooldown: 0, stealCooldown: 0,
    shot: makeShot(), flight: null, rebound:null, stepBack:null, playerGesture:null, lastShotResult:null,
    assist: null, stats: makeStats(), held: {}, result: null,
    lastEvent: { kind: 'tipoff', message: 'Your ball. Find an open look.' },
  };
  newPossession(g, 'home');
  return g;
}

function moveToward(a, target, maxMove) {
  const d = distance(a, target);
  if (d > 0.01) {
    const stride = Math.min(1, maxMove / d);
    position(a, a.x + (target.x - a.x) * stride, a.z + (target.z - a.z) * stride);
  }
}

function defenders(g, a) {
  return g.actors.filter((d) => d.team !== a.team && d.stun <= 0);
}

function contest(g, a) {
  return Math.max(0, ...defenders(g, a).map((d) => 1 - distance(a, d) / 2.25));
}

function isCorner(a) {
  return Math.abs(a.x) >= 5.15 && direction(a.team) * a.z >= 9;
}

function beginShot(g, shooter, meter, style = null) {
  const target = hoopFor(shooter.team);
  const distanceToRim = distance(shooter, target);
  const pressure = contest(g, shooter);
  const corner = isCorner(shooter);
  const timing = 1 - clamp(Math.abs(meter - g.shot.sweetSpot) / 0.33, 0, 1);
  const stretch = clamp((distanceToRim - 3) / 13, 0, 1);
  const green = Math.abs(meter - g.shot.sweetSpot) <= 0.07;
  const chance = clamp(0.15 + timing * 0.76 - stretch * 0.38 - pressure * 0.46, 0.025, 0.97);
  const made = (green && distanceToRim < 8 && pressure < 0.28) || roll(g) < chance;
  const points = corner || distanceToRim >= 6.75 ? 2 : 1;
  const from = point(shooter.x, shooter.z);
  g.flight = {
    kind: 'shot', shooterId: shooter.id, team: shooter.team, from, to: target,
    remaining: 0.65, duration: 0.65, made, points, corner, style,
  };
  g.ball = { ownerId: null, ...from, height: 1.2 };
  g.shot = makeShot();
  if (shooter.id === g.playerId) g.stats.shots += 1;
  event(g, 'shot', style==='step-back' ? 'Step-back jumper · shot up.' :
    shooter.id === g.playerId && green ? 'Green release!' : pressure >= 0.55 ? 'Contested shot.' : 'Shot up.');
}

function finish(g) {
  const winner = g.score.home === g.score.away ? null : g.score.home > g.score.away ? 'home' : 'away';
  g.phase = 'finished';
  g.shot = makeShot();
  g.result = {
    winner, won: winner === 'home', score: { ...g.score }, stats: { ...g.stats }, stamina: g.stamina,
  };
  event(g, 'final', winner === 'home' ? 'Jordan wins!' : winner === 'away' ? 'Away team wins.' : 'Pickup ends in a draw.');
}

function checkClock(g) {
  const target = STREETBALL_COURTS[g.courtId].targetScore;
  if ((Math.max(g.score.home, g.score.away) >= target || g.overtime) && g.score.home !== g.score.away) {
    finish(g);
  } else if (g.clock <= 0) {
    if (g.score.home === g.score.away && !g.overtime) {
      g.overtime = true;
      g.clock = 16;
      event(g, 'overtime', 'Tied. Next basket wins!');
    } else {
      finish(g);
    }
  }
}

function resolveShot(g, shot, manualRebound) {
  // A made basket can also end the match and replace lastEvent with 'final'.
  // Keep the verified result separate, once per resolved shot, for haptics.
  g.lastShotResult={shooterId:shot.shooterId,team:shot.team,made:shot.made,points:shot.made?shot.points:0};
  if (shot.made) {
    g.score[shot.team] += shot.points;
    if (shot.shooterId === g.playerId) {
      g.stats.makes += 1;
      if (shot.corner) g.stats.cornerMakes += 1;
    }
    if (shot.team === 'home' && g.assist?.toId === shot.shooterId && g.assist.until >= g.elapsedPossession) {
      g.stats.assists += 1;
    }
    event(g, 'basket', `${shot.team === 'away' ? 'Away hits' : 'Bucket'} · +${shot.points}`);
  } else if(manualRebound&&g.clock>0){
    // The missed shot caroms inward onto the painted court, never into the
    // back wall or the next court. A loose ball has no invisible owner.
    const rim=hoopFor(shot.team);
    const side=shot.from.x<0?-1:1;
    const x=side*(.68+roll(g)*.66);
    const landing=courtPoint({x,z:rim.z-direction(shot.team)*(1.28+roll(g)*.68)});
    g.rebound={from:rim,to:landing,elapsed:0,shotTeam:shot.team};
    g.assist=null;
    g.shot=makeShot();
    g.ball={ownerId:null,...rim,height:3.05};
    event(g,'miss','Off the rim · move under the ball and press A to rebound.');
    return;
  } else {
    if (shot.team === 'away') g.stats.defensiveStops += 1;
    event(g, 'miss', shot.team === 'away' ? 'Defensive rebound · your ball.' : 'Miss · away rebound.');
  }
  // Keyboard and touch still check the ball automatically on a miss.
  newPossession(g, opposite(shot.team));
  checkClock(g);
}

function gatherRebound(g, winner){
  const defending=winner.team!==g.rebound.shotTeam;
  if(winner.id===g.playerId)g.stats.rebounds+=1;
  if(defending&&winner.team==='home')g.stats.defensiveStops+=1;
  g.possession=winner.team;
  g.possessionClock=SHOT_CLOCK;
  g.elapsedPossession=0;
  g.rebound=null;
  g.shot=makeShot();
  winner.actionTime=.25;
  ballAt(g,winner);
  event(g,'rebound',winner.id===g.playerId?`${defending?'Defensive':'Offensive'} rebound · you have the ball.`:
    winner.team==='home'?'Your teammate grabs the rebound.':'Away grabs the rebound.');
}

function updateRebound(g,keys,dt){
  const loose=g.rebound;
  loose.elapsed+=dt;
  const carom=clamp(loose.elapsed/.46,0,1);
  const bounce=loose.elapsed<.46?0:Math.abs(Math.sin((loose.elapsed-.46)*8))*
    .62*Math.max(0,1-(loose.elapsed-.46)/.84);
  g.ball={ownerId:null,x:loose.from.x+(loose.to.x-loose.from.x)*carom,
    z:loose.from.z+(loose.to.z-loose.from.z)*carom,height:3.05-2.82*carom+bounce};
  let jordan=actorFor(g,g.playerId);
  if(keys.rebound&&!g.held.rebound){
    g.playerGesture={kind:'rebound',remaining:.39,duration:.39};
    event(g,'jump','Jordan jumps for the rebound.');
  }
  // The press starts a short reach, so a good jump slightly before the ball
  // falls into range is useful; holding A cannot restart the jump.
  if(g.playerGesture?.kind==='rebound'&&g.playerGesture.remaining>.10&&
      g.ball.height<=2.76&&distance(jordan,g.ball)<=REBOUND_REACH){
    gatherRebound(g,jordan);
    return;
  }
  const others=g.actors.filter(a=>a.id!==g.playerId);
  others.forEach(a=>{if(a.stun<=0)moveToward(a,loose.to,dt*3.45);});
  const winner=nearest(others.filter(a=>a.stun<=0),g.ball)||nearest(others,g.ball);
  if(winner&&(loose.elapsed>=REBOUND_WINDOW||loose.elapsed>.76&&distance(winner,g.ball)<.82))gatherRebound(g,winner);
}

function beginPass(g, passer, receiver) {
  const from = point(passer.x, passer.z);
  const duration = clamp(distance(passer, receiver) / 24, 0.17, 0.55);
  g.flight = {
    kind: 'pass', fromId: passer.id, toId: receiver.id, team: passer.team,
    from, to: point(receiver.x, receiver.z), duration, remaining: duration,
  };
  g.ball = { ownerId: null, ...from, height: 0.8 };
  g.shot = makeShot();
  if (passer.id === g.playerId) g.stats.passes += 1;
  event(g, 'pass', passer.id === g.playerId ? 'Pass to teammate.' : 'Quick pass.');
}

function nearest(list, target) {
  return list.reduce((best, a) => (best && distance(best, target) <= distance(a, target) ? best : a), null);
}

function updateFlight(g, dt, manualRebound) {
  const flight = g.flight;
  flight.remaining = Math.max(0, flight.remaining - dt);
  const t = 1 - flight.remaining / flight.duration;
  g.ball = {
    ownerId: null,
    x: flight.from.x + (flight.to.x - flight.from.x) * t,
    z: flight.from.z + (flight.to.z - flight.from.z) * t,
    height: (flight.kind === 'shot' ? 1.14 + 1.91 * t : 0.75) + Math.sin(Math.PI * t) * (flight.kind === 'shot' ? 4 : 0.55),
  };
  if (flight.remaining > 0) return;
  g.flight = null;
  if (flight.kind === 'shot') return resolveShot(g, flight, manualRebound);
  const receiver = actorFor(g, flight.toId);
  const interceptor = nearest(defenders(g, receiver), flight.to);
  if (interceptor && distance(interceptor, flight.to) < 0.85) {
    if (interceptor.id === g.playerId) g.stats.steals += 1;
    newPossession(g, opposite(flight.team));
    event(g, 'intercept', flight.team === 'away' ? 'Pass picked off · your ball.' : 'Away jumps the passing lane.');
  } else {
    if (flight.fromId === g.playerId) g.assist = { toId: receiver.id, until: g.elapsedPossession + 4 };
    receiver.actionTime = 0.22;
    ballAt(g, receiver);
    event(g, 'catch', receiver.id === g.playerId ? 'Jordan catches the pass.' : 'Clean catch.');
  }
}

function attackAI(g, a, dt) {
  const goal = hoopFor(a.team);
  const withBall = a.id === g.ball.ownerId;
  const spacing = a.slot === 1 ? -5.8 : a.slot === 2 ? 5.8 : (g.elapsedPossession % 4 > 2 ? -3.9 : 3.9);
  if (!withBall) {
    const receiving = g.flight?.kind === 'pass' && g.flight.toId === a.id;
    if (!receiving) moveToward(a, point(spacing, goal.z - direction(a.team) * (a.slot === 0 ? 5.5 : 2.25)), 2.8 * dt);
    return;
  }

  const room = 1 - contest(g, a);
  const range = distance(a, goal);
  const teammate = g.actors.filter((b) => b.team === a.team && b.id !== a.id)
    .sort((b, c) => (contest(g, b) - contest(g, c)) || (distance(b, goal) - distance(c, goal)))[0];
  if (a.actionTime <= 0) {
    if (teammate && room < 0.32 && contest(g, teammate) < 0.35 && g.possessionClock > 4 && roll(g) < 0.52) {
      return beginPass(g, a, teammate);
    }
    if ((range < 4.2 && room > 0.25) || (range < 7.5 && room > 0.64 && g.elapsedPossession > 3) || g.possessionClock <= 1.5) {
      const accuracy = a.team === 'away' ? 0.29 : 0.22;
      return beginShot(g, a, g.shot.sweetSpot + (roll(g) - 0.5) * accuracy);
    }
    a.actionTime = 0.26;
  }
  const lane = (a.slot === 1 ? -2.9 : a.slot === 2 ? 2.9 : Math.sin(g.elapsedPossession * 1.8) * 2.9);
  moveToward(a, point(lane, goal.z - direction(a.team) * 2.6), (g.mode === '3v3' ? 3.25 : 3.1) * dt);
}

function defendAI(g, a, dt) {
  const targets = g.actors.filter((b) => b.team !== a.team);
  const handler = actorFor(g, g.ball.ownerId);
  // Match up by position, with the slot-0 defender shading the current handler.
  const target = (a.slot === 0 ? handler : targets[a.slot]) ?? targets[a.slot] ?? targets[0];
  const basket = hoopFor(target.team);
  const d = Math.max(0.01, distance(target, basket));
  const gap = a.slot === 0 ? 1.4 : 1.75;
  const x = target.x + (basket.x - target.x) / d * gap;
  const z = target.z + (basket.z - target.z) / d * gap;
  moveToward(a, point(x, z), (g.mode === '3v3' ? 3.1 : 3.2) * dt);
}

export function streetballPadContext(game){
  if(typeof game==='string')return {possession:game,shoot:game==='home',stepBack:game==='home',rebound:false};
  const possession=game?.possession;
  const onBall=game?.phase==='playing'&&game?.ball?.ownerId===game.playerId;
  const free=onBall&&!game?.flight&&!game?.rebound&&!game?.stepBack;
  return {possession,shoot:Boolean(free),stepBack:Boolean(free&&!game.shot?.active),
    rebound:Boolean(game?.rebound)};
}

function playerAction(g, keys, dt) {
  const jordan = actorFor(g, g.playerId);
  const size = Math.hypot(keys.moveX, keys.moveZ);
  const onBall = g.ball.ownerId === jordan.id;
  if(keys.cancelShoot){g.shot=makeShot();}
  if(g.stepBack){
    if(!onBall||g.flight){g.stepBack=null;return;}
    const move=g.stepBack;
    move.elapsed+=dt;
    const t=clamp(move.elapsed/STEP_BACK_SECONDS,0,1), ease=t*t*(3-2*t);
    position(jordan,move.from.x+(move.to.x-move.from.x)*ease,move.from.z+(move.to.z-move.from.z)*ease);
    if(t===1){
      g.stepBack=null;
      g.playerGesture={kind:'step-back',remaining:.46,duration:.46};
      const timing=g.shot.sweetSpot+(roll(g)-.5)*(.20+(1-g.stamina)*.20);
      return beginShot(g,jordan,timing,'step-back');
    }
    return;
  }
  if(keys.stepBack&&!g.held.stepBack&&!keys.shoot&&onBall&&!g.flight&&!g.shot.active&&g.possessionClock>.28&&g.stamina>=.23){
    const rim=hoopFor(jordan.team), length=Math.max(.01,distance(jordan,rim));
    const from=point(jordan.x,jordan.z);
    const dx=(from.x-rim.x)/length,dz=(from.z-rim.z)/length;
    const to=courtPoint(point(from.x+dx*STEP_BACK_DISTANCE,from.z+dz*STEP_BACK_DISTANCE));
    if(distance(from,to)>=.42){
      g.stamina=Math.max(.15,g.stamina-.052);
      g.stepBack={from,to,elapsed:0};
      event(g,'step-back','Create space · step-back jumper.');
      return;
    }
  }
  if (size > 0.02) {
    const speed = (onBall ? 4.65 : 5.15) * (0.82 + g.stamina * 0.18) * (g.shot.active ? 0.75 : 1);
    const step = speed * dt / Math.max(1, size);
    position(jordan, jordan.x + keys.moveX * step, jordan.z + keys.moveZ * step);
  }
  g.stamina = clamp(g.stamina + dt * (size > 0.72 ? -0.0028 : 0.0045), 0.15, 1);
  if(g.rebound)return;

  if (keys.dribble && !g.held.dribble && onBall && g.dribbleCooldown <= 0) {
    g.dribbleCooldown = 1;
    g.stamina = Math.max(0.15, g.stamina - 0.036);
    const defender = nearest(defenders(g, jordan), jordan);
    if (size > 0.15 && defender && distance(jordan, defender) < 2.25) {
      defender.stun = 0.8;
      position(jordan, jordan.x + keys.moveX * 0.52, jordan.z + keys.moveZ * 0.52);
      g.stats.breakers += 1;
      event(g, 'breaker', 'Crossover · defender lost a step!');
    } else {
      event(g, 'dribble', 'Change of pace.');
    }
  }

  if (keys.steal && !g.held.steal && g.possession === 'away' && g.stealCooldown <= 0) {
    g.stealCooldown = 1.15;
    const rival = actorFor(g, g.ball.ownerId);
    if (rival && distance(jordan, rival) < 1.16 && roll(g) < 0.75) {
      g.stats.steals += 1;
      g.stats.defensiveStops += 1;
      newPossession(g, 'home');
      return event(g, 'steal', 'Clean steal · your ball.');
    }
    event(g, 'reach', 'Too far from the ball.');
  }

  if (keys.pass && !g.held.pass && g.possession === 'home' && !g.flight) {
    if (onBall && g.mode === '3v3') {
      const aim = size > 0.15 ? { x: keys.moveX / size, z: keys.moveZ / size } : null;
      const advantage = (a) => {
        const directionMatch = aim ? ((a.x - jordan.x) * aim.x + (a.z - jordan.z) * aim.z) / Math.max(1, distance(a, jordan)) : 0;
        return directionMatch * 2 - contest(g, a) * 2 - distance(a, hoopFor(a.team)) * 0.045;
      };
      const target = g.actors.filter((a) => a.team === 'home' && a.id !== jordan.id).sort((a, b) => advantage(b) - advantage(a))[0];
      return beginPass(g, jordan, target);
    }
    const owner = actorFor(g, g.ball.ownerId);
    if (owner && owner.id !== jordan.id) return beginPass(g, owner, jordan);
  }

  if (onBall && !g.flight) {
    if (keys.shoot && !g.held.shoot) g.shot = { ...makeShot(), active: true };
    if (keys.shoot && g.shot.active) g.shot.meter = Math.min(1, g.shot.meter + dt / SHOT_CHARGE);
    if (!keys.shoot && g.held.shoot && g.shot.active) beginShot(g, jordan, g.shot.meter);
  } else {
    g.shot = makeShot();
  }
}

function frame(g, keys, dt) {
  g.clock = Math.max(0, g.clock - dt);
  g.possessionClock = Math.max(0, g.possessionClock - dt);
  g.elapsedPossession += dt;
  g.dribbleCooldown = Math.max(0, g.dribbleCooldown - dt);
  g.stealCooldown = Math.max(0, g.stealCooldown - dt);
  if(g.playerGesture){
    g.playerGesture.remaining=Math.max(0,g.playerGesture.remaining-dt);
    if(!g.playerGesture.remaining)g.playerGesture=null;
  }
  for (const a of g.actors) {
    a.stun = Math.max(0, a.stun - dt);
    a.actionTime = Math.max(0, a.actionTime - dt);
  }
  playerAction(g, keys, dt);
  if(g.rebound){
    if(g.clock>0)updateRebound(g,keys,dt);
    else checkClock(g);
    g.held=keys;
    return;
  }
  g.held = keys;
  for (const a of g.actors) {
    if (a.id === g.playerId || a.stun > 0) continue;
    if (a.team === g.possession) {
      if (!g.flight || g.ball.ownerId !== a.id) attackAI(g, a, dt);
    } else defendAI(g, a, dt);
  }
  if (g.flight) {
    updateFlight(g, dt, keys.manualRebound);
  } else {
    const owner = actorFor(g, g.ball.ownerId);
    if (owner) ballAt(g, owner);
  }
  if (!g.flight && !g.rebound && g.possessionClock <= 0 && g.phase !== 'finished') {
    if (g.possession === 'away') g.stats.defensiveStops += 1;
    newPossession(g, opposite(g.possession));
    event(g, 'violation', g.possession === 'home' ? 'Away shot-clock violation · your ball.' : 'Shot-clock violation · away ball.');
  }
  // A shot legally in the air at the horn counts; a pending pass does not.
  if (g.phase !== 'finished' && g.flight?.kind !== 'shot') checkClock(g);
}

/** Pure transition. Direction is in court coordinates; hold and release Shoot.
 * A capped timestep keeps tab resumption from fast-forwarding the match. */
export function stepStreetballGame(state, input = {}, deltaSeconds = 1 / 60) {
  if (!state || state.phase !== 'playing') return state;
  const dt = clamp(finite(deltaSeconds), 0, 0.25);
  if (dt === 0) return state;
  const keys = {
    moveX: clamp(finite(input.moveX), -1, 1),
    moveZ: clamp(finite(input.moveZ), -1, 1),
    shoot: Boolean(input.shoot), pass: Boolean(input.pass),
    dribble: Boolean(input.dribble), steal: Boolean(input.steal),
    rebound:Boolean(input.rebound),stepBack:Boolean(input.stepBack),manualRebound:Boolean(input.manualRebound),
    cancelShoot:Boolean(input.cancelShoot),
  };
  const g = {
    ...state, actors: state.actors.map((a) => ({ ...a })), score: { ...state.score },
    stats: { ...state.stats }, shot: { ...state.shot },
    flight: state.flight ? { ...state.flight } : null,
    rebound:state.rebound?{...state.rebound}:null,
    stepBack:state.stepBack?{...state.stepBack}:null,
    playerGesture:state.playerGesture?{...state.playerGesture}:null,
  };
  // Sub-stepping prevents brief input events being applied repeatedly.
  const count = Math.ceil(dt / 0.025);
  for (let i = 0; i < count && g.phase === 'playing'; i += 1) frame(g, keys, dt / count);
  return g;
}

function carryover(raw) {
  const remainingSeconds = clamp(finite(raw?.remainingSeconds), 0, CARRY_TIME);
  return {
    remainingSeconds,
    staminaMultiplier: remainingSeconds > 0 ? clamp(finite(raw?.staminaMultiplier, 1), 0.94, 1.06) : 1,
    agilityMultiplier: remainingSeconds > 0 ? clamp(finite(raw?.agilityMultiplier, 1), 0.98, 1.07) : 1,
  };
}

export function readStreetball(save) {
  const raw = save?.world?.streetball;
  return {
    rep: counter(raw?.rep),
    games: counter(raw?.games, Number.MAX_SAFE_INTEGER),
    wins: counter(raw?.wins, Number.MAX_SAFE_INTEGER),
    badges: Object.keys(STREETBALL_BADGES).filter((name) => Array.isArray(raw?.badges) && raw.badges.includes(name)),
    stats: {
      shots: counter(raw?.stats?.shots, Number.MAX_SAFE_INTEGER),
      makes: counter(raw?.stats?.makes, Number.MAX_SAFE_INTEGER),
      cornerMakes: counter(raw?.stats?.cornerMakes, Number.MAX_SAFE_INTEGER),
      assists: counter(raw?.stats?.assists, Number.MAX_SAFE_INTEGER),
      breakers: counter(raw?.stats?.breakers, Number.MAX_SAFE_INTEGER),
      steals: counter(raw?.stats?.steals, Number.MAX_SAFE_INTEGER),
    },
    settled: Array.isArray(raw?.settled) ? [...new Set(raw.settled.filter((id) => typeof id === 'string' && id.length <= 96))] : [],
    carryover: carryover(raw?.carryover),
  };
}

export function streetballCarryover(save) {
  return carryover(save?.world?.streetball?.carryover);
}

/** Only tick this during free-roam. No snapshot write when inactive. */
export function tickStreetballCarryover(save, seconds) {
  const current = streetballCarryover(save);
  if (current.remainingSeconds === 0 || !(seconds > 0) || !Number.isFinite(seconds)) return save;
  const next = carryover({ ...current, remainingSeconds: Math.max(0, current.remainingSeconds - seconds) });
  return { ...save, world: { ...save.world, streetball: { ...save.world.streetball, carryover: next } } };
}

/** Reserve a single non-refundable entry in the canonical career wallet.
 * The first committed match ID owns the escrow. An abandoned match is not
 * resumable; starting a new paid match supersedes its unclaimed payout.
 */
export function reserveStreetballStake(save, game) {
  const valid = save?.world && game?.phase === 'playing' && game.mode === '3v3' &&
    own(STREETBALL_COURTS, game.courtId) && validMatchId(game.id);
  if (!valid) return { ok:false, save, reason:'Entry is only available for a new 3v3 match.' };
  const state = readStreetball(save);
  if (state.settled.includes(game.id)) return { ok:false, save, reason:'That match is already settled.' };
  const old = save.world.streetball?.paidEntry;
  if (old?.id === game.id && old.courtId === game.courtId) return { ok:true, save, cost:0 };
  const cash = finite(save.profile?.cash);
  if (cash < STREETBALL_ENTRY_CASH) return { ok:false, save, reason:'Not enough game cash. Free pickup is still open.' };
  return {
    ok:true, cost:STREETBALL_ENTRY_CASH,
    save:{ ...save, profile:{ ...save.profile,cash:cash-STREETBALL_ENTRY_CASH },
      world:{ ...save.world,streetball:{ ...save.world.streetball,
        paidEntry:{ id:game.id,courtId:game.courtId } } } },
  };
}

export function settleStreetballGame(save, game) {
  if (!save?.world || game?.phase !== 'finished' || !game.result || !own(STREETBALL_COURTS, game.courtId) ||
      !validMatchId(game.id)) {
    return { ok: false, save, already: false, unlocked: [] };
  }
  const next = readStreetball(save);
  if (next.settled.includes(game.id)) return { ok: true, save, already: true, unlocked: [] };
  next.settled.push(game.id);
  const result = game.result;
  const played = counter(result.stats?.shots, 100) + counter(result.stats?.passes, 100) +
    counter(result.stats?.breakers, 100) + counter(result.stats?.steals, 100) > 0;
  next.games += 1;
  if (result.won && played) next.wins += 1;
  if (played) next.rep = clamp(next.rep + (result.won ? 6 : 2), 0, MAX_REP);
  for (const name of Object.keys(next.stats)) next.stats[name] += counter(result.stats?.[name], 100);
  const thresholds = { 'corner-specialist': ['cornerMakes', 2], 'ankle-breaker': ['breakers', 3], 'floor-general': ['assists', 2] };
  const unlocked = Object.keys(thresholds).filter((badge) => {
    const [stat, threshold] = thresholds[badge];
    return !next.badges.includes(badge) && next.stats[stat] >= threshold;
  });
  next.badges.push(...unlocked);
  if (played) {
    // Training is temporary and bounded; a tired finish slightly reduces
    // stamina until the player recovers. Don’t stack buffs between games.
    const energy = clamp(finite(result.stamina, 1), 0, 1);
    next.carryover = carryover({
      remainingSeconds: CARRY_TIME,
      staminaMultiplier: 0.94 + 0.12 * energy,
      agilityMultiplier: result.won ? 1.07 : 1.035,
    });
  }
  const previous = save.world.streetball;
  const entry = previous?.paidEntry;
  const paid = game.mode === '3v3' && entry?.id === game.id && entry.courtId === game.courtId;
  // A draw returns the entry; a played win pays the two-team game-cash pot.
  const cashPayout = paid ? played && result.won ? STREETBALL_ENTRY_CASH*2
    : result.winner === null ? STREETBALL_ENTRY_CASH : 0 : 0;
  const streetball = { ...previous, ...next };
  if (paid) delete streetball.paidEntry;
  const world = { ...save.world, streetball };
  const profile = cashPayout ? { ...save.profile, cash:finite(save.profile?.cash)+cashPayout } : save.profile;
  return { ok: true, save: { ...save, profile, world }, already: false, unlocked, cashPayout, paid };
}
