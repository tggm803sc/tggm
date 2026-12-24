import {readFileSync} from 'node:fs';
import {manifest,baselineReceipt,evaluateBrowser,readiness} from './assurance.mjs';
const [candidate,scorecard,receiptFile,...extra]=process.argv.slice(2);
if(extra.length || (!!scorecard!==!!receiptFile)) throw Error('usage: node report.mjs [candidate-sha [scorecard.json trusted-receipt.json]]');
const expected=candidate||manifest.baseline.candidate_sha;
const result=scorecard?evaluateBrowser(readFileSync(scorecard),
  JSON.parse(readFileSync(receiptFile,'utf8')),expected):null;
const baseline=manifest.baseline;
const gate=readiness(expected,result);
const out={historicalBaseline:{...baseline,percent:100},currentBrowser:result,readiness:gate};
console.log(JSON.stringify(out,null,2));
if (scorecard && !result.complete) process.exitCode=1;
