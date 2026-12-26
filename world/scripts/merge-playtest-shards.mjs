import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { availableChecks, PROFILES } from './lib/playtest-matrix.mjs';
import { mergeShards, scorecardMarkdown } from './lib/merge-playtest-shards.mjs';
const [input,out,allArg] = process.argv.slice(2);
if (!input || !out || !['true','false'].includes(allArg)) throw new Error('Expected input, output, and extended boolean');
const all = allArg==='true';
const shards = {};
for (const profile of Object.keys(PROFILES)) {
  try { shards[profile] = JSON.parse(await readFile(join(input,'scorecard-'+profile,'scorecard.json'),'utf8')); }
  catch (error) { console.error(profile+': '+error.message); }
}
const { complete, report } = mergeShards(availableChecks(Object.keys(PROFILES),all),shards,all);
await mkdir(out,{recursive:true});
await writeFile(join(out,'scorecard.json'),JSON.stringify(report,null,2)+'\n');
await writeFile(join(out,'scorecard.md'),scorecardMarkdown(report));
console.log(JSON.stringify({summary:report.summary,setupError:report.setupError}));
process.exitCode = complete ? 0 : 1;
