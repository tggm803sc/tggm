import { randomBytes } from 'node:crypto';
import { chmodSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const output = resolve(process.env.TGG_SECRETS_OUTPUT || '.env.tgg.local');
const postgresPassword = randomBytes(32).toString('hex');
const coordinationPassword = randomBytes(32).toString('hex');
const serviceToken = randomBytes(48).toString('hex');
const playerSessionSecret = randomBytes(48).toString('hex');
const videoAiInternalToken = randomBytes(48).toString('hex');
const lines = [
  '# Generated locally by scripts/bootstrap-tgg-local-secrets.mjs',
  '# Keep private. Never commit or paste this file into chat.',
  'POSTGRES_DB=tgg',
  'POSTGRES_USER=tgg',
  `POSTGRES_PASSWORD=${postgresPassword}`,
  `TGG_COORDINATION_DB_PASSWORD=${coordinationPassword}`,
  `TGG_COORDINATION_TOKEN=${serviceToken}`,
  `TGG_PLAYER_SESSION_SECRET=${playerSessionSecret}`,
  'TGG_FLOW_OPERATOR_PLAYER_IDS=',
  `TGG_VIDEO_AI_INTERNAL_TOKEN=${videoAiInternalToken}`,
  `DATABASE_URL=postgresql://tgg:${postgresPassword}@postgres:5432/tgg`,
  '',
];
try {
  writeFileSync(output, lines.join('\n'), { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  if (process.platform !== 'win32') chmodSync(output, 0o600);
} catch (error) {
  if (error.code === 'EEXIST') {
    console.error(`Refusing to overwrite existing secret file: ${output}`);
    console.error('Back up or rotate the existing credentials deliberately, then choose a new output path.');
    process.exitCode = 1;
  } else {
    throw error;
  }
}
if (!process.exitCode) {
  console.log(`Generated private TGG local runtime credentials at ${output}`);
  console.log('No vendor API keys were created or requested.');
}
