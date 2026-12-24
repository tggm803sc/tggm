import {readFileSync} from 'node:fs';
import {manifest,baselineReceipt,evaluateBrowser} from './assurance.mjs';
const [file,...extra]=process.argv.slice(2);
if(!file||extra.length) throw Error('usage: node baseline-audit.mjs extracted-run14-scorecard.json');
const result=evaluateBrowser(readFileSync(file),baselineReceipt(),manifest.baseline.candidate_sha);
console.log(JSON.stringify(result,null,2));
if(!result.complete) process.exitCode=1;
