/**
 * The TGG World project document.
 *
 * A separate project format from a Creative Universe scene: TGG World owns its
 * story deliverables, production board and build state, and never edits the
 * studio project or the frozen release artifacts.
 */
import { CREATIVE_BRIEF, LORE, WORLD_TITLE } from './data/bible.js';
import { CHARACTERS } from './data/cast.js';
import { CHAPTERS, MISSIONS, SCENES, STORYBOARD_PANELS } from './data/story.js';
import { STAGES } from './pipeline.js';
import { createProductionState } from './production.js';
import { DEPARTMENTS } from './departments.js';

export const WORLD_FORMAT = 'tgg-world-project';
export const WORLD_VERSION = 1;
export const WORLD_PROJECT_KEY = 'tgg-world:project:v1';

export function createWorldProject({ now = Date.now() } = {}) {
  return {
    format: WORLD_FORMAT,
    version: WORLD_VERSION,
    id: 'tgg-world',
    title: WORLD_TITLE,
    projectType: CREATIVE_BRIEF.projectType,
    status: 'in-production',
    created: now,
    modified: now,
    platforms: [...CREATIVE_BRIEF.platforms],
    performanceProfiles: JSON.parse(JSON.stringify(CREATIVE_BRIEF.performanceTargets)),
    content: {
      briefId: CREATIVE_BRIEF.id,
      chapterIds: CHAPTERS.map((chapter) => chapter.id),
      missionIds: MISSIONS.map((mission) => mission.id),
      characterIds: CHARACTERS.map((character) => character.id),
      sceneIds: SCENES.map((scene) => scene.id),
      panelIds: STORYBOARD_PANELS.map((panel) => panel.id),
      districtIds: LORE.districts.map((district) => district.id),
      departmentIds: DEPARTMENTS.map((department) => department.id),
      stageIds: STAGES.map((stage) => stage.id),
    },
    production: createProductionState(),
    build: {
      target: 'webgl',
      entry: 'world.html',
      scenes: [...new Set(MISSIONS.filter((mission) => mission.status === 'implemented').map((mission) => mission.playableSceneId).filter(Boolean))],
      playableMissions: MISSIONS.filter((mission) => mission.status === 'implemented').map((mission) => mission.id),
      profiles: ['pc', 'mobile'],
      saveFormat: 'tgg-world-save',
      saveVersion: 1,
      lastBuild: null,
    },
    meta: {
      firstPlayableMilestone: 'Airport cargo mission + Studio 808 session',
      authorization: 'Production authorized by the TGG World production brief.',
      humanPlaytest: null,
      deviceAcceptance: 'outstanding',
    },
  };
}

export function validateWorldProject(project) {
  const errors = [];
  if (!project || project.format !== WORLD_FORMAT) return { ok: false, errors: ['Not a TGG World project.'] };
  if (project.version !== WORLD_VERSION) errors.push(`Unsupported project version ${project.version}.`);
  if (!project.production?.pipeline) errors.push('Project is missing its production pipeline.');
  if (!project.production?.departments) errors.push('Project is missing its director departments.');
  if (!project.build?.entry) errors.push('Project has no build entry.');
  return { ok: errors.length === 0, errors };
}

export function touchProject(project, now = Date.now()) {
  if (!project) return project;
  project.modified = now;
  return project;
}

export function saveWorldProject(project, storage) {
  const check = validateWorldProject(project);
  if (!check.ok) return { ok: false, message: check.errors.join(' ') };
  try {
    (storage || defaultStorage()).setItem(WORLD_PROJECT_KEY, JSON.stringify(touchProject(project)));
    return { ok: true, message: 'TGG World production saved.' };
  } catch (error) {
    return { ok: false, message: `Could not save the production: ${error.message}` };
  }
}

export function loadWorldProject(storage) {
  try {
    const raw = (storage || defaultStorage()).getItem(WORLD_PROJECT_KEY);
    if (!raw) return { ok: false, message: 'No saved production.' };
    const parsed = JSON.parse(raw);
    const check = validateWorldProject(parsed);
    if (!check.ok) return { ok: false, message: check.errors.join(' '), project: parsed };
    return { ok: true, project: parsed };
  } catch (error) {
    return { ok: false, message: `Could not load the production: ${error.message}` };
  }
}

function defaultStorage() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch {
    // blocked
  }
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

/** A compact status line for the studio hub card. */
export function worldSummary(project) {
  if (!project) return null;
  const stages = Object.values(project.production?.pipeline || {});
  const complete = stages.filter((stage) => stage.status === 'complete').length;
  const gates = Object.values(project.production?.gates || {});
  return {
    title: project.title,
    stagesComplete: complete,
    stagesTotal: STAGES.length,
    gatesApproved: gates.filter((gate) => gate.approved).length,
    gatesTotal: gates.length,
    playable: MISSIONS.filter((mission) => mission.status === 'implemented').length,
    departments: Object.keys(project.production?.departments || {}).length,
  };
}
