/**
 * TGG Fastlane
 * Fast CI/CD execution with parallel builds, caching and test reports.
 */

export interface Job {
  id: string;
  name: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  priority: number;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  duration?: number;
  error?: string;
}

export type JobRunner = (job: Readonly<Job>) => Promise<void>;

export interface CacheAdapter {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
}

export interface TestReport {
  jobId: string;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  duration: number;
  results: Array<{
    name: string;
    status: 'passed' | 'failed' | 'skipped';
    duration: number;
    error?: string;
  }>;
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export async function submitJob(name: string, priority = 0): Promise<Job> {
  const job: Job = {
    id: newId('job'),
    name,
    status: 'queued',
    priority,
    createdAt: new Date(),
  };
  console.log(`[fastlane] Queued job: ${job.id} (${name})`);
  return job;
}

async function executeJob(job: Job, runner: JobRunner): Promise<Job> {
  job.status = 'running';
  job.startedAt = new Date();
  try {
    await runner(job);
    job.status = 'completed';
  } catch (error) {
    job.status = 'failed';
    job.error = error instanceof Error ? error.message : String(error);
  } finally {
    job.completedAt = new Date();
    job.duration = job.completedAt.getTime() - job.startedAt.getTime();
  }
  return job;
}

export async function executeJobs(
  jobs: Job[],
  maxConcurrency = 4,
  runner?: JobRunner
): Promise<Job[]> {
  if (!Number.isInteger(maxConcurrency) || maxConcurrency < 1) {
    throw new RangeError('maxConcurrency must be a positive integer');
  }
  if (!runner) {
    throw new Error('Fastlane runner is not configured; refusing to report simulated job success');
  }
  console.log(`[fastlane] Executing ${jobs.length} jobs (concurrency ${maxConcurrency})`);
  const results: Job[] = [];
  for (let i = 0; i < jobs.length; i += maxConcurrency) {
    const batch = jobs.slice(i, i + maxConcurrency);
    results.push(...(await Promise.all(batch.map((job) => executeJob(job, runner)))));
  }
  return results;
}

export async function getCached<T>(key: string, adapter?: CacheAdapter): Promise<T | null> {
  if (!adapter) throw new Error('Fastlane cache adapter is not configured');
  return adapter.get<T>(key);
}

export async function setCache<T>(
  key: string,
  value: T,
  ttlSeconds = 3600,
  adapter?: CacheAdapter
): Promise<void> {
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1) {
    throw new RangeError('cache TTL must be a positive integer');
  }
  if (!adapter) throw new Error('Fastlane cache adapter is not configured');
  await adapter.set(key, value, ttlSeconds);
}

export function generateTestReport(
  jobId: string,
  results: TestReport['results']
): TestReport {
  const passed = results.filter((r) => r.status === 'passed').length;
  const failed = results.filter((r) => r.status === 'failed').length;
  const skipped = results.filter((r) => r.status === 'skipped').length;
  const duration = results.reduce((s, r) => s + r.duration, 0);
  return { jobId, total: results.length, passed, failed, skipped, duration, results };
}