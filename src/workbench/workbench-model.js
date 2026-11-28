/**
 * Pure Workbench view helpers.
 *
 * No DOM, no storage: board grouping, progress, checkpoint preview and time
 * labels are computed here so they can be tested without a browser.
 */
import {
  WORK_ORDER_PRIORITY_RANK,
  WORK_ORDER_STATUSES,
  WORK_ORDER_STATUS_LABELS,
  allowedStatuses,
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

/**
 * What a restore would change, computed before it happens. Later work orders
 * are listed as skipped rather than silently deleted.
 */
export function checkpointDiff(capture, currentOrders = []) {
  const captured = capture?.workOrders || [];
  const current = new Map(currentOrders.map((order) => [order.id, order]));
  const capturedIds = new Set(captured.map((order) => order.id));
  const updates = [];
  const unchanged = [];
  const skipped = [];
  for (const saved of captured) {
    const order = current.get(saved.id);
    if (!order) {
      skipped.push({ id: saved.id, title: saved.title, reason: 'removed' });
      continue;
    }
    const changes = [];
    if (order.title !== saved.title) changes.push('title');
    if (order.status !== saved.status) {
      changes.push(`status: ${WORK_ORDER_STATUS_LABELS[order.status] || order.status} → ${WORK_ORDER_STATUS_LABELS[saved.status] || saved.status}`);
    }
    if (order.priority !== saved.priority) changes.push(`priority: ${order.priority} → ${saved.priority}`);
    if ((order.blockingReason || null) !== (saved.blockingReason || null)) changes.push('blocking reason');
    if (changes.length) updates.push({ id: saved.id, title: saved.title, changes });
    else unchanged.push(saved.id);
  }
  for (const order of currentOrders) {
    if (!capturedIds.has(order.id)) {
      skipped.push({ id: order.id, title: order.title, reason: 'created_after' });
    }
  }
  return { updates, unchanged, skipped };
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

export function shortId(id) {
  const text = String(id || '');
  if (text.length <= 14) return text;
  return `${text.slice(0, 8)}…${text.slice(-4)}`;
}
