/**
 * TGG World AI Director Department.
 *
 * Fourteen production departments with a real mandate, inputs, outputs,
 * review criteria, approval gates and a production history. The pipeline in
 * `pipeline.js` assigns actual stage work to these departments; a department
 * is never a decorative button.
 */

const dept = (id, title, icon, mandate, responsibilities, inputs, outputs, reviewCriteria, gate) => ({
  id,
  title,
  icon,
  mandate,
  responsibilities,
  inputs,
  outputs,
  reviewCriteria,
  gate,
});

export const DEPARTMENTS = [
  dept(
    'executive-creative',
    'Executive Creative Director',
    '◆',
    'Owns the vision, protects the pillars and signs off the gates that change the game’s direction.',
    ['Guard the four creative pillars', 'Resolve department conflicts', 'Approve greenlight, world-lock and final sign-off', 'Keep scope inside the 1.0 opening chapter'],
    ['Creative brief', 'Pillar conflicts', 'Build readiness report'],
    ['Vision decision log', 'Gate approvals', 'Scope rulings'],
    ['Every pillar is represented in the opening hour', 'No stage advances past an unsigned gate', 'Scope guardrails respected'],
    'greenlight',
  ),
  dept(
    'game-director',
    'Game Director',
    '▣',
    'Owns gameplay, pacing and player experience across the opening chapter.',
    ['Define the moment-to-moment loop', 'Set mission pacing and difficulty', 'Review onboarding and tutorial beats', 'Balance reward and progression'],
    ['Mission structure', 'Playtest telemetry', 'Player feedback'],
    ['Gameplay brief', 'Pacing notes', 'Balance revisions'],
    ['First mission teaches every core verb', 'No objective requires an untaught system', 'Reward pacing supports the next mission'],
    'pacing-lock',
  ),
  dept(
    'narrative',
    'Narrative Director',
    '✦',
    'Owns the story, character arcs and the thematic spine of TGG World.',
    ['Develop the storyline and chapter arcs', 'Maintain character motivation and continuity', 'Approve story-lock', 'Resolve narrative conflicts between missions'],
    ['Creative brief', 'World bible', 'Character biographies'],
    ['Storyline', 'Chapter arcs', 'Continuity rulings'],
    ['Every chapter has a theme and a turn', 'Character choices have consequences', 'Airport sequence precedes the Maya storyline'],
    'story-lock',
  ),
  dept(
    'screenwriter',
    'Screenwriter AI',
    '✎',
    'Writes scenes, dialogue, missions and cutscenes that the runtime can actually play.',
    ['Write screenplay scenes and action lines', 'Write branching dialogue with real choices', 'Keep subtitles readable and in-voice', 'Mark voice and sound requirements'],
    ['Storyline', 'Character voices', 'Mission structure'],
    ['Screenplay', 'Dialogue trees', 'Scene scripts'],
    ['No speaker without a cast record', 'Choices change state, not just text', 'Average line length fits subtitles'],
    'script-lock',
  ),
  dept(
    'storyboard',
    'Storyboard Director',
    '▤',
    'Turns approved scripts into visual shot sequences with framing and blocking.',
    ['Board every scene beat', 'Assign framing, lens and blocking', 'Mark dialogue coverage per panel', 'Flag panels that cannot be implemented'],
    ['Screenplay', 'Location plans', 'Visual identity'],
    ['Storyboard panels', 'Panel notes', 'Boards-ready package'],
    ['Every scene has panels', 'Every panel covers a real line or a real beat', 'Blocking is playable in the location'],
    'boards-lock',
  ),
  dept(
    'cinematic',
    'Cinematic Director',
    '▷',
    'Plans camera language, transitions, framing and cutscene sequencing.',
    ['Build shot lists and camera paths', 'Choose transitions and cut rhythm', 'Plan animatics and cinematic previews', 'Hand implementable camera keys to gameplay'],
    ['Storyboard panels', 'Visual identity', 'Location geometry'],
    ['Shot lists', 'Camera paths', 'Animatic plan'],
    ['Camera path starts and ends cleanly', 'Cuts respect the 180° rule where characters face off', 'Animatic duration matches the scene'],
    'cinematics-lock',
  ),
  dept(
    'world',
    'World Director',
    '◈',
    'Owns Meridian: districts, landmarks, environments and how the city is entered.',
    ['Maintain the world and lore bible', 'Plan districts and landmarks', 'Specify environment performance budgets', 'Approve world-lock'],
    ['Creative brief', 'Visual identity', 'Performance targets'],
    ['World bible', 'Location briefs', 'Environment task list'],
    ['Every playable location has a landmark and a purpose', 'No district duplicates another’s function', 'Mobile draw budgets are respected'],
    'world-lock',
  ),
  dept(
    'mission',
    'Mission Director',
    '◎',
    'Designs missions, objectives, challenges and branching outcomes.',
    ['Structure missions into dispatchable objectives', 'Define rewards, unlocks and prerequisites', 'Design branches with consequences', 'Approve mission-lock'],
    ['Storyline', 'Location briefs', 'Gameplay verbs'],
    ['Mission structure', 'Objective tables', 'Reward tables'],
    ['Objectives map 1:1 to runtime events', 'Opening mission is playable, not a text card', 'No mission unlocks missing content'],
    'mission-lock',
  ),
  dept(
    'character',
    'Character Director',
    '☺',
    'Creates characters, appearances, personalities, relationships and animations.',
    ['Maintain biographies and motivations', 'Resolve looks into buildable parameters', 'Maintain the relationship matrix', 'Approve casting and player appearance options'],
    ['Storyline', 'Casting needs', 'Art direction'],
    ['Character roster', 'Relationship matrix', 'Appearance option set'],
    ['Every character has motivation and wound', 'Relationship edges resolve', 'Every avatar option builds in the runtime'],
    'cast-lock',
  ),
  dept(
    'art',
    'Art Director',
    '◐',
    'Maintains visual identity, lighting, materials and style across every department.',
    ['Set palette and lighting rules', 'Review materials and UI voice', 'Keep the camera and colour language consistent', 'Reject drift from the visual identity'],
    ['Creative brief', 'Location briefs', 'Screenshots and captures'],
    ['Visual identity guide', 'Lighting rules', 'Art review notes'],
    ['Palette is limited and used consistently', 'Faces stay readable in night exteriors', 'UI never covers dialogue performance'],
    'art-lock',
  ),
  dept(
    'audio',
    'Audio Director',
    '♪',
    'Owns music, sound effects, voice and environmental audio requirements.',
    ['Derive voice lines from the screenplay', 'Specify ambience per location', 'Place music cues against scenes', 'Set the mix and ducking rules'],
    ['Screenplay', 'Location list', 'Visual identity'],
    ['Voice requirements', 'Ambience beds', 'Music cue sheet'],
    ['Every scene has ambience and a music intent', 'Every spoken line has a voice requirement', 'Dialogue is protected in the mix'],
    'audio-lock',
  ),
  dept(
    'gameplay',
    'Gameplay Director',
    '⬢',
    'Owns controls, vehicles, interactions and game systems.',
    ['Map approved boards to runtime triggers', 'Implement mission objectives and zones', 'Own vehicle, interaction and HUD behaviour', 'Hand a testable build to QA'],
    ['Mission structure', 'Approved boards', 'Technical budgets'],
    ['Mission implementation', 'Control and interaction spec', 'Testable build'],
    ['Every objective is reachable in the runtime', 'Interaction prompts exist for every interact objective', 'Vehicle and on-foot states hand off cleanly'],
    'implementation-lock',
  ),
  dept(
    'technical',
    'Technical Director',
    '⌗',
    'Monitors performance, architecture and platform compatibility.',
    ['Maintain PC and mobile performance profiles', 'Set draw and texture budgets', 'Verify saves, WebGL recovery and platform limits', 'Block builds that exceed budget'],
    ['Build candidates', 'Profiles', 'Device reports'],
    ['Performance profile', 'Compatibility report', 'Technical blockers'],
    ['PC and mobile profiles are separate', 'Save schema is versioned and migrated', 'No unbounded per-frame allocation in the loop'],
    'technical-lock',
  ),
  dept(
    'qa',
    'QA Director',
    '✓',
    'Creates test plans, catches bugs and verifies that the game is actually playable.',
    ['Run structural playtests before every gate', 'Run continuity and quality review', 'Record human playtest evidence separately', 'Publish release blockers honestly'],
    ['Testable build', 'Mission tables', 'Save fixtures'],
    ['Playtest report', 'Continuity report', 'Release blocker list'],
    ['No structural failure ships', 'Human playtest is recorded, not inferred', 'Device acceptance is reported as outstanding'],
    'final-review',
  ),
];

export const DEPARTMENT_BY_ID = Object.fromEntries(DEPARTMENTS.map((department) => [department.id, department]));

export function createDepartmentState() {
  return DEPARTMENTS.reduce((state, department) => {
    state[department.id] = {
      id: department.id,
      status: 'idle',
      assignedTask: null,
      completedStages: [],
      revisions: 0,
      history: [],
      gate: department.gate,
      gateApproved: false,
    };
    return state;
  }, {});
}

export function departmentById(id) {
  return DEPARTMENT_BY_ID[id] || null;
}
