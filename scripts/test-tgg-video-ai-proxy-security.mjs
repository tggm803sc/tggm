#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const route = await fs.readFile(new URL('../tgg-app/src/app/api/video-ai/[...path]/route.ts', import.meta.url), 'utf8');
const rootRoute = await fs.readFile(new URL('../tgg-app/src/app/api/video-ai/route.ts', import.meta.url), 'utf8');
const config = await fs.readFile(new URL('../tgg-app/next.config.mjs', import.meta.url), 'utf8');
const compose = await fs.readFile(new URL('../deployment/DockerComposeTopology.yml', import.meta.url), 'utf8');
assert.match(route, /requireFlowOperator\(request\)/);
assert.ok(route.indexOf('const denied = await requireFlowOperator(request)') < route.indexOf('const upstream = await fetch(target, init)'));
assert.match(rootRoute, /requireFlowOperator\(request\)/);
assert.match(config, /destination: '\/api\/video-ai\/:path\*'/);
assert.ok(!compose.includes('"10050:10050"'), 'Video AI backend must not publish a host port');
assert.match(compose, /TGG_VIDEO_AI_INTERNAL_URL/);
console.log(JSON.stringify({ schema: 'tgg.video-ai.authenticated-proxy.test.v1', status: 'PASS' }, null, 2));
