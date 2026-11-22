import test from 'node:test';
import assert from 'node:assert/strict';

import { AGENT_BY_ID, ROSTER } from '../src/agency/roster.js';
import {
  acceptTask,
  assignTask,
  blockedTasks,
  cancelProject,
  createAgency,
  createProject,
  dispatch,
  executeTask,
  inboundHandoffs,
  integrateProject,
  projectSnapshot,
  rejectHandoff,
  reassignTask,
  resumeProject,
  reviewTask,
  runProject,
} from '../src/agency/workflow.js';
import { loadAgency, saveAgency } from '../src/agency/store.js';

const BRIEF =
  'Produce a complete Studio 808 soundtrack tool for the Meridian launch. It must include a clear scope, working files, tests and a handover guide. Deliver the package with a review record and no placeholder text.';

function newProject(kind = 'game', id = 'proj-team') {
  const state = createAgency({ now: 1 });
  const created = createProject(state, { id, name: `${kind} production`, brief: BRIEF, kind, now: 2 });
  assert.equal(created.ok, true, created.message);
  return { state, project: created.project };
}

function tasks(state, project) {
  return state.tasks.filter((task) => task.projectId === project.id);
}

function find(state, project, kind) {
  return state.tasks.find((task) => task.projectId === project.id && task.kind === kind);
}

// ------------------------------------------------------------------ teams ---

test('every project team has a named manager, members and a task-specific contract', () => {
  const { state, project } = newProject();
  const team = project.team;
  assert.ok(team.managerId, 'the project needs a coordinating manager');
  assert.ok(AGENT_BY_ID[team.managerId]);
  assert.ok(team.managerName);
  assert.ok(team.teams.length >= 5, 'each department forms a team');
  assert.ok(team.isolation.includes(project.namespace));
  team.teams.forEach((entry) => {
    assert.ok(entry.managerId && AGENT_BY_ID[entry.managerId], `${entry.departmentId} has no manager`);
    assert.equal(entry.managerName, AGENT_BY_ID[entry.managerId].name);
    assert.ok(entry.members.length > 0, `${entry.departmentId} has no members`);
    assert.ok(entry.taskIds.length > 0);
    entry.members.forEach((member) => assert.equal(member.name, AGENT_BY_ID[member.id].name));
  });
  tasks(state, project).forEach((task) => {
    assert.ok(task.instructions.length > 80, `${task.kind} has no task-specific instructions`);
    assert.match(task.instructions, /Acceptance:/);
    assert.match(task.instructions, /review/i);
    assert.ok(task.inputs.length > 0);
    assert.ok(task.acceptance.length > 0);
    assert.ok(task.writes.length > 0);
    assert.equal(task.assignedBy, 'exec-coo');
    assert.ok(AGENT_BY_ID[task.agentId]);
  });
});

test('teams from two projects never share a producing specialist', () => {
  const state = createAgency();
  const a = createProject(state, { id: 'proj-iso-a', name: 'Game', brief: BRIEF, kind: 'game' });
  const b = createProject(state, { id: 'proj-iso-b', name: 'Site', brief: BRIEF, kind: 'web' });
  const ownersA = new Set(tasks(state, a.project).map((task) => task.agentId));
  const ownersB = new Set(tasks(state, b.project).map((task) => task.agentId));
  const overlap = [...ownersA].filter((id) => ownersB.has(id));
  assert.deepEqual(overlap, [], 'a specialist was staffed onto both projects');
  tasks(state, a.project).forEach((task) => assert.equal(state.agentStates[task.agentId].projectId, 'proj-iso-a'));
  tasks(state, b.project).forEach((task) => assert.equal(state.agentStates[task.agentId].projectId, 'proj-iso-b'));
});

// --------------------------------------------------------------- handoffs ---

test('a dependent stage cannot start before its prerequisite is reviewed', () => {
  const { state, project } = newProject();
  const design = find(state, project, 'design');
  const ready = dispatch(state, { projectId: project.id });
  assert.deepEqual(ready.map((task) => task.kind), ['research']);
  assert.equal(design.status, 'assigned');
  assert.ok(blockedTasks(state, project.id).length >= 0);
  assert.equal(blockedTasks(state, project.id).some((task) => task.id === design.id), false, 'waiting on a dependency is not a blocked task');

  const research = find(state, project, 'research');
  executeTask(state, research.id);
  assert.equal(research.status, 'reviewing');
  assert.equal(dispatch(state, { projectId: project.id }).length, 0, 'unreviewed work unblocks nothing');
});

test('approval produces explicit handoffs carrying the real artifact reference', () => {
  const { state, project } = newProject();
  const research = find(state, project, 'research');
  const review = finishSync(state, project, research);
  assert.equal(review.ok, true, review.message);

  const artifact = research.artifacts[0];
  const delivered = inboundHandoffs(state, find(state, project, 'design').id);
  assert.equal(delivered.length, 1);
  const handoff = delivered[0];
  assert.equal(handoff.fromTaskId, research.id);
  assert.equal(handoff.fromAgentId, research.agentId);
  assert.equal(handoff.toAgentId, find(state, project, 'design').agentId);
  assert.equal(handoff.artifact.path, artifact.path);
  assert.equal(handoff.artifact.revision, 1);
  assert.equal(handoff.status, 'delivered');
  assert.deepEqual(handoff.requiredInputs, [artifact.path]);
  assert.ok(handoff.instructions.length > 40);
  assert.ok(handoff.acceptance.length > 0);
  assert.ok(handoff.expectedOutputs.includes(find(state, project, 'design').writes[0]));
  assert.equal(handoff.review.reviewerId, research.reviewerId);
  assert.equal(handoff.review.approve, true);
  assert.ok(find(state, project, 'design').inputs.includes(artifact.path));
  assert.ok(find(state, project, 'design').handoffIds.includes(handoff.id));
  assert.ok(state.history.some((entry) => entry.type === 'handoff-delivered' && entry.handoffId === handoff.id));
});

test('parallel independent stages dispatch together and accept their handoffs', () => {
  const { state, project } = newProject();
  const research = find(state, project, 'research');
  assert.equal(finishSync(state, project, research).ok, true);

  const batch = dispatch(state, { projectId: project.id });
  assert.deepEqual(batch.map((task) => task.kind).sort(), ['asset', 'design']);
  batch.forEach((task) => {
    assert.equal(task.status, 'working');
    assert.equal(task.acceptedAt != null, true, `${task.kind} must accept its assignment`);
    const inbound = inboundHandoffs(state, task.id);
    assert.ok(inbound.length >= 1);
    assert.ok(inbound.every((handoff) => handoff.status === 'accepted'));
    assert.ok(state.history.some((entry) => entry.type === 'task-accepted' && entry.taskId === task.id));
    assert.ok(state.history.some((entry) => entry.type === 'handoff-accepted' && entry.taskId === task.id));
  });
  assert.notEqual(batch[0].writes[0], batch[1].writes[0], 'parallel tasks own different paths');
  assert.equal(state.tasks.find((task) => task.id === batch[0].id).attempts, 1);
});

test('every dependency has an accepted handoff before integration', () => {
  const { state, project } = newProject('game', 'proj-handoff');
  const result = runProject(state, project.id);
  assert.equal(result.ok, true, result.message);
  const byKind = Object.fromEntries(tasks(state, project).map((task) => [task.kind, task]));
  tasks(state, project).forEach((task) => {
    task.dependsOn.forEach((kind) => {
      const upstream = byKind[kind];
      const handoff = state.handoffs.find((entry) => entry.fromTaskId === upstream.id && entry.toTaskId === task.id);
      assert.ok(handoff, `${task.kind} has no handoff from ${kind}`);
      assert.equal(handoff.status, 'accepted', `${task.kind} did not accept the ${kind} handoff`);
      assert.equal(handoff.artifact.path, upstream.artifacts[0].path);
    });
  });
  assert.equal(project.integration.checks.find((check) => check.label === 'every dependency handoff accepted').pass, true);
});

test('two agents cannot write the same artifact path', () => {
  const { state, project } = newProject();
  const research = find(state, project, 'research');
  assert.equal(finishSync(state, project, research).ok, true);
  const design = find(state, project, 'design');
  const asset = find(state, project, 'asset');
  asset.writes = [...design.writes];
  dispatch(state, { projectId: project.id });
  assert.equal(executeTask(state, design.id).ok, true);
  reviewTask(state, design.id, { approve: true });

  asset.status = 'working';
  asset.startedAt = Date.now();
  const conflict = executeTask(state, asset.id);
  assert.equal(conflict.ok, false);
  assert.match(conflict.message, /already owned|overwrite/i);
  assert.equal(asset.status, 'failed');
  assert.equal(asset.artifacts.length, 0);
  assert.ok(state.history.some((entry) => entry.type === 'artifact-conflict' && entry.taskId === asset.id));
});

test('a refused handoff blocks the receiver until it is reassigned', () => {
  const { state, project } = newProject();
  const research = find(state, project, 'research');
  finishSync(state, project, research);
  const design = find(state, project, 'design');
  const handoff = inboundHandoffs(state, design.id)[0];
  const rejected = rejectHandoff(state, handoff.id, { notes: 'The research brief omits the target platform.' });
  assert.equal(rejected.ok, true);
  assert.equal(design.status, 'blocked');
  assert.equal(blockedTasks(state, project.id).some((task) => task.id === design.id), true);
  const held = dispatch(state, { projectId: project.id });
  assert.equal(held.some((task) => task.id === design.id), false, 'a rejected handoff stops the stage');

  const reassigned = reassignTask(state, design.id);
  assert.equal(reassigned.ok, true, reassigned.message);
  assert.equal(handoff.status, 'delivered');
  assert.ok(state.history.some((entry) => entry.type === 'handoff-reopened' && entry.taskId === design.id));
  assert.ok(dispatch(state, { projectId: project.id }).some((task) => task.id === design.id));
});

// ------------------------------------------------------- review and revision ---

test('review is independent and rejection returns work with preserved history', () => {
  const { state, project } = newProject();
  const research = find(state, project, 'research');
  dispatch(state, { projectId: project.id });
  assert.equal(executeTask(state, research.id).ok, true);
  assert.notEqual(research.reviewerId, research.agentId);

  const rejected = reviewTask(state, research.id, { decision: 'reject', notes: 'Findings need a cited source.' });
  assert.equal(rejected.ok, false);
  assert.equal(research.status, 'assigned');
  assert.equal(research.reviews.length, 1);
  assert.equal(research.reviews[0].decision, 'reject');
  assert.equal(research.reviews[0].approve, false);
  assert.equal(research.reviews[0].artifact.path, research.artifacts[0].path);
  assert.deepEqual(research.corrections, ['Findings need a cited source.']);
  assert.equal(research.artifacts.length, 1, 'the rejected artifact version is preserved');
  assert.ok(state.history.some((entry) => entry.type === 'task-rejected'));

  // Redispatch the returned task and produce a second, reviewed revision.
  const again = dispatch(state, { projectId: project.id });
  assert.ok(again.some((task) => task.id === research.id));
  assert.equal(executeTask(state, research.id).ok, true);
  const second = reviewTask(state, research.id, { decision: 'approve' });
  assert.equal(second.ok, true, second.message);
  assert.equal(research.status, 'completed');
  assert.equal(research.artifacts.length, 2, 'both artifact revisions are kept');
  assert.equal(research.artifacts[1].revision, 2);
  assert.equal(research.reviews.length, 2);
  assert.equal(research.reviews[1].previousArtifactId, research.artifacts[0].id);
  assert.equal(project.evidence.length, 1);
});

test('a revision request is recorded separately from a rejection', () => {
  const { state, project } = newProject();
  const research = find(state, project, 'research');
  dispatch(state, { projectId: project.id });
  executeTask(state, research.id);
  const returned = reviewTask(state, research.id, { decision: 'request-revision', notes: 'Add the missing limitation.' });
  assert.equal(returned.ok, false);
  assert.equal(research.reviews[0].decision, 'request-revision');
  assert.equal(research.lastDecision, 'request-revision');
  assert.ok(state.history.some((entry) => entry.type === 'task-returned'));
  assert.equal(project.evidence.length, 0);
});

test('nothing integrates or delivers while a task is unreviewed', () => {
  const { state, project } = newProject();
  const research = find(state, project, 'research');
  dispatch(state, { projectId: project.id });
  executeTask(state, research.id);
  assert.equal(research.status, 'reviewing');
  const blocked = integrateProject(state, project.id);
  assert.equal(blocked.ok, false);
  assert.match(blocked.message, /not complete/i);
  assert.equal(project.status, 'planned');
});

test('review never releases a reviewer that owns another task', () => {
  const state = createAgency();
  const a = createProject(state, { id: 'proj-review-a', name: 'Game', brief: BRIEF, kind: 'game' });
  const b = createProject(state, { id: 'proj-review-b', name: 'Site', brief: BRIEF, kind: 'web' });
  const research = find(state, a.project, 'research');
  const reviewerId = research.reviewerId;
  assert.ok(reviewerId, 'the project needs a named reviewer');

  // The same QA agent owns project B's quality review task.
  const owned = find(state, b.project, 'review');
  assert.equal(assignTask(state, owned.id, { agentId: reviewerId }).ok, true);
  assert.equal(state.agentStates[reviewerId].taskId, owned.id);

  dispatch(state, { projectId: a.project.id });
  assert.equal(executeTask(state, research.id).ok, true);
  assert.equal(reviewTask(state, research.id, { decision: 'approve' }).ok, true);
  assert.equal(state.agentStates[reviewerId].taskId, owned.id, 'a review must not free the reviewer\'s own task');
  assert.equal(state.agentStates[reviewerId].projectId, b.project.id);

  // Cancelling the reviewed project must not free it either.
  cancelProject(state, a.project.id, { reason: 'Client paused production.' });
  assert.equal(state.agentStates[reviewerId].taskId, owned.id);
  assert.equal(state.agentStates[reviewerId].projectId, b.project.id);
});

test('the same reviewer is never the producing agent', () => {
  const { state, project } = newProject();
  const research = find(state, project, 'research');
  dispatch(state, { projectId: project.id });
  executeTask(state, research.id);
  const selfReview = reviewTask(state, research.id, { reviewerId: research.agentId, decision: 'approve' });
  assert.equal(selfReview.ok, false);
  assert.match(selfReview.message, /different agent/i);
  assert.equal(research.status, 'reviewing');
});

// ------------------------------------------------- assignment and recovery ---

test('assignment and acceptance are explicit recorded states', () => {
  const { state, project } = newProject();
  const research = find(state, project, 'research');
  const original = research.agentId;
  const other = ROSTER.find((agent) => agent.departmentId === 'research' && agent.id !== original);
  const assigned = assignTask(state, research.id, { agentId: other.id, by: 'exec-coo' });
  assert.equal(assigned.ok, true, assigned.message);
  assert.equal(research.agentId, other.id);
  assert.equal(state.agentStates[original].status === 'assigned', false, 'the previous owner is released');

  const accepted = acceptTask(state, research.id, { by: other.id });
  assert.equal(accepted.ok, true, accepted.message);
  assert.ok(research.acceptedAt != null);
  assert.ok(state.history.some((entry) => entry.type === 'task-accepted' && entry.taskId === research.id));
  assert.equal(acceptTask(state, research.id, { by: 'exec-ceo' }).ok, false);
});

test('cancelling stops open work, keeps artifacts and releases agents', () => {
  const { state, project } = newProject();
  const research = find(state, project, 'research');
  finishSync(state, project, research);
  const working = dispatch(state, { projectId: project.id });
  assert.equal(working.length, 2);
  working.forEach((task) => executeTask(state, task.id));

  const cancelled = cancelProject(state, project.id, { reason: 'Client paused production.' });
  assert.equal(cancelled.ok, true, cancelled.message);
  assert.equal(project.status, 'cancelled');
  assert.equal(research.status, 'completed');
  assert.equal(research.artifacts.length, 1);
  const stopped = tasks(state, project).filter((task) => task.status === 'cancelled');
  assert.equal(stopped.length, 8);
  assert.equal(cancelled.cancelled, 8);
  stopped.forEach((task) => {
    assert.equal(state.agentStates[task.agentId]?.status === 'assigned', false, 'a cancelled agent must be released');
  });
  assert.ok(state.history.some((entry) => entry.type === 'project-cancelled'));
});

test('a cancelled project can be resumed, re-staffed and delivered', () => {
  const { state, project } = newProject('game', 'proj-resume');
  const research = find(state, project, 'research');
  finishSync(state, project, research);
  dispatch(state, { projectId: project.id });
  cancelProject(state, project.id, { reason: 'Hold for budget approval.' });

  const resumed = resumeProject(state, project.id);
  assert.equal(resumed.ok, true, resumed.message);
  assert.ok(resumed.recovered >= 4);
  assert.equal(project.status, 'in-production');
  assert.ok(state.history.some((entry) => entry.type === 'project-resumed'));

  const result = runProject(state, project.id);
  assert.equal(result.ok, true, result.message);
  assert.equal(project.status, 'delivered');
  assert.ok(tasks(state, project).every((task) => task.status === 'completed'));
  assert.deepEqual(blockedTasks(state, project.id), []);
});

test('reassignment records ownership and honours project isolation', () => {
  const { state, project } = newProject();
  const research = find(state, project, 'research');
  const original = research.agentId;
  research.status = 'blocked';
  research.lastError = 'Original agent unavailable.';
  const result = reassignTask(state, research.id);
  assert.equal(result.ok, true, result.message);
  assert.notEqual(research.agentId, original);
  assert.equal(state.agentStates[original].status === 'assigned', false, 'the old owner is released');
  assert.equal(state.agentStates[research.agentId].projectId, project.id);
  const event = state.history.filter((entry) => entry.type === 'task-reassigned').pop();
  assert.match(event.message, /from .* to /);
});

// ------------------------------------------------------ projects together ---

test('two projects run at once without sharing tasks, handoffs or artifacts', () => {
  const state = createAgency();
  const a = createProject(state, { id: 'proj-par-a', name: 'Game', brief: BRIEF, kind: 'game' });
  const b = createProject(state, { id: 'proj-par-b', name: 'Site', brief: BRIEF, kind: 'web' });
  assert.equal(runProject(state, 'proj-par-a').ok, true);
  assert.equal(runProject(state, 'proj-par-b').ok, true);

  assert.ok(a.project.integration.artifacts.length >= 8);
  assert.ok(state.handoffs.every((handoff) => handoff.projectId === 'proj-par-a' || handoff.projectId === 'proj-par-b'));
  ['proj-par-a', 'proj-par-b'].forEach((projectId) => {
    const own = state.handoffs.filter((handoff) => handoff.projectId === projectId);
    assert.ok(own.length >= 7, `${projectId} has too few handoffs`);
    own.forEach((handoff) => {
      assert.ok(handoff.fromTaskId.startsWith(`${projectId}-`), `${projectId} handoff crossed projects`);
      assert.ok(handoff.toTaskId.startsWith(`${projectId}-`));
      assert.ok(handoff.artifact.path.startsWith(`${projectId}/`));
    });
  });
  const artifacts = state.tasks.flatMap((task) => task.artifacts);
  assert.ok(artifacts.filter((artifact) => artifact.projectId === 'proj-par-a').every((artifact) => artifact.path.startsWith('proj-par-a/')));
  assert.ok(artifacts.filter((artifact) => artifact.projectId === 'proj-par-b').every((artifact) => artifact.path.startsWith('proj-par-b/')));
  assert.equal(projectSnapshot(state, 'proj-par-a').handoffs.length, state.handoffs.filter((handoff) => handoff.projectId === 'proj-par-a').length);
});

// ----------------------------------------------------------- persistence ---

test('teams, handoffs, reviews and decisions survive a reload', () => {
  const map = new Map();
  const storage = { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
  const { state, project } = newProject('game', 'proj-reload');
  runProject(state, project.id);
  assert.equal(saveAgency(state, storage).ok, true);
  const loaded = loadAgency(storage);
  assert.equal(loaded.ok, true);
  const reloaded = loaded.state.projects.find((entry) => entry.id === project.id);
  assert.equal(reloaded.team.teams.length, project.team.teams.length);
  assert.equal(reloaded.team.managerId, project.team.managerId);
  assert.ok(reloaded.team.teams.every((team) => team.managerId && team.members.length));
  assert.equal(loaded.state.handoffs.length, state.handoffs.length);
  assert.ok(loaded.state.handoffs.every((handoff) => handoff.status === 'accepted' && handoff.artifact.path));
  const research = loaded.state.tasks.find((task) => task.id === 'proj-reload-research');
  assert.equal(research.reviews[0].decision, 'approve');
  assert.equal(research.reviews[0].artifact.path, research.artifacts[0].path);
  assert.ok(research.instructions.length > 80);
  assert.ok(research.acceptedAt);
  assert.ok(research.assignedAt);
  const snapshot = projectSnapshot(loaded.state, project.id);
  assert.equal(snapshot.team.managerId, project.team.managerId);
  assert.equal(snapshot.execution.providerCalls, 0, 'local work never becomes a model call after reload');
  assert.equal(snapshot.execution.localArtifacts, snapshot.artifacts.length);
});

// Helper used by the synchronous handoff test: dispatch, execute and approve.
function finishSync(state, project, task) {
  const ready = dispatch(state, { projectId: project.id });
  assert.ok(ready.some((entry) => entry.id === task.id), `${task.title} was not dispatchable`);
  const executed = executeTask(state, task.id);
  assert.equal(executed.ok, true, executed.message);
  return reviewTask(state, task.id, { approve: true });
}
