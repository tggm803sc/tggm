/** Original TGG Pro Pickup tuning. No licensed play data or motion assets. */
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export const PRO_BADGES = Object.freeze({
  'limitless-range': Object.freeze({ label: 'Limitless Range', stat: 'deepMakes', target: 3, hint: 'Make 3 baskets from deep range.' }),
  'ankle-breaker': Object.freeze({ label: 'Ankle Breaker', stat: 'breakers', target: 3, hint: 'Beat defenders with 3 timed dribble moves.' }),
  posterizer: Object.freeze({ label: 'Posterizer', stat: 'posterDunks', target: 2, hint: 'Finish 2 contact dunks.' }),
  clamps: Object.freeze({ label: 'Clamps', stat: 'clampsStops', target: 3, hint: 'Force 3 guarded misses or clean steals in a defensive stance.' }),
});

export const PRO_SIGNATURES = Object.freeze({
  '808': Object.freeze({ label: '808 Quick Release', jumper: .023, width: -.012, lean: .26, reach: 1.08 }),
  carolina: Object.freeze({ label: 'Carolina Smooth', jumper: 0, width: 0, lean: 0, reach: 1 }),
  uptown: Object.freeze({ label: 'Uptown High Arc', jumper: .045, width: .009, lean: -.18, reach: .94 }),
});

export const PRO_MOVES = Object.freeze({
  crossover: { label: 'Crossover', duration: .33, cooldown: .73, cost: .031 },
  'behind-back': { label: 'Behind-the-back', duration: .42, cooldown: .96, cost: .048 },
  eurostep: { label: 'Eurostep', duration: .48, cooldown: .90, cost: .05 },
  spin: { label: 'Spin gather', duration: .53, cooldown: 1.07, cost: .063 },
});

export const DEEP_RANGE = 8.6;
export const PRO_RIM_HEIGHT = 3.05;

export function describeProTiming(meter, target, sweetWidth = .12) {
  const error = meter - target;
  const absolute = Math.abs(error);
  if (absolute <= sweetWidth * .5 + 1e-8) return { key: 'green', label: 'GREEN RELEASE — EXCELLENT!', error };
  if (absolute <= sweetWidth * 1.35) return error < 0
    ? { key: 'slightly-early', label: 'SLIGHTLY EARLY', error } : { key: 'slightly-late', label: 'SLIGHTLY LATE', error };
  return error < 0 ? { key: 'early', label: 'Early', error } : { key: 'late', label: 'Late', error };
}

export function shotWindow({ distance, pressure, stamina, gather, limitless = false, signature = 'carolina' }) {
  const style = PRO_SIGNATURES[signature] || PRO_SIGNATURES.carolina;
  const fatigue = 1 - stamina;
  const stretch = clamp((distance - 4) / 12, 0, 1);
  const width = .144 - fatigue * .038 - pressure * .053 - stretch * .019 + style.width + (limitless && distance >= DEEP_RANGE ? .024 : 0);
  return {
    sweetSpot: clamp(.655 + style.jumper + fatigue * .085 + stretch * .028 + (gather === 'spin' ? .044 : gather === 'eurostep' ? -.035 : 0), .53, .84),
    sweetWidth: clamp(width, .055, .17),
  };
}

export function proContestLabel(pressure) {
  return pressure < .14 ? 'Open' : pressure < .36 ? 'Lightly contested' : pressure < .66 ? 'CONTESTED' : 'Heavy contest';
}

export function proBadgeCard(state) {
  const rep = state?.rep || 0;
  return {
    rank: rep < 12 ? 'Rookie' : rep < 30 ? 'Rotation' : rep < 65 ? 'Starter' : 'Court Captain',
    next: [12, 30, 65].find(level => rep < level) ?? null,
    badges: Object.entries(PRO_BADGES).map(([id, badge]) => ({
      ...badge, id, earned: state?.badges?.includes(id) || false,
      progress: clamp(state?.stats?.[badge.stat] || 0, 0, badge.target),
    })),
  };
}

/** Measured normalized arc, never exceeding the allowed rim-hang hold. */
export function proCourtPose(motion, reduced = false) {
  const t = motion ? clamp(motion.elapsed / motion.duration, 0, 1) : 0;
  const pulse = Math.sin(Math.PI * t);
  const sign = motion?.side || 1;
  const style = PRO_SIGNATURES[motion?.signature] || PRO_SIGNATURES.carolina;
  const small = reduced ? .55 : 1;
  if (!motion) return { lift: 0, yaw: 0, lean: 0, arm: 0, leg: 0, snap: 0 };
  switch (motion.kind) {
    case 'poster':
    case 'alley-oop':
    case 'dunk': {
      const rise = Math.min(1, t / .42);
      const lower = clamp((t - .69) / .31, 0, 1);
      // At most 27% of a ~0.95s finish; no physics-based hanging or camera lock.
      const lift = 1.14 * Math.sin(rise * Math.PI / 2) * Math.cos(lower * Math.PI / 2);
      return { lift, yaw: sign * .2 * pulse * small, lean: sign * .18 * pulse * small, arm: 2.58 * pulse, leg: .55 * pulse, snap: reduced ? 0 : pulse };
    }
    case 'shot': return { lift: (.32+style.jumper*3) * pulse, yaw: style.lean*.7*pulse, lean: style.lean*pulse*small, arm: 2.2 * pulse*style.reach, leg: .24 * pulse, snap: 0 };
    case 'euro-layup':
    case 'spin-layup': return { lift: .75*pulse, yaw: sign*.55*pulse, lean: sign*.19*pulse*small, arm: 2.5*pulse, leg: .66*pulse, snap: 0 };
    case 'block': return { lift: .72*pulse, yaw: 0, lean: -.08*pulse*small, arm: 2.58*pulse, leg: .24*pulse, snap: 0 };
    case 'crossover': return { lift: 0, yaw: sign * .38 * pulse*style.reach, lean: sign * .24 * pulse * small, arm: .45 * pulse, leg: .45 * pulse, snap: 0 };
    case 'behind-back': return { lift: 0, yaw: -sign * .64 * pulse*style.reach, lean: sign * .17 * pulse * small, arm: -.92 * pulse, leg: .36 * pulse, snap: 0 };
    case 'eurostep': return { lift: .13 * pulse, yaw: sign * .28 * Math.sin(t * 2 * Math.PI), lean: sign * .30 * pulse * small, arm: 1.05 * pulse, leg: .68 * pulse, snap: 0 };
    case 'spin': return { lift: .10 * pulse, yaw: sign * 2 * Math.PI * t, lean: sign * .17 * pulse * small, arm: .85 * pulse, leg: .49 * pulse, snap: 0 };
    default: return { lift: 0, yaw: 0, lean: 0, arm: 0, leg: 0, snap: 0 };
  }
}
