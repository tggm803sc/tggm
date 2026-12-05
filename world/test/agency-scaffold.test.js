import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CODE_KINDS,
  buildScaffold,
  filesToMarkdown,
  runScaffoldTests,
  scaffoldLayout,
  scaffoldWrites,
  stripForSandbox,
} from '../src/agency/scaffold.js';
import {
  createAgency,
  createProject,
  executeTask,
  projectSnapshot,
  reviewTask,
  runProject,
} from '../src/agency/workflow.js';

const BRIEF =
  'Build a working product for Studio 808. It must run in a browser, keep its state in one place and ship with passing tests. Deliver the source files and a test report.';

function newCodeProject(kind = 'web', id = `proj-code-${kind}`) {
  const state = createAgency({ now: 1 });
  const created = createProject(state, { id, name: `Studio 808 ${kind}`, brief: BRIEF, kind, now: 2 });
  assert.equal(created.ok, true, created.message);
  return { state, project: created.project };
}

test('every code kind has a layout, namespaced write paths and a scaffold', () => {
  assert.deepEqual(CODE_KINDS, ['web', 'game', 'app', 'backend', 'desktop', 'mobile']);
  for (const kind of ['web', 'game', 'app', 'backend']) {
    const layout = scaffoldLayout(kind);
    assert.ok(layout, `${kind} has no layout`);
    assert.ok(layout.files.includes(layout.testFile), `${kind} has no test file in its layout`);
    assert.ok(layout.entry, `${kind} has no entry point`);
    const writes = scaffoldWrites('proj-x', kind);
    assert.equal(writes.length, layout.files.length);
    assert.ok(writes.every((path) => path.startsWith('proj-x/')));
  }
  assert.equal(scaffoldLayout('document'), null);
  assert.deepEqual(scaffoldWrites('proj-x', 'document'), []);
});

test('web, app, game and backend scaffolds are real files with executed tests', () => {
  for (const kind of ['web', 'game', 'app', 'backend']) {
    const { state, project } = newCodeProject(kind);
    const scaffold = buildScaffold(project);
    assert.equal(scaffold.files.length, scaffoldLayout(kind).files.length);
    assert.ok(scaffold.files.every((file) => file.path.startsWith(`${project.id}/`)), `${kind} escaped its namespace`);
    assert.ok(scaffold.files.every((file) => file.content.length > 40), `${kind} wrote an empty file`);
    const testFile = scaffold.files.find((file) => file.path.endsWith('test/scaffold.test.js'));
    assert.ok(testFile, `${kind} has no generated tests`);
    const tests = runScaffoldTests(scaffold.files, { testFile: testFile.path });
    assert.equal(tests.error, null, `${kind}: ${tests.error}`);
    assert.ok(tests.total >= 3, `${kind} generated too few tests`);
    assert.equal(tests.failed, 0, `${kind}: ${JSON.stringify(tests.results)}`);
    assert.equal(tests.ok, true);
    assert.equal(tests.runner, 'agency-isolated-js-scope');
    assert.ok(filesToMarkdown(project, scaffold.files).includes('## Files'));
    state.tasks.forEach((task) => assert.equal(task.projectId, project.id));
  }
});

test('the test runner reports a failing generated test instead of hiding it', () => {
  const { project } = newCodeProject('web');
  const scaffold = buildScaffold(project);
  const broken = scaffold.files.map((file) => (
    file.path.endsWith('src/core.js')
      ? { ...file, content: file.content.replace('return { title, cards: [], nextId: 1 };', 'return { title, cards: null, nextId: 1 };') }
      : file
  ));
  const tests = runScaffoldTests(broken);
  assert.equal(tests.ok, false);
  assert.ok(tests.failed >= 1);
  assert.ok(tests.results.some((result) => !result.pass && /cards/.test(result.detail)));
});

test('the test runner refuses to pass when there is no suite', () => {
  const tests = runScaffoldTests([{ path: 'p/src/core.js', content: 'export function a() { return 1; }' }]);
  assert.equal(tests.ok, false);
  assert.match(tests.error, /No generated test file/);
  assert.equal(tests.total, 0);
});

test('the sandbox strips module syntax and shadows browser globals', () => {
  const stripped = stripForSandbox("import { test } from 'node:test';\nexport function a() { return 1; }\n");
  assert.equal(stripped.includes('import'), false);
  assert.equal(stripped.includes('export'), false);
  const { project } = newCodeProject('web');
  const scaffold = buildScaffold(project);
  const result = runScaffoldTests(scaffold.files);
  assert.equal(result.ok, true);
});

test('a code project runs from brief to delivery with files and an executed test report', () => {
  const { state, project } = newCodeProject('web');
  const result = runProject(state, project.id);
  assert.equal(result.ok, true, result.message);
  assert.equal(project.status, 'delivered');
  const build = state.tasks.find((task) => task.kind === 'build');
  assert.equal(build.status, 'completed');
  assert.equal(build.quality, 100);
  assert.equal(build.artifacts.length, 1);
  assert.equal(build.artifacts[0].files.length, 5);
  assert.equal(build.artifacts[0].tests.ok, true);
  assert.equal(build.artifacts[0].engine, 'scaffold-factory');
  assert.equal(build.artifacts[0].modelCalls, 0);
  assert.equal(state.usage.modelCalls, 0);

  const testTask = state.tasks.find((task) => task.kind === 'test');
  assert.equal(testTask.status, 'completed');
  assert.equal(testTask.testResults.length, 1);
  assert.equal(testTask.testResults[0].ok, true);
  assert.match(testTask.artifacts[0].content, /isolated JavaScript scope/);

  assert.equal(build.writes.length, 5);
  assert.ok(build.writes.every((path) => path.startsWith(`${project.id}/`)));
  assert.equal(project.integration.files.length, 5);
  assert.ok(project.integration.checks.every((check) => check.pass));
  assert.equal(projectSnapshot(state, project.id).percent, 100);
  assert.equal(state.usage.localRuns, 8, 'the scaffold and test runner are local executions');
});

test('code projects keep their own namespaces and test reports', () => {
  const state = createAgency();
  const a = createProject(state, { id: 'proj-a', name: 'Arcade A', brief: BRIEF, kind: 'game' });
  const b = createProject(state, { id: 'proj-b', name: 'Arcade B', brief: BRIEF, kind: 'app' });
  assert.equal(a.ok && b.ok, true);
  runProject(state, 'proj-a');
  const aBuild = state.tasks.find((task) => task.projectId === 'proj-a' && task.kind === 'build');
  const bBuild = state.tasks.find((task) => task.projectId === 'proj-b' && task.kind === 'build');
  assert.ok(aBuild.artifacts[0].files.every((file) => file.path.startsWith('proj-a/')));
  assert.equal(bBuild.status, 'assigned');
  assert.equal(bBuild.artifacts.length, 0);
  assert.ok(aBuild.artifacts[0].files.some((file) => file.path.endsWith('src/game.js')));
  assert.equal(aBuild.artifacts[0].files.some((file) => file.path.includes('proj-b')), false);
});

test('a failing generated suite cannot be approved or delivered', () => {
  const { state, project } = newCodeProject('web');
  const build = state.tasks.find((task) => task.kind === 'build');
  build.status = 'working';
  build.startedAt = 1;
  build.attempts = 1;
  // Run the real build stage, then corrupt its stored test result the way a
  // broken source change would: the review gate must refuse it.
  executeTask(state, build.id);
  build.artifacts[0].tests = { ok: false, passed: 3, failed: 1, total: 4, results: [{ name: 'x', pass: false, detail: 'broke' }] };
  build.quality = 100;
  const review = reviewTask(state, build.id, { approve: true });
  assert.equal(review.ok, false);
  assert.equal(build.status, 'assigned');
});
