import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { once } from 'node:events';
import { FlowStore } from './workflow-store.mjs';

const worker = fileURLToPath(new URL('./worker.mjs', import.meta.url));
const exec = promisify(execFile);

test('worker honors the retry deadline and dispatches a new attempt when due', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'tgg-flow-worker-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new FlowStore({ root });
  const cycle = () => exec(process.execPath, [worker, '--once'], {
    env: { ...process.env, TGG_FLOW_ROOT: root },
  });
  const agent = await store.registerAgent({ name: 'Build runner', agent_type: 'build' });
  const task = await store.createTask({
    task_name: 'Build sample project',
    task_type: 'agent',
    retry_policy: { initial_delay_ms: 30000 },
  });

  await cycle();
  assert.equal((await store.getTask(task.id)).attempts, 1);
  await store.updateTask(task.id, { status: 'failed', error: 'build retry fixture' });
  await cycle();
  const queued = await store.getTask(task.id);
  assert.equal(queued.status, 'pending');
  assert.ok(Date.parse(queued.next_retry_at) > Date.now());
  await assert.rejects(store.claimTask(task.id, agent.id), /task_retry_not_due/);
  await cycle();
  assert.equal((await store.getTask(task.id)).attempts, 1);

  await store.updateTask(task.id, { next_retry_at: new Date(0).toISOString() });
  await cycle();
  const retried = await store.getTask(task.id);
  assert.equal(retried.status, 'running');
  assert.equal(retried.attempts, 2);
  assert.equal(retried.assigned_agent, agent.id);
});

test('guarded local Flow HTTP starts and claims preserve blocked tasks, scope and explicit release handoff', { timeout: 10000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'tgg-flow-http-'));
  const source = fileURLToPath(new URL('./server.mjs', import.meta.url));
  const child = spawn(process.execPath, ['--input-type=module', '-e',
    'const {server}=await import(process.argv[1]); server.on("listening",()=>console.log("test-port:"+server.address().port));', source],
  { env: {...process.env, TGG_FLOW_ROOT:root,TGG_FLOW_PORT:'0', TGG_FLOW_HOST:'127.0.0.1' } });
  const closed = once(child, 'exit');
  t.after(async () => {child.kill(); await closed; await rm(root,{recursive:true,force:true});});
  const port = await new Promise((resolve,reject) => {
    let output='';
    const expiry=setTimeout(()=>reject(new Error('local Flow fixture startup timeout: '+output)),3500);
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/test-port:(\d+)/);
      if (match) {clearTimeout(expiry); resolve(Number(match[1]));}
    });
    child.once('error', error => {clearTimeout(expiry); reject(error);});
    child.once('exit', code => {clearTimeout(expiry); reject(new Error('local Flow fixture exited: '+code));});
  });
  const request = async (path, method='GET', body) => {
    const response=await fetch('http://127.0.0.1:'+port+'/v1/flow'+path,{
      method, headers:{'content-type':'application/json'}, body:JSON.stringify(body), signal:AbortSignal.timeout(3000),
    });
    return [response.status,await response.json()];
  };
  const store=new FlowStore({root});
  const task=await store.createTask({task_name:'verify release notes',task_type:'agent',metadata:{required_capabilities:['review']}});
  const dep=await store.createTask({task_name:'check prerequisites',task_type:'agent'});
  const dep2=await store.createTask({task_name:'check scope',task_type:'agent'});
  await Promise.all([store.addTaskDependency(task.id,dep.id),store.addTaskDependency(task.id,dep2.id)]);
  assert.deepEqual(new Set((await store.getTask(task.id)).depends_on),new Set([dep.id,dep2.id]));
  const a=await store.registerAgent({name:'Approved skill set A',agent_type:'kilo',capabilities:['review']});
  const b=await store.registerAgent({name:'Approved skill set B',agent_type:'kilo',capabilities:['review']});
  const wrong=await store.registerAgent({name:'Same type without review',agent_type:'kilo',capabilities:['coding']});
  const item='/tasks/'+task.id;
  const claim = agent => request(item+'/claim','POST',{agent_id:agent.id});
  for (const [status, body] of [
    await request(item,'PATCH',{status:'running',depends_on:[],assigned_agent:a.id}),
    await claim(a),
  ]) {
    assert.equal(status,409);
    assert.equal(body.error,'task_dependencies_blocked');
  }
  await Promise.all([dep,dep2].map(d=>store.updateTask(d.id,{status:'completed'})));
  const [forbidden,rejected]=await claim(wrong);
  assert.equal(forbidden,403);
  assert.equal(rejected.error,'task_capability_mismatch');
  assert.equal((await store.getTask(task.id)).attempts,0);
  const claims=await Promise.all([claim(a),claim(b)]);
  assert.equal(claims.filter(([status])=>status===200).length,1);
  assert.equal((await store.getTask(task.id)).attempts,1);
  assert.ok((await store.getTask(task.id)).claimed_at);

  const [status,body]=await request('/decompose?objective='+encodeURIComponent('Review game release notes; do not publish or ship'));
  assert.equal(status,200);
  assert.equal(body.release_handoff_required,true);
  const names=body.tasks.map(t=>t.task_name);
  assert.ok(['run-build','run-tests','review-output'].every(name=>names.includes(name)));
  assert.ok(!names.some(name=>/deploy|publish|ship/.test(name)));
  const [prepared,{project}]=await request('/projects','POST',{
    project_id:'scope-regression',objective:'Verify this game release before publishing',
  });
  assert.equal(prepared,201);
  assert.equal(project.release_handoff_required,true);
  assert.equal((await store.getExecution(project.execution_id)).input.release_handoff_required,true);
  for (const planned of project.tasks.slice(1)) {
    assert.ok(planned.depends_on.length > 0);
    assert.deepEqual((await store.getTask(planned.task_id)).depends_on,planned.depends_on);
  }
  const old=await store.createTask({task_name:'deploy-artifact',task_type:'agent',metadata:{planned:true}});
  const [held,holdBody]=await request('/tasks/'+old.id+'/claim','POST',{agent_id:a.id});
  assert.equal(held,409);
  assert.equal(holdBody.error,'task_release_handoff_required');
});

test('Flow dispatch observes registered capability, preassignment and running job array / cycle load', async t => {
  const root=await mkdtemp(join(tmpdir(),'tgg-flow-worker-scope-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const store=new FlowStore({root});
  const wrong=await store.registerAgent({name:'Matching type but wrong capability',agent_type:'kilo',capabilities:['not-review']});
  const busy=await store.registerAgent({name:'Loaded',agent_type:'kilo',capabilities:['review']});
  const free=await store.registerAgent({name:'Free',agent_type:'kilo',capabilities:['review']});
  // Simulate the registry snapshot reported by the already-running worker.
  await store.commitWrite(join(store.paths.agents,busy.id+'.json'),{...busy,current_jobs:['live-a','live-b']});
  const tasks=[];
  for(let i=0;i<3;i++) tasks.push(await store.createTask({
    task_type:'agent', task_name:'Review '+i, task_reference:'kilo',
    assigned_agent:i===2?busy.id:null, metadata:{required_capabilities:['review']},
  }));
  await exec(process.execPath,[worker,'--once'],{env:{...process.env,TGG_FLOW_ROOT:root}});
  const rows=await Promise.all(tasks.map(t=>store.getTask(t.id)));
  assert.deepEqual(rows.map(t=>t.assigned_agent),[free.id,free.id,busy.id]);
  assert.ok(rows.every(t=>t.status==='running' && t.assigned_agent!==wrong.id));
});
