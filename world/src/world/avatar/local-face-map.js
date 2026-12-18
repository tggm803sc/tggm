import { FACE_RIG_CONTROLS } from '../avatar-config.js';

// MediaPipe Face Mesh anatomical indices: forehead 10, chin 152, cheek
// edges 234/454, jaw angles 172/397, eye canthi 33/133 and 362/263.
// 2D proportions use the v0.10.21 canonical_face_model.obj X/Y projection;
// these are avatar sliders, not proportional claims about the person's face.
const METRICS = {
  jawWidth: [[172,397], 'faceWidth', 0.77510],
  cheek: [[234,454], 'faceHeight', 0.86772],
  foreheadWidth: [[127,356], 'faceWidth', 1.01030],
  foreheadHeight: [[10,9], 'faceHeight', 0.19110],
  chinWidth: [[149,378], 'faceWidth', 0.41892],
  chinHeight: [[17,152], 'faceHeight', 0.22860],
  eyeSpacing: [[[33,133],[362,263]], 'faceWidth', 0.41115],
  eyeSize: [[33,133],[362,263],'faceWidth',0.16901],
  noseLength: [[168,2], 'faceHeight', 0.30343],
  noseWidth: [[98,327], 'faceWidth', 0.18340],
  noseBridgeWidth: [[193,417], 'faceWidth', 0.10000],
  noseTipWidth: [[49,279], 'faceWidth', 0.21545],
  nostrilWidth: [[97,326], 'faceWidth', 0.07795],
  mouthWidth: [[61,291], 'faceWidth', 0.32048],
  upperLipHeight: [[0,13], 'faceHeight', 0.03329],
  lowerLipHeight: [[14,17], 'faceHeight', 0.04657],
};

export const SCAN_RIG_KEYS = Object.freeze(Object.keys(METRICS));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const midpoint = (a,b) => ({ x:(a.x+b.x)*0.5, y:(a.y+b.y)*0.5 });
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

/** Bounded, anonymous geometry coefficients from a single suitable frontal frame. */
export function scanFaceRig(faces, width, height) {
  if (!Array.isArray(faces) || faces.length !== 1) return { reason: 'Use a frame with exactly one face.' };
  const shape = faces[0];
  if (!Array.isArray(shape) || shape.length < 468 || !Number.isFinite(width) || !Number.isFinite(height) || width < 100 || height < 100) {
    return { reason: 'No reliable face mesh. Use a sharp, well-lit image.' };
  }
  const p = shape.map(({x,y} = {}) => ({x:x*width,y:y*height}));
  if ([10,152,234,454,33,133,362,263,1,13,14].some(i => !Number.isFinite(p[i]?.x) || !Number.isFinite(p[i]?.y))) {
    return { reason: 'No reliable face mesh.' };
  }
  const left = midpoint(p[33],p[133]), right = midpoint(p[362],p[263]);
  const faceWidth = distance(p[234],p[454]), faceHeight = distance(p[10],p[152]);
  const leftSide = distance(p[234],p[1]), rightSide = distance(p[454],p[1]);
  const roll = Math.abs((left.y-right.y) / Math.max(1, Math.abs(left.x-right.x)));
  if (faceWidth < 72 || faceHeight < 85 || [10,152,234,454].some(i => p[i].x < 3 || p[i].x > width-3 || p[i].y < 3 || p[i].y > height-3)) {
    return { reason: 'Move closer and keep your whole face inside the frame.' };
  }
  if (roll > 0.27 || Math.max(leftSide,rightSide) / Math.max(1,Math.min(leftSide,rightSide)) > 1.45 ||
      distance(p[13],p[14]) / faceHeight > 0.045) {
    return { reason: 'Look straight ahead with your head upright and mouth relaxed.' };
  }
  const length = ([a,b]) => distance(p[a] || {},p[b] || {});
  const measures = { faceWidth, faceHeight };
  const rig = {};
  for (const [key, row] of Object.entries(METRICS)) {
    const [a,b,c,d] = row;
    const actual = key === 'eyeSpacing' ? distance(left,right) : key === 'eyeSize' ? (length(a)+length(b))*0.5 : length(a);
    const baseline = key === 'eyeSize' ? d : c;
    const reference = measures[key === 'eyeSize' ? c : b] * baseline;
    if (!Number.isFinite(actual) || actual <= 0 || actual > faceHeight * 2) return { reason: 'The face mesh is incomplete. Try another frame.' };
    const { min, max } = FACE_RIG_CONTROLS[key];
    // Dampen single-view perspective, then respect the rig's authored limits.
    rig[key] = Math.round(clamp(1 + (actual / reference - 1) * 0.55, min, max)*100)/100;
  }
  return { rig };
}
