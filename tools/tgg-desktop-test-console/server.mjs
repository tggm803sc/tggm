import {createServer} from 'node:http';
import {mkdtemp,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {createBoardSnapshot} from './status.mjs';

const own=dirname(fileURLToPath(import.meta.url));
const support=own;
const bind='127.0.0.1';
const files=new Map([['/',['index.html','text/html; charset=utf-8']],['/style.css',['style.css','text/css; charset=utf-8']],['/app.js',['app.js','text/javascript; charset=utf-8']]]);
export async function startStudioTestingConsole(options={}){
  const stateDir=options.stateDir?await realpath(options.stateDir):await mkdtemp(join(tmpdir(),'tgg-studio-test-'));
  const resources=new Map(await Promise.all([...files.entries()].map(async ([route,[file,type]])=>
    [route,{content:await readFile(join(support,file)),type}])));
  const app=createServer(async (req,res)=>{
    const expected=bind+':'+app.address().port;
    const respond=(code,type,body,extra={})=>{
      res.writeHead(code,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store',
        'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY',
        'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",...extra});
      res.end(req.method==='HEAD'?undefined:body);
    };
    const reject=(code,msg,extra)=>respond(code,'text/plain; charset=utf-8',msg,extra);
    if(req.headers.host!==expected||req.headers['sec-fetch-site']==='cross-site'||
        (req.headers.origin&&req.headers.origin!=='http://'+expected))return reject(403,'Local console only');
    if(req.method!=='GET'&&req.method!=='HEAD')return reject(405,'Read only',{Allow:'GET, HEAD'});
    if(req.url==='/api/state'){
      try{return respond(200,'application/json; charset=utf-8',JSON.stringify(await createBoardSnapshot({stateDir,now:options.now})));}
      catch{return reject(503,'Status unavailable');}
    }
    const resource=resources.get(req.url);
    if(!resource)return reject(404,'Unknown route');
    respond(200,resource.type,resource.content);
  });
  await new Promise((done,fail)=>{app.once('error',fail);app.listen({host:bind,port:options.port??0},done);});
  return {url:'http://'+bind+':'+app.address().port,stateDir,
    close:()=>new Promise((done,fail)=>app.close(err=>err?fail(err):done()))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(process.argv.includes('--preview')){
    const {runInteractiveCli}=await import('./interactive/server.mjs');
    await runInteractiveCli(process.argv.slice(2));
  }else{
  const consoleApp=await startStudioTestingConsole({stateDir:process.env.TGG_CONSOLE_STATE_DIR,
    port:process.env.TGG_CONSOLE_PORT?Number(process.env.TGG_CONSOLE_PORT):0});
  process.stdout.write('TGG Studio Testing Console '+consoleApp.url+'\n');
}
}
