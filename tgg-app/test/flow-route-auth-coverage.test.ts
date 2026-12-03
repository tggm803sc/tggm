import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const protectedRoutes = [
  'src/app/api/flow/agents/[id]/route.ts',
  'src/app/api/flow/agents/route.ts',
  'src/app/api/flow/definitions/[id]/route.ts',
  'src/app/api/flow/definitions/route.ts',
  'src/app/api/flow/dlq/route.ts',
  'src/app/api/flow/events/route.ts',
  'src/app/api/flow/executions/[id]/route.ts',
  'src/app/api/flow/executions/route.ts',
  'src/app/api/flow/locks/route.ts',
  'src/app/api/flow/projects/[id]/status/route.ts',
  'src/app/api/flow/projects/route.ts',
  'src/app/api/flow/tasks/[id]/route.ts',
  'src/app/api/flow/tasks/route.ts',
];

test('every exported FLOW HTTP handler authenticates before accessing the backend', async () => {
  for (const route of protectedRoutes) {
    const source = await readFile(path.join(process.cwd(), route), 'utf8');
    assert.match(source, /import \{ requireFlowOperator \} from '@\/lib\/flow\/auth';/, route);
    const handlers = [...source.matchAll(/export async function (GET|POST|PATCH|DELETE)\s*\([\s\S]*?\)\s*\{([\s\S]*?)\n\}/g)];
    assert.ok(handlers.length > 0, `${route} must export at least one HTTP handler`);
    for (const handler of handlers) {
      assert.match(
        handler[2],
        /^\s*const authError = await requireFlowOperator\(req\);\s*if \(authError\) return authError;/,
        `${route} ${handler[1]} must deny before processing or proxying the request`,
      );
    }
  }
});
