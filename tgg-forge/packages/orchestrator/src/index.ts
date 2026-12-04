/**
 * TGG AI Engineering Orchestrator
 * Coordinates Kilo, FreeBuff and other authorized TGG agents.
 * Never fabricates results.
 */

export type AgentId = 'kilo' | 'freebuff' | string;

export interface Agent {
  id: AgentId;
  role: 'engineering' | 'build' | 'verification' | 'review';
  capabilities: string[];
  status: 'online' | 'offline' | 'busy';
}

export interface Task {
  id: string;
  title: string;
  repository: string;
  component?: string;
  requiredCapabilities: string[];
  status: 'open' | 'assigned' | 'in-progress' | 'done' | 'blocked';
  assignedTo?: AgentId;
  dependsOn: string[];
  createdAt: Date;
}

export interface Assignment {
  taskId: string;
  agentId: AgentId;
  reason: string;
}

/**
 * Backing stores must implement claim atomically (for example with a database
 * compare-and-set or unique constraint). A process-local Map is not a
 * distributed claim coordinator.
 */
export interface TaskClaimStore {
  claim(taskId: string, agentId: AgentId): Promise<boolean>;
  /** Optional lease renewal for shared stores; returns false after expiry or ownership loss. */
  renew?(taskId: string, agentId: AgentId, leaseMs?: number): Promise<boolean>;
  /** Optional owner-checked release for shared stores. */
  release?(taskId: string, agentId: AgentId): Promise<boolean>;
}

/** Select and atomically claim one safe task; returns null on a lost race. */
export async function claimNextSafeTask(
  tasks: Task[],
  agents: Agent[],
  store: TaskClaimStore,
): Promise<Task | null> {
  const task = nextSafeTask(tasks, agents);
  if (!task) return null;
  const assignment = assignTask(
    task,
    agents,
    new Set(tasks.filter((candidate) => candidate.status === 'done').map((candidate) => candidate.id)),
  );
  if (!assignment || !(await store.claim(task.id, assignment.agentId))) return null;
  task.status = 'assigned';
  task.assignedTo = assignment.agentId;
  return task;
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function registerAgent(agent: Agent): Agent {
  return agent;
}

export function createTask(
  title: string,
  repository: string,
  requiredCapabilities: string[],
  dependsOn: string[] = []
): Task {
  return {
    id: newId('task'),
    title,
    repository,
    requiredCapabilities,
    status: 'open',
    dependsOn,
    createdAt: new Date(),
  };
}

export function detectDuplicates(tasks: Task[]): Array<[Task, Task]> {
  const seen = new Map<string, Task>();
  const dupes: Array<[Task, Task]> = [];
  for (const t of tasks) {
    if (t.status === 'done') continue;
    const key = `${t.repository}::${t.title.trim().toLowerCase()}`;
    const existing = seen.get(key);
    if (existing) dupes.push([existing, t]);
    else seen.set(key, t);
  }
  return dupes;
}

export function assignTask(
  task: Task,
  agents: Agent[],
  completedTaskIds: ReadonlySet<string> = new Set()
): Assignment | null {
  if (task.status !== 'open') return null;
  // Dependencies are satisfied when every referenced task is complete.
  // Callers without a completion set remain conservative and cannot assign
  // dependent work accidentally.
  if (!task.dependsOn.every((dependencyId) => completedTaskIds.has(dependencyId))) return null;

  const candidates = agents.filter(
    (a) =>
      a.status === 'online' &&
      task.requiredCapabilities.every((c) => a.capabilities.includes(c))
  );
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => a.capabilities.length - b.capabilities.length);
  const chosen = candidates[0];
  return {
    taskId: task.id,
    agentId: chosen.id,
    reason: `matched capabilities: ${task.requiredCapabilities.join(', ')}`,
  };
}

export function nextSafeTask(tasks: Task[], agents: Agent[]): Task | null {
  const dupeIds = new Set<string>();
  for (const [a, b] of detectDuplicates(tasks)) {
    dupeIds.add(a.id);
    dupeIds.add(b.id);
  }
  const doneIds = new Set(tasks.filter((t) => t.status === 'done').map((t) => t.id));

  const candidates = tasks.filter((t) => {
    if (t.status !== 'open') return false;
    if (dupeIds.has(t.id)) return false;
    if (!t.dependsOn.every((d) => doneIds.has(d))) return false;
    return assignTask(t, agents, doneIds) !== null;
  });

  return candidates[0] ?? null;
}

export * from './file-claim-store.js';
export * from './file-task-queue.js';
export * from './postgres-claim-store.js';
