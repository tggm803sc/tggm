#!/usr/bin/env node
// Validate the published TGG FLOW lock API contract and fencing requirements.

import fs from 'node:fs';
import assert from 'node:assert/strict';

const spec = JSON.parse(fs.readFileSync(new URL('../tgg-flow/openapi.json', import.meta.url), 'utf8'));

for (const [path, method] of [
  ['/v1/flow/locks', 'get'],
  ['/v1/flow/locks/acquire', 'post'],
  ['/v1/flow/locks/release', 'post'],
  ['/v1/flow/coordination/acquire-joint-lock', 'post'],
  ['/v1/flow/coordination/release-joint-lock', 'post'],
]) {
  assert.ok(spec.paths?.[path]?.[method], `Missing OpenAPI operation: ${method.toUpperCase()} ${path}`);
}

for (const field of ['resource', 'agent_id', 'fence_token']) {
  assert.ok(spec.components.schemas.ProjectLockRelease.required.includes(field),
    `ProjectLockRelease must require ${field}`);
}
for (const field of ['resource', 'agent_id', 'fence_token', 'l1_fence_token']) {
  assert.ok(spec.components.schemas.JointLockRelease.required.includes(field),
    `JointLockRelease must require ${field}`);
}

console.log('TGG FLOW OpenAPI lock contract validated.');
