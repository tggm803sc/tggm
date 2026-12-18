// Presentation only: positions belong to the rendered avatar and basketball,
// not the possession/shot simulation. Metres, in Jordan's body frame.
const clamp = (n, lo=0, hi=1) => Math.max(lo, Math.min(hi, n));
const lerp = (a, b, t) => a + (b-a)*t;
const smooth = (a, b, n) => {
  const t=clamp((n-a)/(b-a));
  return t*t*(3-2*t);
};

export function courtCarryPose(time, charge, gather) {
  const t = clamp(gather);
  const bounce = .14 + .90 * Math.abs(Math.sin(time*7));
  return {
    // Keep the dribble outside the hip, gather it forward to the shooting
    // pocket and get it up toward the brow without crossing across the face.
    height: lerp(bounce, 1.28 + clamp(charge)*.37, t),
    forward: lerp(.30,.43,t),
    side: lerp(.33,.14,t),
  };
}

export function courtHandContact({ ballHeight=0, gather=0, release=0, carries=false, side=1 }={}) {
  const t=clamp(gather);
  if (carries) {
    if (side < 0) {
      // Guide hand sits on the outside; it never shoves or follows the ball.
      return {right:-.115,up:.025,forward:-.027,weight:.98*smooth(.24,.82,t),phase:'guide'};
    }
    return {
      // The contact bone (middle finger joint), not the wrist, meets the
      // upper-back of a dribble and the lower-back of a gathered ball.
      right:lerp(.015,.061,t),up:lerp(.117,-.087,t),forward:lerp(-.026,-.065,t),
      weight:lerp(.88*smooth(.63,.99,ballHeight),.99,t),
      phase:t>.65?'gather':'dribble',
    };
  }
  if (!(release > 0 && release < .72)) return null;
  if (side < 0) return {
    right:-.18,up:1.56,forward:.30,weight:.67*(1-smooth(.03,.34,release)),phase:'release-guide',
  };
  return {
    right:.18,up:lerp(1.72,1.88,smooth(0,.24,release)),
    forward:lerp(.39,.51,smooth(0,.25,release)),
    weight:.97*(1-smooth(.18,.72,release)),phase:'follow-through',
  };
}
