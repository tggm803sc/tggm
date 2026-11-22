/**
 * Game export metadata manifest (W5-29).
 *
 * The standalone HTML carries a machine-readable description of what was
 * exported — versions, scene counts, spawn, environment palette and validation
 * totals — so a host or a later build can inspect a file without booting it.
 * It describes the export; it does not duplicate the scene.
 */
import { GAME_EXPORT_FORMAT, GAME_EXPORT_VERSION, PROJECT_FORMAT, PROJECT_VERSION } from '../core/contracts.js';
import { buildEnvironmentManifest } from './environment-manifest.js';
import { TERRAIN_COLLISION_VERSION } from './terrain-collision.js';
import { waterCollisionRecord } from './water-collision.js';
import { pickupRadius } from './pickup-config.js';

export const GAME_MANIFEST_FORMAT = 'tgg-game-export-manifest';
export const GAME_MANIFEST_VERSION = 1;
export const GAME_MANIFEST_ELEMENT_ID = 'tgg-game-manifest';

const finite = (value, fallback = null) => (Number.isFinite(value) ? Number(value) : fallback);

const position = (spawn) => {
  const coords = Array.from(spawn || [], (value) => finite(value, 0)).slice(0, 3);
  while (coords.length < 3) coords.push(0);
  return coords;
};

/**
 * @param {object} input
 *   `pickups` is the list of collectible positions, `validation` the shared GLB
 *   report and `warnings` its human messages.
 */
export function buildGameExportManifest({
  title = 'TGG Game',
  createdAt = Date.now(),
  studioVersion = '',
  glbBytes = 0,
  pickups = [],
  spawn = [0, 0, 0],
  fallbackY = 0,
  pickupRadius: radius = undefined,
  environment = {},
  character = 'Explorer',
  playerTag = null,
  avatarBound = false,
  validation = null,
  warnings = [],
  terrainCollision = [],
  lighting = null,
  cdn = null,
  animation = null,
  vfx = null,
} = {}) {
  return {
    format: GAME_MANIFEST_FORMAT,
    version: GAME_MANIFEST_VERSION,
    createdAt,
    title: String(title),
    studio: { name: 'TGG Creative Universe', version: String(studioVersion) },
    project: { format: PROJECT_FORMAT, version: PROJECT_VERSION },
    game: { format: GAME_EXPORT_FORMAT, version: GAME_EXPORT_VERSION },
    scene: {
      pickups: Array.isArray(pickups) ? pickups.length : 0,
      spawn: position(spawn),
      fallbackY: finite(fallbackY, 0),
      pickupRadius: pickupRadius(radius),
      character: String(character),
      playerTag,
      avatarBound: Boolean(avatarBound),
    },
    environment: buildEnvironmentManifest(environment),
    cdn,
    lighting: lighting
      ? { preset: String(lighting.id || ''), label: String(lighting.label || ''), lights: Array.isArray(lighting.lights) ? lighting.lights.length : 0 }
      : null,
    hud: { diagnosticsKey: 'KeyH', pauseKeys: ['Escape', 'KeyP'] },
    collision: {
      version: TERRAIN_COLLISION_VERSION,
      terrain: Array.isArray(terrainCollision) ? terrainCollision : [],
      water: waterCollisionRecord(environment),
    },
    glb: {
      bytes: Math.max(0, Math.round(finite(glbBytes, 0))),
      validationOk: validation ? Boolean(validation.ok) : null,
      warnings: Array.isArray(warnings) ? warnings.length : 0,
    },
    animation: animation
      ? {
          format: String(animation.format || 'tgg-game-animation'),
          version: Number(animation.version) || 1,
          name: animation.name ? String(animation.name) : null,
          duration: Math.max(0, finite(animation.duration, 0)),
          tracks: Math.max(0, Math.round(finite(animation.tracks, 0))),
          loop: animation.loop !== false,
          warnings: Array.isArray(animation.warnings) ? animation.warnings.length : 0,
        }
      : null,
    vfx: vfx
      ? {
          format: String(vfx.format || 'tgg-game-particles'),
          version: Number(vfx.version) || 1,
          systems: Math.max(0, Math.round(finite(vfx.systems, 0))),
          points: Math.max(0, Math.round(finite(vfx.points, 0))),
          presets: Array.isArray(vfx.presets) ? vfx.presets.map(String) : [],
          warnings: Array.isArray(vfx.warnings) ? vfx.warnings.length : 0,
        }
      : null,
  };
}

/** JSON for the document, safe inside a `<script>` element. */
export function manifestScriptTag(manifest) {
  const json = JSON.stringify(manifest).replace(/</g, '\\u003c');
  return `<script type="application/json" id="${GAME_MANIFEST_ELEMENT_ID}">${json}</script>`;
}
