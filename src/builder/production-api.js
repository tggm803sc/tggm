/**
 * TGG Auto Builder — production API for the hosted (Sites/Worker) runtime.
 *
 * The local execution server (builder-server.mjs) owns filesystem workspaces,
 * npm builds and git commits; a Worker cannot run those. This module implements
 * everything that does not need a process: real planning from a brief, the
 * dependency queue, project persistence and honest execution status. Tasks that
 * need the local executor are reported as `blocked` with that reason — never as
 * passed and never as a hidden 404.
 */
import { buildPlan, titleFromBrief } from './planner.js';
import { createQueue, finishTask, nextReadyTask, startTask, taskProgress } from './queue.js';
import { projectTypeById } from './catalog.js';

const PROJECT_ID = /^[a-z0-9][a-z0-9-]{2,90}$/;
const INDEX_KEY = 'builder/index.json';
const EXECUTOR_TASKS = new Set(['scaffold', 'spatial-build', 'tests', 'build', 'browser', 'repair', 'package', 'report', 'commit']);
const PLANNING_TASKS = new Set(['brief', 'analyze', 'spatial-requirements', 'architecture', 'assign', 'parallel', 'inspect', 'review']);

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

function summary(meta) {
  return {
    id: meta.id,
    title: meta.plan.title,
    brief: meta.plan.brief,
    mode: meta.plan.mode,
    type: meta.plan.projectType,
    dimension: meta.plan.dimension,
    deviceId: meta.plan.deviceId,
    qualityId: meta.plan.qualityId,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    status: meta.queue.status,
    progress: taskProgress(meta.queue),
    previewUrl: `/builder-api/projects/${meta.id}/preview/`,
    exportUrl: `/builder-api/projects/${meta.id}/export`,
    commit: null,
    tests: meta.queue.tests || null,
    build: meta.queue.build || null,
  };
}

async function readIndex(env) {
  const object = await env.FILES.get(INDEX_KEY);
  if (!object) return [];
  try {
    const parsed = JSON.parse(await object.text());
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeJson(env, key, value) {
  await env.FILES.put(key, JSON.stringify(value), { httpMetadata: { contentType: 'application/json; charset=utf-8' } });
}

async function readProject(env, id) {
  if (!PROJECT_ID.test(id)) return null;
  const object = await env.FILES.get(`builder/projects/${id}.json`);
  if (!object) return null;
  try {
    return JSON.parse(await object.text());
  } catch {
    return null;
  }
}

async function saveProject(env, meta) {
  meta.updatedAt = Date.now();
  await writeJson(env, `builder/projects/${meta.id}.json`, meta);
  const index = await readIndex(env);
  if (!index.includes(meta.id)) {
    index.unshift(meta.id);
    await writeJson(env, INDEX_KEY, index.slice(0, 200));
  }
  return meta;
}

function planningResult(meta, task) {
  const { plan } = meta;
  if (task.id === 'brief') return `${plan.mode} · ${plan.projectType.label} · ${plan.dimension.toUpperCase()} · ${plan.deviceId}`;
  if (task.id === 'analyze') return `${plan.projectType.label} · ${plan.technology}`;
  if (task.id === 'spatial-requirements') {
    return plan.requirements.filter((entry) => entry.required).map((entry) => entry.label).join(' · ');
  }
  if (task.id === 'architecture' || task.id === 'assign' || task.id === 'parallel') {
    const entries = Object.entries(plan.files || {});
    return `${entries.length} owned files · ${plan.assignment.team.length}-person team · reviewer ${plan.assignment.reviewer?.name || 'none'} · no two running tasks share a file.`;
  }
  if (task.id === 'inspect') return 'Hosted runtime starts from an empty isolated project; nothing exists yet.';
  if (task.id === 'review') {
    const assignment = plan.assignment;
    const independent = Boolean(assignment.reviewer && assignment.reviewer.id !== assignment.lead.id && !assignment.builders.some((builder) => builder.id === assignment.reviewer.id));
    return independent
      ? `${assignment.reviewer.name} is independent from ${assignment.lead.name} and ${assignment.builders.length} builders.`
      : 'Reviewer overlaps the build group.';
  }
  return 'Task acknowledged.';
}

export async function handleBuilderApi(request, env, url) {
  const path = url.pathname;
  if (!path.startsWith('/builder-api')) return null;
  if (!env?.FILES) return json(503, { ok: false, error: 'Builder storage is not attached to this deployment.' });

  if (path === '/builder-api/health') {
    return json(200, {
      ok: true,
      service: 'tgg-auto-builder',
      runtime: 'sites-worker',
      storage: 'r2',
      executor: 'local-only',
      capabilities: {
        plan: true,
        persist: true,
        queue: true,
        tests: false,
        build: false,
        browser: false,
        package: false,
        commit: false,
      },
      note: 'Planning, persistence and the dependency queue run here. Workspace execution (npm test/build, browser checks, packaging, git) needs builder-server.mjs locally.',
      projects: (await readIndex(env)).length,
    });
  }

  if (path === '/builder-api/projects' && request.method === 'GET') {
    const ids = await readIndex(env);
    const projects = [];
    for (const id of ids.slice(0, 50)) {
      const meta = await readProject(env, id);
      // A partially written or older record must not take the whole list down.
      try {
        if (meta?.queue?.tasks) projects.push(summary(meta));
      } catch {
        // skip unreadable project
      }
    }
    return json(200, { ok: true, projects });
  }

  if (path === '/builder-api/projects' && request.method === 'POST') {
    let body = {};
    try {
      body = await request.json();
    } catch {
      return json(422, { ok: false, error: 'A JSON brief is required.' });
    }
    const brief = String(body.brief || '').trim();
    if (!brief) return json(422, { ok: false, error: 'A project brief is required.' });
    if (body.projectTypeId && !projectTypeById(body.projectTypeId)) return json(422, { ok: false, error: 'Unknown project type.' });
    const slug = titleFromBrief(brief).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34) || 'tgg-project';
    const random = Array.from(crypto.getRandomValues(new Uint8Array(3)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const id = `${slug}-${random}`;
    const plan = buildPlan({
      brief,
      projectId: id,
      mode: body.mode || 'new',
      projectTypeId: body.projectTypeId || null,
      dimension: body.dimension || null,
      deviceId: body.deviceId || 'auto',
      qualityId: body.qualityId || null,
    });
    const meta = { id, createdAt: Date.now(), updatedAt: Date.now(), plan, queue: createQueue(plan), status: 'queued' };
    await saveProject(env, meta);
    return json(201, { ok: true, project: summary(meta), plan, queue: meta.queue });
  }

  const match = path.match(/^\/builder-api\/projects\/([^/]+)(?:\/(.*))?$/);
  if (!match) return json(404, { ok: false, error: 'route not found' });
  const id = decodeURIComponent(match[1]);
  const rest = match[2] || '';
  if (!PROJECT_ID.test(id)) return json(400, { ok: false, error: 'invalid project id' });
  const meta = await readProject(env, id);
  if (!meta) return json(404, { ok: false, error: 'project not found' });

  if (rest === '' && request.method === 'GET') {
    return json(200, { ok: true, project: summary(meta), plan: meta.plan, queue: meta.queue });
  }

  if (rest === 'step' && request.method === 'POST') {
    const task = nextReadyTask(meta.queue);
    if (!task) return json(200, { ok: true, project: summary(meta), queue: meta.queue, task: null, message: 'No dependency-ready task.' });
    const started = startTask(meta.queue, task.id);
    if (!started.ok) return json(409, { ok: false, error: started.message, queue: meta.queue });
    meta.queue = started.queue;
    let result;
    if (EXECUTOR_TASKS.has(task.id)) {
      result = {
        status: 'blocked',
        output: `BLOCKED: "${task.title}" needs the local execution server (node builder-server.mjs). The hosted runtime plans and stores projects but cannot run npm, a browser or git.`,
        error: 'Requires the local executor.',
      };
    } else if (PLANNING_TASKS.has(task.id)) {
      const output = planningResult(meta, task);
      result = { status: task.id === 'review' && !/independent/.test(output) ? 'failed' : 'passed', output };
    } else {
      result = { status: 'blocked', output: `BLOCKED: "${task.title}" is not available in the hosted runtime.`, error: 'Hosted runtime limitation.' };
    }
    meta.queue = finishTask(meta.queue, task.id, result).queue;
    meta.status = meta.queue.status;
    await saveProject(env, meta);
    return json(200, { ok: true, project: summary(meta), plan: meta.plan, queue: meta.queue, task: { ...task, ...result } });
  }

  if (rest === 'run' && request.method === 'POST') {
    let steps = 0;
    while (steps < 12) {
      const task = nextReadyTask(meta.queue);
      if (!task) break;
      const started = startTask(meta.queue, task.id);
      if (!started.ok) break;
      meta.queue = started.queue;
      const result = EXECUTOR_TASKS.has(task.id)
        ? { status: 'blocked', output: `BLOCKED: "${task.title}" needs the local execution server.`, error: 'Requires the local executor.' }
        : { status: 'passed', output: planningResult(meta, task) };
      meta.queue = finishTask(meta.queue, task.id, result).queue;
      steps += 1;
      if (result.status !== 'passed') break;
    }
    meta.status = meta.queue.status;
    await saveProject(env, meta);
    return json(200, { ok: true, project: summary(meta), queue: meta.queue, steps, message: `Advanced ${steps} stage(s).` });
  }

  // The summary advertises these URLs, so they must answer honestly instead of
  // falling through to a 404: both need the local executor's workspace.
  if (rest === 'export' || rest.startsWith('preview/') || rest === 'preview') {
    return json(501, {
      ok: false,
      error: 'Not available in the hosted runtime.',
      detail: 'Preview and export read generated workspace files, which only builder-server.mjs owns. The plan and queue are available at the project URL.',
    });
  }

  if (rest === 'files' && request.method === 'GET') {
    return json(200, { ok: true, files: Object.entries(meta.plan.files || {}).map(([file, owner]) => ({ path: file, owner, generated: false })) });
  }

  return json(404, { ok: false, error: 'route not found' });
}
