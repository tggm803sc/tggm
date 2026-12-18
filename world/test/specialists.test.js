import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SPECIALISTS,
  SPECIALIST_COUNT,
  SPECIALIST_DEPARTMENTS,
  SPECIALIST_DEMO_TASK,
  departmentById,
  specialistById,
} from '../src/specialists/definitions.js';
import { assignTeam, normalizeTask, rankSpecialists, taskTerms } from '../src/specialists/assign.js';

test('the workforce defines exactly 27 complete, unique specialists', () => {
  assert.equal(SPECIALIST_COUNT, 27);
  assert.equal(SPECIALISTS.length, 27);
  assert.equal(new Set(SPECIALISTS.map((entry) => entry.id)).size, 27);
  assert.equal(new Set(SPECIALISTS.map((entry) => entry.name)).size, 27);

  for (const specialist of SPECIALISTS) {
    assert.ok(departmentById(specialist.department), `${specialist.id} has a known department`);
    assert.ok(specialist.title.length > 4, `${specialist.id} has a title`);
    assert.ok(specialist.summary.length > 20, `${specialist.id} has a usable summary`);
    assert.ok(specialist.skills.length >= 3, `${specialist.id} declares at least three skills`);
    assert.ok(specialist.taskKeywords.length >= 3, `${specialist.id} declares task language`);
    assert.ok(specialist.outputs.length >= 1, `${specialist.id} declares an output`);
    assert.ok(specialist.reviewCriteria.length >= 1, `${specialist.id} declares review criteria`);
  }

  const counts = SPECIALIST_DEPARTMENTS.map(
    (department) => SPECIALISTS.filter((entry) => entry.department === department.id).length,
  );
  assert.deepEqual(counts, [3, 3, 3, 3, 3, 3, 3, 3, 3]);
});

test('task selection is deterministic and scores declared evidence only', () => {
  const first = rankSpecialists(SPECIALIST_DEMO_TASK);
  const second = rankSpecialists(SPECIALIST_DEMO_TASK);
  assert.deepEqual(
    first.map((entry) => [entry.specialist.id, entry.score]),
    second.map((entry) => [entry.specialist.id, entry.score]),
  );
  assert.ok(first[0].score > 0);
  assert.equal(first.find((entry) => entry.specialist.id === 'gameplay-engineer').score >= 15, true);
  assert.equal(first.find((entry) => entry.specialist.id === 'test-automation-engineer').score > 0, true);
});

test('the demo task receives a multi-skill team and an independent reviewer', () => {
  const assignment = assignTeam(SPECIALIST_DEMO_TASK);
  assert.equal(assignment.ready, true);
  assert.equal(assignment.lead.id, 'gameplay-engineer');
  assert.equal(assignment.team.length, 5);
  assert.equal(assignment.reviewIndependent, true);
  assert.equal(assignment.reviewer.id, 'independent-reviewer');
  assert.equal(assignment.reviewer.role, 'reviewer');
  assert.equal(assignment.team.filter((entry) => entry.role === 'lead').length, 1);
  assert.ok(assignment.team.some((entry) => entry.id === 'qa-engineer'));
  assert.ok(assignment.team.some((entry) => entry.id === 'test-automation-engineer'));
  assert.ok(assignment.matchedSkills.includes('sequencer'));
  assert.ok(assignment.matchedSkills.includes('same-day lock'));
  assert.ok(assignment.matchedSkills.includes('regression test'));
  assert.equal(assignment.workOrder.ready, true);
  assert.equal(assignment.workOrder.checks.every((check) => check.pass), true);
});

test('different task language selects different leads', () => {
  const performance = assignTeam('Measure and improve the game build performance on low-end phones');
  assert.equal(performance.lead.id, 'performance-engineer');
  assert.ok(performance.team.some((entry) => entry.id === 'qa-engineer'), 'a verifier joins a narrow performance brief');
  assert.equal(performance.reviewIndependent, true);

  const migration = assignTeam('Design a save schema migration without breaking old saves');
  assert.equal(migration.lead.id, 'data-architect');
  assert.ok(migration.team.some((entry) => entry.id === 'database-engineer'));

  const accessibleUi = assignTeam('Build a responsive specialist dashboard with keyboard access');
  assert.ok(accessibleUi.team.some((entry) => entry.id === 'frontend-engineer'));
  assert.ok(accessibleUi.team.some((entry) => entry.id === 'accessibility-engineer'));
  assert.equal(accessibleUi.reviewIndependent, true);
});

test('a task with no domain match still produces an honest reviewable fallback', () => {
  const assignment = assignTeam('hello world');
  assert.equal(assignment.lead.id, 'delivery-lead');
  assert.equal(assignment.team.length >= 3, true);
  assert.equal(assignment.reviewIndependent, true);
  assert.equal(assignment.workOrder.checks.find((check) => check.id === 'lead-scored').pass, false);
  assert.equal(assignment.ready, false);
});

test('an empty brief still returns a safe, reviewable plan', () => {
  const assignment = assignTeam('');
  assert.equal(normalizeTask(''), '');
  assert.deepEqual(taskTerms(''), []);
  assert.ok(assignment.team.length >= 3);
  assert.equal(assignment.reviewIndependent, true);
  assert.equal(assignment.team.some((entry) => entry.role === 'reviewer'), true);
});

test('specialist lookup helpers reject unknown ids', () => {
  assert.equal(specialistById('not-real'), null);
  assert.equal(departmentById('not-real'), null);
  assert.equal(specialistById('gameplay-engineer')?.title, 'Gameplay Engineer');
});
