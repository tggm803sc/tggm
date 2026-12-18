/**
 * Education engine.
 *
 * One shared engine for elementary, middle, high school, college and trade
 * school: terms, courses, a timetable, activities, grades, graduation and the
 * career head start each path gives. Every stage can be entered directly, and
 * `skipToAdult` exists because a player who wants to make beats at twenty-one
 * should never have to sit through the fifth grade twice.
 */
import { readSlice, writeSlice } from './life-save.js';

const course = (id, name, credits = 1) => ({ id, name, credits });

export const STAGES = Object.freeze([
  {
    id: 'elementary',
    label: 'Elementary school',
    ages: '6–10',
    schoolId: 'chester-elementary',
    terms: 8,
    creditsToGraduate: 8,
    skip: false,
    blurb: 'Reading, numbers, recorder, recess. Music starts here.',
    courses: [course('reading', 'Reading'), course('math', 'Numbers'), course('music', 'Music & Recorder'), course('recess', 'Recess')],
    activities: ['music-program', 'youth-soccer', 'library-club'],
    careerNote: 'Nothing to earn yet. The music program plants the first seed.',
  },
  {
    id: 'middle',
    label: 'Middle school',
    ages: '11–13',
    schoolId: 'chester-middle',
    terms: 6,
    creditsToGraduate: 9,
    skip: false,
    blurb: 'Three years, one growth spurt, a borrowed keyboard.',
    courses: [course('english', 'English'), course('science', 'Science'), course('band', 'Band'), course('pe', 'Physical education')],
    activities: ['music-program', 'basketball', 'school-paper'],
    careerNote: 'The band room is open at lunch if you ask.',
  },
  {
    id: 'high',
    label: 'High school',
    ages: '14–18',
    schoolId: 'chester-high',
    terms: 8,
    creditsToGraduate: 16,
    skip: false,
    blurb: 'GPA, a first job, and the first real recordings.',
    courses: [course('english', 'English'), course('algebra', 'Algebra'), course('music-tech', 'Music technology'), course('history', 'History')],
    activities: ['music-program', 'basketball', 'part-time-job', 'open-mic'],
    careerNote: 'Graduating opens college and trade school, and one producer contact.',
  },
  {
    id: 'college',
    label: 'College',
    ages: '18+',
    schoolId: 'charlotte-state',
    terms: 8,
    creditsToGraduate: 24,
    skip: false,
    blurb: 'Charlotte State. Lecture halls, a dorm, and a campus studio.',
    courses: [course('audio', 'Audio production'), course('theory', 'Music theory'), course('business', 'Music business'), course('elective', 'Elective')],
    activities: ['campus-radio', 'music-program', 'basketball', 'open-mic'],
    careerNote: 'Campus studio time is cheap and the radio station plays student tracks.',
  },
  {
    id: 'trade',
    label: 'Trade school',
    ages: '18+',
    schoolId: 'charlotte-trade',
    terms: 6,
    creditsToGraduate: 14,
    skip: false,
    blurb: 'Charlotte Trade Institute. Audio engineering, twelve months.',
    courses: [course('signal', 'Signal flow'), course('mixing', 'Mixing'), course('studio-maintenance', 'Studio maintenance')],
    activities: ['studio-assistantship', 'open-mic'],
    careerNote: 'An assistantship at a real room, and a discount on gear for life.',
  },
  {
    id: 'adult',
    label: 'Adult life',
    ages: '18+',
    schoolId: null,
    terms: 0,
    creditsToGraduate: 0,
    skip: true,
    blurb: 'Skip childhood entirely and begin as an adult in Chester or Charlotte.',
    courses: [],
    activities: [],
    careerNote: 'Begin at the family home or the first apartment, no schooling required.',
  },
]);

export const SCHOOLS = Object.freeze([
  { id: 'chester-elementary', name: 'Chester Elementary', stageId: 'elementary', city: 'Chester', state: 'SC', colors: '#c8a55a', schedule: [['08:00', 'Reading'], ['09:00', 'Numbers'], ['10:00', 'Music'], ['11:00', 'Recess'], ['12:00', 'Lunch']] },
  { id: 'chester-middle', name: 'Chester Middle School', stageId: 'middle', city: 'Chester', state: 'SC', colors: '#4f7cac', schedule: [['08:15', 'English'], ['09:20', 'Science'], ['10:30', 'Band'], ['12:00', 'Lunch'], ['13:00', 'PE']] },
  { id: 'chester-high', name: 'Chester High School', stageId: 'high', city: 'Chester', state: 'SC', colors: '#8c2f39', schedule: [['08:00', 'English'], ['09:15', 'Algebra'], ['10:30', 'Music technology'], ['12:00', 'Lunch'], ['13:00', 'History']] },
  { id: 'charlotte-state', name: 'Charlotte State University', stageId: 'college', city: 'Charlotte', state: 'NC', colors: '#1f5f4b', schedule: [['09:00', 'Audio production'], ['11:00', 'Music theory'], ['14:00', 'Music business'], ['16:00', 'Studio lab']] },
  { id: 'charlotte-trade', name: 'Charlotte Trade Institute', stageId: 'trade', city: 'Charlotte', state: 'NC', colors: '#7a4f9e', schedule: [['08:30', 'Signal flow'], ['10:30', 'Mixing'], ['13:00', 'Studio maintenance'], ['15:00', 'Shop']] },
]);

export const ACTIVITIES = Object.freeze([
  { id: 'music-program', label: 'Music program', stages: ['elementary', 'middle', 'high', 'college'], effect: 'inspiration', xp: 30, detail: 'Rehearsal after school. One borrowed instrument.' },
  { id: 'basketball', label: 'Basketball', stages: ['middle', 'high', 'college'], effect: 'energy', xp: 20, detail: 'Pick-up game at the school courts.' },
  { id: 'school-paper', label: 'School paper', stages: ['middle'], effect: 'social', xp: 15, detail: 'Write about the band nobody has heard yet.' },
  { id: 'part-time-job', label: 'Part-time job', stages: ['high'], effect: 'cash', xp: 25, detail: 'Weekends at the Chester grocery. $60 a shift.' },
  { id: 'open-mic', label: 'Open mic', stages: ['high', 'college', 'trade'], effect: 'social', xp: 40, detail: 'Three songs, one microphone, no soundcheck.' },
  { id: 'campus-radio', label: 'Campus radio', stages: ['college'], effect: 'reputation', xp: 45, detail: 'A two-hour slot at 2 a.m. People listen.' },
  { id: 'studio-assistantship', label: 'Studio assistantship', stages: ['trade'], effect: 'gear', xp: 60, detail: 'Coil cables, watch the desk, learn the room.' },
  { id: 'youth-soccer', label: 'Youth soccer', stages: ['elementary'], effect: 'energy', xp: 10, detail: 'Saturday morning, orange slices.' },
  { id: 'library-club', label: 'Library club', stages: ['elementary'], effect: 'inspiration', xp: 10, detail: 'Read about a city you have never seen.' },
]);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round1 = (value) => Math.round(value * 10) / 10;

export function defaultEducation() {
  return {
    stageId: null,
    schoolId: null,
    term: 0,
    credits: 0,
    gpa: 0,
    grades: [],
    activities: [],
    graduated: [],
    skipped: false,
    enrolledAt: null,
    lastTerm: null,
  };
}

export function readEducation(save) {
  return readSlice(save, 'education', defaultEducation);
}

export function writeEducation(save, patch, action = null) {
  return writeSlice(save, 'education', { ...readEducation(save), ...patch }, action);
}

export function stageById(id) {
  return STAGES.find((stage) => stage.id === id) || null;
}

export function schoolById(id) {
  return SCHOOLS.find((school) => school.id === id) || null;
}

export function schoolForStage(stageId) {
  return SCHOOLS.find((school) => school.stageId === stageId) || null;
}

/** Can this stage be entered from what the player has already finished? */
export function eligibility(save, stageId) {
  const stage = stageById(stageId);
  if (!stage) return { ok: false, reason: 'Unknown stage.' };
  const education = readEducation(save);
  if (stage.id === 'adult') return { ok: true, reason: '' };
  if (stage.id === 'college' && !education.graduated.includes('high')) {
    return { ok: false, reason: 'College needs a high school diploma.' };
  }
  if (stage.id === 'trade' && !education.graduated.includes('high')) {
    return { ok: false, reason: 'Trade school needs a high school diploma.' };
  }
  return { ok: true, reason: '' };
}

/** Enrol in a stage. A new enrolment starts at term zero with no credits. */
export function enroll(save, { stageId, at = Date.now() } = {}) {
  const check = eligibility(save, stageId);
  if (!check.ok) return { ok: false, reason: check.reason, save };
  const stage = stageById(stageId);
  if (stage.id === 'adult') {
    return skipToAdult(save, { at });
  }
  const education = readEducation(save);
  const next = writeEducation(
    save,
    {
      ...education,
      stageId,
      schoolId: stage.schoolId,
      term: 0,
      credits: 0,
      gpa: 0,
      grades: [],
      enrolledAt: at,
      skipped: education.skipped,
    },
    `enrolled:${stageId}`,
    at,
  );
  return {
    ok: true,
    save: next,
    stage,
    school: schoolForStage(stageId),
    line: `Enrolled · ${schoolForStage(stageId)?.name || stage.label}`,
  };
}

/**
 * Skip childhood and start as an adult.
 *
 * It records the skipped stages rather than deleting anything: a save that had
 * a high-school term in progress keeps its credits, and finishing school later
 * is still allowed.
 */
export function skipToAdult(save, { at = Date.now() } = {}) {
  const education = readEducation(save);
  const next = writeEducation(
    save,
    {
      ...education,
      stageId: 'adult',
      schoolId: null,
      skipped: true,
      skippedAt: at,
      lastTerm: education.lastTerm,
    },
    'skipped-to-adult',
    at,
  );
  return { ok: true, save: next, line: 'Adult life · school skipped, nothing else erased' };
}

export function scheduleFor(stageOrSchool) {
  const school = typeof stageOrSchool === 'string'
    ? schoolById(stageOrSchool) || schoolForStage(stageOrSchool)
    : stageOrSchool;
  if (!school) return [];
  return school.schedule.map(([time, subject]) => ({ time, subject }));
}

/**
 * Attend one term.
 *
 * `focus` is the subject the player leaned into. The result is deterministic for
 * the same starting state and focus, and it never runs past graduation.
 */
export function attendTerm(save, { focus = null, at = Date.now() } = {}) {
  const education = readEducation(save);
  const stage = stageById(education.stageId);
  if (!stage || stage.id === 'adult') return { ok: false, reason: 'Not enrolled in a school.', save };
  if (education.graduated.includes(stage.id)) return { ok: false, reason: 'That stage is already finished.', save };
  if (education.term >= stage.terms) return graduate(save, { at });
  const base = 2.4 + ((education.term * 7 + stage.terms) % 9) / 10;
  const focused = focus && stage.courses.some((row) => row.id === focus || row.name.toLowerCase().includes(String(focus).toLowerCase()));
  const gpa = round1(clamp((education.gpa || base) * 0.65 + (base + (focused ? 0.7 : 0)) * 0.35, 0, 4));
  const earned = 2 + (focused ? 1 : 0);
  const term = education.term + 1;
  const credits = Math.min(stage.creditsToGraduate, education.credits + earned);
  const grade = {
    term,
    stageId: stage.id,
    gpa,
    credits: earned,
    focus: focused ? focus : stage.courses[0]?.id || null,
  };
  const next = writeEducation(
    save,
    {
      ...education,
      term,
      credits,
      gpa,
      grades: [...education.grades, grade].slice(-40),
      lastTerm: { at, stageId: stage.id, term, gpa, credits: earned },
    },
    'term',
    at,
  );
  const ready = credits >= stage.creditsToGraduate && term >= stage.terms;
  const graduated = ready ? graduate(next, { at }) : null;
  return {
    ok: true,
    save: graduated?.save || next,
    report: {
      stageId: stage.id,
      term,
      terms: stage.terms,
      gpa,
      credits,
      creditsToGraduate: stage.creditsToGraduate,
      ready,
    },
    line: ready
      ? graduated?.line || `${stage.label} complete`
      : `${stage.label} · term ${term}/${stage.terms} · GPA ${gpa.toFixed(1)} · ${credits}/${stage.creditsToGraduate} credits`,
  };
}

export function graduate(save, { at = Date.now() } = {}) {
  const education = readEducation(save);
  const stage = stageById(education.stageId);
  if (!stage) return { ok: false, reason: 'Not enrolled.', save };
  if (education.graduated.includes(stage.id)) return { ok: true, save, already: true, line: 'Already graduated.' };
  const graduated = [...education.graduated, stage.id];
  let next = writeEducation(
    save,
    {
      ...education,
      graduated,
      stageId: 'adult',
      schoolId: null,
      lastTerm: { ...(education.lastTerm || {}), graduatedAt: at, stageId: stage.id },
    },
    'graduated',
    at,
  );
  // A diploma head start: high school graduates can enter college or trade.
  const unlocked = stage.id === 'high' ? ['college', 'trade'] : [];
  return {
    ok: true,
    save: next,
    stage,
    unlocked,
    line: `${stage.label} · graduated${unlocked.length ? ` · ${unlocked.join(' and ')} open` : ''}`,
  };
}

export function joinActivity(save, id, at = Date.now()) {
  const activity = ACTIVITIES.find((row) => row.id === id);
  const education = readEducation(save);
  if (!activity) return { ok: false, reason: 'Unknown activity.', save };
  if (education.stageId && !activity.stages.includes(education.stageId)) {
    return { ok: false, reason: `${activity.label} is not offered at this stage.`, save };
  }
  if (education.activities.includes(id)) {
    return { ok: true, save, already: true, activity, line: `${activity.label} · already joined` };
  }
  const next = writeEducation(save, { activities: [...education.activities, id] }, `activity:${id}`, at);
  return { ok: true, save: next, activity, line: `${activity.label} · ${activity.detail}` };
}

export function educationSummary(save) {
  const education = readEducation(save);
  const stage = stageById(education.stageId);
  const school = schoolById(education.schoolId);
  return {
    ...education,
    stage,
    school,
    schedule: school ? scheduleFor(school) : [],
    eligible: STAGES.map((row) => ({ id: row.id, label: row.label, ...eligibility(save, row.id) })),
    progress: stage && stage.terms ? Math.min(1, education.credits / stage.creditsToGraduate) : 0,
    adult: !stage || stage.id === 'adult' || education.skipped,
  };
}
