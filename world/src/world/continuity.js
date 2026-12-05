/**
 * Story continuity and quality checks.
 *
 * These are real cross-reference checks, not a checklist of opinions: a
 * mission without an existing location, a line spoken by an uncast character
 * or a storyboard panel pointing at a missing scene fails here.
 */
import { CHAPTERS, MISSIONS, SCENES, STORYBOARD_PANELS, MUSIC_CUES, AMBIENCE_BEDS, missionById } from './data/story.js';
import { CAREERS, LORE, APPEARANCE_OPTIONS } from './data/bible.js';
import { CHARACTERS, characterById } from './data/cast.js';

const ids = (list) => new Set(list.map((item) => item.id));

export function runContinuityChecks() {
  const checks = [];
  const issue = (id, detail) => checks.push({ id, status: 'fail', detail });
  const warn = (id, detail) => checks.push({ id, status: 'warn', detail });
  const pass = (id, detail) => checks.push({ id, status: 'pass', detail });

  const missionIds = ids(MISSIONS);
  const chapterIds = ids(CHAPTERS);
  const sceneIds = ids(SCENES);
  const characterIds = ids(CHARACTERS);
  const locationIds = ids(LORE.districts);

  // 1. Chapter → mission integrity and ordering.
  let chapterProblems = [];
  CHAPTERS.forEach((chapter) => {
    const missions = MISSIONS.filter((mission) => mission.chapterId === chapter.id).sort((a, b) => a.order - b.order);
    if (!missions.length) chapterProblems.push(`${chapter.id} has no missions`);
    missions.forEach((mission, index) => {
      if (mission.order !== index + 1) chapterProblems.push(`${mission.id} order ${mission.order} should be ${index + 1}`);
    });
    chapter.missionIds.forEach((id) => {
      if (!missionIds.has(id)) chapterProblems.push(`${chapter.id} references missing mission ${id}`);
      else if (missionById(id)?.chapterId !== chapter.id) chapterProblems.push(`${id} is not in ${chapter.id}`);
    });
    const listed = new Set(chapter.missionIds);
    missions.forEach((mission) => {
      if (!listed.has(mission.id)) chapterProblems.push(`${mission.id} missing from ${chapter.id}.missionIds`);
    });
  });
  if (chapterProblems.length) issue('chapter-mission-integrity', chapterProblems.join('; '));
  else pass('chapter-mission-integrity', `${CHAPTERS.length} chapters, ${MISSIONS.length} missions, ordering valid.`);

  // 2. Mission references.
  const missionProblems = [];
  const objectiveIds = new Set();
  MISSIONS.forEach((mission) => {
    if (!chapterIds.has(mission.chapterId)) missionProblems.push(`${mission.id} has unknown chapter`);
    if (!locationIds.has(mission.locationId)) missionProblems.push(`${mission.id} has unknown location ${mission.locationId}`);
    if (mission.giverId && !characterIds.has(mission.giverId)) missionProblems.push(`${mission.id} has unknown giver ${mission.giverId}`);
    if (!Array.isArray(mission.objectives) || mission.objectives.length < 2) missionProblems.push(`${mission.id} needs at least two objectives`);
    (mission.objectives || []).forEach((objective) => {
      if (objectiveIds.has(objective.id)) missionProblems.push(`duplicate objective id ${objective.id}`);
      objectiveIds.add(objective.id);
    });
    (mission.unlocks || []).forEach((unlock) => {
      if (unlock.startsWith('m') && !missionIds.has(unlock) && !chapterIds.has(unlock)) {
        missionProblems.push(`${mission.id} unlocks missing ${unlock}`);
      }
    });
  });
  if (missionProblems.length) issue('mission-integrity', missionProblems.join('; '));
  else pass('mission-integrity', 'All mission chapters, locations, givers, objectives and unlocks resolve.');

  // 3. Screenplay integrity.
  const sceneProblems = [];
  SCENES.forEach((scene) => {
    if (!missionIds.has(scene.missionId)) sceneProblems.push(`${scene.id} has unknown mission`);
    if (!locationIds.has(scene.locationId)) sceneProblems.push(`${scene.id} has unknown location`);
    scene.cast.forEach((id) => {
      if (!characterIds.has(id)) sceneProblems.push(`${scene.id} casts missing character ${id}`);
    });
    scene.dialogue.forEach((line) => {
      if (line.speakerId && !characterIds.has(line.speakerId)) sceneProblems.push(`${line.id} spoken by missing ${line.speakerId}`);
      if (!line.line || !String(line.line).trim()) sceneProblems.push(`${line.id} is empty dialogue`);
      if (!(line.timing > 0)) sceneProblems.push(`${line.id} needs positive timing`);
    });
    (scene.branches || []).forEach((branch) => {
      if (!branch.options.length) sceneProblems.push(`${branch.id} has no options`);
      branch.options.forEach((option) => {
        if (!option.response) sceneProblems.push(`${option.id} has no response`);
      });
    });
  });
  if (sceneProblems.length) issue('screenplay-integrity', sceneProblems.join('; '));
  else pass('screenplay-integrity', `${SCENES.length} scenes, all cast and dialogue speakers resolve.`);

  // 4. Storyboard integrity.
  const boardProblems = [];
  const shotNumbers = new Set();
  STORYBOARD_PANELS.forEach((panel) => {
    if (!sceneIds.has(panel.sceneId)) boardProblems.push(`${panel.id} points at missing scene`);
    const scene = SCENES.find((s) => s.id === panel.sceneId);
    (panel.dialogueIds || []).forEach((id) => {
      if (!scene?.dialogue.some((line) => line.id === id)) boardProblems.push(`${panel.id} covers missing line ${id}`);
    });
    if (shotNumbers.has(panel.shotNumber)) boardProblems.push(`duplicate shot number ${panel.shotNumber}`);
    shotNumbers.add(panel.shotNumber);
    if (!(panel.duration > 0)) boardProblems.push(`${panel.id} has no duration`);
    if (!panel.camera || !panel.blocking) boardProblems.push(`${panel.id} needs camera and blocking`);
  });
  if (boardProblems.length) issue('storyboard-integrity', boardProblems.join('; '));
  else pass('storyboard-integrity', `${STORYBOARD_PANELS.length} panels, all shots and covered lines resolve.`);

  // 5. Opening order: airport before the Maya studio storyline.
  const opening = missionById('m1-01-deadline-gate-9');
  const studio = missionById('m1-02-the-room');
  if (!opening || !studio) issue('opening-order', 'The airport and studio missions must both exist.');
  else if (opening.order < studio.order && opening.locationId === 'runway') {
    pass('opening-order', 'Airport cargo mission precedes the Studio 808 / Maya storyline.');
  } else issue('opening-order', 'The airport mission must come before the studio mission.');

  // 6. Audio cues.
  const audioProblems = [];
  MUSIC_CUES.forEach((cue) => {
    if (!sceneIds.has(cue.sceneId)) audioProblems.push(`${cue.id} scores missing scene`);
  });
  AMBIENCE_BEDS.forEach((bed) => {
    if (!locationIds.has(bed.locationId)) audioProblems.push(`${bed.id} has missing location`);
  });
  if (audioProblems.length) issue('audio-integrity', audioProblems.join('; '));
  else pass('audio-integrity', `${MUSIC_CUES.length} music cues and ${AMBIENCE_BEDS.length} ambience beds resolve.`);

  // 7. Cast coverage for every scene.
  const castless = SCENES.filter((scene) => scene.cast.length === 0 && !scene.dialogue.some((line) => line.speakerId));
  if (castless.length) warn('cast-coverage', `${castless.length} scenes are player-only: ${castless.map((s) => s.id).join(', ')}`);
  else pass('cast-coverage', 'Every scene has on-screen cast.');

  // 8. Careers and appearance options must be complete enough to create a player.
  const careerProblems = CAREERS.filter((career) => !career.startingSkills || !career.label).map((career) => career.id);
  const appearanceProblems = Object.entries(APPEARANCE_OPTIONS)
    .filter(([key, list]) => key !== 'accessories' && (!Array.isArray(list) || !list.length))
    .map(([key]) => key);
  if (careerProblems.length || appearanceProblems.length) {
    issue('player-creation-integrity', `Careers: ${careerProblems.join(', ') || 'ok'}; appearance: ${appearanceProblems.join(', ') || 'ok'}`);
  } else {
    pass('player-creation-integrity', `${CAREERS.length} careers and all appearance groups present.`);
  }

  // 9. Relationship edges point at real characters.
  const relationProblems = [];
  CHARACTERS.forEach((character) => {
    (character.relationships || []).forEach((relation) => {
      if (!characterById(relation.with)) relationProblems.push(`${character.id} → missing ${relation.with}`);
    });
  });
  if (relationProblems.length) issue('relationship-integrity', relationProblems.join('; '));
  else pass('relationship-integrity', 'Every relationship edge resolves to a cast member.');

  const failures = checks.filter((check) => check.status === 'fail').length;
  const warnings = checks.filter((check) => check.status === 'warn').length;
  return {
    ok: failures === 0,
    failures,
    warnings,
    checks,
    summary:
      failures === 0
        ? `Continuity clean: ${checks.length} checks, ${warnings} warning${warnings === 1 ? '' : 's'}.`
        : `${failures} continuity failure${failures === 1 ? '' : 's'} across ${checks.length} checks.`,
  };
}

/**
 * Quality review used by the QA Director after continuity. Each criterion is
 * tied to something measurable in the content rather than a vibe.
 */
export function runQualityReview() {
  const lines = SCENES.flatMap((scene) => scene.dialogue);
  const spoken = lines.filter((line) => line.speakerId);
  const playerLines = lines.filter((line) => !line.speakerId);
  const avgLineWords = lines.reduce((sum, line) => sum + String(line.line).split(/\s+/).length, 0) / Math.max(lines.length, 1);
  const avgTiming = lines.reduce((sum, line) => sum + line.timing, 0) / Math.max(lines.length, 1);
  const screensWithChoices = SCENES.filter((scene) => (scene.branches || []).length).length;
  const criteria = [
    {
      id: 'dialogue-balance',
      label: 'Player and character voice balance',
      status: playerLines.length >= 5 && spoken.length >= playerLines.length ? 'pass' : 'warn',
      detail: `${spoken.length} spoken lines against ${playerLines.length} player lines.`,
    },
    {
      id: 'line-length',
      label: 'Subtitles stay readable',
      status: avgLineWords <= 26 ? 'pass' : 'warn',
      detail: `Average ${avgLineWords.toFixed(1)} words per line (target ≤ 26).`,
    },
    {
      id: 'dialogue-pacing',
      label: 'Dialogue timing is plausible',
      status: avgTiming >= 1.2 && avgTiming <= 8 ? 'pass' : 'warn',
      detail: `Average ${avgTiming.toFixed(1)}s per line (target 1.2–8s).`,
    },
    {
      id: 'branching',
      label: 'Branching exists before the first release',
      status: screensWithChoices >= 2 ? 'pass' : 'warn',
      detail: `${screensWithChoices} scenes carry explicit choices.`,
    },
    {
      id: 'playable-coverage',
      label: 'Opening chapter has playable content',
      status: MISSIONS.filter((mission) => mission.status === 'implemented').length >= 2 ? 'pass' : 'fail',
      detail: `${MISSIONS.filter((mission) => mission.status === 'implemented').length} missions implemented, ${MISSIONS.length} designed.`,
    },
  ];
  const failures = criteria.filter((criterion) => criterion.status === 'fail').length;
  return {
    ok: failures === 0,
    failures,
    criteria,
    summary: failures ? `${failures} quality criteria failed.` : 'Quality review passes all measurable criteria.',
  };
}
