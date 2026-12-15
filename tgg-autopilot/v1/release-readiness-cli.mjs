import { renderHumanReview } from './human-review.mjs';
import { buildReviewPacket } from './review-packet.mjs';
import { superviseAndDirect } from './supervise-and-direct.mjs';
import { planReleaseWork } from './release-readiness-worker.mjs';
try {
  const chunks=[];
  let bytes=0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > 1048576) throw new Error('input limit');
    chunks.push(chunk);
  }
  const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (process.argv.slice(2).includes('--human-review')) {
    process.stdout.write(renderHumanReview(input)+'\n');
  } else {
  const roles=process.argv.slice(2).includes('--roles');
  const packet=process.argv.slice(2).includes('--review-packet');
  const plan=packet ? buildReviewPacket(input) : roles ? superviseAndDirect(input, { previousFingerprint:input?.previousFingerprint }) : planReleaseWork(input);
  process.stdout.write(JSON.stringify(plan,null,2)+'\n');
  if (plan.status==='invalid_snapshot' || plan.star?.status==='invalid_snapshot') process.exitCode=2;
  }
} catch {
  process.stderr.write('Provide a valid, bounded trusted release snapshot on stdin.\n');
  process.exitCode=2;
}
