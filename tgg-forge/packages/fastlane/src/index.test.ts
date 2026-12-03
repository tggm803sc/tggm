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
    expect(r[0].duration).toBeGreaterThan(0);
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

  it('rejects invalid concurrency', async () => {
    await expect(executeJobs([], 0, async () => undefined)).rejects.toThrow(/positive integer/);
  });

});