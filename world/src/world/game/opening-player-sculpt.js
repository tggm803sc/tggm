/** Small bind-pose refinements on the two shipped Casual Man meshes. The
 * original topology, skin weights, UVs and animation clips stay authoritative.
 * A shared, reversible geometry view avoids rebaking or duplicating outfits.
 */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

const smoothCache = new WeakMap();
const ramp = (a, b, value) => {
  const q = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return q * q * (3 - 2 * q);
};
const feature = (value, center, radius) => 1 - ramp(0, radius, Math.abs(value - center));

export function sculptOpeningPlayer(source) {
  if (smoothCache.has(source)) return smoothCache.get(source);
  const position = source.getAttribute('position');
  const normal = source.getAttribute('normal');
  if (!position || !normal || !source.getAttribute('skinWeight') ||
      !source.getAttribute('skinIndex') || Object.keys(source.morphAttributes).length) return source;
  // Guard this scale-dependent sculpt even if a future wardrobe swaps rigs.
  source.computeBoundingBox();
  const box = source.boundingBox;
  if (Math.abs(box.min.y) > .04 || box.max.y < 1.79 || box.max.y > 1.81) return source;

  const points = new Float32Array(position.count * 3);
  const normals = new Float32Array(position.count * 3);
  const n = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const side = Math.abs(x);
    const face = ramp(.021, .052, z) * (1 - ramp(.060, .094, side));
    // Lid and brow contours fade at the temple and nose. They remain in the
    // licensed texture's existing eye sockets, without disconnected eyes.
    const orbital = feature(side, .040, .028) * face;
    const brow = orbital * feature(y, 1.673, .013) * .0015;
    const upperLid = orbital * feature(y, 1.649, .008) * .0008;
    const cheek = face * feature(side, .059, .034) * feature(y, 1.619, .025) * .002;
    // Give the existing sculpted crown millimetre layering while keeping
    // its hairline, maximum height, and side silhouettes continuous.
    const crown = ramp(1.713, 1.748, y) * (1 - ramp(1.780, 1.798, y));
    const ripple = crown * (.0015 + .0010 * Math.sin(148*x + 73*z + .57*Math.sin(116*z)));
    n.fromBufferAttribute(normal, i);
    points.set([x + n.x*ripple, y + n.y*ripple, z + n.z*ripple + brow + upperLid + cheek], i * 3);
    // Near the facial features, gently blend source normals toward the
    // curved cheek field; protect nose/lips and eyes' baked normal detail.
    const rounded = cheek * 68;
    if (rounded > 0) {
      const nx = x * 9;
      n.set(n.x * (1-rounded) + nx * rounded, n.y, n.z + rounded*.34).normalize();
    }
    n.toArray(normals, i * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(source.index);
  for (const [name, attr] of Object.entries(source.attributes)) geometry.setAttribute(name,attr);
  geometry.setAttribute('position',new BufferAttribute(points,3));
  geometry.setAttribute('normal',new BufferAttribute(normals,3));
  for (const group of source.groups) geometry.addGroup(group.start,group.count,group.materialIndex);
  geometry.setDrawRange(source.drawRange.start,source.drawRange.count);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  smoothCache.set(source,geometry);
  return geometry;
}
