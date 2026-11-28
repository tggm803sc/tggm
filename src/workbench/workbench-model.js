/**
 * Pure Workbench view helpers.
 *
 * No DOM, no storage: board grouping, progress, checkpoint preview and time
 * labels are computed here so they can be tested without a browser.
 */
import { ADAPTER_CONNECTION_LABELS, ADAPTER_STATUS_LABELS } from './adapters.js';
import {
  AGENT_STATUS_LABELS,
  SKILL_STATUS_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  WORK_ORDER_PRIORITY_RANK,
  WORK_ORDER_STATUSES,
  WORK_ORDER_STATUS_LABELS,
  allowedStatuses,
  currentSkillVersion,
  planRestore,
} from './contracts.js';

export const BOARD_COLUMNS = Object.freeze(
  WORK_ORDER_STATUSES.map((status) => Object.freeze({
    status,
    label: WORK_ORDER_STATUS_LABELS[status],
    next: Object.freeze(allowedStatuses(status)),
  })),
);

export function workOrderProgress(orders = []) {
  const byStatus = Object.fromEntries(WORK_ORDER_STATUSES.map((status) => [status, 0]));
  for (const order of orders) {
    if (byStatus[order.status] != null) byStatus[order.status] += 1;
  }
  const total = orders.length;
  const cancelled = byStatus.cancelled;
  const done = byStatus.done;
  const counted = total - cancelled;
  return {
    total,
    byStatus,
    cancelled,
    done,
    open: total - cancelled - done,
    blocked: byStatus.blocked,
    inReview: byStatus.review,
    percent: counted > 0 ? Math.round((done / counted) * 100) : 0,
  };
}

function priorityRank(order) {
  return WORK_ORDER_PRIORITY_RANK[order.priority] || 0;
}

function byAttention(left, right) {
  const priority = priorityRank(right) - priorityRank(left);
  if (priority !== 0) return priority;
  return String(right.updatedAt || '').localeCompare(String(left.updatedAt || ''));
}

/** Every status becomes a column, including empty ones. */
export function groupWorkOrders(orders = []) {
  return BOARD_COLUMNS.map((column) => ({
    ...column,
    orders: orders.filter((order) => order.status === column.status).sort(byAttention),
  }));
}

const RESTORE_FIELD_LABELS = Object.freeze({
  name: 'workspace name',
  summary: 'workspace summary',
  mission: 'workspace mission',
  defaultBranch: 'default branch',
});

function describeRestore(update) {
  return update.changes.map((change) => {
    if (change.field === 'status') {
      const from = WORK_ORDER_STATUS_LABELS[change.from] || change.from;
      const to = WORK_ORDER_STATUS_LABELS[change.to] || change.to;
      return `status: ${from} → ${to}`;
    }
    if (change.field === 'priority') return `priority: ${change.from} → ${change.to}`;
    if (change.field === 'title') return 'title';
    return 'blocking reason';
  });
}

/**
 * What a restore would change, computed before it happens. This delegates to the
 * same `planRestore` the store applies, so the preview cannot promise something
 * the restore will not do. Later work orders are listed as skipped rather than
 * silently deleted.
 */
export function checkpointDiff(capture, currentOrders = [], workspace = null) {
  const plan = planRestore({ capture, workspace, workOrders: currentOrders });
  return {
    updates: plan.restored.map((update) => ({
      id: update.id,
      title: update.title,
      changes: describeRestore(update),
    })),
    unchanged: plan.unchanged,
    skipped: plan.skipped,
    workspaceUpdates: plan.workspaceChanges.map((change) => ({
      field: change.field,
      label: RESTORE_FIELD_LABELS[change.field] || change.field,
      from: change.from,
      to: change.to,
    })),
  };
}

/** Counts for the Agent Studio header. Cancelled work is excluded from progress. */
export function taskProgress(tasks = []) {
  const byStatus = Object.fromEntries(TASK_STATUSES.map((status) => [status, 0]));
  for (const task of tasks) {
    if (byStatus[task.status] != null) byStatus[task.status] += 1;
  }
  const total = tasks.length;
  const cancelled = byStatus.cancelled;
  const approved = byStatus.approved;
  const counted = total - cancelled;
  return {
    total,
    approved,
    cancelled,
    open: total - cancelled - approved,
    awaitingApproval: byStatus['awaiting-approval'],
    percent: counted > 0 ? Math.round((approved / counted) * 100) : 0,
  };
}

/** Available agents first, then by name, so a paused agent cannot be picked by habit. */
export function sortAgents(agents = []) {
  return [...agents].sort((left, right) => {
    const rank = (agent) => (agent.status === 'available' ? 0 : agent.status === 'paused' ? 1 : 2);
    if (rank(left) !== rank(right)) return rank(left) - rank(right);
    return String(left.name).localeCompare(String(right.name));
  });
}

export function agentStatusLabel(status) {
  return AGENT_STATUS_LABELS[status] || status;
}

export function taskStatusLabel(status) {
  return TASK_STATUS_LABELS[status] || status;
}

const SKILL_STATUS_RANK = Object.freeze({ active: 0, validated: 1, draft: 2, deprecated: 3, archived: 4 });

/** Active skills first, then by name, so a usable skill is never buried. */
export function sortSkills(skills = []) {
  return [...skills].sort((left, right) => {
    const rank = (skill) => SKILL_STATUS_RANK[skill.status] ?? 5;
    if (rank(left) !== rank(right)) return rank(left) - rank(right);
    return String(left.name).localeCompare(String(right.name));
  });
}

export function skillStatusLabel(status) {
  return SKILL_STATUS_LABELS[status] || status;
}

/** Every stored version, newest first, with the label the page shows. */
export function skillVersions(skill) {
  if (!skill || !Array.isArray(skill.versions)) return [];
  return [...skill.versions]
    .sort((left, right) => right.number - left.number)
    .map((version) => ({
      ...version,
      label: `v${version.number}${version.number === skill.currentVersion ? ' · current' : ''}`,
    }));
}

/**
 * Filter the library by name, description or a capability the skill's current
 * version declares. Case-insensitive and whitespace tolerant; an empty query
 * returns every skill unchanged. Only the current version counts: a capability
 * dropped in a later version is not what the skill declares now.
 */
export function searchSkills(skills = [], query = '') {
  const text = String(query || '').trim().toLowerCase();
  if (!text) return [...skills];
  return skills.filter((skill) => {
    if (String(skill.name || '').toLowerCase().includes(text)) return true;
    if (String(skill.description || '').toLowerCase().includes(text)) return true;
    const version = currentSkillVersion(skill);
    const capabilities = version && Array.isArray(version.capabilities) ? version.capabilities : [];
    return capabilities.some((capability) => String(capability).toLowerCase().includes(text));
  });
}

export function adapterConnectionLabel(state) {
  return ADAPTER_CONNECTION_LABELS[state] || state;
}

export function adapterStatusLabel(status) {
  return ADAPTER_STATUS_LABELS[status] || status;
}

/** Only an enabled adapter that passed its own health check is usable. */
export function adapterUsable(adapter) {
  return Boolean(adapter) && adapter.status === 'enabled' && adapter.connectionState === 'tested';
}

export function adapterStateTone(adapter) {
  if (!adapter) return 'muted';
  if (adapter.status === 'retired') return 'muted';
  if (adapter.status === 'disabled') return 'amber';
  if (adapter.connectionState === 'tested') return 'mint';
  if (adapter.connectionState === 'unavailable') return 'red';
  if (adapter.connectionState === 'configured') return 'amber';
  return 'muted';
}

/** Join an agent's pins to the skills they name, for display only. */
export function pinnedSkills(agent, skills = []) {
  const byId = new Map(skills.map((skill) => [skill.id, skill]));
  return (agent?.skills || []).map((pin) => {
    const skill = byId.get(pin.skillId) || null;
    return {
      ...pin,
      name: skill ? skill.name : 'Removed skill',
      status: skill ? skill.status : null,
    };
  });
}

export function filterActivities(activities = [], { workspaceId = null, group = null } = {}) {
  return activities.filter((activity) => {
    if (workspaceId && activity.workspaceId !== workspaceId) return false;
    if (!group) return true;
    return String(activity.kind).startsWith(`${group}.`);
  });
}

/** Active workspaces first, then most recently updated. */
export function sortWorkspaces(workspaces = []) {
  return [...workspaces].sort((left, right) => {
    if (left.status !== right.status) return left.status === 'active' ? -1 : 1;
    const updated = String(right.updatedAt || '').localeCompare(String(left.updatedAt || ''));
    if (updated !== 0) return updated;
    return String(left.name).localeCompare(String(right.name));
  });
}

export function formatWhen(iso, now = Date.now()) {
  const then = Date.parse(String(iso || ''));
  if (Number.isNaN(then)) return 'unknown';
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(then).toISOString().slice(0, 10);
}

/**
 * What a work order's ProjectForge reference resolves to now.
 *
 * `unlinked` and `unavailable` are different: the first is a choice, the second
 * means the reference cannot be checked because ProjectForge storage is
 * unreadable, and neither is a claim that a project exists.
 */
export function projectForgeLinkState(order, catalog) {
  const reference = order?.projectForgeProjectId || null;
  if (!reference) return { state: 'unlinked', project: null, reference: null };
  if (!catalog || catalog.available === false) {
    return { state: 'unavailable', project: null, reference };
  }
  const project = catalog.projects.find((item) => item.id === reference) || null;
  if (!project) return { state: 'missing', project: null, reference };
  return { state: 'verified', project, reference };
}

export function shortId(id) {
  const text = String(id || '');
  if (text.length <= 14) return text;
  return `${text.slice(0, 8)}…${text.slice(-4)}`;
}
