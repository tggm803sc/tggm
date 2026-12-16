import {parseArgs} from 'node:util';
import {inspectMerger} from './report.mjs';
try{
  const {values}=parseArgs({options:{json:{type:'boolean'}}});
  const buffers=[];let size=0;
  for await(const b of process.stdin){if((size+=b.length)>1024*1024)throw new TypeError();buffers.push(b);}
  const report=inspectMerger(JSON.parse(Buffer.concat(buffers).toString('utf8').replace(/^\uFEFF/,'')));
  if(values.json) console.log(JSON.stringify(report,null,2));
  else {
    console.log('TGG Merger | '+report.status+' | '+(report.headSha??'unverified revision'));
    for(const blocker of report.blockers) console.log(blocker);
    console.log('Compatibility evidence only. Independent review and Ship remain separate; no merge or release authorization.');
  }
  process.exitCode=report.blockers.length?2:0;
}catch{console.error('TGG Merger: invalid snapshot or options.');process.exitCode=1;}
