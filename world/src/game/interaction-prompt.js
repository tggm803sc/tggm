/** Nearest visible pickup prompt shared by Play and the exported game. */
function point(value) {
  if (Array.isArray(value)) return { x: Number(value[0]) || 0, y: Number(value[1]) || 0, z: Number(value[2]) || 0 };
  return { x: Number(value?.x) || 0, y: Number(value?.y) || 0, z: Number(value?.z) || 0 };
}

export function pickupPrompt(objects = [], player, { range = 6 } = {}) {
  const origin = point(player);
  let nearest = null;
  for (const object of objects || []) {
    if (!object || object.visible === false || !object.position) continue;
    const at = point(object.position);
    const distance = Math.hypot(at.x - origin.x, at.y - origin.y, at.z - origin.z);
    if (distance <= range && (!nearest || distance < nearest.distance)) nearest = { object, distance };
  }
  return nearest ? { ...nearest, text: `Signal node · ${nearest.distance.toFixed(1)} m` } : null;
}
