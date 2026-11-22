/**
 * TGG Auto Builder — persistent task queue.
 *
 * Queue state is a plain object so the same dependency rules work in the
 * browser, the execution server and node:test. Only an explicit `passed`
 * result unlocks the next task.
 */

export const QUEUE_VERSION = 1;
export const TERMINAL = new Set(['passed', 'blocked', 'failed']);

export function createQueue(plan, { now = Date.now() } = {}) {
  const tasks = Object.fromEntries(
    plan.tasks.map((task) => [
      task.id,
      {
        id: task.id,
        order: task.order,
        title: task.title,
        phase: task.phase,
        ownerId: task.ownerId,
        dependencies: [...task.dependencies],
        check: task.check,
        files: [...(task.files || [])],
        status: 'queued',
        attempts: 0,
        startedAt: null,
        endedAt: null,
        output: '',
        error: '',
      },
    ]),
  );
  return {
    version: QUEUE_VERSION,
    projectId: plan.projectId || null,
    plan,
    tasks,
    events: [],
    approvals: [],
    tests: null,
    build: null,
    preview: null,
    performance: null,
    report: null,
    commits: [],
    status: 'queued',
    createdAt: now,
    updatedAt: now,
  };
}

export function cloneQueue(queue) {
  return JSON.parse(JSON.stringify(queue));
}

export function dependenciesMet(queue, taskId) {
  const task = queue.tasks[taskId];
  if (!task) return false;
  return task.dependencies.every((dependency) => queue.tasks[dependency]?.status === 'passed');
}

export function readyTasks(queue) {
  return Object.values(queue.tasks)
    .filter((task) => task.status === 'queued' && dependenciesMet(queue, task.id))
    .sort((a, b) => a.order - b.order);
}

export function nextReadyTask(queue) {
  return readyTasks(queue)[0] || null;
}

export function taskProgress(queue) {
  const tasks = Object.values(queue.tasks);
  const passed = tasks.filter((task) => task.status === 'passed').length;
  const failed = tasks.filter((task) => task.status === 'failed').length;
  const blocked = tasks.filter((task) => task.status === 'blocked').length;
  const running = tasks.filter((task) => task.status === 'running').length;
  return {
    total: tasks.length,
    passed,
    failed,
    blocked,
    running,
    percent: tasks.length ? Math.round((passed / tasks.length) * 100) : 0,
  };
}

export function queueComplete(queue) {
  return Object.values(queue.tasks).every((task) => task.status === 'passed');
}

export function queueBlocked(queue) {
  return Object.values(queue.tasks).some((task) => task.status === 'failed' || task.status === 'blocked');
}

export function startTask(queue, taskId, { now = Date.now(), note = '' } = {}) {
  const next = cloneQueue(queue);
  const task = next.tasks[taskId];
  if (!task || task.status !== 'queued' || !dependenciesMet(next, taskId)) {
    return { ok: false, queue, message: `Task ${taskId} is not ready.` };
  }
  task.status = 'running';
  task.attempts += 1;
  task.startedAt = now;
  task.output = note;
  next.status = 'running';
  next.updatedAt = now;
  next.events.unshift({ at: now, kind: 'task-start', taskId, message: note || `Started ${task.title}` });
  next.events = next.events.slice(0, 120);
  return { ok: true, queue: next, task };
}

export function finishTask(queue, taskId, { status = 'passed', output = '', error = '', now = Date.now(), data = null } = {}) {
  const next = cloneQueue(queue);
  const task = next.tasks[taskId];
  if (!task) return { ok: false, queue, message: `Unknown task ${taskId}.` };
  if (!['passed', 'failed', 'blocked'].includes(status)) return { ok: false, queue, message: `Invalid status ${status}.` };
  task.status = status;
  task.endedAt = now;
  task.output = String(output || '').slice(0, 12000);
  task.error = String(error || '').slice(0, 4000);
  next.updatedAt = now;
  next.events.unshift({
    at: now,
    kind: `task-${status}`,
    taskId,
    message: output || error || `${task.title}: ${status}`,
  });
  next.events = next.events.slice(0, 120);
  if (data) {
    if (taskId === 'tests') next.tests = data;
    if (taskId === 'build') next.build = data;
    if (taskId === 'browser') next.preview = data;
    if (taskId === 'report') next.report = data;
  }
  if (next.tasks.repair?.status === 'failed' && status === 'failed') {
    // A repair failure leaves the queue blocked rather than looping.
    next.status = 'blocked';
  } else if (queueComplete(next)) {
    next.status = 'complete';
  } else if (queueBlocked(next)) {
    next.status = 'blocked';
  } else {
    next.status = 'running';
  }
  return { ok: true, queue: next, task };
}

export function retryTask(queue, taskId, { now = Date.now(), note = '' } = {}) {
  const next = cloneQueue(queue);
  const task = next.tasks[taskId];
  if (!task) return { ok: false, queue, message: `Unknown task ${taskId}.` };
  task.status = 'queued';
  task.error = '';
  task.output = note;
  task.endedAt = null;
  next.status = 'running';
  next.updatedAt = now;
  next.events.unshift({ at: now, kind: 'task-retry', taskId, message: note || `Retrying ${task.title}` });
  next.events = next.events.slice(0, 120);
  return { ok: true, queue: next, task };
}

export function recordBrowserCheck(queue, { ready, webgl, fps, quality, blocked = [], now = Date.now() }) {
  const next = cloneQueue(queue);
  next.preview = {
    ready: Boolean(ready),
    webgl: Boolean(webgl),
    fps: Number(fps) || 0,
    quality: quality || null,
    blocked,
    checkedAt: now,
  };
  const task = next.tasks.browser;
  if (task && task.status !== 'passed') {
    task.status = ready && webgl ? 'passed' : 'blocked';
    task.endedAt = now;
    task.output = ready
      ? `Preview ready · WebGL active · ${Math.round(Number(fps) || 0)} fps`
      : `Preview not ready${blocked.length ? ` · ${blocked.join(', ')}` : ''}`;
    task.error = ready ? '' : blocked.join(', ') || 'Preview did not report ready.';
  }
  next.updatedAt = now;
  next.events.unshift({
    at: now,
    kind: ready ? 'browser-pass' : 'browser-blocked',
    taskId: 'browser',
    message: task?.output || (ready ? 'Preview ready.' : 'Preview blocked.'),
  });
  next.events = next.events.slice(0, 120);
  if (queueBlocked(next)) next.status = 'blocked';
  else if (queueComplete(next)) next.status = 'complete';
  else next.status = 'running';
  return next;
}

export function addApproval(queue, entry) {
  const next = cloneQueue(queue);
  next.approvals.unshift({ ...entry, at: entry.at || Date.now() });
  next.approvals = next.approvals.slice(0, 30);
  return next;
}

export function storageSnapshot(queue) {
  return JSON.stringify(queue);
}

export function saveQueue(queue, storage, key = 'tgg-builder-queue-v1') {
  if (!storage?.setItem) return { ok: false, message: 'Storage unavailable.' };
  try {
    storage.setItem(key, storageSnapshot(queue));
    return { ok: true };
  } catch (error) {
    return { ok: false, message: String(error?.message || error) };
  }
}

export function loadQueue(storage, key = 'tgg-builder-queue-v1') {
  if (!storage?.getItem) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.version !== QUEUE_VERSION || !parsed.plan || !parsed.tasks) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearQueue(storage, key = 'tgg-builder-queue-v1') {
  try {
    storage?.removeItem?.(key);
  } catch {
    // storage can be unavailable
  }
}
