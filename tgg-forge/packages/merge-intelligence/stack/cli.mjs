import { parseArgs } from 'node:util';
import { inspectStack } from './report.mjs';

try {
  const { values } = parseArgs({ options: { json: { type: 'boolean' } } });
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > 1024 * 1024) throw new Error('Snapshot exceeds 1 MiB.');
    chunks.push(chunk);
  }
  const report = inspectStack(JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, '')));
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log('TGG PR Stack | ' + report.repository + ' | trunk: ' + report.trunk);
    for (const layer of report.layers) {
      const why = layer.blockers.join(', ') || 'No snapshot blockers';
      console.log('#' + layer.number + ' ' + layer.head + ' -> ' + layer.base + ' | ' + why);
    }
    console.log('Read-only snapshot. GitHub and independent review remain authoritative.');
  }
  if (report.layers.some(layer => layer.status === 'blocked')) process.exitCode = 2;
} catch (error) {
  console.error('TGG PR Stack: invalid snapshot or input (' + error.name + ').');
  if (!(error instanceof SyntaxError) && typeof error.message === 'string' &&
      /^[A-Za-z][A-Za-z .;–0-9]*[.]$/.test(error.message)) console.error(error.message);
  process.exitCode = 1;
}
