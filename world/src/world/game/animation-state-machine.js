/**
 * TGG Human Reality — animation state machine.
 *
 * Cross-faded clip playback for idle, walk, run, talk, sit, wave, enter_vehicle
 * and exit_vehicle. Speeds are matched to the figure's actual movement so feet
 * don't slide. On mobile-low, only idle plays (no mixer cost beyond one clip).
 *
 * Built on THREE.AnimationMixer and the shared clip library.
 */
import * as THREE from 'three';

export const CHARACTER_CLIPS = [
  'idle', 'walk', 'run', 'talk', 'sit', 'wave', 'enter_vehicle', 'exit_vehicle',
];

/** Clip role names used by the shared cast library. */
export const CLIP_ROLES = Object.freeze({
  idle: 'Idle',
  walk: 'Walk',
  run: 'Run',
  talk: 'Interact',
  sit: 'Idle',
  wave: 'Wave',
  enter_vehicle: 'Interact',
  exit_vehicle: 'Interact',
});

/**
 * One animation state machine on a skinned mesh. Plays one clip at a time with
 * cross-fades, adapts playback speed to movement velocity, and respects the
 * quality profile (mobile-low plays idle only).
 */
export function createAnimationStateMachine(skinnedMesh, mixer, { profile = 'mobile-balanced' } = {}) {
  const clips = new Map();
  let currentAction = null;
  let currentClip = null;
  let targetClip = null;
  let crossFadeTime = 0;
  let crossFadeDuration = 0.25;
  let speedScale = 1;
  let enabled = true;

  /** Register a clip by role name. The clip name in the GLTF may differ. */
  function register(role, clip) {
    clips.set(role, clip);
  }

  /** Play a clip, cross-fading from the current one. */
  function play(role, { loop = true, clampWhenFinished = false, duration = crossFadeDuration } = {}) {
    if (!enabled) return;
    const clip = clips.get(role);
    if (!clip) return;
    const action = mixer.clipAction(clip);
    if (!action) return;
    targetClip = role;
    crossFadeTime = 0;
    crossFadeDuration = duration;
    if (currentAction) {
      currentAction.crossFadeTo(action, duration);
    } else {
      action.play();
    }
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, clampWhenFinished);
    action.clampWhenFinished = clampWhenFinished;
    currentAction = action;
    currentClip = role;
  }

  /** Stop all animation. */
  function stop() {
    if (currentAction) {
      currentAction.stop();
      currentAction = null;
      currentClip = null;
      targetClip = null;
    }
  }

  /** Set playback speed scale (1 = authored speed). Used to match walk to velocity. */
  function setSpeed(scale) {
    speedScale = Math.max(0, Math.min(4, scale || 1));
    if (currentAction) currentAction.setEffectiveTimeScale(speedScale);
    if (targetClip && clips.get(targetClip)) {
      const ta = mixer.clipAction(clips.get(targetClip));
      if (ta) ta.setEffectiveTimeScale(speedScale);
    }
  }

  /** Advance the mixer and cross-fade progress. Called once per frame. */
  function update(delta) {
    if (!enabled || !mixer) return;
    mixer.update(delta);

    if (crossFadeTime < crossFadeDuration) {
      crossFadeTime += delta;
      const t = Math.min(1, crossFadeTime / crossFadeDuration);
      if (t >= 1 && targetClip && targetClip !== currentClip) {
        currentClip = targetClip;
      }
    }
  }

  /** Whether the state machine is currently animating. */
  function isPlaying() {
    return currentAction !== null && currentAction.isRunning();
  }

  /** The clip currently playing, null when idle/stopped. */
  function currentClipName() {
    return currentClip;
  }

  /** Mobile-low profile: only idle ever plays, everything else is a no-op. */
  const isMobileLow = profile === 'mobile-low';
  if (isMobileLow) {
    const origPlay = play;
    play = (role, opts) => {
      if (role !== 'idle') return;
      origPlay(role, opts);
    };
  }

  return {
    register,
    play,
    stop,
    setSpeed,
    update,
    isPlaying,
    currentClipName,
    enabled: () => enabled,
    setEnabled: (v) => { enabled = !!v; },
  };
}
