import test from 'node:test';
import assert from 'node:assert/strict';
import { CloudflarePagesAdapter, createCloudflarePagesAdapterFromEnv } from '../providers/cloudflare-pages.mjs';

const response = (result, resultInfo) => ({
  ok: true, status: 200,
  json: async () => ({ success: true, result, ...(resultInfo ? { result_info: resultInfo } : {}) }),
});

test('requires server-side account ID and token', () => {
  assert.throws(() => new CloudflarePagesAdapter({ accountId: 'acct' }), /API token is required/);
  assert.throws(() => createCloudflarePagesAdapterFromEnv({ CLOUDFLARE_API_TOKEN: 'secret' }), /account ID is required/);
});

test('advertises read-only capabilities', () => {
  const adapter = new CloudflarePagesAdapter({ accountId: 'acct', apiToken: 'secret', fetchImpl: async () => response([]) });
  const caps = adapter.capabilities();
  assert.equal(caps.readOnly, true);
  assert.equal(caps.createDeployment, false);
  assert.equal(caps.promote, false);
  assert.equal(caps.rollback, false);
});

test('lists safe project metadata with bounded pagination', async () => {
  let request;
  const adapter = new CloudflarePagesAdapter({
    accountId: 'acct/unsafe', apiToken: 'do-not-leak',
    fetchImpl: async (url, init) => {
      request = { url: String(url), init };
      return response([{
        id: 'p1', name: 'tgg-cut-studio', subdomain: 'tgg-cut-studio.pages.dev',
        domains: ['studio.example.com'], production_branch: 'main',
        source: { type: 'github', config: { owner: 'tggm803sc', repo_name: 'tgg-cut-studio' } },
        build_config: { build_command: 'npm run build', destination_dir: 'dist', root_dir: '/', env_vars: { SECRET: { value: 'must-not-escape' } } },
        latest_deployment: { id: 'd1', url: 'https://preview.pages.dev', latest_stage: { name: 'deploy', status: 'success' } },
      }], { page: 2, per_page: 10, total_count: 11 });
    },
  });
  const result = await adapter.listProjects({ page: 2, perPage: 10 });
  assert.match(request.url, /accounts\/acct%2Funsafe\/pages\/projects/);
  assert.match(request.url, /page=2/);
  assert.equal(request.init.headers.authorization, 'Bearer do-not-leak');
  assert.equal(result.projects[0].name, 'tgg-cut-studio');
  assert.equal(result.projects[0].build.command, 'npm run build');
  assert.equal(result.projects[0].latestDeployment.status, 'success');
  assert.equal(JSON.stringify(result).includes('must-not-escape'), false);
  assert.equal(JSON.stringify(result).includes('do-not-leak'), false);
  assert.equal(result.pagination.totalCount, 11);
});

test('lists deployment status and branch metadata', async () => {
  let requestedUrl;
  const adapter = new CloudflarePagesAdapter({ accountId: 'acct', apiToken: 'secret', fetchImpl: async (url) => {
    requestedUrl = String(url);
    return response([{
      id: 'd1', short_id: '12345678', environment: 'preview', url: 'https://branch.pages.dev',
      deployment_trigger: { metadata: { branch: 'feature/x', commit_hash: 'abc123' } },
      latest_stage: { name: 'build', status: 'active' },
    }]);
  } });
  const result = await adapter.listDeployments('tgg-app', { env: 'preview' });
  assert.match(requestedUrl, /env=preview/);
  assert.equal(result.deployments[0].branch, 'feature/x');
  assert.equal(result.deployments[0].commitHash, 'abc123');
});

test('validates page size and environment before network access', async () => {
  const adapter = new CloudflarePagesAdapter({ accountId: 'acct', apiToken: 'secret', fetchImpl: async () => { throw new Error('should not call'); } });
  await assert.rejects(adapter.listProjects({ perPage: 11 }), /between 1 and 10/);
  await assert.rejects(adapter.listDeployments('proj', { env: 'live' }), /preview or production/);
});

test('normalizes provider and network errors without leaking credentials', async () => {
  const failed = new CloudflarePagesAdapter({ accountId: 'acct', apiToken: 'top-secret', fetchImpl: async () => ({
    ok: false, status: 403, json: async () => ({ success: false, errors: [{ message: 'Forbidden' }] }),
  }) });
  await assert.rejects(failed.listProjects(), (error) => error.message.includes('403') && !error.message.includes('top-secret'));
  const network = new CloudflarePagesAdapter({ accountId: 'acct', apiToken: 'top-secret', fetchImpl: async () => { throw new TypeError('socket secret'); } });
  await assert.rejects(network.listProjects(), /network request failed/);
});
