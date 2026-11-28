import test from 'node:test';
import assert from 'node:assert/strict';

import { EngineeringMemoryStorage } from '../src/engineering/storage.js';
import { PermissionError } from '../src/engineering/permissions.js';
import {
  WORKBENCH_STORAGE_KEY,
  verifyExportDocument,
} from '../src/workbench/contracts.js';
import { adapterUsable, searchSkills } from '../src/workbench/workbench-model.js';
import { WorkbenchWorkspace } from '../src/workbench/service.js';
import { WorkbenchStore } from '../src/workbench/store.js';

function clock(start = '2026-11-28T09:00:00.000Z') {
  let value = Date.parse(start);
  return () => {
    value += 1000;
    return value;
  };
}

function workspaceWith(options = {}) {
  const storage = new EngineeringMemoryStorage();
  return {
    storage,
    service: new WorkbenchWorkspace({ storage, now: clock(), ...options }),
  };
}

function storedDocument(storage) {
  return JSON.parse(storage.getItem(WORKBENCH_STORAGE_KEY));
}

test('a version-2 document keeps its agents and tasks and loads as version 3', async () => {
  const storage = new EngineeringMemoryStorage();
  const first = new WorkbenchWorkspace({ storage, now: clock() });
  const { workspace } = await first.createWorkspace({ name: 'Slice two document' });
  const { agent } = await first.registerAgent({ workspaceId: workspace.id, name: 'Kept agent' });
  await first.createTask({ workspaceId: workspace.id, title: 'Kept task', agentId: agent.id });

  const document = storedDocument(storage);
  assert.equal(document.version, 3);
  // Rebuild the exact shape slice 2 wrote: no skills, no adapters, no pins.
  delete document.skills;
  delete document.adapters;
  document.version = 2;
  for (const record of document.agents) {
    delete record.skills;
    delete record.allowedAdapterIds;
  }
  storage.setItem(WORKBENCH_STORAGE_KEY, JSON.stringify(document));

  const second = new WorkbenchWorkspace({ storage, now: clock() });
  const snap = second.snapshot();
  assert.equal(snap.loadError, null);
  assert.equal(snap.migratedFrom, 2);
  assert.equal(snap.storeVersion, 3);
  // Slice-2 records survive the migration rather than being dropped.
  assert.equal(snap.agentCount, 1);
  assert.equal(snap.taskCount, 1);
  assert.equal(snap.skillCount, 0);
  assert.equal(snap.adapterCount, 0);
  assert.deepEqual(second.store.getAgent(agent.id).skills, []);
  assert.deepEqual(second.store.getAgent(agent.id).allowedAdapterIds, []);
  assert.equal(second.store.listTasks(workspace.id)[0].agentId, agent.id);
  // Loading alone does not rewrite the document.
  assert.equal(storedDocument(storage).version, 2);

  await second.createSkill({
    workspaceId: workspace.id,
    name: 'First skill',
    instructions: 'Write the notes down.',
    capabilities: ['read-brief'],
  });
  const rewritten = storedDocument(storage);
  assert.equal(rewritten.version, 3);
  assert.deepEqual(rewritten.adapters, []);
  assert.equal(rewritten.skills.length, 1);
  assert.equal(rewritten.skills[0].currentVersion, 1);
  assert.deepEqual(rewritten.agents[0].skills, []);
  assert.equal(rewritten.tasks.length, 1);
});

test('a skill is versioned, validated, activated and rolled back without rewriting history', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Skill lifecycle' });
  const { skill } = await service.createSkill({
    workspaceId: workspace.id,
    name: 'Release notes',
    description: 'Draft the notes from shipped work orders.',
    instructions: 'Read the done work orders and write one paragraph per change.',
    capabilities: ['read-brief', 'draft-notes'],
    requiredPermissions: ['workbench.read'],
  });
  assert.equal(skill.status, 'draft');
  assert.equal(skill.currentVersion, 1);
  assert.equal(skill.versions.length, 1);
  assert.equal(skill.ownerId, 'local-owner');

  const { agent } = await service.registerAgent({
    workspaceId: workspace.id,
    name: 'Writer',
    capabilities: ['read-brief', 'draft-notes'],
  });
  // A pin needs an active skill, and activation needs a validated version.
  await assert.rejects(
    () => service.pinSkill({ workspaceId: workspace.id, agentId: agent.id, skillId: skill.id }),
    (error) => error.code === 'skill_not_active',
  );
  await assert.rejects(
    () => service.setSkillStatus({ workspaceId: workspace.id, skillId: skill.id, status: 'active' }),
    (error) => error.code === 'invalid_skill_transition',
  );

  const validated = await service.validateSkill({ workspaceId: workspace.id, skillId: skill.id });
  assert.equal(validated.skill.status, 'validated');
  const activated = await service.setSkillStatus({ workspaceId: workspace.id, skillId: skill.id, status: 'active' });
  assert.equal(activated.skill.status, 'active');

  // Editing appends version 2 and returns the skill to draft; version 1 stands.
  const versioned = await service.versionSkill({
    workspaceId: workspace.id,
    skillId: skill.id,
    instructions: 'Read the done work orders and write two sentences per change.',
    capabilities: ['read-brief', 'draft-notes'],
    requiredPermissions: ['workbench.read'],
  });
  assert.equal(versioned.skill.currentVersion, 2);
  assert.equal(versioned.skill.status, 'draft');
  assert.equal(versioned.skill.versions.length, 2);
  assert.match(versioned.skill.versions[0].instructions, /one paragraph/);
  assert.match(versioned.skill.versions[1].instructions, /two sentences/);

  // An identical version is refused rather than adding empty history.
  await assert.rejects(
    () => service.versionSkill({
      workspaceId: workspace.id,
      skillId: skill.id,
      instructions: 'Read the done work orders and write two sentences per change.',
      capabilities: ['read-brief', 'draft-notes'],
      requiredPermissions: ['workbench.read'],
    }),
    (error) => error.code === 'skill_unchanged',
  );

  // Rollback writes version 3 from version 1 and needs activating again.
  const rolled = await service.rollbackSkill({ workspaceId: workspace.id, skillId: skill.id, version: 1 });
  assert.equal(rolled.skill.currentVersion, 3);
  assert.equal(rolled.skill.status, 'validated');
  assert.equal(rolled.skill.versions.length, 3);
  assert.match(rolled.skill.versions[2].instructions, /one paragraph/);
  assert.equal(rolled.skill.versions[2].note, 'Rollback of version 1.');
  assert.equal(rolled.skill.versions[0].instructions, skill.versions[0].instructions);

  await service.setSkillStatus({ workspaceId: workspace.id, skillId: skill.id, status: 'active' });
  const pinned = await service.pinSkill({ workspaceId: workspace.id, agentId: agent.id, skillId: skill.id, version: 1 });
  assert.deepEqual(pinned.agent.skills.map((pin) => [pin.skillId, pin.version]), [[skill.id, 1]]);
  await assert.rejects(
    () => service.pinSkill({ workspaceId: workspace.id, agentId: agent.id, skillId: skill.id, version: 1 }),
    (error) => error.code === 'skill_pin_unchanged',
  );

  // Deprecation keeps the pin and stops new ones.
  await service.setSkillStatus({ workspaceId: workspace.id, skillId: skill.id, status: 'deprecated' });
  assert.equal(service.store.getAgent(agent.id).skills.length, 1);
  const { agent: other } = await service.registerAgent({
    workspaceId: workspace.id,
    name: 'Other writer',
    capabilities: ['read-brief', 'draft-notes'],
  });
  await assert.rejects(
    () => service.pinSkill({ workspaceId: workspace.id, agentId: other.id, skillId: skill.id }),
    (error) => error.code === 'skill_not_active',
  );

  // Archiving is terminal.
  const archived = await service.setSkillStatus({ workspaceId: workspace.id, skillId: skill.id, status: 'archived' });
  assert.equal(archived.skill.status, 'archived');
  await assert.rejects(
    () => service.versionSkill({ workspaceId: workspace.id, skillId: skill.id, instructions: 'Anything.', capabilities: ['read-brief'] }),
    (error) => error.code === 'skill_archived',
  );
  await assert.rejects(
    () => service.setSkillStatus({ workspaceId: workspace.id, skillId: skill.id, status: 'active' }),
    (error) => error.code === 'invalid_skill_transition',
  );

  const kinds = service.store.listActivities({ workspaceId: workspace.id }).map((item) => item.kind);
  assert.deepEqual(kinds, [
    'workspace.created',
    'skill.created',
    'agent.registered',
    'skill.validated',
    'skill.activated',
    'skill.versioned',
    'skill.rolled-back',
    'skill.activated',
    'agent.skill-pinned',
    'skill.deprecated',
    'agent.registered',
    'skill.archived',
  ]);
  assert.equal((await service.verifyAudit()).ok, true);
});

test('validation refuses an unknown permission and a version with no capability', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Invalid skills' });
  const { skill } = await service.createSkill({
    workspaceId: workspace.id,
    name: 'Bad permission',
    instructions: 'Try to grant something that does not exist.',
    capabilities: ['read-brief'],
    requiredPermissions: ['workbench.root'],
  });
  await assert.rejects(
    () => service.validateSkill({ workspaceId: workspace.id, skillId: skill.id }),
    (error) => error.code === 'skill_invalid' && /workbench\.root/.test(error.message),
  );
  assert.equal(service.store.getSkill(skill.id).status, 'draft');

  const { skill: empty } = await service.createSkill({
    workspaceId: workspace.id,
    name: 'No capability',
    instructions: 'Nothing is declared.',
    capabilities: [],
  });
  await assert.rejects(
    () => service.validateSkill({ workspaceId: workspace.id, skillId: empty.id }),
    (error) => error.code === 'skill_invalid' && /declares no capability/.test(error.message),
  );

  // Validation is only for a draft.
  await assert.rejects(
    () => service.validateSkill({ workspaceId: workspace.id, skillId: skill.id }),
    (error) => error.code === 'skill_invalid',
  );
  const failures = service.listAudit().filter((item) => item.outcome === 'failure');
  assert.equal(failures.every((item) => item.details.code === 'skill_invalid'), true);
});

test('a pin is refused for a capability the agent does not declare', async () => {
  const { service, storage } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Pin compatibility' });
  const { skill } = await service.createSkill({
    workspaceId: workspace.id,
    name: 'Camera notes',
    instructions: 'Describe the shot.',
    capabilities: ['read-brief', 'camera-notes'],
    requiredPermissions: ['workbench.read'],
  });
  await service.validateSkill({ workspaceId: workspace.id, skillId: skill.id });
  await service.setSkillStatus({ workspaceId: workspace.id, skillId: skill.id, status: 'active' });

  const { agent } = await service.registerAgent({
    workspaceId: workspace.id,
    name: 'Narrow agent',
    capabilities: ['read-brief'],
  });
  await assert.rejects(
    () => service.pinSkill({ workspaceId: workspace.id, agentId: agent.id, skillId: skill.id }),
    (error) => error.code === 'skill_capability_unavailable' && /camera-notes/.test(error.message),
  );
  assert.equal(service.store.getAgent(agent.id).skills.length, 0);
  // The refusal did not widen the agent's declared capabilities either.
  assert.deepEqual(service.store.getAgent(agent.id).capabilities, ['read-brief']);

  const { agent: capable } = await service.registerAgent({
    workspaceId: workspace.id,
    name: 'Capable agent',
    capabilities: ['read-brief', 'camera-notes'],
  });
  const pinned = await service.pinSkill({ workspaceId: workspace.id, agentId: capable.id, skillId: skill.id, version: 1 });
  assert.deepEqual(pinned.agent.skills.map((pin) => [pin.skillId, pin.version]), [[skill.id, 1]]);
  assert.equal(pinned.agent.skills[0].pinnedBy, 'local-owner');

  const unpinned = await service.unpinSkill({ workspaceId: workspace.id, agentId: capable.id, skillId: skill.id });
  assert.deepEqual(unpinned.agent.skills, []);
  await assert.rejects(
    () => service.unpinSkill({ workspaceId: workspace.id, agentId: capable.id, skillId: skill.id }),
    (error) => error.code === 'skill_not_pinned',
  );

  const reloaded = new WorkbenchStore({ storage, now: clock() });
  assert.equal(reloaded.loadError, null);
  assert.equal(reloaded.getSkill(skill.id).versions.length, 1);
});

test('an operator may author a skill but not publish it, and the denial is audited', async () => {
  const storage = new EngineeringMemoryStorage();
  const admin = new WorkbenchWorkspace({ storage, now: clock() });
  const { workspace } = await admin.createWorkspace({ name: 'Skill publication' });
  const { skill } = await admin.createSkill({
    workspaceId: workspace.id,
    name: 'Authored once',
    instructions: 'Do the thing.',
    capabilities: ['read-brief'],
  });

  const operator = new WorkbenchWorkspace({ storage, now: clock(), role: 'operator' });
  const authored = await operator.versionSkill({
    workspaceId: workspace.id,
    skillId: skill.id,
    instructions: 'Do the thing, in two steps.',
    capabilities: ['read-brief'],
  });
  assert.equal(authored.skill.currentVersion, 2);

  await assert.rejects(
    () => operator.validateSkill({ workspaceId: workspace.id, skillId: skill.id }),
    (error) => error instanceof PermissionError && error.action === 'workbench.skills.publish',
  );
  assert.equal(operator.store.getSkill(skill.id).status, 'draft');
  const denial = operator.listAudit().filter((item) => item.action === 'permission.denied').at(-1);
  assert.equal(denial.details.requestedAction, 'workbench.skills.publish');
  assert.equal(denial.details.role, 'operator');

  // Configuring a tool adapter is an administrator act.
  await assert.rejects(
    () => operator.registerAdapter({ workspaceId: workspace.id, catalogId: 'github' }),
    (error) => error instanceof PermissionError && error.action === 'workbench.adapters.manage',
  );
  assert.equal(operator.store.listAdapters(workspace.id).length, 0);

  const reviewer = new WorkbenchWorkspace({ storage, now: clock(), role: 'reviewer' });
  const validated = await reviewer.validateSkill({ workspaceId: workspace.id, skillId: skill.id });
  assert.equal(validated.skill.status, 'validated');
});

test('an adapter is registered, configured and tested against its real probe', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Adapter registry' });
  const { adapter } = await service.registerAdapter({ workspaceId: workspace.id, catalogId: 'devspaces' });
  assert.equal(adapter.connectionState, 'not-connected');
  assert.equal(adapter.status, 'enabled');
  assert.equal(adapter.approvalPolicy, 'required');
  assert.equal(adapter.lastTest, null);
  await assert.rejects(
    () => service.testAdapter({ workspaceId: workspace.id, adapterId: adapter.id }),
    (error) => error.code === 'adapter_not_configured',
  );
  await assert.rejects(
    () => service.registerAdapter({ workspaceId: workspace.id, catalogId: 'devspaces' }),
    (error) => error.code === 'adapter_exists',
  );
  await assert.rejects(
    () => service.registerAdapter({ workspaceId: workspace.id, catalogId: 'jenkins' }),
    (error) => error.code === 'invalid_adapter_catalog',
  );

  const configured = await service.configureAdapter({
    workspaceId: workspace.id,
    adapterId: adapter.id,
    credentialReference: 'host:devspaces',
  });
  assert.equal(configured.adapter.connectionState, 'configured');
  assert.equal(configured.adapter.credentialReference, 'host:devspaces');

  // The real probe finds no host bridge in this build, and says so.
  const failed = await service.testAdapter({ workspaceId: workspace.id, adapterId: adapter.id });
  assert.equal(failed.result.ok, false);
  assert.equal(failed.result.code, 'host_bridge_missing');
  assert.equal(failed.adapter.connectionState, 'unavailable');
  assert.equal(adapterUsable(failed.adapter), false);
  assert.match(failed.adapter.lastTest.message, /no TGG_DEVSPACES host bridge/);

  // A host that answers and is authorised turns the same probe into a pass.
  globalThis.TGG_DEVSPACES = { authorized: true, health: () => ({ ok: true }) };
  try {
    const passed = await service.testAdapter({ workspaceId: workspace.id, adapterId: adapter.id });
    assert.equal(passed.result.ok, true);
    assert.equal(passed.result.code, 'adapter_ok');
    assert.equal(passed.adapter.connectionState, 'tested');
    assert.equal(adapterUsable(passed.adapter), true);
    // A tested interface still cannot execute: that gate is separate.
    assert.equal(service.snapshot().execution.available, false);
  } finally {
    delete globalThis.TGG_DEVSPACES;
  }

  // Reconfiguring clears a result that described a different setup.
  const reconfigured = await service.configureAdapter({
    workspaceId: workspace.id,
    adapterId: adapter.id,
    credentialReference: 'host:devspaces-2',
  });
  assert.equal(reconfigured.adapter.lastTest, null);
  assert.equal(reconfigured.adapter.lastTestedAt, null);
  assert.equal(reconfigured.adapter.connectionState, 'configured');

  await service.setAdapterStatus({ workspaceId: workspace.id, adapterId: adapter.id, status: 'disabled' });
  const retired = await service.setAdapterStatus({ workspaceId: workspace.id, adapterId: adapter.id, status: 'retired' });
  assert.equal(retired.adapter.status, 'retired');
  await assert.rejects(
    () => service.setAdapterStatus({ workspaceId: workspace.id, adapterId: adapter.id, status: 'enabled' }),
    (error) => error.code === 'invalid_adapter_transition',
  );
  await assert.rejects(
    () => service.testAdapter({ workspaceId: workspace.id, adapterId: adapter.id }),
    (error) => error.code === 'adapter_retired',
  );

  const tested = service.store.listActivities({ workspaceId: workspace.id }).filter((item) => item.kind === 'adapter.tested');
  assert.equal(tested.length, 2);
  assert.equal(tested[0].details.ok, false);
  assert.equal(tested[1].details.ok, true);
  assert.equal((await service.verifyAudit()).ok, true);
});

test('a host with no authorized session reports authorization_required', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'GitHub adapter' });
  const { adapter } = await service.registerAdapter({
    workspaceId: workspace.id,
    catalogId: 'github',
    credentialReference: 'host:github-token',
  });
  globalThis.TGG_GITHUB = { authorized: false };
  try {
    const result = await service.testAdapter({ workspaceId: workspace.id, adapterId: adapter.id });
    assert.equal(result.result.ok, false);
    assert.equal(result.result.code, 'authorization_required');
    assert.equal(result.adapter.connectionState, 'unavailable');
    assert.match(result.adapter.lastTest.message, /no authorized session/);
  } finally {
    delete globalThis.TGG_GITHUB;
  }
  // No adapter is described as connected anywhere in the snapshot.
  assert.equal(service.snapshot().execution.adapters.every((item) => item.connected === false), true);
});

test('a credential reference that looks like a secret is refused', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Credential hygiene' });
  for (const value of ['ghp_1234567890abcdefghij', 'sk-live-abcdef', 'xoxb-1234', 'github_pat_11ABCDEFG']) {
    await assert.rejects(
      () => service.registerAdapter({
        workspaceId: workspace.id,
        catalogId: 'github',
        credentialReference: value,
      }),
      (error) => error.code === 'credential_reference_rejected',
    );
  }
  assert.equal(service.store.listAdapters(workspace.id).length, 0);
  const { adapter } = await service.registerAdapter({
    workspaceId: workspace.id,
    catalogId: 'github',
    credentialReference: 'host:github-token',
  });
  assert.equal(adapter.credentialReference, 'host:github-token');
  assert.equal(adapter.connectionState, 'configured');
});

test('an adapter allow-list only names declared adapters and defaults to none', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Allow-list' });
  const { agent } = await service.registerAgent({ workspaceId: workspace.id, name: 'Narrow tools' });
  assert.deepEqual(agent.allowedAdapterIds, []);
  assert.deepEqual(agent.skills, []);

  await assert.rejects(
    () => service.setAgentAdapterAllowList({ workspaceId: workspace.id, agentId: agent.id, adapterIds: ['jenkins'] }),
    (error) => error.code === 'invalid_adapter_allow_list',
  );
  const set = await service.setAgentAdapterAllowList({
    workspaceId: workspace.id,
    agentId: agent.id,
    adapterIds: ['projectforge', 'projectforge'],
  });
  assert.deepEqual(set.agent.allowedAdapterIds, ['projectforge']);
  await assert.rejects(
    () => service.setAgentAdapterAllowList({
      workspaceId: workspace.id,
      agentId: agent.id,
      adapterIds: ['projectforge'],
    }),
    (error) => error.code === 'agent_unchanged',
  );
});

test('an export carries skills and adapters and still verifies itself', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Export with skills' });
  await service.createSkill({
    workspaceId: workspace.id,
    name: 'Exported skill',
    instructions: 'Do it once.',
    capabilities: ['read-brief'],
  });
  await service.registerAdapter({
    workspaceId: workspace.id,
    catalogId: 'projectforge',
    credentialReference: 'host:forge',
  });
  const exported = await service.exportWorkspace({ workspaceId: workspace.id });
  assert.equal(exported.version, 3);
  assert.equal(exported.payload.version, 3);
  assert.deepEqual(exported.payload.counts, {
    workOrders: 0,
    checkpoints: 0,
    agents: 0,
    tasks: 0,
    skills: 1,
    adapters: 1,
    activities: 3,
  });
  assert.equal(exported.payload.skills[0].name, 'Exported skill');
  assert.deepEqual(exported.payload.skills[0].versions[0].capabilities, ['read-brief']);
  assert.equal(exported.payload.adapters[0].catalogId, 'projectforge');
  assert.equal((await verifyExportDocument(exported)).ok, true);
  const tampered = JSON.parse(JSON.stringify(exported));
  tampered.payload.skills[0].status = 'active';
  assert.equal((await verifyExportDocument(tampered)).ok, false);
});

test('the library searches names, descriptions and the current capability', async () => {
  const fixtures = [
    {
      id: 'a',
      name: 'Release notes',
      description: 'Draft the notes',
      currentVersion: 1,
      versions: [{ number: 1, capabilities: ['draft-notes'] }],
    },
    {
      id: 'b',
      name: 'Camera pass',
      description: 'Frame the shot',
      currentVersion: 2,
      versions: [
        { number: 1, capabilities: ['legacy-capability'] },
        { number: 2, capabilities: ['camera-notes'] },
      ],
    },
  ];
  const ids = (list) => list.map((skill) => skill.id);

  assert.deepEqual(ids(searchSkills(fixtures, '')), ['a', 'b']);
  assert.deepEqual(ids(searchSkills(fixtures, '   ')), ['a', 'b']);
  assert.deepEqual(ids(searchSkills(fixtures, 'release')), ['a']);
  // Description, case-insensitive.
  assert.deepEqual(ids(searchSkills(fixtures, 'FRAME')), ['b']);
  // A capability the current version declares.
  assert.deepEqual(ids(searchSkills(fixtures, 'camera-notes')), ['b']);
  // A capability only an earlier version declared is not what the skill declares now.
  assert.deepEqual(ids(searchSkills(fixtures, 'legacy-capability')), []);
  assert.deepEqual(ids(searchSkills(fixtures, 'nothing here')), []);
  assert.deepEqual(searchSkills([], 'release'), []);

  // The same search over records the store actually produced.
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Searchable library' });
  await service.createSkill({
    workspaceId: workspace.id,
    name: 'Release-note drafting',
    description: 'Write the notes from shipped work.',
    instructions: 'One paragraph per change.',
    capabilities: ['read-brief', 'draft-notes'],
  });
  await service.createSkill({
    workspaceId: workspace.id,
    name: 'Camera coverage',
    description: 'Plan the shots.',
    instructions: 'Name each setup.',
    capabilities: ['camera-notes'],
  });
  const stored = service.store.listSkills(workspace.id);
  assert.deepEqual(searchSkills(stored, 'camera-notes').map((skill) => skill.name), ['Camera coverage']);
  assert.deepEqual(searchSkills(stored, 'shipped').map((skill) => skill.name), ['Release-note drafting']);
  assert.deepEqual(searchSkills(stored, 'coverage').map((skill) => skill.name), ['Camera coverage']);
  assert.equal(searchSkills(stored, '').length, 2);
});

test('a stored pin to a missing skill is refused at load', () => {
  const storage = new EngineeringMemoryStorage();
  const store = new WorkbenchStore({ storage, now: clock() });
  const { workspace } = store.createWorkspace({ name: 'Dangling pin' });
  store.registerAgent({ workspaceId: workspace.id, name: 'Agent with a pin' });

  const document = storedDocument(storage);
  document.agents[0].skills = [
    { skillId: 'skill-missing', version: 1, pinnedAt: document.agents[0].createdAt, pinnedBy: 'local-owner' },
  ];
  storage.setItem(WORKBENCH_STORAGE_KEY, JSON.stringify(document));
  const broken = new WorkbenchStore({ storage, now: clock() });
  assert.equal(broken.loadError.code, 'invalid_workbench_store');
  assert.match(broken.loadError.message, /pins a missing skill/);

  // A pin beyond the version the skill actually holds is refused too.
  const other = new EngineeringMemoryStorage();
  const second = new WorkbenchStore({ storage: other, now: clock() });
  const { workspace: otherSpace } = second.createWorkspace({ name: 'Version ahead' });
  const { agent } = second.registerAgent({ workspaceId: otherSpace.id, name: 'Ahead of the skill' });
  const { skill } = second.createSkill({
    workspaceId: otherSpace.id,
    name: 'Only one version',
    instructions: 'One.',
    capabilities: ['read-brief'],
  });
  const doc = storedDocument(other);
  doc.agents[0].skills = [{ skillId: skill.id, version: 2, pinnedAt: doc.agents[0].createdAt, pinnedBy: 'local-owner' }];
  other.setItem(WORKBENCH_STORAGE_KEY, JSON.stringify(doc));
  const ahead = new WorkbenchStore({ storage: other, now: clock() });
  assert.equal(ahead.loadError.code, 'invalid_workbench_store');
  assert.match(ahead.loadError.message, /only reaches 1/);
  assert.ok(agent.id);
});
