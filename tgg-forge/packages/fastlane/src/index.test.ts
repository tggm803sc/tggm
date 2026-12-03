import { describe, it, expect } from 'vitest';
import { submitJob, executeJobs, generateTestReport } from './index.js';

describe('Fastlane', () => {
  it('creates a queued job', async () => {
    const j = await submitJob('test-job', 1);
    expect(j.id).toMatch(/^job-/);
    expect(j.status).toBe('queued');
    expect(j.priority).toBe(1);
  });

  it('executes jobs to completion', async () => {
    const a = await submitJob('job-1');
    const b = await submitJob('job-2');
    const r = await executeJobs([a, b], 2, async () => undefined);
    expect(r).toHaveLength(2);
    expect(r[0].status).toBe('completed');
    expect(r[0].duration).toBeGreaterThanOrEqual(0);
  });

  it('generates a correct test report', () => {
    const rep = generateTestReport('job-1', [
      { name: 't1', status: 'passed', duration: 100 },
      { name: 't2', status: 'failed', duration: 200, error: 'boom' },
      { name: 't3', status: 'skipped', duration: 0 },
    ]);
    expect(rep.total).toBe(3);
    expect(rep.passed).toBe(1);
    expect(rep.failed).toBe(1);
    expect(rep.skipped).toBe(1);
    expect(rep.duration).toBe(300);
  });

  it('fails closed when no real runner is configured', async () => {
    const job = await submitJob('must-not-simulate');
    await expect(executeJobs([job])).rejects.toThrow(/runner is not configured/);
    expect(job.status).toBe('queued');
  });

  it('records runner failures as failed jobs', async () => {
    const job = await submitJob('failing-job');
    const results = await executeJobs([job], 1, async () => {
      throw new Error('process exited with code 1');
    });
    expect(results[0].status).toBe('failed');
    expect(results[0].error).toContain('code 1');
  });

  it('rejects invalid concurrency and timeout', async () => {
    await expect(executeJobs([], 0, async () => undefined)).rejects.toThrow(/positive integer/);
    await expect(executeJobs([], 1, async () => undefined, { timeoutMs: 0 })).rejects.toThrow(/timeoutMs/);
  });

  it('aborts and marks timed-out jobs failed', async () => {
    const job = await submitJob('slow-job');
    let aborted = false;
    const results = await executeJobs([job], 1, (_job, signal) => new Promise<void>((_resolve, reject) => {
      signal?.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); }, { once: true });
    }), { timeoutMs: 5 });
    expect(results[0].status).toBe('failed');
    expect(results[0].error).toMatch(/timed out/);
    expect(aborted).toBe(true);
  });

  it('requires a real cache adapter instead of silently pretending to cache', async () => {
    const { getCached, setCache } = await import('./index.js');
    await expect(getCached('missing')).rejects.toThrow(/cache adapter is not configured/);
    await expect(setCache('key', 'value')).rejects.toThrow(/cache adapter is not configured/);
  });

  it('delegates cache reads and writes to the injected adapter', async () => {
    const values = new Map<string, unknown>();
    const adapter = {
      async get<T>(key: string): Promise<T | null> {
        return (values.get(key) as T | undefined) ?? null;
      },
      async set<T>(key: string, value: T): Promise<void> {
        values.set(key, value);
      },
    };
    const { getCached, setCache } = await import('./index.js');
    await setCache('build:key', { hash: 'abc' }, 60, adapter);
    expect(await getCached<{ hash: string }>('build:key', adapter)).toEqual({ hash: 'abc' });
  });
});
