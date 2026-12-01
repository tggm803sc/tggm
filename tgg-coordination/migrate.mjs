import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const connectionString = process.env.TGG_COORDINATION_DATABASE_URL;
if (!connectionString) {
  console.error('TGG_COORDINATION_DATABASE_URL is required; refusing to migrate.');
  process.exit(1);
}
const pool = new Pool({ connectionString, max: 1 });
try {
  const migrationPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations', '001_shared_postgres_schema.sql');
  const sql = await fs.readFile(migrationPath, 'utf8');
  await pool.query(sql);
  console.log(JSON.stringify({ ok: true, service: 'tgg-coordination', migration: '001_shared_postgres_schema.sql' }));
} catch (error) {
  console.error('tgg-coordination-migration-failed', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
