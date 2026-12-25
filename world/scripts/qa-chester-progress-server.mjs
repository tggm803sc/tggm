/** CI-only disposable localhost test report. Not a live controller. */
import {createServer} from 'node:http';
const now=new Date().toISOString();
const report={schema:'tgg.chester-progress.v1',updatedAt:now,startedAt:now,nextCheckAt:new Date(Date.now()+60000).toISOString(),tracker:{live:7,total:150,inDevelopment:42},tasks:[{id:'fixture-qa',label:'Fixture test',state:'working',detail:'Synthetic local status reader contract',estimate:'5–10 minutes',prUrl:'https://github.com/tggm803sc/tggm/pull/1208'}],native:{state:'receipts-current',laps:1,distanceMeters:7.74,lastReceiptAt:now,physicalKeyboardVerified:false},notes:['Synthetic QA fixture only']};
createServer((req,res)=>{if(req.method!=='GET'||req.url!=='/status'){res.statusCode=404;res.end();return;}res.setHeader('content-type','application/json');res.end(JSON.stringify(report));}).listen(18771,'127.0.0.1');
