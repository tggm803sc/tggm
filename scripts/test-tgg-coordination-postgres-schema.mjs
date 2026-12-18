import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sql = fs.readFileSync(path.join(root, 'tgg-coordination/migrations/001_shared_postgres_schema.sql'), 'utf8');
const plan = fs.readFileSync(path.join(root, 'tgg-coordination/POSTGRES-HA-PLAN.md'), 'utf8');

for (const table of [
  'tgg_coordination_resource_counters',
  'tgg_coordination_leases',
  'tgg_coordination_idempotency',
  'tgg_coordination_audit',
]) assert.match(sql, new RegExp('CREATE TABLE IF NOT EXISTS ' + table + '\\b'));

assert.match(sql, /fencing_token bigint NOT NULL DEFAULT 0 CHECK \(fencing_token >= 0\)/);
assert.match(sql, /lease_id uuid NOT NULL UNIQUE/);
assert.match(sql, /owner text NOT NULL/);
assert.match(sql, /status IN \('held', 'released'\)/);
assert.match(sql, /SELECT its row FOR UPDATE/);
assert.match(sql, /clock_timestamp\(\)/);
assert.match(sql, /fingerprint char\(64\) NOT NULL/);
assert.match(sql, /result jsonb NOT NULL/);
assert.match(sql, /GENERATED ALWAYS AS IDENTITY/);
assert.match(plan, /shared PostgreSQL adapter is implemented/i);
assert.match(plan, /ephemeral PostgreSQL 16/i);
assert.match(plan, /two-process test on one CI host/i);
assert.match(plan, /high_availability: false/i);
console.log('TGG Coordination PostgreSQL schema contract passed (static only; no live database was exercised)');
