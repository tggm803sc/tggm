/**
 * Standalone game animation export.
 *
 * Studio clips are keyframes on the authored rig, so the game export hands them
 * to the shared GLB builder as real THREE.AnimationClips. The standalone
 * runtime then plays them with an AnimationMixer. Tracks the exported format
 * cannot carry are reported by name instead of being dropped silently.
 */
import { characterAnimationClip } from '../assets/io.js';

const GAME_MORPH_CHANNELS = ['smile', 'jaw', 'pucker', 'frown'];
const SUPPORTED_BONE_PATHS = ['position', 'quaternion', 'scale'];

/** The clip the studio is playing, or the first clip that animates the character. */
export function activeCharacterClip(clips, activeClipId, char) {
  const list = (Array.isArray(clips) ? clips : []).filter((clip) => clip && Array.isArray(clip.tracks));
  if (!list.length) return null;
  const targetsCharacter = (clip) => clip.tracks.some((track) => track?.targetId === char?.id);
  const active = list.find((clip) => clip.id === activeClipId);
  if (active && targetsCharacter(active)) return active;
  return list.find(targetsCharacter) || active || list[0] || null;
}

/**
 * Convert one authored clip into an exportable AnimationClip plus a manifest
 * summary. `char.group` must carry its final exported node name when this runs
 * so root channels resolve the same way in the GLB.
 */
export function gameAnimationExport(char, clip) {
  if (!char?.group || !clip) return { clips: [], info: null, warnings: [] };

  const warnings = [];
  const bones = new Set();
  char.group.traverse((node) => {
    if (node.isBone) bones.add(node.name);
  });
  const mouth = char.parts?.mouth || null;

  (clip.tracks || []).forEach((track) => {
    if (track?.targetId !== char.id) return;
    const path = track.path || '';
    if (path.startsWith('expr:')) {
      const channel = path.slice(5);
      if (!GAME_MORPH_CHANNELS.includes(channel)) {
        warnings.push(
          `“${clip.name}” animates the “${channel}” expression, which has no exported blendshape; that track is not in the game.`,
        );
      } else if (!mouth?.morphTargetInfluences) {
        warnings.push(
          `“${clip.name}” animates the “${channel}” expression, but ${char.params?.name || 'the character'} has no exported mouth blendshapes; that track is not in the game.`,
        );
      }
      return;
    }
    if (!SUPPORTED_BONE_PATHS.includes(path)) {
      warnings.push(
        `“${clip.name}” targets the unsupported “${path}” channel on ${track.bone || 'the character root'}; that track is not in the game.`,
      );
      return;
    }
    if (!track.bone) {
      warnings.push(
        `“${clip.name}” animates root motion (${path}); the game controller owns the player transform, so root motion is not exported.`,
      );
      return;
    }
    if (!bones.has(track.bone)) {
      warnings.push(`“${clip.name}” targets the missing bone “${track.bone}”; that track is not in the game.`);
    }
  });

  const animation = characterAnimationClip(char, clip);
  if (!animation) {
    if ((clip.tracks || []).some((track) => track?.targetId === char.id)) {
      warnings.push(
        `“${clip.name}” has no tracks the standalone game can play; the character stays in its rest pose.`,
      );
    }
    return { clips: [], info: null, warnings: [...new Set(warnings)] };
  }

  // The controller owns the player transform, so drop channels that would
  // fight it. Bone and blendshape tracks are unaffected.
  const rootPrefix = `${char.group.name}.`;
  animation.tracks = animation.tracks.filter((track) => !track.name.startsWith(rootPrefix));
  if (!animation.tracks.length) {
    return { clips: [], info: null, warnings: [...new Set(warnings)] };
  }

  const info = {
    format: 'tgg-game-animation',
    version: 1,
    name: animation.name,
    duration: Number(animation.duration.toFixed(4)),
    tracks: animation.tracks.length,
    loop: clip.loop !== false,
    warnings: [...new Set(warnings)],
  };
  return { clips: [animation], info, warnings: info.warnings };
}
