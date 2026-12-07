/**
 * Procedural vehicle geometry engine.
 *
 * Builds distinct vehicle silhouettes from shared primitives instead of
 * rescaling one body. Each profile declares its own proportions; builders
 * assemble chassis, cabin, wheels, bumpers, glass and lights accordingly.
 */

export const VEHICLE_PROFILES = Object.freeze({
  'compact-sedan': { length: 4.2, width: 1.75, height: 1.45, cabin: 'sedan', wheels: 4, wheelRadius: 0.32 },
  'family-sedan': { length: 4.7, width: 1.85, height: 1.5, cabin: 'sedan', wheels: 4, wheelRadius: 0.34 },
  'sports-coupe': { length: 4.4, width: 1.9, height: 1.25, cabin: 'coupe', wheels: 4, wheelRadius: 0.34 },
  'muscle-car': { length: 4.8, width: 2.0, height: 1.35, cabin: 'coupe', wheels: 4, wheelRadius: 0.36 },
  'luxury-sedan': { length: 5.1, width: 1.9, height: 1.5, cabin: 'sedan', wheels: 4, wheelRadius: 0.35 },
  'suv': { length: 4.9, width: 2.0, height: 1.8, cabin: 'suv', wheels: 4, wheelRadius: 0.4 },
  'pickup-truck': { length: 5.3, width: 2.0, height: 1.85, cabin: 'truck', wheels: 4, wheelRadius: 0.4 },
  'electric-vehicle': { length: 4.6, width: 1.85, height: 1.45, cabin: 'sedan', wheels: 4, wheelRadius: 0.33 },
  'cargo-van': { length: 5.6, width: 2.05, height: 2.3, cabin: 'van', wheels: 4, wheelRadius: 0.38 },
  'motorcycle': { length: 2.2, width: 0.75, height: 1.15, cabin: 'bike', wheels: 2, wheelRadius: 0.3 },
});

export function getProfile(id) {
  const profile = VEHICLE_PROFILES[id];
  if (!profile) throw new Error(`Unknown vehicle profile: ${id}`);
  return profile;
}

export function listProfiles() {
  return Object.keys(VEHICLE_PROFILES);
}

export function wheelCount(id) {
  return getProfile(id).wheels;
}

export function isMotorcycle(id) {
  return getProfile(id).cabin === 'bike';
}

export function distinctSilhouette(a, b) {
  const pa = getProfile(a);
  const pb = getProfile(b);
  return pa.length !== pb.length || pa.width !== pb.width || pa.height !== pb.height || pa.cabin !== pb.cabin;
}
