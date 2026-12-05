/**
 * Storyboard → shot list → animatic → implementable scene.
 *
 * A board is only useful if it becomes something the game can play. These
 * functions turn the approved panels into camera keyframes, blocking marks,
 * dialogue cues and a cutscene sequence, and refuse to do it without approval.
 */
import { STORYBOARD_PANELS, SCENES, sceneById } from './data/story.js';

/** Frustum-ish camera offset per framing, so a shot list is spatially concrete. */
const FRAMING_OFFSETS = {
  WIDE: { distance: 7.5, height: 2.4, target: 1.35 },
  MEDIUM: { distance: 3.8, height: 1.7, target: 1.45 },
  CLOSE: { distance: 1.7, height: 1.6, target: 1.58 },
  INSERT: { distance: 1.0, height: 1.1, target: 1.0 },
  OTS: { distance: 2.3, height: 1.6, target: 1.5 },
  'LOW ANGLE': { distance: 4.0, height: 0.7, target: 1.6 },
  'HIGH ANGLE': { distance: 6.0, height: 5.2, target: 1.1 },
};

function offsetFor(framing) {
  return FRAMING_OFFSETS[String(framing || '').toUpperCase()] || FRAMING_OFFSETS.MEDIUM;
}

export function panelsForScene(sceneId) {
  return STORYBOARD_PANELS.filter((panel) => panel.sceneId === sceneId).sort((a, b) => a.shotNumber - b.shotNumber);
}

/** The complete shot list, scene by scene, with cumulative timing. */
export function buildShotList(panels = STORYBOARD_PANELS) {
  const sorted = [...panels].sort((a, b) => a.shotNumber - b.shotNumber);
  let cursor = 0;
  const shots = sorted.map((panel) => {
    const start = cursor;
    cursor += panel.duration;
    return {
      id: panel.id,
      shotNumber: panel.shotNumber,
      sceneId: panel.sceneId,
      framing: panel.framing,
      lens: panel.lens,
      camera: panel.camera,
      blocking: panel.blocking,
      dialogueIds: panel.dialogueIds,
      transition: panel.transition,
      duration: panel.duration,
      start: Number(start.toFixed(2)),
      end: Number(cursor.toFixed(2)),
      sound: panel.sound,
    };
  });
  return { shots, totalDuration: Number(cursor.toFixed(2)), cutCount: shots.length };
}

export function buildAnimatic(scenes = SCENES) {
  const boards = scenes.map((scene) => {
    const panels = panelsForScene(scene.id);
    const shotList = buildShotList(panels);
    return {
      sceneId: scene.id,
      missionId: scene.missionId,
      slug: scene.slug,
      panels: panels.length,
      duration: shotList.totalDuration,
      shots: shotList.shots,
      transitions: panels.map((panel) => panel.transition),
      scoreCue: scene.sound?.music || null,
      ambience: scene.sound?.ambience || null,
    };
  });
  const total = boards.reduce((sum, board) => sum + board.duration, 0);
  let cursor = 0;
  const sequence = boards.map((board) => {
    const start = cursor;
    cursor += board.duration;
    return { ...board, start: Number(start.toFixed(2)), end: Number(cursor.toFixed(2)) };
  });
  return { boards: sequence, totalDuration: Number(total.toFixed(2)), sceneCount: sequence.length };
}

/**
 * Convert a board into camera keyframes. Panels carry a framing and a written
 * camera move; the rig uses the framing offsets and the scene's primary cast
 * mark to produce an implementable path.
 */
export function buildCameraPath(sceneId) {
  const scene = sceneById(sceneId);
  if (!scene) return { ok: false, message: `Unknown scene ${sceneId}.` };
  const panels = panelsForScene(sceneId);
  if (!panels.length) return { ok: false, message: `Scene ${sceneId} has no storyboard panels.` };
  const list = buildShotList(panels);
  const marks = castMarks(scene);
  const keyframes = list.shots.map((shot, index) => {
    const offset = offsetFor(shot.framing);
    const subject = marks[index % marks.length] || { x: 0, z: 0 };
    const angle = (index / Math.max(list.shots.length, 1)) * Math.PI * 1.4;
    return {
      shotId: shot.id,
      t: shot.start,
      framing: shot.framing,
      lens: shot.lens,
      position: [
        Number((subject.x + Math.sin(angle) * offset.distance).toFixed(2)),
        Number(offset.height.toFixed(2)),
        Number((subject.z + Math.cos(angle) * offset.distance).toFixed(2)),
      ],
      target: [subject.x, offset.target, subject.z],
      ease: shot.transition === 'cut' ? 'linear' : 'easeInOut',
      transition: shot.transition,
    };
  });
  return {
    ok: true,
    sceneId,
    duration: list.totalDuration,
    keyframes,
    cutSequence: keyframes.map((frame) => frame.shotId),
    note: 'Generated from approved framing and blocking; refine camera moves in the Film workspace.',
  };
}

/**
 * Deterministic blocking marks from the cast list. Characters stand on an arc
 * facing the player mark, which is what the written blocking describes.
 */
export function castMarks(scene) {
  const cast = scene?.cast?.length ? scene.cast : ['player'];
  return cast.map((id, index) => {
    const angle = (index / Math.max(cast.length, 1)) * Math.PI * 0.9 - Math.PI * 0.45;
    return {
      id,
      x: Number((Math.sin(angle) * 2.2).toFixed(2)),
      z: Number((-1.8 - Math.cos(angle) * 0.6).toFixed(2)),
      facing: 'player',
    };
  });
}

/**
 * Turn approved panels into a scene implementation document the Gameplay
 * Director can hand to the runtime and the QA Director can test.
 */
export function boardToScene(sceneId, { approved = false } = {}) {
  if (!approved) {
    return { ok: false, message: 'Storyboards must be approved before they can be implemented.' };
  }
  const scene = sceneById(sceneId);
  if (!scene) return { ok: false, message: `Unknown scene ${sceneId}.` };
  const panels = panelsForScene(sceneId);
  if (!panels.length) return { ok: false, message: `Scene ${sceneId} has no panels.` };
  const path = buildCameraPath(sceneId);
  const shotList = buildShotList(panels);
  const dialogueTiming = [];
  let cursor = 0;
  scene.dialogue.forEach((line) => {
    dialogueTiming.push({
      lineId: line.id,
      speakerId: line.speakerId,
      start: Number(cursor.toFixed(2)),
      end: Number((cursor + line.timing).toFixed(2)),
      subtitle: line.line,
      emotion: line.emotion,
    });
    cursor += line.timing;
  });
  return {
    ok: true,
    sceneId,
    missionId: scene.missionId,
    slug: scene.slug,
    locationId: scene.locationId,
    duration: Math.max(shotList.totalDuration, cursor),
    blocking: castMarks(scene),
    cameraPath: path.keyframes,
    shots: shotList.shots,
    dialogueTiming,
    choices: (scene.branches || []).map((branch) => ({
      id: branch.id,
      prompt: branch.prompt,
      options: branch.options.map((option) => ({ id: option.id, label: option.label, effects: option.effects })),
    })),
    sound: scene.sound,
    implementable: true,
  };
}

/** Human-readable shot list, used by the production dashboard and exports. */
export function formatShotList(sceneId) {
  const list = buildShotList(panelsForScene(sceneId));
  return list.shots
    .map(
      (shot) =>
        `${String(shot.shotNumber).padStart(2, '0')}. ${shot.framing} ${shot.lens} — ${shot.camera} [${shot.start}s–${shot.end}s, ${shot.transition}]`,
    )
    .join('\n');
}
