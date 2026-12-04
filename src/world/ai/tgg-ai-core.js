/**
 * TGG AI — deterministic autonomy policy core.
 *
 * This is a planning and permission layer, not an LLM or background worker.
 * A persistent runner can call it on a schedule and hand approved tasks to
 * connected build/test tools. It never executes arbitrary commands itself.
 */
export const TGG_AI_POLICY_VERSION = '0.1.0';

export const AUTONOMY_LEVELS = Object.freeze({
  observe: 'observe',
  recommend: 'recommend',
  build: 'build',
  release: 'release',
});

export const ACTION_RISK = Object.freeze({
  read: 'read',
  draft: 'draft',
  code: 'code',
  test: 'test',
  publish: 'publish',
  destructive: 'destructive',
  spend: 'spend',
  permission: 'permission',
});

const LEVEL_RANK = Object.freeze({ observe: 0, recommend: 1, build: 2, release: 3 });
const RISK_MINIMUM = Object.freeze({
  read: 0,
  draft: 1,
  code: 2,
  test: 2,
  publish: 3,
  destructive: 99,
  spend: 99,
  permission: 99,
});

const PRIORITY = Object.freeze({ critical: 4, high: 3, normal: 2, low: 1 });

export function canPerformAction({ autonomy = 'recommend', risk = 'read', explicitlyApproved = false } = {}) {
  if (!Object.hasOwn(LEVEL_RANK, autonomy) || !Object.hasOwn(RISK_MINIMUM, risk)) return false;
  if (RISK_MINIMUM[risk] === 99) return explicitlyApproved;
  return LEVEL_RANK[autonomy] >= RISK_MINIMUM[risk];
}

function normalizeTask(task) {
  if (!task || typeof task !== 'object') return null;
  const id = String(task.id || '').trim();
  const title = String(task.title || '').trim();
  if (!id || !title) return null;
  const priority = Object.hasOwn(PRIORITY, task.priority) ? task.priority : 'normal';
  // Unknown risk must remain unknown so the permission check fails closed.
  // Never silently downgrade an unclassified action to a harmless read.
  const risk = Object.hasOwn(RISK_MINIMUM, task.risk) ? task.risk : 'invalid';
  const status = ['ready', 'blocked', 'in-progress', 'done', 'cancelled'].includes(task.status)
    ? task.status : 'ready';
  return {
    ...task,
    id,
    title,
    priority,
    risk,
    status,
    dependencies: Array.isArray(task.dependencies) ? task.dependencies.map(String) : [],
    project: String(task.project || 'tgg-world'),
    agent: String(task.agent || 'coordinator'),
  };
}


/** Return IDs participating in a dependency cycle; cycles are never executable. */
function findDependencyCycles(tasks) {
  const byId = new Map();
  for (const task of tasks) if (!byId.has(task.id)) byId.set(task.id, task);
  const visiting = [];
  const visited = new Set();
  const cycles = new Set();
  function visit(id) {
    const cycleStart = visiting.indexOf(id);
    if (cycleStart >= 0) {
      for (const member of visiting.slice(cycleStart)) cycles.add(member);
      return;
    }
    if (visited.has(id)) return;
    const task = byId.get(id);
    if (!task || task.status !== 'ready') return;
    visiting.push(id);
    for (const dependency of task.dependencies) visit(dependency);
    visiting.pop();
    visited.add(id);
  }
  for (const task of tasks) if (task.status === 'ready') visit(task.id);
  return cycles;
}

/**
 * Produce a bounded, deterministic work plan. Dependencies must be complete;
 * high-risk work is surfaced as approval-required rather than silently run.
 */
export function buildWorkPlan({
  tasks = [],
  autonomy = 'build',
  maxTasks = 4,
  approvedActions = [],
} = {}) {
  if (!Object.hasOwn(LEVEL_RANK, autonomy)) throw new TypeError('Unknown TGG AI autonomy level.');
  const limit = Number(maxTasks);
  if (!Number.isInteger(limit) || limit < 1 || limit > 12) {
    throw new RangeError('maxTasks must be an integer between 1 and 12.');
  }
  const normalized = tasks.map(normalizeTask).filter(Boolean);
  const completed = new Set(normalized.filter((task) => task.status === 'done').map((task) => task.id));
  const idCounts = new Map();
  for (const task of normalized) idCounts.set(task.id, (idCounts.get(task.id) || 0) + 1);
  const duplicateIds = new Set([...idCounts].filter(([, count]) => count > 1).map(([id]) => id));
  const dependencyCycles = findDependencyCycles(normalized);
  // Duplicate IDs and dependency cycles fail closed instead of letting two
  // tasks race for one result record or deadlocking the coordinator silently.
  // Priority is the only ordering key. Array#sort is stable, so equal-priority
  // tasks retain insertion order for predictable coordinator behavior.
  const candidates = normalized.filter((task) => task.status === 'ready')
    .filter((task) => !duplicateIds.has(task.id) && !dependencyCycles.has(task.id))
    .filter((task) => task.dependencies.every((dependency) => completed.has(dependency)))
    .sort((a, b) => PRIORITY[b.priority] - PRIORITY[a.priority]);

  const selected = candidates.slice(0, limit).map((task) => {
    const explicitlyApproved = approvedActions.includes(task.id);
    const allowed = canPerformAction({ autonomy, risk: task.risk, explicitlyApproved });
    return {
      taskId: task.id,
      project: task.project,
      title: task.title,
      agent: task.agent,
      risk: task.risk,
      decision: allowed ? 'execute' : 'approval-required',
      reason: allowed
        ? 'Within configured autonomy and permission policy.'
        : 'This action exceeds the configured autonomy or requires explicit approval.',
    };
  });

  const selectedIds = new Set(selected.map((item) => item.taskId));
  const blocked = normalized.filter((task) => task.status === 'ready' && !selectedIds.has(task.id))
    .map((task) => ({
      taskId: task.id,
      reason: duplicateIds.has(task.id)
        ? 'Duplicate task ID; each task needs a unique ID.'
        : dependencyCycles.has(task.id)
          ? 'Dependency cycle detected; break the cycle before execution.'
          : task.dependencies.some((dependency) => !completed.has(dependency))
            ? 'Waiting for dependencies.'
            : 'Outside this cycle limit or not currently eligible.',
    }));

  return {
    policyVersion: TGG_AI_POLICY_VERSION,
    autonomy,
    plan: selected,
    blocked,
    summary: {
      considered: normalized.length,
      selected: selected.length,
      executable: selected.filter((item) => item.decision === 'execute').length,
      approvalRequired: selected.filter((item) => item.decision === 'approval-required').length,
    },
  };
}

/** Validate an agent result before it is appended to the task history. */
export function validateTaskResult({ taskId, status, summary } = {}) {
  if (!String(taskId || '').trim()) return { ok: false, error: 'task_id_required' };
  if (!['done', 'blocked', 'failed'].includes(status)) return { ok: false, error: 'invalid_result_status' };
  if (!String(summary || '').trim()) return { ok: false, error: 'summary_required' };
  return {
    ok: true,
    record: {
      taskId: String(taskId),
      status,
      summary: String(summary).trim().slice(0, 2000),
      verified: false,
      verificationNote: 'Agent-reported result; independent verification is still required.',
    },
  };
}
