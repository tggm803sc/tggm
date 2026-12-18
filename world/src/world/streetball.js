import { DEEP_RANGE, describeProTiming, PRO_BADGES, PRO_MOVES, PRO_RIM_HEIGHT, PRO_SIGNATURES, proContestLabel, shotWindow } from './streetball-pro.js';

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
  'limitless-range': PRO_BADGES['limitless-range'].label,
  posterizer: PRO_BADGES.posterizer.label,
  clamps: PRO_BADGES.clamps.label,
});
// Credits are fictional save-game cash, never a real-money stake.
export const STREETBALL_ENTRY_CASH = 25;
const validMatchId = id => typeof id === 'string' && id.length > 0 && id.length <= 96;
const SHOT_CLOCK = 14;
const MATCH_CLOCK = 100;
const SHOT_CHARGE = 0.95;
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
const makeStats = () => ({ shots: 0, makes: 0, cornerMakes: 0, passes: 0, assists: 0, breakers: 0, steals: 0, defensiveStops: 0 });
const proStats = () => ({ greens: 0, deepMakes: 0, dunks: 0, posterDunks: 0, alleyOops: 0, clampsStops: 0, blocks: 0, layups: 0 });
const pro = g => g.rules === 'pro';
const badge = (g,id) => g.badges?.includes(id);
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
  if (pro(g)) { g.gather = null; g.lobCut = null; g.guard = false; }
  g.shot = makeShot();
  g.flight = null;
  for (const a of g.actors) {
    const [x, z] = (a.team === team ? START : DEFEND)[a.slot];
    position(a, x, z * (team === 'home' ? 1 : -1));
    a.stun = 0;
    a.actionTime = a.slot * 0.13 + 0.12;
    if (pro(g)) { a.motion = null; a.vx = 0; a.vz = 0; }
  }
  ballAt(g, actorFor(g, g.teams[team][0]));
}

export function createStreetballGame({ courtId = 'chester', mode = '1v1', seed = Date.now(), id, crewGuest, rules = 'classic', badges = [], signature = 'carolina' } = {}) {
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
    shot: makeShot(), flight: null, assist: null, stats: makeStats(), held: {}, result: null,
    lastEvent: { kind: 'tipoff', message: 'Your ball. Find an open look.' },
  };
  if (rules === 'pro') Object.assign(g, {
    rules, signature:own(PRO_SIGNATURES,signature)?signature:'carolina', blockCooldown:0, badges: Object.keys(PRO_BADGES).filter(id => Array.isArray(badges) && badges.includes(id)), feedback: null,
    gather: null, lobCut: null, guard: false, stats: { ...g.stats, ...proStats() },
  });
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
  if (!pro(g)) return Math.max(0, ...defenders(g, a).map((d) => 1 - distance(a, d) / 2.25));
  const goal = hoopFor(a.team), lane = Math.max(.01, distance(a, goal));
  return Math.max(0, ...defenders(g, a).map(d => {
    const gap = distance(d,a);
    const inFront = ((goal.x-a.x)*(d.x-a.x)+(goal.z-a.z)*(d.z-a.z))/lane >= -.10;
    const guardReach = d.id === g.playerId && g.guard ? (badge(g,'clamps') ? 2.4 : 2.2) : 1.62;
    return clamp(1-gap/guardReach,0,1) * (inFront ? 1 : .58);
  }));
}

function isCorner(a) {
  return Math.abs(a.x) >= 5.15 && direction(a.team) * a.z >= 9;
}

function beginShot(g, shooter, meter) {
  if (pro(g)) return beginProShot(g,shooter,meter);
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
    remaining: 0.65, duration: 0.65, made, points, corner,
  };
  g.ball = { ownerId: null, ...from, height: 1.2 };
  g.shot = makeShot();
  if (shooter.id === g.playerId) g.stats.shots += 1;
  event(g, 'shot', shooter.id === g.playerId && green ? 'Green release!' : pressure >= 0.55 ? 'Contested shot.' : 'Shot up.');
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

function resolveShot(g, shot) {
  if (shot.made) {
    g.score[shot.team] += shot.points;
    if (shot.shooterId === g.playerId) {
      g.stats.makes += 1;
      if (shot.corner) g.stats.cornerMakes += 1;
      if (pro(g)) {
        if (shot.distance >= DEEP_RANGE) g.stats.deepMakes += 1;
        if (shot.style?.endsWith('-layup')) g.stats.layups += 1;
        else if (shot.style && shot.style !== 'shot') g.stats.dunks += 1;
        if (shot.style === 'poster') g.stats.posterDunks += 1;
      }
    }
    if (pro(g) && shot.style === 'alley-oop' && shot.team === 'home' &&
        (shot.shooterId === g.playerId || shot.lobberId === g.playerId)) g.stats.alleyOops += 1;
    if (shot.team === 'home' && g.assist?.toId === shot.shooterId && g.assist.until >= g.elapsedPossession) {
      g.stats.assists += 1;
    }
    event(g, 'basket', `${shot.team === 'away' ? 'Away hits' : (shot.style === 'poster' ? 'Poster finish' : shot.style === 'alley-oop' ? 'Alley-oop thrown down' : 'Bucket')} · +${shot.points}`);
  } else {
    if (shot.team === 'away') {
      g.stats.defensiveStops += 1;
      if (pro(g) && shot.guardContest >= .36) g.stats.clampsStops += 1;
    }
    event(g, 'miss', shot.blocked ? 'Clean block · your ball.' : shot.team === 'away' ? 'Defensive rebound · your ball.' : 'Miss · away rebound.');
  }
  // One shot per possession; the other team checks the ball at midcourt.
  newPossession(g, opposite(shot.team));
  checkClock(g);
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

function updateFlight(g, dt) {
  const flight = g.flight;
  flight.remaining = Math.max(0, flight.remaining - dt);
  const t = 1 - flight.remaining / flight.duration;
  if (pro(g) && flight.kind === 'shot') return updateProFlight(g, flight, t);
  g.ball = {
    ownerId: null,
    x: flight.from.x + (flight.to.x - flight.from.x) * t,
    z: flight.from.z + (flight.to.z - flight.from.z) * t,
    height: (flight.kind === 'shot' ? 1.1 + 1.7 * t : 0.75) + Math.sin(Math.PI * t) * (flight.kind === 'shot' ? 4 : 0.55),
  };
  if (flight.remaining > 0) return;
  g.flight = null;
  if (flight.kind === 'shot') return resolveShot(g, flight);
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
  const guard = pro(g)&&a.team==='away'&&g.guard ? actorFor(g,g.playerId) : null;
  const lane = (a.slot === 1 ? -2.9 : a.slot === 2 ? 2.9 : Math.sin(g.elapsedPossession * 1.8) * 2.9);
  const contained=guard&&distance(a,guard)<1.35&&direction(a.team)*(guard.z-a.z)>-.24;
  const guardedLane=contained?lane+(a.x<=guard.x?-1:1)*1.6:lane;
  moveToward(a, point(guardedLane, goal.z - direction(a.team) * 2.6), (g.mode === '3v3' ? 3.25 : 3.1) * (contained?.61:1) * dt);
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

function playerAction(g, keys, dt) {
  const jordan = actorFor(g, g.playerId);
  if (pro(g)) return proPlayerAction(g,jordan,keys,dt);
  const size = Math.hypot(keys.moveX, keys.moveZ);
  const onBall = g.ball.ownerId === jordan.id;
  if (size > 0.02) {
    const speed = (onBall ? 4.65 : 5.15) * (0.82 + g.stamina * 0.18) * (g.shot.active ? 0.75 : 1);
    const step = speed * dt / Math.max(1, size);
    position(jordan, jordan.x + keys.moveX * step, jordan.z + keys.moveZ * step);
  }
  g.stamina = clamp(g.stamina + dt * (size > 0.72 ? -0.0028 : 0.0045), 0.15, 1);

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

function startMotion(actor, kind, duration, side=1, to=null, signature='carolina') {
  actor.motion = { kind, elapsed: 0, duration, side, signature, from: point(actor.x,actor.z), to:to ? courtPoint(to) : null };
}

function advanceProMotion(actor,dt) {
  const {kind,elapsed,duration,from,to,side,signature} = actor.motion;
  const next=Math.min(duration,elapsed+dt);
  const t=next/duration;
  if (to) {
    const ease=t*t*(3-2*t);
    const sway=(kind==='eurostep' ? .38*Math.sin(t*2*Math.PI) : kind==='behind-back' ? -.18*Math.sin(t*Math.PI) : 0)*side;
    position(actor, from.x+(to.x-from.x)*ease+sway, from.z+(to.z-from.z)*ease);
  }
  actor.motion = t<1 ? {kind,elapsed:next,duration,from,to,side,signature} : null;
}

function feedback(g,timing,pressure,distance){
  g.feedback={ ...timing, pressure, contestLabel:proContestLabel(pressure), distance, ttl:2.8 };
}

function readProWindow(g,shooter){
  const rim=hoopFor(shooter.team);
  return shotWindow({ distance:distance(shooter,rim),pressure:contest(g,shooter),
    stamina:g.stamina,gather:shooter.id===g.playerId?g.gather?.kind:null,signature:shooter.id===g.playerId?g.signature:'carolina',limitless:badge(g,'limitless-range') });
}

function beginProShot(g, shooter, meter, { style='shot', lobber=null }={}) {
  const rim=hoopFor(shooter.team), range=distance(shooter,rim), pressure=contest(g,shooter);
  const player=shooter.id===g.playerId, jumper=style==='shot';
  const layup=style.endsWith('-layup');
  const window=player ? { sweetSpot:g.shot.sweetSpot, sweetWidth:g.shot.sweetWidth } : readProWindow(g,shooter);
  const {sweetSpot,sweetWidth}=window;
  const timing=describeProTiming(meter,sweetSpot,sweetWidth);
  const perfect=timing.key==='green';
  const deep=range>=DEEP_RANGE&&player&&badge(g,'limitless-range');
  const stamina=player ? g.stamina : .84;
  const stretch=clamp((range-2.7)/13,0,1);
  const pace=clamp(1-Math.abs(timing.error)/.31,0,1);
  const aim=jumper
    ? clamp(.17+pace*.78-stretch*(deep?.21:.43)-pressure*.59-(1-stamina)*.18,.025,.97)
    : clamp((layup?.34+pace*.62:.85)+(style==='alley-oop'?.08:0)+(style==='poster'&&badge(g,'posterizer')?.14:0)
      -pressure*(style==='poster'?.27:.21)-(1-stamina)*.34,.14,.97);
  const made=(jumper&&perfect&&pressure<.20&&(range<(deep?10.5:7.7)))||roll(g)<aim;
  const span=jumper ? .70 : style==='alley-oop' ? 1.02 : layup ? .72 : .92;
  const from=point(shooter.x,shooter.z);
  const mark=actorFor(g,g.playerId);
  const behind=direction(shooter.team)*(mark.z-shooter.z)<-.42;
  const guardContest=g.guard&&shooter.team==='away'&&!behind ? clamp(1-distance(mark,shooter)/(badge(g,'clamps')?2.4:2.2),0,1) : 0;
  g.flight={kind:'shot',style,shooterId:shooter.id,lobberId:lobber?.id??null,team:shooter.team,
    from:lobber ? point(lobber.x,lobber.z) : from,to:rim,remaining:span,duration:span,made,
    points:jumper&&(isCorner(shooter)||range>=6.75)?2:1,corner:jumper&&isCorner(shooter),distance:range,guardContest};
  const finishPoint=jumper ? null : point(rim.x,rim.z-direction(shooter.team)*.32);
  startMotion(shooter,style,span,shooter.x<0?-1:1,finishPoint,player?g.signature:'carolina');
  g.ball={ownerId:null,...g.flight.from,height:lobber?.id?1.5:1.75};
  g.shot=makeShot();
  if (player) {
    g.stats.shots+=1;
    if ((jumper||layup)&&perfect) g.stats.greens+=1;
    if (jumper||layup) feedback(g,timing,pressure,range);
  }
  if (lobber?.id===g.playerId) {
    g.stats.passes+=1;
    g.assist={toId:shooter.id,until:g.elapsedPossession+2};
  }
  event(g,'shot', jumper ? player ? timing.label+' · '+proContestLabel(pressure) : 'Opponent shoots.'
    : layup ? (style==='euro-layup'?'Eurostep layup':'Spin layup')+' · '+timing.label : style==='poster'?'Contact dunk attempt!':style==='alley-oop'?'Lob up!':'Dunk takeoff!');
}

function updateProFlight(g,f,t) {
  const finish=f.style!=='shot'&&!f.style.endsWith('-layup');
  const end=finish?clamp(t/.66,0,1):t;
  const bend=Math.sin(Math.PI*end);
  const miss=!f.made ? (end>.67?((end-.67)/.33)*.31:0) : 0;
  const fall=finish ? Math.max(0,(t-.66)/.34)*1.6 : 0;
  g.ball={ ownerId:null,
    x:f.from.x+(f.to.x-f.from.x)*end+miss,
    z:f.from.z+(f.to.z-f.from.z)*end,
    height:f.blocked ? Math.max(.25,2.1-4.0*Math.max(0,t-f.blockedAt)) : 1.75+(PRO_RIM_HEIGHT-1.75)*end+bend*(finish?(f.style==='alley-oop'?2.05:.38):clamp(f.distance*.27,.8,3.25))-fall,
  };
  if (f.remaining>0) return;
  g.flight=null;
  resolveShot(g,f);
}

function tryProMove(g,jordan,keys,kind) {
  const size=Math.hypot(keys.moveX,keys.moveZ), rim=hoopFor(jordan.team);
  const range=distance(jordan,rim);
  if (g.dribbleCooldown>0 || jordan.motion || g.stamina<.20) return;
  if ((kind==='eurostep'||kind==='spin') && range>5.6) {
    return event(g,'gather-early','Drive inside the free-throw area first.');
  }
  const facing=direction(jordan.team);
  const side=Math.sign(size>.25&&Math.abs(keys.moveX)>.20 ? keys.moveX : (jordan.x===0?1:-jordan.x));
  const cfg=PRO_MOVES[kind];
  const defender=nearest(defenders(g,jordan),jordan);
  const laneOpen=defender && Math.hypot(defender.vx||0,defender.vz||0)>.55&&
    ((defender.vx||0)*side < -.18 || (defender.x-jordan.x)*side < -.28);
  const stun=laneOpen && distance(defender,jordan)<1.94 && (kind==='crossover'||kind==='behind-back');
  const dx=kind==='spin'?.72:kind==='eurostep'?1.04:kind==='behind-back'?1.03:.73;
  const dz=kind==='spin'?1.24:kind==='eurostep'?1.32:size>.25?.39:.12;
  const stepZ=kind==='spin'||kind==='eurostep'?facing:size>.25?keys.moveZ/size:facing;
  startMotion(jordan,kind,cfg.duration,side,point(jordan.x+side*dx,jordan.z+stepZ*dz),g.signature);
  g.dribbleCooldown=cfg.cooldown;
  g.stamina=Math.max(.15,g.stamina-cfg.cost);
  if (kind==='eurostep'||kind==='spin') g.gather={kind,until:g.elapsedPossession+1.65};
  if (stun) {
    defender.stun=badge(g,'ankle-breaker')?.86:.65;
    g.stats.breakers+=1;
    return event(g,'breaker',cfg.label+' · ankle breaker!');
  }
  event(g,'dribble',cfg.label+(kind==='eurostep'||kind==='spin'?' · gather ready.':' · change of pace.'));
}

function tryProLob(g, jordan) {
  if (g.mode!=='3v3') return event(g,'lob-unavailable','Alley-oops need a 3v3 teammate.');
  const owner=actorFor(g,g.ball.ownerId), rim=hoopFor('home');
  if (!owner || owner.team!=='home' || g.flight) return;
  const target=owner.id===g.playerId
    ? nearest(g.actors.filter(a=>a.team==='home'&&a.id!==owner.id&&!a.motion),rim)
    : jordan;
  if (!target || target.motion) return;
  if (distance(target,rim)>4.0&&owner.id===g.playerId&&distance(owner,rim)<9.5&&!g.lobCut) {
    const cut=point(target.x<0?-1.05:1.05,rim.z+1.3);
    startMotion(target,'cut',clamp(distance(target,cut)/5.8,.42,1.40),1,cut);
    g.lobCut={targetId:target.id,until:g.elapsedPossession+1.48};
    return event(g,'cut','Send a teammate cutting for the lob.');
  }
  if (distance(target,rim)>4.0 || distance(owner,target)<1.4 || distance(owner,target)>10.2 || contest(g,target)>.66)
    return event(g,'lob-closed','No lob lane. Get a teammate cutting near the basket first.');
  beginProShot(g,target,.66,{style:'alley-oop',lobber:owner});
  g.stamina=Math.max(.15,g.stamina-.065);
}

function proPlayerAction(g, jordan, keys, dt) {
  const onBall=g.ball.ownerId===jordan.id;
  const size=Math.hypot(keys.moveX,keys.moveZ);
  const held=(key)=>keys[key]&&!g.held[key];
  g.guard=keys.guard&&g.possession==='away'&&!onBall;
  if (!jordan.motion && size>.02) {
    const speed=(onBall?4.65:5.15)*(.82+g.stamina*.18)*(g.guard?(badge(g,'clamps')?.82:.72):1)*(g.shot.active?.75:1);
    const length=speed*dt/Math.max(1,size);
    const {x,z}=jordan;
    position(jordan,x+keys.moveX*length,z+keys.moveZ*length);
    jordan.vx=(jordan.x-x)/dt; jordan.vz=(jordan.z-z)/dt;
  } else {
    jordan.vx=0; jordan.vz=0;
  }
  g.stamina=clamp(g.stamina+dt*(size>.72?-.003:.005)-(g.guard&&size>.20 ? dt*.005:0),.15,1);
  if (held('block')&&g.possession==='away'&&g.blockCooldown<=0&&!jordan.motion) {
    g.blockCooldown=1.30;
    startMotion(jordan,'block',.46,1);
    const f=g.flight;
    const t=f?.kind==='shot' ? 1-f.remaining/f.duration : -1;
    const shooter=f?.shooterId ? actorFor(g,f.shooterId) : null;
    const near=shooter&&distance(jordan,shooter)<(g.guard?1.85:1.53);
    const front=shooter&&direction(shooter.team)*(jordan.z-shooter.z)>-.31;
    if(t>=0&&t<=.27&&near&&front&&distance(jordan,g.ball)<1.70){
      f.made=false;f.blocked=true;f.blockedAt=t;
      g.stats.blocks+=1;
      if(g.guard)f.guardContest=Math.max(f.guardContest,.36);
      return event(g,'block','Clean block · shot deflected!');
    }
    return event(g,'block-miss',t<0?'Too early · time your jump to the release.':'Missed block · get in front at release.');
  }
  if (g.flight) return;
  if (g.lobCut) {
    const target=actorFor(g,g.lobCut.targetId);
    if(!onBall||!target||g.elapsedPossession>g.lobCut.until) g.lobCut=null;
    else if(!target.motion) {
      g.lobCut=null;
      if(distance(jordan,target)>1.40&&distance(jordan,target)<10.2&&contest(g,target)<.66) {
        g.stamina=Math.max(.15,g.stamina-.065);
        return beginProShot(g,target,.66,{style:'alley-oop',lobber:jordan});
      }
      event(g,'lob-closed','The defender closed the lob lane.');
    }
  }
  if (g.possession==='home'&&held('lob')) return tryProLob(g,jordan);
  if (g.possession==='home'&&held('pass')) {
    const owner=actorFor(g,g.ball.ownerId);
    if (onBall&&g.mode==='3v3') {
      const teammates=g.actors.filter(a=>a.team==='home'&&a.id!==jordan.id);
      const rank=a=> (size>.15 ? (keys.moveX*(a.x-jordan.x)+keys.moveZ*(a.z-jordan.z))/Math.max(.1,size*distance(a,jordan)):0)-contest(g,a);
      return beginPass(g,jordan,teammates.sort((a,b)=>rank(b)-rank(a))[0]);
    }
    if (owner?.id!==jordan.id&&owner?.team==='home') return beginPass(g,owner,jordan);
  }
  if (g.possession==='away'&&held('steal')&&g.stealCooldown<=0) {
    g.stealCooldown=g.guard?.88:1.25;
    const rival=actorFor(g,g.ball.ownerId);
    const reach=g.guard?(badge(g,'clamps')?1.42:1.30):1.02;
    if (rival&&distance(jordan,rival)<reach&&roll(g)<(g.guard?.86:.60)) {
      g.stats.steals+=1;g.stats.defensiveStops+=1;
      if (g.guard) g.stats.clampsStops+=1;
      newPossession(g,'home');
      return event(g,'steal','Clean steal · your ball.');
    }
    g.stamina=Math.max(.15,g.stamina-.025);
    return event(g,'reach','No steal · stay in front.');
  }
  if (!onBall) { g.shot=makeShot();return; }
  if (held('dunk')&&!jordan.motion) {
    const rim=hoopFor(jordan.team), range=distance(jordan,rim);
    if (range>2.7||g.stamina<.35) return event(g,'dunk-unavailable',range>2.7?'Get within 2.7m of the rim.':'Not enough stamina for a dunk.');
    const defender=nearest(defenders(g,jordan),jordan);
    const front=defender&&(direction(jordan.team)*(defender.z-jordan.z))>=-.23;
    const contact=front&&distance(jordan,defender)<1.43;
    g.stamina=Math.max(.15,g.stamina-(contact?.14:.095));
    return beginProShot(g,jordan,.66,{style:contact?'poster':'dunk'});
  }
  const move=held('behind')?'behind-back':held('euro')?'eurostep':held('spin')?'spin':held('dribble')?'crossover':null;
  if (move&&!g.shot.active) tryProMove(g,jordan,keys,move);
  if (keys.shoot&&!g.held.shoot) g.shot={...makeShot(),...readProWindow(g,jordan),active:true};
  if (keys.shoot&&g.shot.active) g.shot.meter=Math.min(1,g.shot.meter+dt/SHOT_CHARGE);
  if (!keys.shoot&&g.held.shoot&&g.shot.active) {
    // Footwork opens a short finish window; a perimeter release remains a jumper.
    const gather=g.gather;
    const style=gather&&distance(jordan,hoopFor(jordan.team))<=4.25
      ? (gather.kind==='spin'?'spin-layup':'euro-layup') : 'shot';
    g.gather=null;
    beginProShot(g,jordan,g.shot.meter,{style});
  }
}

function frame(g, keys, dt) {
  g.clock = Math.max(0, g.clock - dt);
  g.possessionClock = Math.max(0, g.possessionClock - dt);
  g.elapsedPossession += dt;
  g.dribbleCooldown = Math.max(0, g.dribbleCooldown - dt);
  g.stealCooldown = Math.max(0, g.stealCooldown - dt);
  if (pro(g)) {
    g.blockCooldown = Math.max(0,g.blockCooldown-dt);
    g.feedback = g.feedback?.ttl > dt ? { ...g.feedback, ttl:g.feedback.ttl-dt } : null;
    g.gather = g.gather && g.gather.until >= g.elapsedPossession ? g.gather : null;
  }
  for (const a of g.actors) {
    a.stun = Math.max(0, a.stun - dt);
    a.actionTime = Math.max(0, a.actionTime - dt);
    if (pro(g) && a.motion) advanceProMotion(a,dt);
  }
  playerAction(g, keys, dt);
  g.held = keys;
  for (const a of g.actors) {
    if (a.id === g.playerId || a.stun > 0 || (pro(g) && a.motion)) continue;
    const prevX = a.x, prevZ = a.z;
    if (a.team === g.possession) {
      if (!g.flight || g.ball.ownerId !== a.id) attackAI(g, a, dt);
    } else defendAI(g, a, dt);
    if (pro(g)) { a.vx = (a.x-prevX)/dt; a.vz = (a.z-prevZ)/dt; }
  }
  if (g.flight) {
    updateFlight(g, dt);
  } else {
    const owner = actorFor(g, g.ball.ownerId);
    if (owner) ballAt(g, owner);
  }
  if (!g.flight && g.possessionClock <= 0 && g.phase !== 'finished') {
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
    ...(pro(state) ? Object.fromEntries(['behind','euro','spin','dunk','lob','guard','block'].map(k => [k,Boolean(input[k])])) : {}),
  };
  const g = {
    ...state, actors: state.actors.map((a) => ({ ...a })), score: { ...state.score },
    stats: { ...state.stats }, shot: { ...state.shot },
    flight: state.flight ? { ...state.flight } : null,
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
      ...Object.fromEntries(Object.keys(proStats()).map(name => [name,counter(raw?.stats?.[name],Number.MAX_SAFE_INTEGER)])),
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
    counter(result.stats?.breakers, 100) + counter(result.stats?.steals, 100) + counter(result.stats?.clampsStops, 100) + counter(result.stats?.blocks, 100) > 0;
  next.games += 1;
  if (result.won && played) next.wins += 1;
  if (played) next.rep = clamp(next.rep + (result.won ? 6 : 2), 0, MAX_REP);
  for (const name of Object.keys(next.stats)) next.stats[name] += counter(result.stats?.[name], 100);
  const thresholds = { 'corner-specialist': ['cornerMakes', 2], 'ankle-breaker': ['breakers', 3], 'floor-general': ['assists', 2],
    ...Object.fromEntries(Object.entries(PRO_BADGES).filter(([id]) => id !== 'ankle-breaker').map(([id,b]) => [id,[b.stat,b.target]])), };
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
