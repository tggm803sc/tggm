import { describe, it, expect } from 'vitest';
import { createTask, registerAgent, detectDuplicates, assignTask, nextSafeTask, claimNextSafeTask } from './index.js';

const kilo = registerAgent({ id: 'kilo', role: 'engineering', capabilities: ['coding', 'review'], status: 'online' });
const freebuff = registerAgent({ id: 'freebuff', role: 'build', capabilities: ['build', 'compile'], status: 'online' });

describe('Orchestrator', () => {
  it('detects same repo+title duplicates', () => {
    const a = createTask('Fix bug', 'tggm', ['coding']);
    const b = createTask('fix BUG', 'tggm', ['coding']);
    expect(detectDuplicates([a, b])).toHaveLength(1);
  });

  it('ignores done tasks in duplicate detection', () => {
    const a = createTask('Fix bug', 'tggm', ['coding']);
    a.status = 'done';
    const b = createTask('Fix bug', 'tggm', ['coding']);
    expect(detectDuplicates([a, b])).toHaveLength(0);
  });

  it('assigns to a capable online agent', () => {
    const t = createTask('Write code', 'tggm', ['coding']);
    const a = assignTask(t, [kilo, freebuff]);
    expect(a).not.toBeNull();
    expect(a!.agentId).toBe('kilo');
  });

  it('returns null when no agent matches', () => {
    expect(assignTask(createTask('Deploy', 'tggm', ['deploy']), [kilo, freebuff])).toBeNull();
  });

  it('does not assign tasks with unmet dependencies', () => {
    expect(assignTask(createTask('Dependent', 'tggm', ['coding'], ['task-x']), [kilo])).toBeNull();
  });

  it('picks an open, capable, dependency-free task', () => {
    const t = createTask('Write code', 'tggm', ['coding']);
    const next = nextSafeTask([t], [kilo, freebuff]);
    expect(next).not.toBeNull();
    expect(next!.id).toBe(t.id);
  });

  it('skips tasks with unmet dependencies', () => {
    const dep = createTask('Dep', 'tggm', ['coding']);
    const t = createTask('Dependent', 'tggm', ['coding'], [dep.id]);
    expect(nextSafeTask([t], [kilo])).toBeNull();
  });

  it('claims a task through an atomic store before mutating task state', async () => {
    const task = createTask('Claim me', 'tggm', ['coding']);
    let claimCalls = 0;
    const store = { async claim(taskId: string, agentId: string) {
      claimCalls++;
      expect(taskId).toBe(task.id);
      expect(agentId).toBe('kilo');
      return true;
    }};
    const claimed = await claimNextSafeTask([task], [kilo], store);
    expect(claimCalls).toBe(1);
    expect(claimed?.status).toBe('assigned');
    expect(claimed?.assignedTo).toBe('kilo');
  });

  it('does not mutate task state when atomic claim loses a race', async () => {
    const task = createTask('Already claimed elsewhere', 'tggm', ['coding']);
    const claimed = await claimNextSafeTask([task], [kilo], { async claim() { return false; } });
    expect(claimed).toBeNull();
    expect(task.status).toBe('open');
    expect(task.assignedTo).toBeUndefined();
  });

  it('skips duplicates', () => {
    const a = createTask('Fix bug', 'tggm', ['coding']);
    const b = createTask('Fix bug', 'tggm', ['coding']);
    expect(nextSafeTask([a, b], [kilo])).toBeNull();
  });
  it('allows assignment when every dependency is complete', () => {
    const dep = createTask('Prerequisite', 'tggm', ['coding']);
    dep.status = 'done';
    const task = createTask('Follow-up', 'tggm', ['coding'], [dep.id]);
    expect(assignTask(task, [kilo], new Set([dep.id]))?.agentId).toBe('kilo');
    expect(nextSafeTask([dep, task], [kilo])?.id).toBe(task.id);
  });

  it('does not assign when even one dependency is incomplete', () => {
    const done = createTask('Done prerequisite', 'tggm', ['coding']);
    const pending = createTask('Pending prerequisite', 'tggm', ['coding']);
    done.status = 'done';
    const task = createTask('Follow-up', 'tggm', ['coding'], [done.id, pending.id]);
    expect(assignTask(task, [kilo], new Set([done.id]))).toBeNull();
  });

});