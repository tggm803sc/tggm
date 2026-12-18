/**
 * The TGG World story-production pipeline.
 *
 * Sixteen ordered stages, each owned by a department, each producing a real
 * deliverable stored on the project. Major creative decisions are gates: a
 * dependent stage cannot run until a human approves the gate it depends on.
 */
import { GENERATORS } from './generators.js';
import { departmentById } from './departments.js';

const stage = (id, index, title, departmentId, requires, gate, output, lane) => ({
  id,
  index,
  title,
  departmentId,
  requires,
  gate,
  output,
  lane,
});

export const STAGES = [
  stage('concept', 1, 'Game concept and creative brief', 'executive-creative', [], 'greenlight', 'Creative brief', 'story'),
  stage('world-bible', 2, 'World and lore bible', 'world', ['concept'], 'world-lock', 'World bible', 'environments'),
  stage('storyline', 3, 'Main storyline', 'narrative', ['world-bible'], 'story-lock', 'Storyline', 'story'),
  stage('biographies', 4, 'Main and supporting character biographies', 'character', ['storyline'], null, 'Character roster', 'characters'),
  stage('relationships', 5, 'Character relationships and motivations', 'character', ['biographies'], null, 'Relationship matrix', 'characters'),
  stage('arcs', 6, 'Story arcs and chapters', 'narrative', ['relationships'], null, 'Chapter arcs', 'story'),
  stage('mission-structure', 7, 'Mission structure', 'mission', ['arcs', 'world-bible'], 'mission-lock', 'Mission table', 'missions'),
  stage('screenplay', 8, 'Full screenplay and scene scripts', 'screenwriter', ['mission-structure', 'biographies'], 'script-lock', 'Screenplay', 'story'),
  stage('dialogue', 9, 'Dialogue and branching conversations', 'screenwriter', ['screenplay'], null, 'Dialogue trees', 'story'),
  stage('storyboards', 10, 'Storyboard panels', 'storyboard', ['dialogue', 'world-bible'], 'boards-lock', 'Storyboard package', 'cinematics'),
  stage('shot-list', 11, 'Shot lists and camera directions', 'cinematic', ['storyboards'], null, 'Shot list', 'cinematics'),
  stage('cinematics', 12, 'Cinematic previews and cutscene sequencing', 'cinematic', ['shot-list'], null, 'Animatic plan', 'cinematics'),
  stage('audio', 13, 'Voice and sound requirements', 'audio', ['dialogue', 'world-bible'], null, 'Audio requirements', 'audio'),
  stage('mission-implementation', 14, 'Mission implementation', 'gameplay', ['mission-structure', 'cinematics'], 'implementation-lock', 'Implementation manifest', 'gameplay'),
  stage('playtest', 15, 'Playable scene testing', 'qa', ['mission-implementation'], 'playtest-pass', 'Playtest report', 'testing'),
  stage('continuity', 16, 'Story continuity and quality review', 'qa', ['playtest', 'audio'], 'final-review', 'Continuity sign-off', 'testing'),
];

export const STAGE_BY_ID = Object.fromEntries(STAGES.map((entry) => [entry.id, entry]));

export const GATE_LABELS = {
  greenlight: 'Greenlight the concept',
  'world-lock': 'Lock the world and lore',
  'story-lock': 'Lock the storyline',
  'mission-lock': 'Lock the mission structure',
  'script-lock': 'Lock the screenplay',
  'boards-lock': 'Lock the storyboards',
  'implementation-lock': 'Approve the playable implementation',
  'playtest-pass': 'Sign off structural playtest',
  'final-review': 'Final creative and continuity sign-off',
};

export function stageById(id) {
  return STAGE_BY_ID[id] || null;
}

export function stageDepartment(stageId) {
  const entry = stageById(stageId);
  return entry ? departmentById(entry.departmentId) : null;
}

/**
 * A stage is runnable when every dependency is complete and every gate on
 * those dependencies is approved. Gate failures are surfaced, never skipped.
 */
export function stageStatus(project, stageId) {
  const entry = stageById(stageId);
  if (!entry) return { status: 'unknown', reason: 'Unknown stage.' };
  const production = project.production;
  const state = production?.pipeline?.[stageId];
  if (state?.status === 'complete') {
    return {
      status: 'complete',
      artifact: production.artifacts?.[stageId] || null,
      stale: !!state.stale,
      reason: state.stale ? state.staleReason || 'An upstream stage was revised.' : undefined,
    };
  }
  if (state?.status === 'active') return { status: 'active', reason: 'Running.' };
  for (const dependency of entry.requires) {
    const depState = production?.pipeline?.[dependency];
    const depStage = stageById(dependency);
    if (!depState || depState.status !== 'complete') {
      return { status: 'queued', reason: `Waiting for “${depStage?.title || dependency}”.` };
    }
    if (depStage.gate && !production?.gates?.[depStage.gate]?.approved) {
      return {
        status: 'blocked',
        reason: `Gate “${GATE_LABELS[depStage.gate] || depStage.gate}” is awaiting approval.`,
        gate: depStage.gate,
        gateStage: dependency,
      };
    }
  }
  return { status: 'ready', reason: 'Dependencies satisfied.' };
}

export function nextRunnableStage(project) {
  return STAGES.find((entry) => stageStatus(project, entry.id).status === 'ready') || null;
}

export function pipelineProgress(project) {
  const stages = STAGES.map((entry) => ({
    id: entry.id,
    index: entry.index,
    title: entry.title,
    departmentId: entry.departmentId,
    lane: entry.lane,
    output: entry.output,
    gate: entry.gate,
    gateApproved: entry.gate ? !!project.production?.gates?.[entry.gate]?.approved : null,
    ...stageStatus(project, entry.id),
  }));
  const complete = stages.filter((entry) => entry.status === 'complete').length;
  const blocked = stages.filter((entry) => entry.status === 'blocked').length;
  const active = stages.filter((entry) => entry.status === 'active').length;
  const ready = stages.filter((entry) => entry.status === 'ready').length;
  const approvedGates = STAGES.filter((entry) => entry.gate && project.production?.gates?.[entry.gate]?.approved).length;
  const gates = STAGES.filter((entry) => entry.gate).length;
  return {
    stages,
    complete,
    blocked,
    active,
    ready,
    queued: stages.length - complete - blocked - active - ready,
    total: stages.length,
    percent: Math.round((complete / STAGES.length) * 100),
    gates: { approved: approvedGates, total: gates },
  };
}

/** Build the artifact content for a stage, without persisting it. */
export function generateStageContent(project, stageId) {
  const generator = GENERATORS[stageId];
  if (!generator) return { ok: false, message: `No generator for stage ${stageId}.` };
  try {
    const content = generator(project);
    const summary = summarize(stageId, content);
    return { ok: true, content, summary };
  } catch (error) {
    return { ok: false, message: `Generator failed: ${error.message}` };
  }
}

function summarize(stageId, content) {
  switch (stageId) {
    case 'concept':
      return `${content.pillars.length} pillars · ${content.careers.length} careers · ${content.platforms.length} platforms.`;
    case 'world-bible':
      return `${content.city.name}: ${content.districts.length} districts, ${content.factions.length} factions, ${content.timeline.length} timeline entries.`;
    case 'storyline':
      return `${content.chapters.length} chapters, ${content.chapters.reduce((n, c) => n + c.missions.length, 0)} missions.`;
    case 'biographies':
      return `${content.characters.length} characters with motivation, wound and voice.`;
    case 'relationships':
      return `${content.edges.length} relationships across ${content.characters.length} characters.`;
    case 'arcs':
      return `${content.chapterArcs.length} chapter arcs, ${content.characterArcs.length} character arcs.`;
    case 'mission-structure':
      return `${content.missions.length} missions, ${content.implemented.length} implemented, ${content.objectiveCount} objectives.`;
    case 'screenplay':
      return `${content.scenes.length} scenes, ${content.lineCount} lines, ${content.wordCount} words.`;
    case 'dialogue':
      return `${content.lines.length} dialogue lines, ${content.trees.length} branching conversations.`;
    case 'storyboards':
      return `${content.panels.length} panels across ${content.scenes.length} scenes.`;
    case 'shot-list':
      return `${content.shots.length} shots, ${content.totalDuration}s of coverage.`;
    case 'cinematics':
      return `${content.animatic.sceneCount} animatics, ${content.animatic.totalDuration}s total, ${content.cutsceneSequence.length} cutscenes.`;
    case 'audio':
      return `${content.voiceLines.length} voice lines, ${content.ambience.length} ambience beds, ${content.music.length} cues.`;
    case 'mission-implementation':
      return `${content.missions.length} implementable missions, ${content.triggers.length} triggers, ${content.controls.length} control verbs.`;
    case 'playtest':
      return content.report.summary;
    case 'continuity':
      return `${content.continuity.summary} ${content.quality.summary}`;
    default:
      return 'Generated.';
  }
}

/** Human-readable export of an artifact, used by the dashboard copy button. */
export function artifactToText(artifact) {
  if (!artifact) return '';
  const lines = [`# ${artifact.title}`, `Stage: ${artifact.stageId} · revision ${artifact.revision} · ${artifact.generatedBy}`, '', artifact.summary];
  if (artifact.content?.text) lines.push('', artifact.content.text);
  else lines.push('', JSON.stringify(artifact.content, null, 2));
  return lines.join('\n');
}
