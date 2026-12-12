import {readFile} from 'node:fs/promises';
import {infrastructurePlan,readiness} from './infrastructure.mjs';
import {probeRuntime} from './runtime.mjs';
try{
 const [command,path,...extra]=process.argv.slice(2);
 if(extra.length)throw Error('Unexpected arguments');
 let result;
 if(command==='plan'&&path)result=infrastructurePlan(JSON.parse(await readFile(path,'utf8')));
 else if(command==='status'&&!path)result={runtime:await probeRuntime(),services:readiness()};
 else throw Error('Usage: node tgg-container/cli.mjs status | plan <manifest.json>');
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e.message);process.exitCode=1}
