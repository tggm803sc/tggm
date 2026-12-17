import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createMcpServer} from '../mcp-server.mjs';

const secret='test-secret-with-at-least-thirty-two-characters';
async function fixture(t,options={}){
  const calls=[];
  const fakeFetch=async(url,options={})=>{
    calls.push({url,options});
    const path=new URL(url).pathname;
    let body={ok:true};
    if(path==='/health')body={ok:true,service:'tgg-connect'};
    else if(path==='/v1/tasks'&&options.method==='POST')body={ok:true,task:JSON.parse(options.body)};
    else if(path==='/v1/adapters')body={ok:true,adapters:[{adapter_id:'freebuff',status:'external'}],services:{source:{ok:true},projects:{ok:true}}};
    else if(path==='/v1/tasks')body={ok:true,tasks:[
      {task_id:'a',status:'queued',target_adapter:'kilo',project_id:'tgg-world',operation:'artifact.verify',created_at:'2026-12-04T10:00:00Z',inputs:{priority:'high'}},
      {task_id:'b',status:'queued',target_adapter:'kilo',project_id:'tgg-world',operation:'artifact.verify',created_at:'2026-12-04T11:00:00Z',inputs:{}},
      {task_id:'c',status:'blocked',target_adapter:'kilo',project_id:'tgg-world',operation:'artifact.verify',created_at:'2026-12-04T09:00:00Z',inputs:{}}
    ]};
    else if(path==='/v1/tasks'&&options.method==='POST')body={ok:true,task:JSON.parse(options.body)};
    else body={ok:true,task:{task_id:'00000000-0000-4000-8000-000000000001',status:'queued'}};
    return {ok:true,status:200,json:async()=>body};
  };
  const service=createMcpServer({host:'127.0.0.1',port:0,mcpToken:secret,connectToken:secret,fetchImpl:fakeFetch,...options});
  const address=await service.listen();
  t.after(()=>service.close());
  return {url:'http://127.0.0.1:'+address.port+'/mcp',calls};
}
async function rpc(url,method,params={},id=1){
  return fetch(url,{method:'POST',headers:{authorization:'Bearer '+secret,accept:'application/json, text/event-stream','content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id,method,params})});
}
async function rawStatus(url,headers){
  const target=new URL(url);
  const body=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'});
  return new Promise((resolve,reject)=>{
    const request=http.request({hostname:'127.0.0.1',port:Number(target.port),path:target.pathname,method:'POST',headers:{
      host:headers.host||target.host,authorization:'Bearer '+secret,accept:'application/json','content-type':'application/json',...(headers.origin?{origin:headers.origin}:{})
    }},response=>{response.resume();resolve(response.statusCode);});
    request.on('error',reject);request.end(body);
  });
}

test('MCP initialize advertises tool capability',async t=>{
  const {url}=await fixture(t);
  const response=await rpc(url,'initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'test',version:'1'}});
  const data=await response.json();
  assert.equal(response.status,200);
  assert.equal(data.result.serverInfo.name,'tgg-connect-mcp');
  assert.equal(data.result.capabilities.tools.listChanged,false);
});

test('tools/list exposes TGG status, task queue, planner and controlled writes',async t=>{
  const {url}=await fixture(t);
  const response=await rpc(url,'tools/list');
  const data=await response.json();
  assert.deepEqual(data.result.tools.map(item=>item.name),['tgg_connect_status','tgg_list_tasks','tgg_plan_next_batch','tgg_create_task','tgg_approve_task']);
});

test('next batch planner is read-only and groups compatible tasks',async t=>{
  const {url,calls}=await fixture(t);
  const response=await rpc(url,'tools/call',{name:'tgg_plan_next_batch',arguments:{max_batch:3}});
  const data=await response.json();
  const payload=data.result.structuredContent;
  assert.equal(payload.next_task.task_id,'a');
  assert.deepEqual(payload.compatible_batch.map(item=>item.task_id),['a','b']);
  assert.equal(payload.read_only,true);
  assert.equal(calls.length,1);
  assert.equal(calls[0].options.method,'GET');
});

test('unauthenticated MCP requests are rejected',async t=>{
  const {url}=await fixture(t);
  const response=await fetch(url,{method:'POST',headers:{accept:'application/json','content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})});
  assert.equal(response.status,401);
});


test('task creation marks sensitive operations as blocked pending approval',async t=>{
  const {url,calls}=await fixture(t);
  const response=await rpc(url,'tools/call',{name:'tgg_create_task',arguments:{
    project_id:'tgg-world',operation:'git.bundle.import',target_adapter:'freebuff',
    inputs:{transfer_id:'transfer-1',target_branch:'freebuff/test-import'},idempotency_key:'test-import-1'
  }});
  const data=await response.json();
  assert.equal(data.result.structuredContent.task.approval.required,true);
  assert.equal(data.result.structuredContent.task.approval.policy,'manual-operator-approval');
  assert.equal(calls[0].options.method,'POST');
});

test('configured MCP host and Origin allowlists reject mismatched requests',async t=>{
  const {url}=await fixture(t,{allowedHosts:'127.0.0.1',allowedOrigins:'https://chatgpt.com'});
  assert.equal(await rawStatus(url,{host:'attacker.example'}),421);
  assert.equal(await rawStatus(url,{host:'127.0.0.1',origin:'https://attacker.example'}),403);
});
