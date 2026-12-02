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
    const r = await executeJobs([a, b], 2);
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
});