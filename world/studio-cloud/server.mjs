import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const path=process.env.TGG_QUEUE_PATH||'./data/queue.json';
const port=Number(process.env.TGG_PORT||8789);
createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json');
 res.setHeader('Cache-Control','no-store');
 const send=(code,data)=>{res.statusCode=code;res.end(JSON.stringify(data));};
 if(req.method!=='GET')return send(405,{error:'Read-only service'});
 if(req.url==='/health')return send(200,{service:'tgg-studio-cloud',status:'ok',workerConnected:false});
 if(req.url==='/status'){
 try{let state;try{state=JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;state={schema:1,jobs:[]};}
 if(state.schema!==1||!Array.isArray(state.jobs))throw Error('Invalid queue');
 const counts={};for(const j of state.jobs){const k=['queued','leased','review','accepted'].includes(j.status)?j.status:'unknown';counts[k]=(counts[k]||0)+1;}
 return send(200,{schema:1,counts,total:state.jobs.length,workerConnected:false});
 }catch{return send(503,{error:'Queue unavailable'});}
 }
 return send(404,{error:'Not found'});
}).listen(port,'0.0.0.0');
