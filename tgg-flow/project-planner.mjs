#!/usr/bin/env node
import { FlowStore } from './workflow-store.mjs';

/*
 * TGG FLOW Project Planner — autonomous project decomposition.
 *
 * Receives high-level project objectives and decomposes them into
 * executable task graphs with dependencies, agent assignments, and
 * verification checkpoints.
 *
 * Decomposition is rules-based and deterministic. No LLM or external
 * AI service is required. Agents are assigned based on capability
 * matching. Independent tasks are identified for parallel execution.
 */

const store = new FlowStore();

const CAPABILITY_MAP = {
  // Engineering tasks -> Kilo capabilities
  code: ['coding', 'review', 'integration'],
  review: ['coding', 'review'],
  test: ['coding', 'review'],
  build: ['build', 'compile', 'package', 'deploy'],
  compile: ['build', 'compile', 'package', 'deploy'],
  deploy: ['build', 'compile', 'package', 'deploy'],
  package: ['build', 'compile', 'package', 'deploy'],
  // Creative/production tasks
  design: ['tgg-creative', 'tgg-ai'],
  generate: ['tgg-ai', 'tgg-creative'],
  render: ['tgg-vfx', 'tgg-creative'],
  // World/production
  world: ['tgg-world'],
  simulate: ['tgg-world'],
};

// Standard task templates by type
const TASK_TEMPLATES = {
  fetch_source: {
    task_type: 'service',
    task_reference: 'tgg-source',
    max_attempts: 3,
  },
  build: {
    task_type: 'agent',
    task_reference: 'freebuff',
    max_attempts: 3,
  },
  test: {
    task_type: 'agent',
    task_reference: 'kilo',
    max_attempts: 3,
  },
  deploy: {
    task_type: 'agent',
    task_reference: 'freebuff',
    max_attempts: 2,
  },
  review: {
    task_type: 'agent',
    task_reference: 'kilo',
    max_attempts: 2,
  },
  creative: {
    task_type: 'agent',
    task_reference: 'tgg-creative',
    max_attempts: 3,
  },
};

/*
 * Decompose a project objective into a list of tasks with dependencies.
 *
 * Returns { tasks: [...], dependencies: [[taskId, dependsOnId], ...] }
 * where task IDs are deterministic based on objective + task name.
 */
function decompose(objective, projectId) {
  const lower = String(objective || '').toLowerCase();
  const tasks = [];
  const dependencies = [];

  // Always start with source fetch
  tasks.push({
    task_name: 'fetch-source',
    task_type: 'service',
    task_reference: 'tgg-source',
    max_attempts: 3,
    required_capabilities: [],
  });

  // Determine build need
  const needsBuild = /build|compile|make|construct|assemble/.test(lower);
  const needsDeploy = /deploy|release|publish|ship/.test(lower);
  const needsTest = /test|verify|check|validate/.test(lower);
  const needsReview = /review|audit|inspect/.test(lower);
  const needsCreative = /creative|design|graphics|art|sound|music|vfx/.test(lower);
  const needsWorld = /world|simulat|game|level|scene/.test(lower);

  let prevTask = 'fetch-source';

  if (needsCreative) {
    tasks.push({
      task_name: 'generate-assets',
      task_type: 'agent',
      task_reference: 'tgg-creative',
      max_attempts: 3,
      required_capabilities: ['tgg-creative', 'tgg-ai'],
    });
    dependencies.push(['generate-assets', 'fetch-source']);
    prevTask = 'generate-assets';
  }

  if (needsBuild) {
    tasks.push({
      task_name: 'run-build',
      task_type: 'agent',
      task_reference: 'freebuff',
      max_attempts: 3,
      required_capabilities: ['build', 'compile', 'package'],
    });
    dependencies.push(['run-build', prevTask]);
    prevTask = 'run-build';
  }

  if (needsTest) {
    tasks.push({
      task_name: 'run-tests',
      task_type: 'agent',
      task_reference: 'kilo',
      max_attempts: 3,
      required_capabilities: ['coding', 'review'],
    });
    dependencies.push(['run-tests', prevTask]);
    prevTask = 'run-tests';
  }

  if (needsReview) {
    tasks.push({
      task_name: 'review-output',
      task_type: 'agent',
      task_reference: 'kilo',
      max_attempts: 2,
      required_capabilities: ['review'],
    });
    dependencies.push(['review-output', prevTask]);
    prevTask = 'review-output';
  }

  if (needsDeploy) {
    tasks.push({
      task_name: 'deploy-artifact',
      task_type: 'agent',
      task_reference: 'freebuff',
      max_attempts: 2,
      required_capabilities: ['build', 'compile', 'package', 'deploy'],
    });
    dependencies.push(['deploy-artifact', prevTask]);
    prevTask = 'deploy-artifact';
  }

  if (needsWorld) {
    tasks.push({
      task_name: 'world-integration',
      task_type: 'agent',
      task_reference: 'tgg-world',
      max_attempts: 3,
      required_capabilities: ['tgg-world'],
    });
    dependencies.push(['world-integration', prevTask]);
  }

  return { tasks, dependencies };
}

/*
 * Create a project from an objective. Decomposes into tasks, creates
 * execution, creates tasks with dependencies, returns the full plan.
 */
async function createProjectFromObjective(input) {
  await store.init();

  const projectId = cleanId(input.project_id || `tgg-proj-${Date.now()}`, 'project_id');
  const objective = input.objective;
  if (!objective) throw new Error('objective_required');

  const { tasks, dependencies } = decompose(objective, projectId);

  // Create execution
  const execution = await store.createExecution({
    definition_id: input.definition_id || `tgg-flow-def-${projectId}`,
    input: { objective, project_id: projectId },
    created_by: input.created_by || 'tgg-flow-planner',
    project_id: projectId,
  });

  // Create tasks in dependency order
  const taskMap = new Map();
  for (const taskSpec of tasks) {
    const task = await store.createTask({
      execution_id: execution.id,
      definition_id: execution.definition_id,
      task_name: taskSpec.task_name,
      task_type: taskSpec.task_type,
      task_reference: taskSpec.task_reference,
      max_attempts: taskSpec.max_attempts,
      project_id: projectId,
      metadata: {
        required_capabilities: taskSpec.required_capabilities,
        planned: true,
      },
    });
    taskMap.set(task.task_name, task);
  }

  // Add dependencies
  for (const [dependent, dependency] of dependencies) {
    const depTask = taskMap.get(dependency);
    const depTaskObj = taskMap.get(dependent);
    if (depTask && depTaskObj) {
      await store.addTaskDependency(depTaskObj.id, depTask.id);
    }
  }

  await store.recordEvent({
    type: 'project-created',
    project_id: projectId,
    execution_id: execution.id,
    title: 'Project created from objective',
    status: 'saved',
    payload: {
      objective,
      task_count: tasks.length,
      dependency_count: dependencies.length,
      execution_id: execution.id,
    },
  });

  return {
    project_id: projectId,
    execution_id: execution.id,
    objective,
    tasks: [...taskMap.values()].map((t) => ({
      task_id: t.id,
      task_name: t.task_name,
      task_type: t.task_type,
      task_reference: t.task_reference,
      depends_on: t.depends_on || [],
    })),
    dependencies,
  };
}

/*
 * Get project status: execution state, task breakdown, agent workload.
 */
async function getProjectStatus(projectId) {
  await store.init();
  projectId = cleanId(projectId, 'project_id');

  const executions = await store.listExecutions({ project_id: projectId, limit: 10 });
  const exec = executions.length > 0 ? executions[0] : null;

  let tasks = [];
  let graph = [];
  if (exec) {
    tasks = await store.listTasks({ execution_id: exec.id, limit: 1000 });
    graph = await store.getTaskDependencyGraph(exec.id);
  }

  const agents = await store.listAgents();
  const locks = await store.listLocks({ project_id: projectId });
  const dlq = await store.listDLQ({ project_id: projectId, status: 'queued' });

  const taskCounts = {
    pending: 0,
    running: 0,
    completed: 0,
    failed: 0,
    cancelled: 0,
  };
  for (const t of tasks) {
    const s = taskCounts[t.status] !== undefined ? t.status : 'pending';
    taskCounts[s] = (taskCounts[s] || 0) + 1;
  }

  const agentWorkload = agents.map((a) => ({
    agent_id: a.id,
    name: a.name,
    agent_type: a.agent_type,
    status: a.status,
    current_jobs: a.current_jobs || 0,
    completed_jobs: a.completed_jobs || 0,
    failed_jobs: a.failed_jobs || 0,
  }));

  return {
    project_id: projectId,
    execution: exec,
    task_counts: taskCounts,
    tasks,
    dependency_graph: graph,
    agent_workload: agentWorkload,
    locks,
    dead_letter_queue: dlq,
    overall_status: exec
      ? exec.status === 'completed'
        ? 'completed'
        : exec.status === 'failed'
          ? 'failed'
          : tasks.some((t) => t.status === 'running') || tasks.some((t) => t.status === 'pending')
            ? 'active'
            : 'idle'
      : 'not_started',
  };
}

function cleanId(value, label = 'id') {
  const s = String(value || '').trim();
  if (!/^[-A-Za-z0-9._:]{1,120}$/.test(s)) throw new Error('invalid_' + label);
  return s;
}

export { store, decompose, createProjectFromObjective, getProjectStatus };