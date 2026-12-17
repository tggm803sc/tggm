import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const read=async file=>JSON.parse(await fs.readFile(file,'utf8'));
const [openapi,taskSchema,registry,pkg]=await Promise.all([
  read('tgg-connect/openapi.json'),
  read('tgg-connect/adapter-envelope.schema.json'),
  read('tgg-projects/registry.json'),
  read('package.json')
]);
assert.equal(openapi.openapi,'3.1.0');
for(const route of ['/health','/v1/adapters','/v1/tasks','/v1/tasks/{taskId}/claim','/v1/tasks/{taskId}/heartbeat','/v1/transfers','/v1/transfers/{transferId}/chunks/{index}','/v1/transfers/{transferId}/finalize','/v1/transfers/{transferId}/download'])assert.ok(openapi.paths[route],'missing OpenAPI route '+route);
assert.equal(taskSchema.properties.schema.const,'tgg.connect.task.v1');
assert.ok(registry.projects.some(project=>project.id==='tgg-connect'));
assert.ok(pkg.scripts['check:tgg-connect']);
assert.ok(pkg.scripts['tgg:connect:cli']);
assert.ok(pkg.scripts['tgg:connect:worker']);
const server=await fs.readFile('tgg-connect/server.mjs','utf8');
const mcp=await fs.readFile('tgg-connect/mcp-server.mjs','utf8');
const mcpReadme=await fs.readFile('tgg-connect/CHATGPT-MCP.md','utf8');
const credentials=await fs.readFile('tgg-connect/credential-store.mjs','utf8');
const core=await fs.readFile('tgg-connect/core-store.mjs','utf8');
const backup=await fs.readFile('tgg-connect/backup.mjs','utf8');
const cli=await fs.readFile('tgg-connect/cli.mjs','utf8');
const worker=await fs.readFile('tgg-connect/worker.mjs','utf8');
const compose=await fs.readFile('deployment/TGGDeployCompose.yml','utf8');
const edge=await fs.readFile('deployment/TGGEdgeEntrypoint.sh','utf8');
assert.match(server,/TGG_CONNECT_HOST\|\|'127\.0\.0\.1'/);
assert.match(server,/requireMasterToken\(TOKEN/);
assert.match(server,/validateHostAndOrigin\(req\)/);
assert.match(mcp,/TGG_MCP_TOKEN_required_minimum_32_characters/);
assert.match(mcp,/tgg_plan_next_batch/);
assert.match(mcp,/TGG CONNECT MCP Bridge/);
assert.match(mcpReadme,/Add custom MCP server/);
assert.match(server,/artifact_integrity_check_failed/);
assert.match(credentials,/token_hash/);
assert.match(credentials,/hasScope/);
assert.match(credentials,/token_hash/);
assert.match(core,/adapter_capability_not_supported/);
assert.match(backup,/backup_integrity_mismatch/);
assert.match(cli,/TGG_CONNECT_URL/);
assert.match(cli,/credential-create/);
assert.match(worker,/TGG_CONNECT_WORKER_ADAPTER/);
assert.match(worker,/repository_outside_worker_allowlist/);
assert.match(cli,/TGG_CONNECT_TOKEN_FILE/);
assert.ok(compose.includes('dockerfile: tgg-connect/Dockerfile'));
assert.match(compose,/TGG_CONNECT_TOKEN/);
assert.match(edge,/tgg-connect:10050/);
console.log('TGG CONNECT contract: PASS (OpenAPI, task schema, project registry, scoped credentials, secure relay defaults)');
