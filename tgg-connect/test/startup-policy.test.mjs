import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile, spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {generateMasterToken} from '../master-token.mjs';
import {loadOperationWorkflowPolicy} from '../workflow-policy.mjs';

const execFileAsync = promisify(execFile);
const serverFile = fileURLToPath(new URL('../server.mjs', import.meta.url));

async function availablePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => socket.once('error', reject).listen(0, '127.0.0.1', resolve));
  const {port} = socket.address();
  await new Promise(resolve => socket.close(resolve));
  return port;
}

function health(port, host) {
  return new Promise((resolve, reject) => {
    const request = http.get({host:'127.0.0.1', port, path:'/health', headers:{host}}, response => {
      response.resume();
      resolve(response.statusCode);
    });
    request.once('error', reject);
  });
}

test('Compose preserves recovery by default and allows only the internal bridge host after opt-in',
  {skip:!process.env.TGG_CONNECT_COMPOSE_CONFIG}, async t => {
    const config = JSON.parse(await fs.readFile(process.env.TGG_CONNECT_COMPOSE_CONFIG, 'utf8'));
    const service = config.services['tgg-connect'];
    assert.equal(service.environment.TGG_SAFE_RECOVERY_MODE, 'true');
    assert.equal(service.environment.TGG_CONNECT_HOST, '0.0.0.0');
    assert.equal(service.environment.TGG_CONNECT_CONTAINER_BRIDGE, '1');
    assert.equal(service.ports.length, 1);
    assert.equal(service.ports[0].host_ip, '127.0.0.1');
    assert.equal(service.ports[0].target, 10050);

    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-connect-compose-'));
    t.after(() => fs.rm(temp, {recursive:true, force:true}));
    const port = await availablePort();
    const env = {
      ...process.env, ...service.environment, TGG_CONNECT_DATA:temp,
      TGG_CONNECT_PORT:String(port), TGG_CONNECT_TOKEN:generateMasterToken(),
    };
    delete env.TGG_CONNECT_WORKFLOW_POLICY_FILE;
    await assert.rejects(execFileAsync(process.execPath, [serverFile], {env,timeout:5000}),
      /non_loopback_bind_forbidden/);

    const child = spawn(process.execPath, [serverFile], {
      env:{...env,TGG_SAFE_RECOVERY_MODE:'false'},
      stdio:['ignore','ignore','pipe'],
    });
    const exited = new Promise(resolve => child.once('exit', resolve));
    t.after(async () => { if(child.exitCode===null)child.kill(); await exited; });
    let errors = '';
    child.stderr.on('data', chunk => errors += chunk);
    for (let attempt=0; attempt<100; attempt++) {
      if (child.exitCode!==null) assert.fail(errors);
      const status = await health(port,'tgg-connect:'+port).catch(()=>null);
      if (status!==null) {
        assert.equal(status,200);
        assert.equal(await health(port,'127.0.0.1:'+port),200);
        assert.equal(await health(port,'public.example'),403);
        return;
      }
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    assert.fail('container bridge did not start: '+errors);
});

test('Windows loads an owner-only policy and rejects inherited or shared access',
  {skip:process.platform!=='win32'}, async t => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-connect-policy-'));
    t.after(() => fs.rm(temp, {recursive:true,force:true}));
    const file = path.join(temp,'workflow policy.json');
    await fs.writeFile(file,'{}');
    await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    const powershell = path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
    const setAccess = shared => execFileAsync(powershell, ['-NoLogo','-NoProfile','-NonInteractive','-Command',String.raw`
$ErrorActionPreference = 'Stop'
$file = $env:TGG_CONNECT_TEST_POLICY_PATH
$owner = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
$acl = New-Object System.Security.AccessControl.FileSecurity
$acl.SetOwner($owner)
$acl.SetAccessRuleProtection($true,$false)
$acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($owner,'FullControl','Allow'))
if ($env:TGG_CONNECT_TEST_SHARED -eq '1') {
  $other = [System.Security.Principal.SecurityIdentifier]::new('S-1-1-0')
  $acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($other,'Read','Allow'))
}
[System.IO.File]::SetAccessControl($file,$acl)
`],{env:{...process.env,TGG_CONNECT_TEST_POLICY_PATH:file,TGG_CONNECT_TEST_SHARED:shared?'1':'0'},timeout:10000});
    await setAccess(false);
    assert.deepEqual(Object.keys(await loadOperationWorkflowPolicy(file)),[]);
    await setAccess(true);
    await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
});
