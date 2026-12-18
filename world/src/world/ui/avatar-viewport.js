const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export const AVATAR_FRAMES = Object.freeze([
  Object.freeze({ id:'full', label:'Full Outfit', center:.51, span:1.17, breadth:.72 }),
  Object.freeze({ id:'upper', label:'Upper Body', center:.75, span:.63, breadth:.64 }),
  Object.freeze({ id:'face', label:'Face Close-Up', center:.92, span:.32, breadth:.36 }),
]);

export function createAvatarOrbit() {
  let frame = AVATAR_FRAMES[0], yaw = 0, pitch = .035, zoom = 1;
  return {
    frame(id) {
      const next = AVATAR_FRAMES.find(item => item.id === id);
      if (!next) return false;
      frame = next; pitch = .035; zoom = 1;
      return true;
    },
    move(dx = 0, dy = 0, dz = 0) {
      if (![dx,dy,dz].every(Number.isFinite) || !(dx || dy || dz)) return false;
      yaw = (yaw + dx) % TAU;
      pitch = clamp(pitch + dy, -.36, .62);
      zoom = clamp(zoom * Math.exp(dz), .72, 1.62);
      return true;
    },
    view(height = 1.8, aspect = 1, fov = 34) {
      const f = Math.tan(fov * Math.PI / 360);
      const distance = height * Math.max(frame.span, frame.breadth / Math.max(.12, aspect)) / (2 * f) * zoom;
      return { id:frame.id, yaw, pitch, zoom, target:height * frame.center, distance };
    },
  };
}
