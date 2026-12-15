import { planReleaseWork } from './release-readiness-worker.mjs';
try {
  const chunks=[];
  let bytes=0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > 1048576) throw new Error('input limit');
    chunks.push(chunk);
  }
  const plan=planReleaseWork(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  process.stdout.write(JSON.stringify(plan,null,2)+'\n');
  if (plan.status==='invalid_snapshot') process.exitCode=2;
} catch {
  process.stderr.write('Provide a valid, bounded trusted release snapshot on stdin.\n');
  process.exitCode=2;
}
