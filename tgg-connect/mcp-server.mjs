import http from 'node:http';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';

const PROTOCOL_VERSION='2025-03-26';
const MAX_BODY=1024*1024;
const TASK_ID=/^[0-9a-f-]{36}$/i;

const TOOLS=[
  {name:'tgg_connect_status',description:'Use this first to inspect TGG CONNECT and its registered adapters. Returns live service health and adapter connection states; it does not change project data.',inputSchema:{type:'object',properties:{},additionalProperties:false}},
  {name:'tgg_list_tasks',description:'List TGG CONNECT task-queue items. Use this to inspect queued, running, blocked, failed, or completed development work.',inputSchema:{type:'object',properties:{limit:{type:'integer',minimum:1,maximum:100,default:50},status:{type:'string',enum:['queued','running','succeeded','failed','blocked','cancelled']}},additionalProperties:false}},
  {name:'tgg_plan_next_batch',description:'Inspect queued TGG tasks and propose the next small compatible batch. Read-only: it never claims, approves, or executes tasks.',inputSchema:{type:'object',properties:{limit:{type:'integer',minimum:1,maximum:100,default:50},max_batch:{type:'integer',minimum:1,maximum:8,default:4}},additionalProperties:false}},
  {name:'tgg_create_task',description:'Create a TGG CONNECT task for a registered adapter. Use only a declared adapter capability. Mutating task creation; tasks involving push, merge, deploy, publish, delete, credentials, releases, restore, import, or export require approval under TGG policy.',inputSchema:{type:'object',required:['project_id','operation','target_adapter','inputs','idempotency_key'],properties:{project_id:{type:'string',pattern:'^[a-z][a-z0-9._-]{1,79}$'},operation:{type:'string',pattern:'^[a-z][a-z0-9._-]{1,99}$'},target_adapter:{type:'string',pattern:'^[a-z][a-z0-9._-]{1,79}$'},inputs:{type:'object'},idempotency_key:{type:'string',minLength:1,maxLength:200},requested_by:{type:'string',default:'chatgpt-tgg-mcp'}},additionalProperties:false}},
  {name:'tgg_approve_task',description:'Approve a blocked TGG CONNECT task after reviewing its exact operation, target, inputs, and impact. This is an explicit approval action and is audited.',inputSchema:{type:'object',required:['task_id'],properties:{task_id:{type:'string',pattern:'^[0-9a-f-]{36}$'},actor:{type:'string',default:'chatgpt-operator'}},additionalProperties:false}}
];

function sameSecret(a,b){
  if(typeof a!=='string'||typeof b!=='string'||!a||!b)return false;
  const left=Buffer.from(a),right=Buffer.from(b);
  return left.length===right.length&&crypto.timingSafeEqual(left,right);
}
async function readJson(req){
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>MAX_BODY)throw new Error('request_body_too_large');chunks.push(chunk);}
  return chunks.length?JSON.parse(Buffer.concat(chunks).toString('utf8')):{};
}
function send(res,status,payload,headers={}){
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...headers});
  res.end(JSON.stringify(payload));
}
function rpcError(id,code,message){return {jsonrpc:'2.0',id:id??null,error:{code,message}};}
function result(id,value){return {jsonrpc:'2.0',id,result:value};}
function toolResult(value){return {content:[{type:'text',text:JSON.stringify(value,null,2)}],structuredContent:value,isError:false};}

export function createMcpServer({
  host=process.env.TGG_MCP_HOST||'127.0.0.1',port=Number(process.env.TGG_MCP_PORT)||10051,
  mcpToken=process.env.TGG_MCP_TOKEN||'',
  allowedHosts=process.env.TGG_MCP_ALLOWED_HOSTS||'',
  allowedOrigins=process.env.TGG_MCP_ALLOWED_ORIGINS||'',
  maxRequestsPerMinute=120,
  connectUrl=String(process.env.TGG_CONNECT_URL||'http://127.0.0.1:10050').replace(/\/$/,''),
  connectToken=process.env.TGG_CONNECT_TOKEN||'',
  fetchImpl=fetch
}={}){
  if(mcpToken.length<32)throw new Error('TGG_MCP_TOKEN_required_minimum_32_characters');
  if(connectToken.length<32)throw new Error('TGG_CONNECT_TOKEN_required_minimum_32_characters');
  const hostAllowlist=new Set(String(allowedHosts).split(',').map(value=>value.trim().toLowerCase()).filter(Boolean));
  const originAllowlist=new Set(String(allowedOrigins).split(',').map(value=>value.trim()).filter(Boolean));
  const requestWindows=new Map();
  async function connect(path,{method='GET',body}={}){
    const response=await fetchImpl(connectUrl+path,{method,headers:{authorization:'Bearer '+connectToken,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||data.ok===false)throw new Error(data.error||('tgg_connect_http_'+response.status));
    return data;
  }
  async function callTool(name,args={}){
    if(name==='tgg_connect_status'){
      const [health,adapters]=await Promise.all([connect('/health'),connect('/v1/adapters')]);
      return toolResult({service:'TGG CONNECT MCP Bridge',health,adapters:adapters.adapters||[],connected_services:adapters.services||{}});
    }
    if(name==='tgg_list_tasks'){
      const query=new URLSearchParams();
      query.set('limit',String(Math.max(1,Math.min(100,Number(args.limit)||50))));
      if(args.status)query.set('status',args.status);
      const data=await connect('/v1/tasks?'+query.toString());
      return toolResult({tasks:data.tasks||[],count:(data.tasks||[]).length});
    }
    if(name==='tgg_plan_next_batch'){
      const limit=Math.max(1,Math.min(100,Number(args.limit)||50));
      const maxBatch=Math.max(1,Math.min(8,Number(args.max_batch)||4));
      const data=await connect('/v1/tasks?limit='+limit);
      const queued=(data.tasks||[]).filter(task=>task.status==='queued');
      const score=task=>({critical:0,high:1,normal:2,low:3}[String(task.inputs?.priority||'normal').toLowerCase()]??2);
      queued.sort((a,b)=>score(a)-score(b)||Date.parse(a.created_at)-Date.parse(b.created_at));
      const first=queued[0]||null;
      const batch=first?queued.filter(task=>task.target_adapter===first.target_adapter&&task.project_id===first.project_id&&task.operation===first.operation).slice(0,maxBatch):[];
      return toolResult({read_only:true,next_task:first,compatible_batch:batch,queued_count:queued.length,blocked_count:(data.tasks||[]).filter(task=>task.status==='blocked').length,note:'Planning only. A worker must claim a task with its scoped adapter credential before execution.'});
    }
    if(name==='tgg_create_task'){
      const sensitive=/(push|merge|deploy|publish|delete|permission|credential|release|restore|import|export)/i.test(String(args.operation||''));
      const task={schema:'tgg.connect.task.v1',task_id:crypto.randomUUID(),created_at:new Date().toISOString(),requested_by:String(args.requested_by||'chatgpt-tgg-mcp'),project_id:args.project_id,operation:args.operation,target_adapter:args.target_adapter,inputs:args.inputs||{},idempotency_key:args.idempotency_key,approval:{required:sensitive,policy:sensitive?'manual-operator-approval':'non-mutating-operation'}};
      const data=await connect('/v1/tasks',{method:'POST',body:task});
      return toolResult({task:data.task||data});
    }
    if(name==='tgg_approve_task'){
      if(!TASK_ID.test(String(args.task_id||'')))throw new Error('invalid_task_id');
      const data=await connect('/v1/tasks/'+args.task_id+'/approve',{method:'POST',body:{actor:String(args.actor||'chatgpt-operator')}});
      return toolResult({task:data.task||data});
    }
    throw new Error('unknown_tool');
  }
  const server=http.createServer(async(req,res)=>{
    const now=Date.now(),ip=String(req.socket.remoteAddress||'unknown');
    let window=requestWindows.get(ip);
    if(!window||now-window.started>=60000){window={started:now,count:0};requestWindows.set(ip,window);}
    if(requestWindows.size>10000){for(const [key,value] of requestWindows)if(now-value.started>=60000)requestWindows.delete(key);}
    if(++window.count>Math.max(10,Number(maxRequestsPerMinute)||120))return send(res,429,{error:'rate_limit_exceeded'},{'retry-after':'60'});
    if(hostAllowlist.size){let hostname='';try{hostname=new URL('http://'+String(req.headers.host||'')).hostname.toLowerCase();}catch{}if(!hostAllowlist.has(hostname))return send(res,421,{error:'host_not_allowed'});}
    const origin=String(req.headers.origin||'');
    if(origin&&originAllowlist.size&&!originAllowlist.has(origin))return send(res,403,{error:'origin_not_allowed'});
    const url=new URL(req.url,'http://127.0.0.1');
    if(req.method==='GET'&&url.pathname==='/health')return send(res,200,{ok:true,service:'tgg-connect-mcp',owner:'TGG'});
    if(url.pathname!=='/mcp')return send(res,404,{error:'not_found'});
    if(req.method!=='POST')return send(res,405,{error:'method_not_allowed'},{allow:'POST'});
    const authorization=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
    if(!sameSecret(authorization,mcpToken))return send(res,401,{error:'mcp_auth_required'},{'www-authenticate':'Bearer realm="TGG CONNECT MCP"'});
    if(!String(req.headers.accept||'').includes('application/json')&&!String(req.headers.accept||'').includes('text/event-stream'))return send(res,406,{error:'accept_header_must_include_application_json_or_text_event_stream'});
    let message;
    try{message=await readJson(req);}catch(error){return send(res,400,rpcError(null,-32700,error.message));}
    if(!message||message.jsonrpc!=='2.0'||typeof message.method!=='string')return send(res,400,rpcError(message?.id,-32600,'invalid_request'));
    if(message.method==='notifications/initialized'||message.method==='notifications/cancelled')return res.writeHead(202).end();
    if(message.method==='initialize'){
      return send(res,200,result(message.id,{protocolVersion:PROTOCOL_VERSION,capabilities:{tools:{listChanged:false}},serverInfo:{name:'tgg-connect-mcp',title:'TGG CONNECT Auto-Builder',version:'0.1.0'},instructions:'Use TGG CONNECT as the authoritative task ledger and artifact bridge. Inspect status and plan tasks before creating work. Planning is read-only. Only approved, allowlisted workers execute tasks; never claim a task was executed merely because it was queued.'}));
    }
    if(message.method==='ping')return send(res,200,result(message.id,{}));
    if(message.method==='tools/list')return send(res,200,result(message.id,{tools:TOOLS}));
    if(message.method==='tools/call'){
      const name=message.params?.name,args=message.params?.arguments||{};
      try{return send(res,200,result(message.id,await callTool(name,args)));}
      catch(error){return send(res,200,result(message.id,{content:[{type:'text',text:String(error.message||error)}],isError:true}));}
    }
    return send(res,200,rpcError(message.id,-32601,'method_not_found'));
  });
  server.headersTimeout=10000;
  server.requestTimeout=15000;
  server.maxConnections=1000;
  return {server,listen:()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,()=>resolve(server.address()));}),close:()=>new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()))};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const service=createMcpServer();
  const address=await service.listen();
  process.stdout.write('TGG CONNECT MCP listening on '+address.address+':'+address.port+' /mcp\n');
}
