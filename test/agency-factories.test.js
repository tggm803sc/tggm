import test from 'node:test';
import assert from 'node:assert/strict';

import { DEPARTMENT_BY_ID } from '../src/agency/departments.js';
import {
  FACTORY_BY_ID,
  FACTORY_CATALOGUE,
  factoryDepartments,
  factoryForKind,
} from '../src/agency/factories.js';
import { scaffoldLayout } from '../src/agency/scaffold.js';
import {
  createAgency,
  createProject,
  runProject,
} from '../src/agency/workflow.js';

const BRIEF =
  'Produce a complete Studio 808 deliverable for the Meridian launch. It must include a clear scope, working files, tests and a handover guide. Deliver the package with a review record and no placeholder text.';

const CODE_FACTORIES = ['game', 'web', 'mobile', 'desktop', 'backend'];

test('ten factories have unique kinds, real departments and explicit stages', () => {
  assert.equal(FACTORY_CATALOGUE.length, 10);
  assert.equal(new Set(FACTORY_CATALOGUE.map((factory) => factory.id)).size, 10);
  assert.equal(new Set(FACTORY_CATALOGUE.map((factory) => factory.kind)).size, 10);
  FACTORY_CATALOGUE.forEach((factory) => {
    assert.ok(factory.label.length > 10, `${factory.id} has no label`);
    assert.ok(factory.summary.length > 30, `${factory.id} has no summary`);
    assert.ok(factory.deliverable.length > 20, `${factory.id} has no deliverable`);
    assert.deepEqual(Object.keys(factory.stages), ['research', 'design', 'build', 'asset', 'test', 'review', 'integrate', 'docs', 'delivery'].filter((stage) => factory.stages[stage]));
    Object.values(factory.stages).forEach((departmentId) => {
      assert.ok(DEPARTMENT_BY_ID[departmentId], `${factory.id} names missing department ${departmentId}`);
    });
    assert.ok(factoryDepartments(factory).length >= 5, `${factory.id} assembles too few departments`);
    if (factory.code) {
      assert.ok(scaffoldLayout(factory.kind), `${factory.id} is code but has no scaffold`);
    } else {
      assert.equal(scaffoldLayout(factory.kind), null, `${factory.id} should not claim a code scaffold`);
    }
  });
  assert.deepEqual(CODE_FACTORIES, FACTORY_CATALOGUE.filter((factory) => factory.code).map((factory) => factory.kind));
});

test('the legacy app kind still resolves to the mobile factory', () => {
  assert.equal(factoryForKind('app').id, 'mobile');
  assert.equal(factoryForKind('document'), null);
  assert.equal(FACTORY_BY_ID.game.kind, 'game');
});

test('every factory plans its own departments, dependencies and specialist agents', () => {
  for (const factory of FACTORY_CATALOGUE) {
    const state = createAgency({ now: 1 });
    const created = createProject(state, {
      id: `proj-${factory.id}`,
      name: `${factory.label} project`,
      brief: BRIEF,
      kind: factory.kind,
      now: 2,
    });
    assert.equal(created.ok, true, created.message);
    const tasks = state.tasks.filter((task) => task.projectId === created.project.id);
    assert.equal(tasks.length, factory.stages.asset ? 9 : 8, `${factory.id} task count`);
    assert.equal(tasks.some((task) => task.status === 'blocked'), false, `${factory.id}: ${tasks.find((task) => task.status === 'blocked')?.lastError}`);
    assert.ok(tasks.every((task) => task.agentId), `${factory.id} left a task unowned`);
    assert.equal(created.project.plan.factory.id, factory.id);
    assert.equal(created.project.team.factoryId, factory.id);
    assert.ok(created.project.team.agents.length >= 6, `${factory.id} selected too few specialists`);
    assert.equal(
      tasks.find((task) => task.kind === 'build').departmentId,
      factory.stages.build,
      `${factory.id} build department`,
    );
    assert.equal(
      tasks.some((task) => task.kind === 'asset'),
      !!factory.stages.asset,
      `${factory.id} asset stage`,
    );
    tasks.forEach((task) => {
      assert.ok(task.writes.length > 0);
      assert.ok(task.writes.every((path) => path.startsWith(`${created.project.namespace}/`)), `${factory.id} escaped its namespace`);
      task.dependsOn.forEach((dependency) => {
        assert.ok(tasks.some((entry) => entry.id === `${created.project.id}-${dependency}`), `${factory.id} has unknown dependency ${dependency}`);
      });
    });
    const build = tasks.find((task) => task.kind === 'build');
    assert.deepEqual(build.dependsOn, factory.stages.asset ? ['design', 'asset'] : ['design']);
  }
});

test('all ten factories run to a delivered record with their own evidence', () => {
  for (const factory of FACTORY_CATALOGUE) {
    const state = createAgency();
    const created = createProject(state, {
      id: `proj-run-${factory.id}`,
      name: `${factory.label} delivery`,
      brief: BRIEF,
      kind: factory.kind,
    });
    const result = runProject(state, created.project.id);
    assert.equal(result.ok, true, `${factory.id}: ${result.message}`);
    assert.equal(created.project.status, 'delivered', factory.id);
    assert.equal(created.project.delivery.version, '0.1.0');
    assert.ok(created.project.delivery.evidence.length >= 8, `${factory.id} has too little review evidence`);
    assert.ok(created.project.integration.checks.every((check) => check.pass), `${factory.id} failed an integration check`);
    assert.equal(state.usage.modelCalls, 0, `${factory.id} invented a model call`);
    const tasks = state.tasks.filter((task) => task.projectId === created.project.id);
    assert.ok(tasks.every((task) => task.status === 'completed'), `${factory.id} left work incomplete`);
    assert.ok(tasks.every((task) => task.artifacts.length === 1), `${factory.id} missed an artifact`);
    tasks.flatMap((task) => task.artifacts).forEach((artifact) => {
      assert.ok(artifact.path.startsWith(`${created.project.namespace}/`), `${factory.id} artifact escaped its namespace`);
      assert.equal(artifact.quality, 100, `${factory.id}/${artifact.kind} quality`);
    });
    if (factory.stages.asset) {
      const asset = tasks.find((task) => task.kind === 'asset');
      assert.equal(asset.status, 'completed');
      assert.match(asset.artifacts[0].content, /## Production/);
    }
    if (factory.code) {
      const build = tasks.find((task) => task.kind === 'build');
      assert.ok(build.artifacts[0].files.length >= 4, `${factory.id} wrote too few files`);
      assert.equal(build.artifacts[0].tests.ok, true, `${factory.id} tests did not pass`);
      assert.equal(build.artifacts[0].engine, 'scaffold-factory');
    }
  }
});

test('two factories keep separate namespaces while one is still unrun', () => {
  const state = createAgency();
  const game = createProject(state, { id: 'proj-game', name: 'Arcade game', brief: BRIEF, kind: 'game' });
  const web = createProject(state, { id: 'proj-web', name: 'Studio site', brief: BRIEF, kind: 'web' });
  const mobile = createProject(state, { id: 'proj-mobile', name: 'Tour app', brief: BRIEF, kind: 'mobile' });
  runProject(state, game.project.id);
  runProject(state, web.project.id);
  const gameFiles = state.tasks.filter((task) => task.projectId === 'proj-game').flatMap((task) => task.artifacts.flatMap((artifact) => artifact.files || []));
  const webFiles = state.tasks.filter((task) => task.projectId === 'proj-web').flatMap((task) => task.artifacts.flatMap((artifact) => artifact.files || []));
  assert.ok(gameFiles.length > 0 && webFiles.length > 0);
  assert.ok(gameFiles.every((file) => file.path.startsWith('proj-game/')));
  assert.ok(webFiles.every((file) => file.path.startsWith('proj-web/')));
  assert.equal([...gameFiles, ...webFiles].some((file) => file.path.includes('proj-mobile')), false);
  assert.equal(state.tasks.filter((task) => task.projectId === 'proj-mobile').every((task) => task.status === 'assigned'), true);
  assert.equal(mobile.project.status, 'planned');
});

test('a blocked agent from an old project is not staffed onto a new factory plan', () => {
  const state = createAgency();
  const first = createProject(state, { id: 'proj-blocked-a', name: 'First game', brief: BRIEF, kind: 'game' });
  const research = state.tasks.find((task) => task.projectId === first.project.id && task.kind === 'research');
  state.agentStates[research.agentId] = { status: 'blocked', projectId: first.project.id, taskId: research.id, usage: { tasksCompleted: 0, reviewPasses: 0, modelCalls: 0, promptTokens: 0, completionTokens: 0, costUsd: 0 }, qualityScore: null };
  const second = createProject(state, { id: 'proj-blocked-b', name: 'Second site', brief: BRIEF, kind: 'web' });
  const nextResearch = state.tasks.find((task) => task.projectId === second.project.id && task.kind === 'research');
  assert.notEqual(nextResearch.agentId, research.agentId);
  assert.equal(nextResearch.status, 'assigned');
  assert.equal(nextResearch.lastError, null);
});

test('a client project assembles sales, delivery and support departments', () => {
  const state = createAgency();
  const created = createProject(state, { id: 'proj-client', name: 'Crown rollout', brief: BRIEF, kind: 'client', client: 'Crown Records' });
  const departments = created.project.plan.departments;
  ['sales', 'project-management', 'customer-support', 'quality-assurance', 'documentation'].forEach((id) => {
    assert.ok(departments.includes(id), `client factory is missing ${id}`);
  });
  assert.equal(created.project.plan.factory.code, false);
  assert.equal(created.project.plan.taskCount, 9);
});
