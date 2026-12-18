import { randomBytes } from 'node:crypto';
import { hashPassword, sha256 } from './portal-policy.mjs';

async function run() {
  const [command, track, duration] = process.argv.slice(2);
  if (command === 'hash-password' && !track && !process.stdin.isTTY) {
    const chunks = [];
    let total = 0;
    for await (const part of process.stdin) {
      total += part.length;
      if (total > 130) throw new Error('Password exceeds limit.');
      chunks.push(part);
    }
    console.log(await hashPassword(Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '')));
    return;
  }
  if (command === 'invite' && ['internal', 'closed-beta'].includes(track) &&
      /^\d{1,3}$/.test(duration ?? '') && Number(duration) >= 1 && Number(duration) <= 168) {
    const secret = randomBytes(32).toString('base64url');
    const stored = { track, digest: sha256(secret), expiresAt: new Date(Date.now() + Number(duration) * 3_600_000).toISOString() };
    console.log(JSON.stringify({ privateInviteKey: secret, manifestEntry: stored }, null, 2));
    return;
  }
  throw new Error('Use hash-password with protected stdin or invite <internal|closed-beta> <1..168 hours>. Invite generation prints a private key; do not redirect it into the manifest.');
}
run().catch((error) => { console.error(error.message); process.exitCode = 1; });
