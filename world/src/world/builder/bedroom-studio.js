/** Pure, bounded data for a single isolated Builder study. Not a career schema. */
export function bedroomRevision({ lampX = 0, intensity = 3, color = '#ffd0a0' } = {}) {
  if (!Number.isFinite(lampX) || Math.abs(lampX) > 0.04) throw new RangeError('Lamp must stay on the nightstand');
  if (!Number.isFinite(intensity) || intensity < 0 || intensity > 6) throw new RangeError('Invalid lamp intensity');
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw new TypeError('Invalid shade color');
  return { schema: 'tgg.family-bedroom-study.v1', lampX, intensity, color: color.toLowerCase() };
}

export function applyBedroomRevision(room, revision) {
  const { lampX, intensity, color } = bedroomRevision(revision);
  const shade = room.getObjectByName('studio-bedside-shade');
  const stem = room.getObjectByName('studio-bedside-stem');
  const light = room.getObjectByName('studio-bedside-light');
  if (!shade?.isMesh || !stem?.isMesh || !light?.isPointLight) throw new Error('Bedroom preview is missing its bedside lamp');
  // PBR source materials may be shared by scenes. Only the study owns this clone.
  shade.userData.studioMaterial ??= shade.material.clone();
  shade.material = shade.userData.studioMaterial;
  shade.material.color.set(color);
  for (const part of [shade, stem, light]) part.position.x = -7.6 + lampX;
  light.intensity = intensity;
}
