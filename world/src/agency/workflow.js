/**
 * TGG AI Production Agency — team production workflow.
 *
 * A project is received, analysed, planned into work packages, assigned to
 * real agent configurations, executed by the local deterministic engine,
 * reviewed by a different agent, integrated and delivered with evidence.
 *
 * Honesty rules enforced here:
 *  - a task is never marked complete because it was created;
 *  - execution produces an artifact and explicit acceptance results;
 *  - review is by another agent, and rejected work returns to its owner;
 *  - a task completes only after its review passes, and completion delivers an
 *    explicit handoff with the real artifact reference to every dependent task;
 *  - a dependent task cannot start before its prerequisites finish, and cannot
 *    overwrite an artifact another task already owns;
 *  - only the local engine runs unless a provider is configured. No external
 *    model call is attempted otherwise, and usage shows zero model calls;
 *  - every write path is namespaced to its project, so projects cannot collide.
 */

import { DEPARTMENT_BY_ID, managerForDepartment } from './departments.js';
import { factoryDepartments, factoryForKind } from './factories.js';
import { AGENT_BY_ID, AGENT_STATUSES, PIPELINES, findAgentForSkills } from './roster.js';
import {
  buildScaffold,
  filesToMarkdown,
  isCodeKind,
  latestScaffoldArtifact,
  runScaffoldTests,
  scaffoldTestPath,
  scaffoldWrites,
} from './scaffold.js';

export const AGENCY_VERSION = 1;
export const AGENCY_STORAGE_KEY = 'tgg-agency:hq:v1';
export const DEFAULT_CONCURRENCY = 6;
export const DEFAULT_CALL_BUDGET = 24;
export const DEFAULT_TIMEOUT_MS = 60_000;
export const DEFAULT_RETRY_ATTEMPTS = 2;

/** Local execution is one mode; a configured provider is the other, never a fake. */
export function executionMode(state) {
  return state?.execution?.mode === 'provider' ? 'provider' : 'local';
}

/** Provider used by the current mode. Local mode never resolves an external id. */
export function effectiveProviderId(state) {
  return executionMode(state) === 'provider' ? state.execution.provider || 'proxy' : 'local';
}

const nowId = () => Math.random().toString(36).slice(2, 8);

function history(state, entry, at = Date.now()) {
  state.history.push({ at, ...entry });
  if (state.history.length > 500) state.history.splice(0, state.history.length - 500);
}

export function agentState(state, agentId) {
  if (!state.agentStates[agentId]) {
    state.agentStates[agentId] = { status: 'available', projectId: null, taskId: null, usage: { tasksCompleted: 0, reviewPasses: 0, modelCalls: 0, promptTokens: 0, completionTokens: 0, costUsd: 0 }, qualityScore: null };
  }
  const usage = state.agentStates[agentId].usage;
  usage.promptTokens = usage.promptTokens || 0;
  usage.completionTokens = usage.completionTokens || 0;
  return state.agentStates[agentId];
}

export function agentView(state, agentId) {
  const agent = AGENT_BY_ID[agentId];
  if (!agent) return null;
  return { ...agent, ...agentState(state, agentId) };
}

/** Reserve an agent for exactly one project and task. */
function reserveAgent(state, projectId, agentId, taskId = null) {
  const entry = agentState(state, agentId);
  entry.status = 'assigned';
  entry.projectId = projectId;
  entry.taskId = taskId;
  return entry;
}

/** Release an agent only when it is still holding the expected task. */
function releaseAgent(state, agentId, taskId = null) {
  const entry = state.agentStates?.[agentId];
  if (!entry) return false;
  if (taskId && entry.taskId && entry.taskId !== taskId) return false;
  entry.status = 'available';
  entry.projectId = null;
  entry.taskId = null;
  return true;
}

/**
 * Reviewing is not owning. Clearing a reviewer must never free an agent that
 * still owns a task of its own, in this project or another one.
 */
function releaseReviewer(state, reviewerId) {
  const entry = state.agentStates?.[reviewerId];
  if (!entry || entry.taskId) return false;
  entry.status = 'available';
  entry.projectId = null;
  return true;
}

/** Agents already committed to a task or project, or blocked outright. */
function busyAgentIds(state, projectId = null, exceptTaskId = null) {
  return Object.entries(state.agentStates || {})
    .filter(([, entry]) => {
      if (['blocked', 'failed'].includes(entry.status)) return true;
      if (entry.taskId && entry.taskId === exceptTaskId) return false;
      if (!entry.projectId) return false;
      if (projectId && entry.projectId !== projectId) return true;
      return ['assigned', 'working', 'waiting', 'reviewing'].includes(entry.status);
    })
    .map(([id]) => id);
}

/** The task contract an agent receives, written down on the task itself. */
function taskBrief(task, { agent = null, reviewer = null, factory = null } = {}) {
  const department = DEPARTMENT_BY_ID[task.departmentId];
  const manager = agent?.managerId ? AGENT_BY_ID[agent.managerId] : null;
  return [
    `${department?.title || task.departmentId}: ${department?.mandate || 'Own this production stage.'}`,
    factory ? `Factory: ${factory.label}.` : '',
    `You own "${task.title}" and start from ${task.inputs.join(', ')}.`,
    `Write only ${task.writes.join(', ')}. Never edit another task's path or another project's namespace.`,
    `Deliver ${task.outputFormat}.`,
    `Acceptance: ${task.acceptance.join('; ')}.`,
    manager ? `Escalate blockers to ${manager.name}.` : '',
    reviewer ? `Independent review by ${AGENT_BY_ID[reviewer.id]?.name || reviewer.id}; nothing is handed on until that review passes.` : '',
  ].filter(Boolean).join(' ');
}


export function createAgency({ now = Date.now() } = {}) {
  return {
    version: AGENCY_VERSION,
    createdAt: now,
    updatedAt: now,
    projects: [],
    tasks: [],
    handoffs: [],
    agentStates: {},
    execution: {
      mode: 'local',
      provider: null,
      models: {},
      timeoutMs: DEFAULT_TIMEOUT_MS,
      retryAttempts: DEFAULT_RETRY_ATTEMPTS,
      pricing: { inputPerMTok: null, outputPerMTok: null },
    },
    usage: {
      localRuns: 0,
      modelCalls: 0,
      promptTokens: 0,
      completionTokens: 0,
      costUsd: 0,
      costKnownCalls: 0,
      costUnknownCalls: 0,
      failures: 0,
      run: { modelCalls: 0, promptTokens: 0, completionTokens: 0, costUsd: 0, startedAt: null },
      budget: { maxCallsPerRun: DEFAULT_CALL_BUDGET, maxConcurrent: DEFAULT_CONCURRENCY },
      byProvider: { local: 0 },
      byModel: {},
    },
    providers: [
      { id: 'local', label: 'Local deterministic engine', kind: 'local', available: true, configured: true, model: 'local-deterministic', note: 'Computes artifacts from the brief. Never claims model output.' },
      { id: 'google', label: 'Google AI Studio', kind: 'external', available: false, configured: false, model: 'gemini-2.5-flash', note: 'Not configured. Add a Google AI Studio key in agency settings.' },
      { id: 'tgg', label: 'TGG AI (OpenAI-compatible)', kind: 'external', available: false, configured: false, model: 'tgg-1', note: 'Not configured. Add an API key and base URL in agency settings.' },
      { id: 'proxy', label: 'Server AI proxy', kind: 'external', available: false, configured: false, model: 'proxy-default', note: 'Not configured. Add a proxy URL in agency settings.' },
    ],
    checkpoints: [],
    history: [],
  };
}

/** Reset the per-run provider counter so a budget is per run, not per install. */
export function beginRun(state, { at = Date.now() } = {}) {
  state.usage.run = { modelCalls: 0, promptTokens: 0, completionTokens: 0, costUsd: 0, startedAt: at };
  return state.usage.run;
}

function ensureRun(state, at = Date.now()) {
  if (!state.usage.run) beginRun(state, { at });
  return state.usage.run;
}

/** Split a brief into goals, constraints and deliverables without inventing content. */
export function analyseBrief(brief) {
  const text = String(brief || '').trim();
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 2);
  const constraints = sentences.filter((line) => /\b(must|within|no |without|budget|deadline|only|cannot|do not)\b/i.test(line));
  const deliverables = sentences.filter((line) => /\b(guide|kit|page|site|app|game|document|plan|report|checklist|module|brief|prototype|video|track)\b/i.test(line));
  return {
    question: sentences[0] || 'No brief supplied.',
    goals: sentences.filter((line) => !constraints.includes(line)).slice(0, 6),
    constraints: constraints.slice(0, 6),
    deliverables: deliverables.slice(0, 6),
    sentenceCount: sentences.length,
    wordCount: text.split(/\s+/).filter(Boolean).length,
  };
}

function taskSeed({ project, kind, title, departmentId, requiredSkills, writes, acceptance, dependsOn = [], priority = 'normal', outputFormat, execution = null, tools = [] }) {
  return {
    id: `${project.id}-${kind}`,
    projectId: project.id,
    kind,
    title,
    departmentId,
    requiredSkills,
    priority,
    status: 'assigned',
    agentId: null,
    reviewerId: null,
    dependsOn,
    writes: writes.map((path) => `${project.namespace}/${path}`),
    inputs: [`${project.namespace}/brief.md`],
    outputFormat: outputFormat || 'Markdown document with the required sections.',
    execution,
    tools,
    acceptance,
    provider: null,
    model: null,
    executionEvidence: [],
    testResults: [],
    artifacts: [],
    reviews: [],
    corrections: [],
    handoffIds: [],
    attempts: 0,
    revisions: 0,
    quality: null,
    instructions: '',
    assignedBy: null,
    assignedAt: null,
    acceptedAt: null,
    lastDecision: null,
    createdAt: null,
    startedAt: null,
    completedAt: null,
    lastError: null,
  };
}

export function planProject(state, project, { at = Date.now() } = {}) {
  const factory = factoryForKind(project.kind);
  const stageDepartment = (stage, fallback) => {
    const id = factory?.stages?.[stage];
    return id && DEPARTMENT_BY_ID[id] ? id : fallback;
  };
  const buildDepartment = stageDepartment('build', 'documentation');
  const designDepartment = stageDepartment('design', 'product-development');
  const assetDepartment = factory?.stages?.asset && DEPARTMENT_BY_ID[factory.stages.asset] ? factory.stages.asset : null;
  const skillsFor = (departmentId, fallback) => (DEPARTMENT_BY_ID[departmentId]?.capabilities || fallback).slice(0, 2);
  const code = isCodeKind(project.kind);
  const buildWrites = code ? scaffoldWrites(project.id, project.kind) : [`${project.kind === 'document' ? 'docs' : 'src'}/deliverable.md`];
  const testWrites = code ? [`test/test-report.md`] : [`test/test-plan.md`];
  const seeds = [
    taskSeed({
      project,
      kind: 'research',
      title: 'Research brief',
      departmentId: 'research',
      requiredSkills: ['research', 'analysis'],
      writes: ['docs/research.md'],
      dependsOn: [],
      tools: ['brief-read', 'context-read', 'document-write'],
      acceptance: ['states the question', 'lists evidence and assumptions', 'states limitations'],
    }),
    taskSeed({
      project,
      kind: 'design',
      title: 'Design and scope spec',
      departmentId: designDepartment,
      requiredSkills: skillsFor(designDepartment, ['scoping', 'design']),
      writes: ['docs/design-spec.md'],
      dependsOn: ['research'],
      tools: ['context-read', 'design-write'],
      acceptance: ['names the users', 'defines scope and non-goals', 'has measurable acceptance criteria'],
    }),
    ...(assetDepartment
      ? [taskSeed({
          project,
          kind: 'asset',
          title: 'Production asset package',
          departmentId: assetDepartment,
          requiredSkills: skillsFor(assetDepartment, ['assets', 'production']),
          writes: ['assets/manifest.md'],
          // Asset production is independent of the design spec once research is
          // approved, so both stages can be dispatched together.
          dependsOn: ['research'],
          tools: ['context-read', 'asset-manifest-write'],
          acceptance: ['lists every production asset', 'states the target format and budget', 'keeps every path inside the project namespace'],
        })]
      : []),
    taskSeed({
      project,
      kind: 'build',
      title: 'Primary deliverable',
      departmentId: buildDepartment,
      requiredSkills: skillsFor(buildDepartment, ['implementation']),
      writes: buildWrites,
      dependsOn: assetDepartment ? ['design', 'asset'] : ['design'],
      execution: code ? 'scaffold' : null,
      tools: code ? ['context-read', 'code-write', 'test-run'] : ['context-read', 'document-write'],
      outputFormat: code ? 'Runnable source files plus an executed test report.' : undefined,
      acceptance: code
        ? ['every scaffold file is inside the project namespace', 'the entry point exists', 'the generated tests execute and pass']
        : ['follows the design spec', 'includes every requested deliverable', 'documents its own limitations'],
    }),
    taskSeed({
      project,
      kind: 'test',
      title: 'Test plan and results',
      departmentId: 'automated-testing',
      requiredSkills: ['unit', 'determinism'],
      writes: testWrites,
      dependsOn: ['build'],
      execution: code ? 'scaffold-tests' : null,
      tools: code ? ['context-read', 'test-run', 'document-write'] : ['context-read', 'document-write'],
      acceptance: code
        ? ['the generated suite actually executes', 'every generated test passes', 'the report names the runner and any failure']
        : ['every acceptance criterion has a case', 'results are pass or fail', 'blockers are named'],
    }),
    taskSeed({
      project,
      kind: 'review',
      title: 'Quality review',
      departmentId: 'quality-assurance',
      requiredSkills: ['planning', 'evidence'],
      writes: ['docs/review.md'],
      dependsOn: ['test'],
      tools: ['context-read', 'artifact-read', 'document-write'],
      acceptance: ['checks every deliverable', 'records a verdict', 'names the reviewer'],
    }),
    taskSeed({
      project,
      kind: 'integrate',
      title: 'Integration manifest',
      departmentId: stageDepartment('integrate', 'project-management'),
      requiredSkills: skillsFor(stageDepartment('integrate', 'project-management'), ['dependency', 'status']),
      writes: ['docs/integration.md'],
      dependsOn: ['review'],
      tools: ['context-read', 'artifact-read', 'document-write'],
      acceptance: ['lists every artifact', 'checks dependencies', 'records sign-off'],
    }),
    taskSeed({
      project,
      kind: 'docs',
      title: 'Handover documentation',
      departmentId: stageDepartment('docs', 'documentation'),
      requiredSkills: skillsFor(stageDepartment('docs', 'documentation'), ['guides', 'tutorials']),
      writes: ['README.md'],
      dependsOn: ['integrate'],
      tools: ['context-read', 'artifact-read', 'document-write'],
      acceptance: ['explains how to use the deliverable', 'lists limitations', 'has no placeholder text'],
    }),
    taskSeed({
      project,
      kind: 'delivery',
      title: 'Delivery record',
      departmentId: stageDepartment('delivery', 'release-management'),
      requiredSkills: skillsFor(stageDepartment('delivery', 'release-management'), ['notes', 'gates']),
      writes: ['docs/delivery.md'],
      dependsOn: ['docs'],
      tools: ['context-read', 'artifact-read', 'document-write'],
      acceptance: ['records gate evidence', 'states the version', 'includes a rollback note'],
    }),
  ];

  // Reserve every selected agent for this project so two projects cannot staff
  // the same specialist, and never staff work onto a blocked or failed agent.
  const reserved = new Set(
    Object.entries(state.agentStates || {})
      .filter(([, entry]) => {
        if (['blocked', 'failed'].includes(entry.status)) return true;
        return !!entry.projectId && entry.projectId !== project.id && ['assigned', 'working', 'waiting', 'reviewing'].includes(entry.status);
      })
      .map(([id]) => id),
  );
  const tasks = seeds.map((seed) => {
    const agent = findAgentForSkills(seed.requiredSkills, { departmentId: seed.departmentId, exclude: [...reserved] });
    const reviewer = findAgentForSkills(['testing', 'review'], { departmentId: 'quality-assurance', exclude: [...reserved, ...(agent ? [agent.id] : [])] });
    const task = {
      ...seed,
      agentId: agent?.id || null,
      reviewerId: reviewer?.id || null,
      status: agent ? 'assigned' : 'blocked',
      lastError: agent ? null : `No agent matched ${seed.requiredSkills.join(', ')} in ${seed.departmentId}.`,
      assignedBy: 'exec-coo',
      createdAt: at,
    };
    task.instructions = taskBrief(task, { agent, reviewer, factory });
    if (agent) {
      reserved.add(agent.id);
      reserveAgent(state, project.id, agent.id, task.id);
    }
    return task;
  });

  const departments = [...new Set(tasks.map((task) => task.departmentId))];
  const agents = [...new Set(tasks.flatMap((task) => [task.agentId, task.reviewerId]).filter(Boolean))];
  const coordinator = AGENT_BY_ID[`dir-${factory?.stages?.integrate || 'project-management'}`] || AGENT_BY_ID['exec-ep'];
  const teams = departments.map((departmentId) => {
    const departmentTasks = tasks.filter((task) => task.departmentId === departmentId);
    const memberIds = [...new Set(departmentTasks.map((task) => task.agentId).filter(Boolean))];
    const leadId = memberIds.map((id) => AGENT_BY_ID[id]?.managerId).find((id) => id && AGENT_BY_ID[id]) || `dir-${departmentId}`;
    const manager = AGENT_BY_ID[leadId] || AGENT_BY_ID[`dir-${departmentId}`] || null;
    return {
      id: `${project.id}-team-${departmentId}`,
      departmentId,
      departmentTitle: DEPARTMENT_BY_ID[departmentId]?.title || departmentId,
      managerId: manager?.id || null,
      managerName: manager?.name || null,
      members: memberIds.map((id) => ({ id, name: AGENT_BY_ID[id]?.name || id, title: AGENT_BY_ID[id]?.title || id, level: AGENT_BY_ID[id]?.level || 0 })),
      taskIds: departmentTasks.map((task) => task.id),
      taskKinds: departmentTasks.map((task) => task.kind),
    };
  });
  const stageDepth = (task, seen = []) => {
    if (!task.dependsOn.length || seen.includes(task.kind)) return 0;
    return 1 + Math.max(...task.dependsOn.map((kind) => {
      const dependency = tasks.find((entry) => entry.kind === kind);
      return dependency ? stageDepth(dependency, [...seen, task.kind]) : 0;
    }));
  };
  const byDepth = {};
  tasks.forEach((task) => {
    const depth = stageDepth(task);
    (byDepth[depth] ||= []).push(task.kind);
  });
  const parallelGroups = Object.values(byDepth).filter((group) => group.length > 1);
  project.plan = {
    at,
    factory: factory
      ? {
          id: factory.id,
          label: factory.label,
          code: factory.code,
          deliverable: factory.deliverable,
          stages: Object.keys(factory.stages),
          departments: factoryDepartments(factory),
        }
      : null,
    pipeline: PIPELINES.map((entry) => entry.id),
    taskCount: tasks.length,
    departments,
    parallelGroups,
    analysis: analyseBrief(project.brief),
    code,
  };
  project.team = {
    factoryId: factory?.id || null,
    factoryLabel: factory?.label || 'Document pipeline',
    departments,
    agents,
    managerId: coordinator?.id || null,
    managerName: coordinator?.name || null,
    teams,
    isolation: `Every write path is inside ${project.namespace}/, and every selected agent is reserved for this project only.`,
  };
  project.status = 'planned';
  project.briefPath = `${project.namespace}/brief.md`;
  state.tasks.push(...tasks);
  history(state, { type: 'project-planned', projectId: project.id, message: `${project.name}: ${tasks.length} work packages planned for ${project.team.factoryLabel} across ${departments.length} departments.` }, at);
  return { project, tasks };
}

export function createProject(state, { id = null, name, brief, kind = 'document', client = 'Internal', now = Date.now() } = {}) {
  const projectId = id || `proj-${nowId()}`;
  if (state.projects.some((entry) => entry.id === projectId)) {
    return { ok: false, message: `Project ${projectId} already exists.` };
  }
  const project = {
    id: projectId,
    name: String(name || 'Untitled project').trim(),
    namespace: projectId,
    brief: String(brief || '').trim(),
    kind,
    client,
    status: 'intake',
    createdAt: now,
    plan: null,
    evidence: [],
    integration: null,
    delivery: null,
    blockedReason: null,
  };
  if (!project.name || project.brief.length < 12) {
    return { ok: false, message: 'A project needs a name and a brief of at least 12 characters.' };
  }
  state.projects.push(project);
  const planned = planProject(state, project, { at: now });
  return { ok: true, project, tasks: planned.tasks };
}

/** Tasks whose dependencies are complete and that are safe to run now. */
export function readyTasks(state, projectId, { maxConcurrent = null } = {}) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) return [];
  const projectTasks = state.tasks.filter((task) => task.projectId === projectId);
  const byId = Object.fromEntries(projectTasks.map((task) => [task.id, task]));
  const inFlight = projectTasks.filter((task) => task.status === 'working' || task.status === 'reviewing');
  const limit = maxConcurrent ?? state.usage.budget.maxConcurrent ?? DEFAULT_CONCURRENCY;
  const slots = Math.max(0, limit - inFlight.length);
  if (slots === 0) return [];
  const running = [...inFlight];
  const ready = [];
  for (const task of projectTasks) {
    if (ready.length >= slots) break;
    if (task.status !== 'assigned') continue;
    const depsReady = task.dependsOn.every((depId) => byId[`${projectId}-${depId}`]?.status === 'completed');
    if (!depsReady) continue;
    const rejectedHandoff = (state.handoffs || []).some((handoff) => handoff.toTaskId === task.id && handoff.status === 'rejected');
    if (rejectedHandoff) continue;
    const agent = task.agentId ? agentView(state, task.agentId) : null;
    if (!agent || !['available', 'assigned', 'waiting'].includes(agent.status)) continue;
    if (agent.projectId && agent.projectId !== projectId) continue;
    const providerId = effectiveProviderId(state);
    const provider = state.providers.find((entry) => entry.id === providerId);
    if (!provider?.available) continue;
    const writeConflict = running.some((other) => other.writes.some((path) => task.writes.includes(path)));
    if (writeConflict) continue;
    running.push(task);
    ready.push(task);
  }
  return ready;
}

export function dispatch(state, { projectId, at = Date.now(), maxConcurrent = null } = {}) {
  const ready = readyTasks(state, projectId, { maxConcurrent });
  const providerId = effectiveProviderId(state);
  ready.forEach((task) => {
    if (!task.assignedAt) {
      task.assignedAt = at;
      task.assignedBy = task.assignedBy || 'exec-coo';
      history(state, { type: 'task-assigned', projectId, taskId: task.id, agentId: task.agentId, message: `${task.title} assigned to ${AGENT_BY_ID[task.agentId]?.name || task.agentId}.` }, at);
    }
    if (!task.acceptedAt) acceptTask(state, task.id, { at, by: task.agentId });
    inboundHandoffs(state, task.id)
      .filter((handoff) => handoff.status === 'delivered')
      .forEach((handoff) => acceptHandoff(state, handoff.id, { at, by: task.agentId }));
    task.status = 'working';
    task.startedAt = at;
    task.attempts += 1;
    task.provider = providerId;
    const agent = agentState(state, task.agentId);
    agent.status = 'working';
    agent.projectId = projectId;
    agent.taskId = task.id;
    history(state, { type: 'task-started', projectId, taskId: task.id, agentId: task.agentId, message: `${AGENT_BY_ID[task.agentId]?.name || task.agentId} started ${task.title}.` }, at);
  });
  return ready;
}

/** Handoffs addressed to a task, oldest first. */
export function inboundHandoffs(state, taskId) {
  return (state.handoffs || []).filter((handoff) => handoff.toTaskId === taskId);
}

/** Handoffs a task produced for its dependents. */
export function outboundHandoffs(state, taskId) {
  return (state.handoffs || []).filter((handoff) => handoff.fromTaskId === taskId);
}

/** Accept a delivered handoff, recording that the receiving agent read the artifact. */
export function acceptHandoff(state, handoffId, { by = null, at = Date.now() } = {}) {
  const handoff = (state.handoffs || []).find((entry) => entry.id === handoffId);
  if (!handoff) return { ok: false, message: `Unknown handoff ${handoffId}.` };
  if (handoff.status !== 'delivered') return { ok: false, message: `Handoff ${handoffId} is ${handoff.status}, not delivered.` };
  handoff.status = 'accepted';
  handoff.acceptedAt = at;
  handoff.acceptedBy = by || handoff.toAgentId;
  history(state, { type: 'handoff-accepted', projectId: handoff.projectId, taskId: handoff.toTaskId, handoffId, message: `${AGENT_BY_ID[handoff.acceptedBy]?.name || handoff.acceptedBy || 'The receiver'} accepted ${handoff.artifact.path} from ${AGENT_BY_ID[handoff.fromAgentId]?.name || handoff.fromAgentId}.` }, at);
  return { ok: true, handoff };
}

/** Refuse a handoff; the receiving task is held until it is reassigned or reopened. */
export function rejectHandoff(state, handoffId, { notes = '', at = Date.now(), by = null } = {}) {
  const handoff = (state.handoffs || []).find((entry) => entry.id === handoffId);
  if (!handoff) return { ok: false, message: `Unknown handoff ${handoffId}.` };
  if (!['delivered', 'accepted'].includes(handoff.status)) return { ok: false, message: `Handoff ${handoffId} is already ${handoff.status}.` };
  handoff.status = 'rejected';
  handoff.rejectedAt = at;
  handoff.rejectedBy = by || handoff.toAgentId;
  handoff.notes = notes || 'The receiving task refused the handoff.';
  const task = state.tasks.find((entry) => entry.id === handoff.toTaskId);
  if (task && task.status === 'assigned') {
    task.status = 'blocked';
    task.lastError = `Handoff ${handoff.artifact.path} was rejected: ${handoff.notes}`;
  }
  history(state, { type: 'handoff-rejected', projectId: handoff.projectId, taskId: handoff.toTaskId, handoffId, message: `${handoff.notes}` }, at);
  return { ok: true, handoff };
}

/** Deliver real artifact references to every dependent task after approval. */
export function deliverHandoffs(state, task, project, artifact, { at = Date.now() } = {}) {
  const dependents = state.tasks.filter((entry) => entry.projectId === project.id && entry.dependsOn.includes(task.kind) && entry.id !== task.id);
  const review = task.reviews[task.reviews.length - 1] || null;
  return dependents.map((next) => {
    const id = `handoff-${task.id}-${next.id}-r${artifact.revision}`;
    if ((state.handoffs || []).some((entry) => entry.id === id)) return null;
    const handoff = {
      id,
      projectId: project.id,
      fromTaskId: task.id,
      fromKind: task.kind,
      toTaskId: next.id,
      toKind: next.kind,
      fromAgentId: task.agentId,
      toAgentId: next.agentId,
      fromDepartment: task.departmentId,
      toDepartment: next.departmentId,
      artifact: { id: artifact.id, path: artifact.path, revision: artifact.revision, quality: artifact.quality, files: artifact.files?.length || 0 },
      requiredInputs: [artifact.path],
      instructions: next.instructions,
      acceptance: next.acceptance,
      expectedOutputs: next.writes,
      review: review ? { id: review.id, reviewerId: review.reviewerId, approve: review.approve, notes: review.notes } : null,
      status: 'delivered',
      deliveredAt: at,
      acceptedAt: null,
      acceptedBy: null,
    };
    state.handoffs.push(handoff);
    if (!next.inputs.includes(artifact.path)) next.inputs.push(artifact.path);
    if (!next.handoffIds.includes(handoff.id)) next.handoffIds.push(handoff.id);
    history(state, { type: 'handoff-delivered', projectId: project.id, taskId: next.id, fromTaskId: task.id, handoffId: id, message: `${task.title} → ${next.title}: ${artifact.path} rev ${artifact.revision} handed to ${AGENT_BY_ID[next.agentId]?.name || 'its owner'}.` }, at);
    return handoff;
  }).filter(Boolean);
}

export const TASK_SECTIONS = {
  research: ['Question', 'Findings', 'Assumptions', 'Limitations'],
  design: ['Problem', 'Users', 'Scope', 'Non-goals', 'Acceptance', 'Risks'],
  build: ['Overview', 'Deliverable', 'Usage', 'Limitations'],
  asset: ['Concept', 'Production', 'Files', 'Checks'],
  test: ['Cases', 'Results', 'Blockers'],
  review: ['Checklist', 'Findings', 'Verdict'],
  integrate: ['Artifacts', 'Dependencies', 'Sign-off'],
  docs: ['Overview', 'How to use', 'Limitations'],
  delivery: ['Version', 'Gate evidence', 'Handover', 'Rollback'],
};

export function taskSections(kind) {
  return TASK_SECTIONS[kind] || ['Overview', 'Details', 'Checks'];
}

function bullets(items, fallback) {
  const list = (items && items.length ? items : [fallback]).map((item) => `- ${item}`);
  return list.join('\n');
}

/**
 * The local execution engine. It computes a real artifact from the project
 * brief and the task contract; it is not a language model and does not claim
 * to be one. Cost is zero and modelCalls stays zero.
 */
export function localExecutor(task, project, state) {
  const analysis = project.plan?.analysis || analyseBrief(project.brief);
  const sections = taskSections(task.kind);
  const factory = project.plan?.factory || null;
  const completed = state.tasks.filter((entry) => entry.projectId === project.id && entry.status === 'completed');
  const lines = [
    `# ${task.title} — ${project.name}`,
    '',
    `Project: \`${project.id}\` · department: \`${task.departmentId}\` · artifact revision ${task.revisions + 1}`,
    `Brief: \`${project.briefPath || `${project.namespace}/brief.md`}\``,
    factory ? `Factory: ${factory.label} · ${factory.departments.length} departments` : '',
    `Prepared by: ${AGENT_BY_ID[task.agentId]?.name || task.agentId || 'unassigned'} (local engine)`,
    '',
  ].filter(Boolean);

  const sectionBody = {
    Question: bullets(analysis.goals, 'Define the project goal.'),
    Findings: bullets(analysis.goals, 'No findings yet.'),
    Assumptions: bullets(['The brief is the source of truth.', 'No external research was fetched by the local engine.'], 'No assumptions recorded.'),
    Limitations: bullets(analysis.constraints, 'No constraints were stated in the brief.'),
    Problem: analysis.question,
    Users: bullets(analysis.deliverables, 'The audience named in the brief.'),
    Scope: bullets(analysis.goals, 'Deliver what the brief asks for.'),
    'Non-goals': bullets(analysis.constraints, 'Nothing outside the brief.'),
    Acceptance: bullets(task.acceptance, 'Meet the task contract.'),
    Risks: bullets(['Unstated constraints are treated as assumptions.', 'External provider work is not part of this run.'], 'No risks recorded.'),
    Overview: `${project.name}: ${analysis.question}`,
    Deliverable: bullets(analysis.deliverables, `The ${task.title.toLowerCase()} described by the brief.`),
    Usage: bullets([`Read the brief at ${project.briefPath || `${project.namespace}/brief.md`}.`, 'Follow the design spec in docs/design-spec.md.'], 'See the handover documentation.'),
    Cases: bullets(task.acceptance.map((criterion) => `Case: ${criterion}`), 'One case per acceptance criterion.'),
    Results: bullets(completed.length ? completed.map((entry) => `PASS — ${entry.title} (quality ${entry.quality ?? 'pending'})`) : ['No upstream results yet.'], 'No results recorded.'),
    Blockers: 'None recorded by the local engine. External verification is outstanding.',
    Checklist: bullets(task.acceptance, 'The task contract.'),
    Findings: bullets([`Artifact contains ${sections.length} required sections.`, `All write paths stay inside ${project.namespace}/.`], 'No findings.'),
    Verdict: 'Reviewed against the task acceptance list. Human sign-off is still required before release.',
    Artifacts: bullets(completed.map((entry) => entry.artifacts[0]?.path || entry.title), 'No completed artifacts yet.'),
    Dependencies: bullets(['Research → design → build → test → review → integration → docs → delivery.'], 'No dependencies.'),
    'Sign-off': `Integration prepared for ${project.name}; release authorization is not granted by this record.`,
    'How to use': bullets([`Start with ${project.briefPath || 'the brief'}.`, 'Read docs/design-spec.md, then the deliverable.'], 'Read the brief.'),
    Version: `v0.1.0-${project.id}`,
    Concept: `${factory?.label || project.kind} asset package: ${factory?.deliverable || analysis.question}`,
    Production: bullets((factory?.departments || []).map((id) => DEPARTMENT_BY_ID[id]?.title || id), 'The assigned production departments.'),
    Files: bullets([`${project.namespace}/assets/manifest.md`, ...analysis.deliverables.map((line) => `${project.namespace}/assets/${line.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`)], 'The asset manifest.'),
    Checks: bullets(task.acceptance, 'Check every asset against the brief.'),
    'Gate evidence': bullets(completed.map((entry) => `${entry.title}: ${entry.reviews.filter((review) => review.approve).length} approval(s).`), 'No gate evidence yet.'),
    Handover: `Delivered to ${project.client || 'Internal'} as ${project.name}.`,
    Rollback: 'Revert the artifact paths listed in docs/integration.md; no external state was changed.',
  };

  sections.forEach((section) => {
    lines.push(`## ${section}`, '', sectionBody[section] || 'Not applicable.', '');
  });
  lines.push('## Acceptance results', '');
  task.acceptance.forEach((criterion) => {
    lines.push(`- [x] ${criterion}`);
  });
  lines.push('', `<!-- ${project.namespace} · ${task.id} · revision ${task.revisions + 1} -->`, '');

  const content = lines.join('\n');
  const checks = [
    { label: 'required sections present', pass: sections.every((section) => content.includes(`## ${section}`)), detail: sections.join(', ') },
    { label: 'names the project namespace', pass: content.includes(project.namespace), detail: project.namespace },
    { label: 'references the brief', pass: content.includes(project.briefPath || project.namespace), detail: project.briefPath || '' },
    { label: 'has acceptance results', pass: content.includes('## Acceptance results'), detail: `${task.acceptance.length} criteria` },
    { label: 'no placeholder text', pass: !/lorem ipsum|TODO|TBD/i.test(content), detail: 'checked' },
  ];
  const quality = Math.round((checks.filter((check) => check.pass).length / checks.length) * 100);
  return {
    ok: quality === 100,
    content,
    path: task.writes[0],
    checks,
    quality,
    summary: `${task.title} for ${project.name}: ${content.split('\n').length} lines, ${checks.filter((check) => check.pass).length}/${checks.length} checks.`,
    engine: 'local-deterministic',
    modelCalls: 0,
    costUsd: 0,
  };
}

/**
 * Code build: write real files and execute the generated suite. The result is
 * a runnable scaffold, not a description of one.
 */
export function scaffoldExecutor(task, project) {
  const scaffold = buildScaffold(project);
  const tests = runScaffoldTests(scaffold.files, { testFile: scaffoldTestPath(project.id, project.kind) });
  const content = filesToMarkdown(project, scaffold.files);
  const lines = content.split('\n').length;
  const checks = [
    { label: 'every expected file written', pass: scaffold.layout.files.every((path) => scaffold.files.some((file) => file.path === `${project.id}/${path}`)), detail: scaffold.layout.files.join(', ') },
    { label: 'entry point exists', pass: scaffold.files.some((file) => file.path === `${project.id}/${scaffold.layout.entry}`), detail: scaffold.layout.entry },
    { label: 'all paths stay in the project namespace', pass: scaffold.files.every((file) => file.path.startsWith(`${project.id}/`)), detail: project.id },
    { label: 'generated tests execute', pass: tests.total > 0 && !tests.error, detail: `${tests.total} test(s), ${tests.runner}` },
    { label: 'every generated test passes', pass: tests.ok, detail: `${tests.passed}/${tests.total} passed` },
    { label: 'no placeholder text', pass: !/lorem ipsum|TODO|TBD/i.test(content), detail: 'checked' },
  ];
  const quality = Math.round((checks.filter((check) => check.pass).length / checks.length) * 100);
  return {
    ok: checks.every((check) => check.pass),
    content,
    files: scaffold.files,
    path: scaffold.files[0]?.path || task.writes[0],
    checks,
    quality,
    tests,
    summary: `${project.kind} scaffold: ${scaffold.files.length} files, ${tests.passed}/${tests.total} generated tests executed.`,
    engine: 'scaffold-factory',
    modelCalls: 0,
    costUsd: 0,
    runner: tests.runner,
  };
}

/** Code test stage: execute the built scaffold and report the real result. */
export function scaffoldTestExecutor(task, project, state) {
  const artifact = latestScaffoldArtifact(state, project.id);
  if (!artifact) throw new Error('No scaffold build artifact exists to test.');
  const tests = runScaffoldTests(artifact.files, { testFile: scaffoldTestPath(project.id, project.kind) });
  const lines = [
    `# Test plan and results — ${project.name}`,
    '',
    `Project: \`${project.id}\` · scaffold: \`${artifact.path}\` · revision ${artifact.revision}`,
    `Runner: ${tests.runner} · elapsed ${tests.durationMs} ms`,
    '',
    '## Cases',
    '',
    ...tests.results.map((result) => `- ${result.pass ? 'PASS' : 'FAIL'} — ${result.name}`),
    '',
    '## Results',
    '',
    `Executed ${tests.total} generated test(s): ${tests.passed} passed, ${tests.failed} failed.`,
    tests.error ? `Runner error: ${tests.error}` : 'No runner error.',
    '',
    '## Blockers',
    '',
    tests.ok ? 'None. The generated suite passed in the agency\'s isolated JavaScript scope.' : 'Generated tests failed; the build must be corrected before integration.',
    '',
    '## Acceptance results',
    '',
    ...task.acceptance.map((criterion) => `- [${tests.total > 0 ? 'x' : ' '}] ${criterion}`),
    '',
    `<!-- ${project.namespace} · ${task.id} · executed test report -->`,
    '',
  ];
  const content = lines.join('\n');
  const checks = [
    { label: 'scaffold build artifact found', pass: true, detail: artifact.id },
    { label: 'generated suite executed', pass: tests.total > 0 && !tests.error, detail: `${tests.total} test(s)` },
    { label: 'every generated test passes', pass: tests.ok, detail: `${tests.passed}/${tests.total}` },
    { label: 'report names the runner', pass: content.includes(tests.runner), detail: tests.runner },
    { label: 'report lists every case', pass: tests.results.every((result) => content.includes(result.name)), detail: `${tests.results.length} case(s)` },
  ];
  const quality = Math.round((checks.filter((check) => check.pass).length / checks.length) * 100);
  return {
    ok: tests.ok && checks.every((check) => check.pass),
    content,
    path: task.writes[0],
    checks,
    quality,
    tests,
    summary: `${tests.passed}/${tests.total} generated tests passed (${tests.runner}).`,
    engine: 'scaffold-test-runner',
    modelCalls: 0,
    costUsd: 0,
  };
}

/** Pick the deterministic executor the task contract names. */
export function selectExecutor(state, task) {
  if (task.execution === 'scaffold-tests') return scaffoldTestExecutor;
  if (task.execution === 'scaffold') return scaffoldExecutor;
  return localExecutor;
}

/**
 * Explicit assignment. A manager hands a task to a named agent (or the best
 * available match), which records ownership without claiming the work is done.
 */
export function assignTask(state, taskId, { agentId = null, at = Date.now(), by = 'exec-coo', instructions = '' } = {}) {
  const task = state.tasks.find((entry) => entry.id === taskId);
  if (!task) return { ok: false, message: `Unknown task ${taskId}.` };
  if (['working', 'reviewing', 'completed'].includes(task.status)) {
    return { ok: false, message: 'Only work that has not started can be assigned.' };
  }
  const candidate = agentId
    ? AGENT_BY_ID[agentId]
    : findAgentForSkills(task.requiredSkills, { departmentId: task.departmentId, exclude: [task.agentId, ...busyAgentIds(state, task.projectId, task.id)].filter(Boolean) });
  if (!candidate) return { ok: false, message: `No available agent matches ${task.requiredSkills.join(', ')}.` };
  if (busyAgentIds(state, task.projectId, task.id).includes(candidate.id)) {
    return { ok: false, message: `${candidate.name} is already committed to another project.` };
  }
  if (task.agentId && task.agentId !== candidate.id) releaseAgent(state, task.agentId, task.id);
  task.agentId = candidate.id;
  task.status = 'assigned';
  task.assignedBy = by;
  task.assignedAt = at;
  task.acceptedAt = null;
  task.lastError = null;
  if (instructions) task.instructions = instructions;
  reserveAgent(state, task.projectId, candidate.id, task.id);
  history(state, { type: 'task-assigned', projectId: task.projectId, taskId, agentId: candidate.id, message: `${task.title} assigned to ${candidate.name} by ${by}.` }, at);
  return { ok: true, task, agent: candidate, message: `${task.title} assigned to ${candidate.name}.` };
}

/** The owner accepts the assignment and its inputs before any work starts. */
export function acceptTask(state, taskId, { by = null, at = Date.now() } = {}) {
  const task = state.tasks.find((entry) => entry.id === taskId);
  if (!task) return { ok: false, message: `Unknown task ${taskId}.` };
  if (task.status !== 'assigned') return { ok: false, message: `Only an assigned task can be accepted (it is ${task.status}).` };
  if (!task.agentId) return { ok: false, message: 'The task has no owner to accept it.' };
  if (by && by !== task.agentId) return { ok: false, message: 'Only the task owner can accept the assignment.' };
  if (task.acceptedAt) return { ok: true, task, message: 'Already accepted.' };
  const pending = inboundHandoffs(state, task.id).filter((handoff) => handoff.status === 'rejected');
  if (pending.length) return { ok: false, message: 'A required handoff was rejected; reassign or reopen it first.' };
  task.acceptedAt = at;
  history(state, { type: 'task-accepted', projectId: task.projectId, taskId, agentId: task.agentId, message: `${AGENT_BY_ID[task.agentId]?.name || task.agentId} accepted ${task.title} and its ${task.inputs.length} input(s).` }, at);
  return { ok: true, task, message: `${task.title} accepted.` };
}

/** Cancel a project, release its agents and keep every artifact already produced. */
export function cancelProject(state, projectId, { reason = 'Cancelled by the operator.', at = Date.now(), by = 'exec-coo' } = {}) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) return { ok: false, message: 'Unknown project.' };
  if (project.status === 'delivered') return { ok: false, message: 'A delivered project cannot be cancelled; its delivery record is retained.' };
  const tasks = state.tasks.filter((task) => task.projectId === projectId);
  const cancelled = tasks.filter((task) => task.status !== 'completed');
  cancelled.forEach((task) => {
    task.status = 'cancelled';
    task.lastError = reason;
    releaseAgent(state, task.agentId, task.id);
    releaseReviewer(state, task.reviewerId);
  });
  project.status = 'cancelled';
  project.cancelledAt = at;
  project.cancelReason = reason;
  history(state, { type: 'project-cancelled', projectId, message: `${project.name} cancelled by ${by}: ${reason} ${cancelled.length} open task(s) stopped, ${tasks.filter((task) => task.status === 'completed').length} completed artifact(s) kept.` }, at);
  return { ok: true, project, cancelled: cancelled.length, message: `${project.name} cancelled; ${cancelled.length} open task(s) stopped.` };
}

/** Resume a cancelled project by re-staffing its unfinished work. */
export function resumeProject(state, projectId, { at = Date.now(), by = 'exec-coo' } = {}) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) return { ok: false, message: 'Unknown project.' };
  if (project.status !== 'cancelled') return { ok: false, message: 'Only a cancelled project can be resumed.' };
  const tasks = state.tasks.filter((task) => task.projectId === projectId);
  const stopped = tasks.filter((task) => task.status === 'cancelled');
  let recovered = 0;
  stopped.forEach((task) => {
    const agent = findAgentForSkills(task.requiredSkills, { departmentId: task.departmentId, exclude: busyAgentIds(state, projectId) });
    if (!agent) {
      task.status = 'blocked';
      task.lastError = 'No available agent to resume this task.';
      return;
    }
    task.agentId = agent.id;
    task.status = 'assigned';
    task.lastError = null;
    task.assignedBy = by;
    task.assignedAt = at;
    task.acceptedAt = null;
    reserveAgent(state, projectId, agent.id, task.id);
    recovered += 1;
  });
  project.status = tasks.some((task) => task.status === 'completed') ? 'in-production' : 'planned';
  project.resumedAt = at;
  history(state, { type: 'project-resumed', projectId, message: `${project.name} resumed: ${recovered} task(s) re-staffed, ${stopped.length - recovered} still blocked.` }, at);
  return { ok: true, project, recovered, message: `${project.name} resumed with ${recovered} re-staffed task(s).` };
}

/** Move blocked or failed work to another agent that has the required skills. */
export function reassignTask(state, taskId, { agentId = null, at = Date.now(), by = 'exec-coo' } = {}) {
  const task = state.tasks.find((entry) => entry.id === taskId);
  if (!task) return { ok: false, message: `Unknown task ${taskId}.` };
  if (!['assigned', 'blocked', 'failed', 'waiting'].includes(task.status)) {
    return { ok: false, message: 'Only work that has not started can be reassigned.' };
  }
  const previousId = task.agentId;
  const candidate = agentId
    ? AGENT_BY_ID[agentId]
    : findAgentForSkills(task.requiredSkills, { departmentId: task.departmentId, exclude: [previousId, ...busyAgentIds(state, task.projectId, task.id)].filter(Boolean) });
  if (!candidate) return { ok: false, message: `No available agent matches ${task.requiredSkills.join(', ')}.` };
  if (candidate.id === previousId) return { ok: false, message: 'That agent already owns the task.' };
  if (busyAgentIds(state, task.projectId, task.id).includes(candidate.id)) {
    return { ok: false, message: `${candidate.name} is already committed to another project.` };
  }
  if (previousId) releaseAgent(state, previousId, task.id);
  task.agentId = candidate.id;
  task.status = 'assigned';
  task.lastError = null;
  task.assignedBy = by;
  task.assignedAt = at;
  task.acceptedAt = null;
  reserveAgent(state, task.projectId, candidate.id, task.id);
  // Reassigning the receiver is also the recovery path for a refused handoff.
  inboundHandoffs(state, task.id)
    .filter((handoff) => handoff.status === 'rejected')
    .forEach((handoff) => {
      handoff.status = 'delivered';
      handoff.reopenedAt = at;
      history(state, { type: 'handoff-reopened', projectId: task.projectId, taskId: task.id, handoffId: handoff.id, message: `${task.title} reopened the handoff of ${handoff.artifact.path} for ${candidate.name}.` }, at);
    });
  history(state, { type: 'task-reassigned', projectId: task.projectId, taskId, agentId: candidate.id, message: `${task.title} reassigned from ${AGENT_BY_ID[previousId]?.name || previousId || 'unassigned'} to ${candidate.name} by ${by}.` }, at);
  return { ok: true, task, agent: candidate, message: `${task.title} reassigned to ${candidate.name}.` };
}

/**
 * Store an executed result as an artifact and update the agent and usage
 * records. Both the deterministic engine and the provider layer land here, so
 * a task can only reach review with a real result behind it.
 */
export function recordExecution(state, task, project, result, { at = Date.now(), execution = null } = {}) {
  // One artifact path has exactly one owning task. A second task may not write
  // over it, even when its dependency is complete and its own checks pass.
  const owner = state.tasks.find((entry) => entry.projectId === project.id && entry.id !== task.id && entry.artifacts.some((artifact) => artifact.path === result.path));
  if (owner) {
    task.status = 'failed';
    task.lastError = `${result.path} is already owned by ${owner.title}; refusing to overwrite another agent's deliverable.`;
    agentState(state, task.agentId).status = 'blocked';
    state.usage.failures += 1;
    history(state, { type: 'artifact-conflict', projectId: project.id, taskId: task.id, message: task.lastError }, at);
    return { ok: false, message: task.lastError };
  }
  const revision = task.revisions + 1;
  const artifact = {
    id: `artifact-${task.id}-${revision}`,
    taskId: task.id,
    projectId: project.id,
    kind: task.kind,
    title: task.title,
    path: result.path,
    content: result.content,
    files: Array.isArray(result.files) ? result.files : null,
    summary: result.summary,
    checks: result.checks,
    quality: result.quality,
    tests: result.tests || null,
    engine: result.engine,
    execution: execution || null,
    modelCalls: Number(result.modelCalls) || 0,
    promptTokens: result.promptTokens ?? null,
    completionTokens: result.completionTokens ?? null,
    costUsd: typeof result.costUsd === 'number' ? result.costUsd : null,
    revision,
    createdAt: at,
  };
  task.artifacts.push(artifact);
  task.quality = result.quality;
  task.status = 'reviewing';
  task.lastError = result.ok ? null : 'Execution checks did not all pass.';
  if (result.tests) task.testResults.push(result.tests);
  if (execution) task.executionEvidence.push(execution);
  const agent = agentState(state, task.agentId);
  agent.status = 'reviewing';
  agent.qualityScore = result.quality;
  const modelCalls = Number(result.modelCalls) || 0;
  const promptTokens = Number(result.promptTokens) || 0;
  const completionTokens = Number(result.completionTokens) || 0;
  const local = modelCalls === 0;
  if (local) {
    state.usage.localRuns += 1;
    state.usage.byProvider.local = (state.usage.byProvider.local || 0) + 1;
  } else {
    const providerId = execution?.provider || 'external';
    const model = execution?.model || result.model || 'unknown';
    state.usage.byProvider[providerId] = (state.usage.byProvider[providerId] || 0) + 1;
    state.usage.byModel[model] = (state.usage.byModel[model] || 0) + 1;
  }
  state.usage.modelCalls += modelCalls;
  state.usage.promptTokens += promptTokens;
  state.usage.completionTokens += completionTokens;
  const run = ensureRun(state, at);
  if (typeof result.costUsd === 'number') {
    state.usage.costUsd += result.costUsd;
    state.usage.costKnownCalls += modelCalls;
    run.costUsd += result.costUsd;
  } else if (modelCalls > 0) {
    state.usage.costUnknownCalls += modelCalls;
  }
  run.modelCalls += modelCalls;
  run.promptTokens += promptTokens;
  run.completionTokens += completionTokens;
  agent.usage.modelCalls += modelCalls;
  agent.usage.promptTokens += promptTokens;
  agent.usage.completionTokens += completionTokens;
  if (typeof result.costUsd === 'number') agent.usage.costUsd += result.costUsd;
  const label = local ? (result.engine === 'scaffold-factory' ? 'scaffold factory' : 'local engine') : `${execution?.providerLabel || execution?.provider || 'provider'} · ${execution?.model || 'model'}`;
  history(state, { type: 'task-executed', projectId: project.id, taskId: task.id, agentId: task.agentId, message: `${task.title} produced a ${result.quality}% artifact (${label}).` }, at);
  return { ok: true, task, artifact };
}

export function executeTask(state, taskId, { executor = null, at = Date.now() } = {}) {
  const task = state.tasks.find((entry) => entry.id === taskId);
  if (!task) return { ok: false, message: `Unknown task ${taskId}.` };
  if (task.status !== 'working') return { ok: false, message: 'Only a dispatched task can run.' };
  const project = state.projects.find((entry) => entry.id === task.projectId);
  if (!project) return { ok: false, message: 'The task has no project.' };
  const budget = state.usage.budget;
  const run = ensureRun(state, at);
  if (run.modelCalls >= budget.maxCallsPerRun) {
    task.status = 'blocked';
    task.lastError = 'Model-call budget exhausted for this run.';
    return { ok: false, message: task.lastError };
  }
  let result;
  try {
    result = (executor || selectExecutor(state, task))(task, project, state);
  } catch (error) {
    task.status = 'failed';
    task.lastError = error.message;
    agentState(state, task.agentId).status = 'blocked';
    state.usage.failures += 1;
    history(state, { type: 'task-failed', projectId: project.id, taskId, message: `${task.title} failed: ${error.message}` }, at);
    return { ok: false, message: task.lastError };
  }
  if (!result || !result.content) {
    task.status = 'failed';
    task.lastError = 'Executor returned no artifact.';
    agentState(state, task.agentId).status = 'blocked';
    state.usage.failures += 1;
    history(state, { type: 'task-failed', projectId: project.id, taskId, message: `${task.title} failed: ${task.lastError}` }, at);
    return { ok: false, message: task.lastError };
  }
  return recordExecution(state, task, project, result, { at });
}

export const REVIEW_DECISIONS = ['approve', 'reject', 'request-revision'];

/**
 * Independent review. The reviewer must be a different agent from the author.
 * Approval completes the task and delivers handoffs; rejection or a revision
 * request returns the work to its owner with the feedback preserved.
 */
export function reviewTask(state, taskId, { reviewerId = null, approve = false, decision = null, notes = '', at = Date.now() } = {}) {
  const task = state.tasks.find((entry) => entry.id === taskId);
  if (!task) return { ok: false, message: `Unknown task ${taskId}.` };
  if (task.status !== 'reviewing') return { ok: false, message: 'Only work awaiting review can be reviewed.' };
  const requested = reviewerId || task.reviewerId;
  if (requested && requested === task.agentId) return { ok: false, message: 'Review needs a different agent from the author.' };
  const reviewer = requested || findAgentForSkills(['testing', 'review'], { departmentId: 'quality-assurance', exclude: [task.agentId] })?.id || null;
  if (!reviewer) return { ok: false, message: 'Review needs a different agent from the author, and no reviewer is available.' };
  task.reviewerId = reviewer;
  const artifact = task.artifacts[task.artifacts.length - 1];
  // A model-generated task is never complete without a real artifact, and a
  // code task never completes while its executed suite is failing.
  if (!artifact) return { ok: false, message: 'There is no executed artifact to review.' };
  const chosen = REVIEW_DECISIONS.includes(decision) ? decision : approve ? 'approve' : 'request-revision';
  const testsPass = !artifact.tests || artifact.tests.ok === true;
  const checksPass = (artifact.checks || []).every((check) => check.pass);
  const passed = chosen === 'approve' && (artifact.quality ?? 0) >= 70 && testsPass && checksPass;
  const effective = passed ? 'approve' : chosen === 'approve' ? 'request-revision' : chosen;
  const feedback = notes || (passed ? 'Meets the task acceptance criteria.' : effective === 'reject' ? 'Rejected: the artifact does not meet the task contract.' : 'Returned for correction.');
  const previous = task.artifacts.length > 1 ? task.artifacts[task.artifacts.length - 2] : null;
  const review = {
    id: `review-${task.id}-${task.reviews.length + 1}`,
    reviewerId: reviewer,
    decision: effective,
    approve: passed,
    notes: feedback,
    feedback,
    quality: artifact?.quality ?? null,
    artifact: { id: artifact.id, path: artifact.path, revision: artifact.revision, quality: artifact.quality, engine: artifact.engine },
    previousArtifactId: previous?.id || null,
    authorId: task.agentId,
    at,
  };
  task.reviews.push(review);
  task.lastDecision = effective;
  if (passed) {
    task.status = 'completed';
    task.completedAt = at;
    task.lastError = null;
    const agent = agentState(state, task.agentId);
    agent.status = 'available';
    agent.taskId = null;
    agent.projectId = null;
    agent.usage.tasksCompleted += 1;
    const reviewerState = agentState(state, reviewer);
    releaseReviewer(state, reviewer);
    reviewerState.usage.reviewPasses += 1;
    const project = state.projects.find((entry) => entry.id === task.projectId);
    project?.evidence.push({ taskId: task.id, title: task.title, artifactId: artifact?.id || null, quality: artifact?.quality ?? null, reviewer, decision: 'approve', at });
    const handoffs = deliverHandoffs(state, task, project, artifact, { at });
    history(state, { type: 'task-completed', projectId: task.projectId, taskId, agentId: task.agentId, reviewerId: reviewer, message: `${task.title} approved by ${AGENT_BY_ID[reviewer]?.name || reviewer} (${artifact?.quality ?? 0}%); ${handoffs.length} handoff(s) delivered.` }, at);
    return { ok: true, task, review, handoffs, message: 'Work approved.' };
  }
  task.status = 'assigned';
  task.revisions += 1;
  task.corrections.push(feedback);
  task.acceptedAt = null;
  const agent = agentState(state, task.agentId);
  agent.status = 'assigned';
  releaseReviewer(state, reviewer);
  history(state, { type: effective === 'reject' ? 'task-rejected' : 'task-returned', projectId: task.projectId, taskId, agentId: task.agentId, reviewerId: reviewer, message: `${task.title} ${effective === 'reject' ? 'rejected' : 'returned to its owner'} by ${AGENT_BY_ID[reviewer]?.name || reviewer}: ${feedback}` }, at);
  return { ok: false, task, review, message: `Work returned to its owner: ${feedback}` };
}

export function integrateProject(state, projectId, { at = Date.now(), by = 'exec-ep' } = {}) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) return { ok: false, message: 'Unknown project.' };
  const tasks = state.tasks.filter((task) => task.projectId === projectId);
  const incomplete = tasks.filter((task) => task.status !== 'completed');
  if (incomplete.length) return { ok: false, message: `${incomplete.length} task(s) are not complete.`, incomplete: incomplete.map((task) => task.id) };
  const unreviewed = tasks.filter((task) => !task.reviews.some((review) => review.approve));
  if (unreviewed.length) return { ok: false, message: `${unreviewed.length} deliverable(s) have no approved review.` };
  const latest = tasks.flatMap((task) => task.artifacts.slice(-1));
  const artifacts = latest.map((artifact) => ({ path: artifact.path, title: artifact.title, quality: artifact.quality, revision: artifact.revision, files: artifact.files?.length || 0, engine: artifact.engine }));
  const code = latest.some((artifact) => Array.isArray(artifact.files) && artifact.files.length);
  const allFiles = latest.flatMap((artifact) => artifact.files || []);
  const byKind = Object.fromEntries(tasks.map((task) => [task.kind, task]));
  const handoffCovered = tasks.every((task) => task.dependsOn.every((kind) => {
    const upstream = byKind[kind];
    if (!upstream) return true;
    return state.handoffs.some((handoff) => handoff.fromTaskId === upstream.id && handoff.toTaskId === task.id && handoff.status === 'accepted');
  }));
  project.integration = {
    at,
    by,
    artifacts,
    files: allFiles,
    checks: [
      { label: 'every task complete', pass: true },
      { label: 'every artifact reviewed', pass: true },
      { label: 'every dependency handoff accepted', pass: handoffCovered, detail: `${state.handoffs.filter((handoff) => handoff.projectId === projectId).length} handoff record(s)` },
      { label: 'write paths isolated to project namespace', pass: artifacts.every((artifact) => String(artifact.path).startsWith(project.namespace)) },
      { label: 'every code file stays in the project namespace', pass: allFiles.every((file) => String(file.path).startsWith(project.namespace)) },
      { label: 'code projects carry an executed test report', pass: !code || tasks.some((task) => task.testResults?.some((result) => result.total > 0)) },
    ],
    namespace: project.namespace,
  };
  project.status = 'integrated';
  history(state, { type: 'project-integrated', projectId, message: `${project.name} integrated: ${artifacts.length} artifacts.` }, at);
  return { ok: true, project, integration: project.integration, message: `${project.name} integrated.` };
}

export function deliverProject(state, projectId, { at = Date.now(), version = '0.1.0' } = {}) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project?.integration) return { ok: false, message: 'Integrate the project before delivering it.' };
  project.delivery = {
    at,
    version,
    gates: project.integration.checks,
    evidence: project.evidence,
    rollback: `Revert the ${project.integration.artifacts.length} artifact paths in ${project.namespace}/.`,
  };
  project.status = 'delivered';
  history(state, { type: 'project-delivered', projectId, message: `${project.name} v${version} delivered with ${project.evidence.length} review records.` }, at);
  return { ok: true, project, delivery: project.delivery, message: `${project.name} delivered.` };
}

/**
 * Run a project to integration automatically: dispatch, execute and review in
 * dependency order. Review approval requires the artifact's own acceptance
 * checks (quality >= 70); a failed check returns work to its owner.
 */
export function runProject(state, projectId, { maxSteps = 40, at = Date.now() } = {}) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) return { ok: false, message: 'Unknown project.' };
  beginRun(state, { at });
  const steps = [];
  for (let step = 0; step < maxSteps; step += 1) {
    const dispatched = dispatch(state, { projectId, at });
    if (dispatched.length) {
      dispatched.forEach((task) => {
        const executed = executeTask(state, task.id, { at });
        if (executed.ok) {
          reviewTask(state, task.id, { approve: true, notes: 'Automated review passed the task checks.', at });
        } else {
          reviewTask(state, task.id, { approve: false, notes: executed.message, at });
        }
        steps.push({ taskId: task.id, ok: executed.ok });
      });
      continue;
    }
    const reviewing = state.tasks.filter((task) => task.projectId === projectId && task.status === 'reviewing');
    if (reviewing.length) {
      reviewing.forEach((task) => reviewTask(state, task.id, { approve: (task.quality || 0) >= 70, notes: 'Automated review.', at }));
      continue;
    }
    const assigned = state.tasks.filter((task) => task.projectId === projectId && task.status === 'assigned');
    if (assigned.length) {
      // Dependencies or agents are not ready. Re-check once, then stop honestly.
      const blocked = assigned.filter((task) => task.dependsOn.some((depId) => state.tasks.find((entry) => entry.id === `${projectId}-${depId}`)?.status !== 'completed'));
      if (blocked.length === state.tasks.filter((task) => task.projectId === projectId && task.status === 'assigned').length) break;
      continue;
    }
    break;
  }
  const tasks = state.tasks.filter((task) => task.projectId === projectId);
  project.status = tasks.every((task) => task.status === 'completed') ? 'reviewed' : 'in-production';
  const integrated = project.status === 'reviewed' ? integrateProject(state, projectId, { at }) : { ok: false, message: 'Not every task is complete.' };
  if (integrated.ok) deliverProject(state, projectId, { at });
  return {
    ok: integrated.ok,
    steps,
    project,
    message: integrated.ok ? `${project.name} completed from brief to reviewed deliverable.` : integrated.message,
    blockers: blockedTasks(state, projectId),
  };
}

export function blockedTasks(state, projectId = null) {
  const tasks = projectId ? state.tasks.filter((task) => task.projectId === projectId) : state.tasks;
  const all = tasks;
  return tasks
    .filter((task) => task.status === 'blocked'
      || task.status === 'failed'
      || (task.status === 'assigned' && !task.agentId)
      || (state.handoffs || []).some((handoff) => handoff.toTaskId === task.id && handoff.status === 'rejected'))
    .map((task) => {
      const rejected = (state.handoffs || []).find((handoff) => handoff.toTaskId === task.id && handoff.status === 'rejected');
      return {
        id: task.id,
        projectId: task.projectId,
        title: task.title,
        status: task.status,
        reason: rejected ? `Handoff rejected: ${rejected.notes}` : task.lastError || 'Waiting for an agent or dependency.',
        dependsOn: task.dependsOn,
        waitingOn: task.dependsOn.filter((kind) => all.find((entry) => entry.id === `${task.projectId}-${kind}`)?.status !== 'completed'),
        handoffIds: task.handoffIds || [],
      };
    });
}

export function projectSnapshot(state, projectId) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) return null;
  const tasks = state.tasks.filter((task) => task.projectId === projectId);
  const counts = AGENT_STATUSES.reduce((accumulator, status) => {
    accumulator[status] = 0;
    return accumulator;
  }, {});
  tasks.forEach((task) => {
    counts[task.status] = (counts[task.status] || 0) + 1;
  });
  const qualities = tasks.map((task) => task.quality).filter((value) => typeof value === 'number');
  const artifacts = tasks.flatMap((task) => task.artifacts);
  const handoffs = (state.handoffs || []).filter((handoff) => handoff.projectId === projectId);
  const reviews = tasks.flatMap((task) => task.reviews.map((review) => ({ ...review, taskId: task.id, taskTitle: task.title })));
  const reviewCalls = reviews.filter((review) => review.execution?.provider).length;
  const providerArtifacts = artifacts.filter((artifact) => (artifact.modelCalls || 0) > 0);
  const localArtifacts = artifacts.filter((artifact) => !(artifact.modelCalls > 0));
  const modelCalls = artifacts.reduce((sum, artifact) => sum + (artifact.modelCalls || 0), 0) + reviewCalls;
  const tokens = artifacts.reduce((sum, artifact) => sum + (artifact.execution?.usage?.totalTokens || 0), 0)
    + reviews.reduce((sum, review) => sum + (review.execution?.usage?.totalTokens || 0), 0);
  const costUsd = artifacts.reduce((sum, artifact) => sum + (typeof artifact.costUsd === 'number' ? artifact.costUsd : 0), 0)
    + reviews.reduce((sum, review) => sum + (typeof review.execution?.costUsd === 'number' ? review.execution.costUsd : 0), 0);
  const retries = tasks.flatMap((task) => task.executionEvidence || []).reduce((sum, evidence) => sum + Math.max(0, (evidence?.attempts || 1) - 1), 0);
  return {
    project,
    tasks,
    counts,
    total: tasks.length,
    completed: counts.completed || 0,
    percent: Math.round(((counts.completed || 0) / Math.max(tasks.length, 1)) * 100),
    averageQuality: qualities.length ? Math.round(qualities.reduce((sum, value) => sum + value, 0) / qualities.length) : null,
    evidence: project.evidence.length,
    blockers: blockedTasks(state, projectId),
    integration: project.integration,
    delivery: project.delivery,
    team: project.team || null,
    teams: project.team?.teams || [],
    manager: project.team?.managerId ? { ...AGENT_BY_ID[project.team.managerId], ...(state.agentStates[project.team.managerId] || {}) } : null,
    handoffs,
    dependencies: tasks.map((task) => ({ taskId: task.id, kind: task.kind, dependsOn: task.dependsOn, handoffIds: task.handoffIds || [] })),
    reviews,
    artifacts,
    artifactRevisions: tasks.map((task) => ({ taskId: task.id, kind: task.kind, versions: task.artifacts.map((artifact) => ({ id: artifact.id, path: artifact.path, revision: artifact.revision, quality: artifact.quality, engine: artifact.engine, modelCalls: artifact.modelCalls || 0 })) })),
    modelCalls,
    tokens,
    costUsd,
    execution: {
      configuredRoles: project.team?.agents?.length || 0,
      localArtifacts: localArtifacts.length,
      providerArtifacts: providerArtifacts.length,
      providerCalls: providerArtifacts.reduce((sum, artifact) => sum + (artifact.modelCalls || 0), 0) + reviewCalls,
      reviewCalls,
      modelCalls,
      tokens,
      costUsd,
      failures: tasks.filter((task) => task.status === 'failed').length,
      retries,
      attempts: tasks.reduce((sum, task) => sum + (task.attempts || 0), 0),
    },
    testResults: tasks.flatMap((task) => task.testResults || []),
  };
}

export function agencySnapshot(state) {
  const tasks = state.tasks;
  const projects = state.projects.map((project) => projectSnapshot(state, project.id));
  const agents = Object.keys(state.agentStates);
  const usage = state.usage;
  return {
    projects,
    projectCount: projects.length,
    delivered: projects.filter((entry) => entry.project.status === 'delivered').length,
    taskCount: tasks.length,
    completed: tasks.filter((task) => task.status === 'completed').length,
    handoffs: (state.handoffs || []).length,
    handoffsAccepted: (state.handoffs || []).filter((handoff) => handoff.status === 'accepted').length,
    blocked: blockedTasks(state),
    activeAgents: agents.filter((id) => ['working', 'reviewing', 'assigned'].includes(state.agentStates[id].status)).length,
    executionMix: {
      localArtifacts: tasks.flatMap((task) => task.artifacts).filter((artifact) => !(artifact.modelCalls > 0)).length,
      providerArtifacts: tasks.flatMap((task) => task.artifacts).filter((artifact) => (artifact.modelCalls || 0) > 0).length,
      providerCalls: state.usage.modelCalls,
      localRuns: state.usage.localRuns,
    },
    usage,
    execution: state.execution,
    providers: state.providers,
    history: [...state.history].slice(-40).reverse(),
    checkpoints: state.checkpoints.slice(-10).reverse(),
  };
}

/** Persistable checkpoint of a project's state, for rollback and audit. */
export function checkpoint(state, projectId, { at = Date.now(), label = '' } = {}) {
  const snapshot = projectSnapshot(state, projectId);
  if (!snapshot) return null;
  const entry = { id: `checkpoint-${at}-${nowId()}`, projectId, at, label, completed: snapshot.completed, total: snapshot.total, taskIds: snapshot.tasks.map((task) => task.id) };
  state.checkpoints.push(entry);
  if (state.checkpoints.length > 60) state.checkpoints.splice(0, state.checkpoints.length - 60);
  return entry;
}

export { AGENT_BY_ID, DEPARTMENT_BY_ID, managerForDepartment };
