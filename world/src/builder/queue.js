/**
 * TGG Auto Builder — persistent task queue.
 *
 * Queue state is a plain object so the same dependency rules work in the
 * browser, the execution server and node:test. Only an explicit `passed`
 * result unlocks the next task.
 */

export const QUEUE_VERSION = 1;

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

export function previewRequiresWebgl(queue) {
  const plan = queue?.plan || {};
  return plan.projectType?.family === 'immersive' && (plan.dimension === '3d' || plan.dimension === '4d');
}

export function recordBrowserCheck(queue, { ready, webgl, fps, quality, blocked = [], now = Date.now() }) {
  const next = cloneQueue(queue);
  const needsWebgl = previewRequiresWebgl(next);
  const passed = Boolean(ready) && (!needsWebgl || Boolean(webgl));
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
    task.status = passed ? 'passed' : 'blocked';
    task.endedAt = now;
    task.output = ready
      ? `Preview ready${needsWebgl ? ` · WebGL ${webgl ? 'active' : 'blocked'}` : ' · 2D runtime'} · ${Math.round(Number(fps) || 0)} fps`
      : `Preview not ready${blocked.length ? ` · ${blocked.join(', ')}` : ''}`;
    task.error = passed ? '' : needsWebgl && !webgl ? 'WebGL is unavailable for this 3D/4D project.' : blocked.join(', ') || 'Preview did not report ready.';
  }
  next.updatedAt = now;
  next.events.unshift({
    at: now,
    kind: passed ? 'browser-pass' : 'browser-blocked',
    taskId: 'browser',
    message: task?.output || (passed ? 'Preview ready.' : 'Preview blocked.'),
  });
  next.events = next.events.slice(0, 120);
  if (queueBlocked(next)) next.status = 'blocked';
  else if (queueComplete(next)) next.status = 'complete';
  else next.status = 'running';
  return next;
}
