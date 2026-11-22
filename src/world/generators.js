/**
 * Stage generators.
 *
 * Every generator derives its deliverable from the authored project data and
 * returns a structured document. Nothing is randomised: running the same stage
 * twice produces the same artifact, which is what makes review meaningful.
 */
import {
  CREATIVE_BRIEF,
  CAREERS,
  LORE,
  VISUAL_IDENTITY,
  AUDIO_IDENTITY,
  APPEARANCE_OPTIONS,
  WORLD_TITLE,
} from './data/bible.js';
import { CHARACTERS, relationshipEdges, OPENING_CAST } from './data/cast.js';
import {
  CHAPTERS,
  MISSIONS,
  SCENES,
  STORYBOARD_PANELS,
  MUSIC_CUES,
  AMBIENCE_BEDS,
  missionById,
  panelsForScene,
} from './data/story.js';
import { buildShotList, buildAnimatic, buildCameraPath, boardToScene } from './storyboard.js';
import { runContinuityChecks, runQualityReview } from './continuity.js';
import { runStructuralPlaytest } from './playtest.js';
import { missionSteps } from './mission-state.js';

const clone = (value) => JSON.parse(JSON.stringify(value));

function chapterMissions(chapterId) {
  return MISSIONS.filter((mission) => mission.chapterId === chapterId).sort((a, b) => a.order - b.order);
}

function missionPrerequisites(mission) {
  const chapter = CHAPTERS.find((entry) => entry.id === mission.chapterId);
  const siblings = chapterMissions(mission.chapterId);
  if (mission.order > 1) return [siblings[mission.order - 2].id];
  const index = CHAPTERS.findIndex((entry) => entry.id === chapter.id);
  if (index === 0) return [];
  const previous = CHAPTERS[index - 1];
  const previousMissions = chapterMissions(previous.id);
  return previousMissions.length ? [previousMissions[previousMissions.length - 1].id] : [];
}

function formatTimecode(seconds) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const rest = (total - minutes * 60).toFixed(1).padStart(4, '0');
  return `${minutes}:${rest}`;
}

function screenplayText() {
  const blocks = [];
  SCENES.forEach((scene) => {
    blocks.push(scene.slug, '');
    scene.action.forEach((line) => blocks.push(line, ''));
    scene.dialogue.forEach((line) => {
      const speaker = line.speakerId
        ? CHARACTERS.find((character) => character.id === line.speakerId)?.name?.toUpperCase()
        : 'PLAYER';
      blocks.push(`${speaker}`, `    ${line.line}`, '');
    });
    (scene.branches || []).forEach((branch) => {
      blocks.push(`CHOICE — ${branch.prompt}`, '');
      branch.options.forEach((option) => {
        blocks.push(`    ${option.label}. ${option.response}`, '');
      });
    });
  });
  return blocks.join('\n');
}

export const GENERATORS = {
  concept() {
    return {
      title: WORLD_TITLE,
      projectType: CREATIVE_BRIEF.projectType,
      logline: CREATIVE_BRIEF.logline,
      elevator: CREATIVE_BRIEF.elevator,
      pillars: clone(CREATIVE_BRIEF.pillars),
      audience: CREATIVE_BRIEF.audience,
      ratingTarget: CREATIVE_BRIEF.ratingTarget,
      platforms: [...CREATIVE_BRIEF.platforms],
      identity: CREATIVE_BRIEF.identity,
      comparables: clone(CREATIVE_BRIEF.comparables),
      scopeGuardrails: [...CREATIVE_BRIEF.scopeGuardrails],
      careers: CAREERS.map((career) => ({ id: career.id, label: career.label, tagline: career.tagline })),
      performanceTargets: clone(CREATIVE_BRIEF.performanceTargets),
      decision: 'Greenlight the opening chapter as a playable airport-to-studio sequence, not a text prototype.',
    };
  },

  'world-bible'() {
    return {
      city: clone(LORE.city),
      districts: clone(LORE.districts),
      factions: clone(LORE.factions),
      timeline: clone(LORE.timeline),
      glossary: clone(LORE.glossary),
      visualIdentity: clone(VISUAL_IDENTITY),
      audioIdentity: clone(AUDIO_IDENTITY),
      openingLocation: 'runway',
      secondLocation: 'studio-row',
      note: 'The Salt Flats exist in the bible and stay off the opening critical path.',
    };
  },

  storyline() {
    return {
      logline: CREATIVE_BRIEF.logline,
      chapters: CHAPTERS.map((chapter) => ({
        id: chapter.id,
        number: chapter.number,
        title: chapter.title,
        logline: chapter.logline,
        theme: chapter.theme,
        arc: chapter.arc,
        missions: chapterMissions(chapter.id).map((mission) => ({
          id: mission.id,
          order: mission.order,
          title: mission.title,
          logline: mission.logline,
          status: mission.status,
        })),
      })),
      acts: [
        {
          act: 1,
          name: 'Access',
          detail: 'The player earns a room: airport cargo, first session, first radio play, first release.',
          chapters: ['ch1-arrival'],
        },
        {
          act: 2,
          name: 'Leverage',
          detail: 'The city answers: Crown offers a contract, The Vault offers a crowd, Harborline offers capital.',
          chapters: ['ch2-signal'],
        },
        {
          act: 3,
          name: 'Ownership',
          detail: 'The player chooses what to own — the record, the room or the block.',
          chapters: ['ch3-room-808'],
        },
      ],
      orderingRule: 'Airport cargo (m1-01) precedes Studio 808 and the Maya storyline (m1-02).',
    };
  },

  biographies() {
    return {
      characters: CHARACTERS.map((character) => ({
        id: character.id,
        name: character.name,
        role: character.role,
        age: character.age,
        district: character.district,
        bio: character.bio,
        motivation: character.motivation,
        wound: character.wound,
        voice: character.voice,
        traits: [...character.traits],
        arc: character.arc,
        look: clone(character.look),
        openingCast: OPENING_CAST.includes(character.id),
      })),
      appearanceOptions: clone(APPEARANCE_OPTIONS),
      castingNote: 'Every opening character is built from editable parameters, never a locked mesh.',
    };
  },

  relationships() {
    const edges = relationshipEdges();
    const counts = CHARACTERS.map((character) => ({
      id: character.id,
      name: character.name,
      edges: edges.filter((edge) => edge.from === character.id || edge.to === character.id).length,
    }));
    return {
      characters: CHARACTERS.map((character) => ({ id: character.id, name: character.name })),
      edges,
      counts,
      motivations: CHARACTERS.map((character) => ({
        id: character.id,
        motivation: character.motivation,
        wound: character.wound,
      })),
      alliances: edges.filter((edge) => ['ally', 'old friend', 'friend', 'collaborator'].includes(edge.type)).map((edge) => edge.id),
      conflicts: edges.filter((edge) => ['adversary', 'rival', 'contract', 'unfinished'].includes(edge.type)).map((edge) => edge.id),
    };
  },

  arcs() {
    return {
      chapterArcs: CHAPTERS.map((chapter) => ({
        id: chapter.id,
        title: chapter.title,
        theme: chapter.theme,
        arc: chapter.arc,
        turn: chapterMissions(chapter.id).map((mission) => `${mission.title}: ${mission.logline}`),
      })),
      characterArcs: CHARACTERS.map((character) => ({
        id: character.id,
        name: character.name,
        arc: character.arc,
        openingRole: OPENING_CAST.includes(character.id) ? 'on-screen in the opening chapter' : 'introduced in chapters two and three',
      })),
      playerArc:
        'From arrival with nothing to authorship of the Meridian sound. Each chapter asks for a larger signature.',
    };
  },

  'mission-structure'() {
    const missions = MISSIONS.map((mission) => ({
      id: mission.id,
      chapterId: mission.chapterId,
      order: mission.order,
      title: mission.title,
      logline: mission.logline,
      locationId: mission.locationId,
      giverId: mission.giverId,
      missionType: mission.missionType,
      status: mission.status,
      playableSceneId: mission.playableSceneId || null,
      prerequisites: missionPrerequisites(mission),
      objectives: mission.objectives.map((objective) => ({ ...objective })),
      rewards: clone(mission.rewards),
      unlocks: [...mission.unlocks],
      timeLimitSeconds: mission.timeLimitSeconds || 0,
      timecode: mission.timeLimitSeconds ? formatTimecode(mission.timeLimitSeconds) : 'untimed',
    }));
    return {
      missions,
      objectiveCount: missions.reduce((sum, mission) => sum + mission.objectives.length, 0),
      implemented: missions.filter((mission) => mission.status === 'implemented').map((mission) => mission.id),
      designed: missions.filter((mission) => mission.status === 'designed').map((mission) => mission.id),
      opening: missions[0],
      rule: 'A mission ships only when every objective maps to a runtime event and a reachable zone.',
    };
  },

  screenplay() {
    const scenes = SCENES.map((scene) => ({
      id: scene.id,
      missionId: scene.missionId,
      number: scene.number,
      slug: scene.slug,
      locationId: scene.locationId,
      timeOfDay: scene.timeOfDay,
      cast: [...scene.cast],
      synopsis: scene.synopsis,
      action: [...scene.action],
      dialogue: scene.dialogue.map((line) => ({ ...line })),
      branches: clone(scene.branches || []),
      sound: clone(scene.sound),
      duration: scene.duration,
    }));
    const lines = scenes.flatMap((scene) => scene.dialogue);
    return {
      scenes,
      lineCount: lines.length,
      wordCount: lines.reduce((sum, line) => sum + String(line.line).split(/\s+/).length, 0),
      estimatedRuntime: scenes.reduce((sum, scene) => sum + scene.duration, 0),
      text: screenplayText(),
    };
  },

  dialogue() {
    const lines = SCENES.flatMap((scene) =>
      scene.dialogue.map((line) => ({
        ...line,
        sceneId: scene.id,
        missionId: scene.missionId,
        speakerName: line.speakerId ? CHARACTERS.find((character) => character.id === line.speakerId)?.name || line.speakerId : 'Player',
      })),
    );
    const trees = SCENES.filter((scene) => (scene.branches || []).length).map((scene) => ({
      sceneId: scene.id,
      missionId: scene.missionId,
      branches: clone(scene.branches),
    }));
    const choices = trees.reduce((sum, tree) => sum + tree.branches.reduce((n, branch) => n + branch.options.length, 0), 0);
    return {
      lines,
      trees,
      choiceCount: choices,
      subtitleRule: 'Two lines maximum, 42 characters per line, 1.2–8 seconds on screen.',
      branchRule: 'Every option must write state (reputation or trust), not only swap a sentence.',
    };
  },

  storyboards() {
    const scenes = SCENES.map((scene) => ({
      sceneId: scene.id,
      slug: scene.slug,
      missionId: scene.missionId,
      panels: panelsForScene(scene.id).map((panel) => ({
        ...panel,
        dialogue: (panel.dialogueIds || []).map((id) => scene.dialogue.find((line) => line.id === id)?.line || ''),
      })),
    })).filter((scene) => scene.panels.length);
    return {
      scenes,
      panels: clone(STORYBOARD_PANELS),
      framingCounts: STORYBOARD_PANELS.reduce((counts, panel) => {
        counts[panel.framing] = (counts[panel.framing] || 0) + 1;
        return counts;
      }, {}),
      note: 'Boards are generated from approved scenes; a board without a scene is a continuity failure.',
    };
  },

  'shot-list'() {
    const list = buildShotList(STORYBOARD_PANELS);
    return {
      shots: list.shots,
      totalDuration: list.totalDuration,
      cutCount: list.cutCount,
      byScene: SCENES.filter((scene) => panelsForScene(scene.id).length).map((scene) => ({
        sceneId: scene.id,
        slug: scene.slug,
        shots: buildShotList(panelsForScene(scene.id)).shots,
      })),
      text: list.shots
        .map(
          (shot) =>
            `${String(shot.shotNumber).padStart(2, '0')}. ${shot.framing} ${shot.lens} — ${shot.camera} [${shot.start}s–${shot.end}s, ${shot.transition}]`,
        )
        .join('\n'),
    };
  },

  cinematics() {
    const animatic = buildAnimatic(SCENES.filter((scene) => panelsForScene(scene.id).length));
    return {
      animatic,
      cameraPaths: SCENES.filter((scene) => panelsForScene(scene.id).length).map((scene) => buildCameraPath(scene.id)),
      cutsceneSequence: animatic.boards.map((board, index) => ({
        order: index + 1,
        sceneId: board.sceneId,
        slug: board.slug,
        start: board.start,
        end: board.end,
        duration: board.duration,
        transitionIn: index === 0 ? 'fade' : 'cut',
        scoreCue: board.scoreCue,
      })),
      previewRule: 'Animatic previews use the real camera path and the real dialogue timings; placeholders are labelled.',
    };
  },

  audio() {
    const voiceLines = SCENES.flatMap((scene) =>
      scene.dialogue
        .filter((line) => line.speakerId)
        .map((line) => ({
          id: line.id,
          sceneId: scene.id,
          speakerId: line.speakerId,
          speakerName: CHARACTERS.find((character) => character.id === line.speakerId)?.name || line.speakerId,
          emotion: line.emotion,
          timing: line.timing,
          line: line.line,
          status: 'placeholder-required',
        })),
    );
    return {
      voiceLines,
      ambience: clone(AMBIENCE_BEDS),
      music: clone(MUSIC_CUES),
      mix: AUDIO_IDENTITY.mix,
      stems: clone(AUDIO_IDENTITY.stems),
      voicePlaceholderPolicy: 'Unrecorded lines are marked placeholder-required; they are never presented as final VO.',
    };
  },

  'mission-implementation'(project) {
    const implemented = MISSIONS.filter((mission) => mission.status === 'implemented');
    const boardsApproved = !!project?.production?.gates?.['boards-lock']?.approved;
    const missions = implemented.map((mission) => {
      const steps = missionSteps(mission.id);
      const screenplayScene = SCENES.find((entry) => entry.missionId === mission.id && panelsForScene(entry.id).length);
      const scene = screenplayScene ? boardToScene(screenplayScene.id, { approved: boardsApproved }) : { ok: false };
      return {
        id: mission.id,
        title: mission.title,
        sceneId: mission.playableSceneId,
        locationId: mission.locationId,
        vehicle: mission.implementation?.vehicle || null,
        zones: {
          pickup: mission.implementation?.pickupZone || null,
          delivery: mission.implementation?.deliveryZone || null,
        },
        objectives: steps.map((step) => ({
          objectiveId: step.objectiveId,
          label: step.label,
          event: step.event,
          next: step.next,
        })),
        tool: mission.implementation?.tool || null,
        controls: mission.implementation?.tutorial || [],
        sceneImplementation: scene.ok ? { sceneId: scene.sceneId, shots: scene.shots.length, duration: scene.duration } : null,
      };
    });
    return {
      missions,
      triggers: [
        { id: 'trigger-van-entry', zone: 'curb-3', event: 'enter-vehicle', objective: 'reach-van' },
        { id: 'trigger-cargo-arrival', zone: 'cargo-shed-bay-2', event: 'arrive-pickup', objective: 'drive-cargo' },
        { id: 'trigger-cargo-latch', zone: 'crate-808', event: 'cargo-loaded', objective: 'load-cargo' },
        { id: 'trigger-studio-arrival', zone: 'studio-808-loading', event: 'arrive-delivery', objective: 'deliver-studio' },
        { id: 'trigger-unload', zone: 'studio-808-loading', event: 'cargo-unloaded', objective: 'unload-cargo' },
        { id: 'trigger-maya-briefing', zone: 'studio-console', event: 'dialogue-complete', objective: 'meet-tariq' },
      ],
      controls: [
        { id: 'move', keys: 'WASD / arrows / left stick', touch: 'virtual stick' },
        { id: 'camera', keys: 'drag / right stick', touch: 'drag' },
        { id: 'interact', keys: 'E or F', touch: 'interact button' },
        { id: 'enter-vehicle', keys: 'E or F near the van', touch: 'interact button' },
        { id: 'brake', keys: 'Space', touch: 'brake button' },
        { id: 'phone', keys: 'P or Tab', touch: 'phone button' },
        { id: 'pause', keys: 'Escape', touch: 'pause button' },
      ],
      build: {
        target: 'browser WebGL, PC and Android profiles',
        performanceProfiles: ['pc', 'mobile'],
        saveSchema: 'tgg-world-save v1',
      },
      note: 'The airport mission and the Studio 808 session are implemented in the playable build; later missions are designed only.',
    };
  },

  playtest() {
    const report = runStructuralPlaytest({ missionId: 'm1-01-deadline-gate-9' });
    return {
      report,
      humanPlaytest: {
        status: 'not-recorded',
        detail: 'Structural checks pass without a renderer. A human playtest still has to be recorded for release.',
      },
      deviceMatrix: [
        { platform: 'PC browser', status: 'in-progress', detail: 'Automated structural checks pass; frame pacing still to be measured on target hardware.' },
        { platform: 'Android', status: 'outstanding', detail: 'Touch input, safe areas and real GPU behaviour require a physical device.' },
        { platform: 'iOS Safari', status: 'outstanding', detail: 'Audio unlock and WebGL memory behaviour require a physical device.' },
      ],
    };
  },

  continuity() {
    const continuity = runContinuityChecks();
    const quality = runQualityReview();
    const blockers = [];
    if (!continuity.ok) blockers.push(...continuity.checks.filter((check) => check.status === 'fail').map((check) => check.detail));
    if (!quality.ok) blockers.push(...quality.criteria.filter((criterion) => criterion.status === 'fail').map((criterion) => criterion.detail));
    return {
      continuity,
      quality,
      blockers,
      signoff: continuity.ok && quality.ok
        ? 'Continuity and quality criteria pass. Human playtest and device acceptance remain outstanding.'
        : 'Sign-off withheld until the reported failures are fixed.',
      nextRevisionFocus: continuity.ok ? [] : continuity.checks.filter((check) => check.status === 'fail').map((check) => check.id),
    };
  },
};
