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
    assert.equal(service.environment.TGG_CONNECT_ALLOW_NON_LOOPBACK, '0');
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
    // Recovery exit alone must not turn a bridge flag into wildcard-bind permission.
    await assert.rejects(execFileAsync(process.execPath, [serverFile], {
      env:{...env,TGG_SAFE_RECOVERY_MODE:'false'},timeout:5000,
    }),/non_loopback_bind_forbidden/);

    const child = spawn(process.execPath, [serverFile], {
      env:{...env,TGG_SAFE_RECOVERY_MODE:'false',TGG_CONNECT_ALLOW_NON_LOOPBACK:'1'},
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

test('Wildcard bridge flag still requires explicit non-loopback opt-in on every OS', async t => {
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-bind-'));
  t.after(()=>fs.rm(temp,{recursive:true,force:true}));
  const env={...process.env,TGG_CONNECT_HOST:'0.0.0.0',TGG_CONNECT_PORT:String(await availablePort()),
    TGG_CONNECT_CONTAINER_BRIDGE:'1',TGG_CONNECT_ALLOW_NON_LOOPBACK:'0',
    TGG_SAFE_RECOVERY_MODE:'false',TGG_CONNECT_TOKEN:generateMasterToken(),TGG_CONNECT_DATA:temp};
  delete env.TGG_CONNECT_WORKFLOW_POLICY_FILE;
  await assert.rejects(execFileAsync(process.execPath,[serverFile],{env,timeout:5000}),
    /non_loopback_bind_forbidden/);
});

test('Policy loader rejects path replacement between lstat and opening the file', async t => {
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-swap-'));
  t.after(()=>fs.rm(temp,{recursive:true,force:true}));
  const file=path.join(temp,'policy.json');
  const replacement=path.join(temp,'replacement.json');
  await fs.writeFile(file,'{}',{mode:0o600});
  await fs.writeFile(replacement,'[]',{mode:0o600});
  const originalOpen=fs.open;
  let swapped=false;
  fs.open=async function(openPath,...args){
    if(openPath===file&&!swapped){
      swapped=true;
      await fs.unlink(file);
      await fs.rename(replacement,file);
    }
    return originalOpen.call(fs,openPath,...args);
  };
  try{
    await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
  }finally{fs.open=originalOpen;}
  assert.equal(swapped,true);
});

test('Reject post-open policy-path replacement after a completed read on POSIX',
  {skip:process.platform==='win32'}, async t => {
    const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-postread-'));
    t.after(()=>fs.rm(temp,{recursive:true,force:true}));
    const file=path.join(temp,'policy.json');
    const replacement=path.join(temp,'replacement.json');
    await fs.writeFile(file,'{}',{mode:0o600});
    await fs.writeFile(replacement,'{}',{mode:0o600});
    const originalOpen=fs.open;
    let replaced=false;
    fs.open=async function(target,...args){
      const handle=await originalOpen.call(fs,target,...args);
      if(target===file){
        const originalRead=handle.readFile.bind(handle);
        handle.readFile=async (...options)=>{
          const text=await originalRead(...options);
          await fs.rename(replacement,file); // open handle still refers to original file
          replaced=true;
          return text;
        };
      }
      return handle;
    };
    try{
      await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    }finally{fs.open=originalOpen;}
    assert.equal(replaced,true,'the target path was replaced after reading the original handle');
  });

test('Reject symlinked parent directory components on POSIX',
  {skip:process.platform==='win32'}, async t => {
    const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-symlink-'));
    t.after(()=>fs.rm(temp,{recursive:true,force:true}));
    const real=path.join(temp,'private');
    const alias=path.join(temp,'alias');
    await fs.mkdir(real,{mode:0o700});
    await fs.writeFile(path.join(real,'policy.json'),'{}',{mode:0o600});
    await fs.symlink(real,alias,'dir');
    await assert.rejects(loadOperationWorkflowPolicy(path.join(alias,'policy.json')),
      /unsafe_workflow_policy_file/);
  });

test('POSIX policy containing directory rejects group/world write bits, including sticky',
  {skip:process.platform==='win32'}, async t => {
    const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-parent-mode-'));
    t.after(()=>fs.rm(temp,{recursive:true,force:true}));
    const file=path.join(temp,'policy.json');
    await fs.writeFile(file,'{}',{mode:0o600});
    assert.deepEqual(Object.keys(await loadOperationWorkflowPolicy(file)),[]);
    for(const unsafeMode of [0o770,0o707,0o1777]){
      await fs.chmod(temp,unsafeMode);
      await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/,
        'unsafe immediate directory mode '+unsafeMode.toString(8)+' must be rejected');
    }
    await fs.chmod(temp,0o700);
    assert.deepEqual(Object.keys(await loadOperationWorkflowPolicy(file)),[]);
  });

test('POSIX policy rejects a group/world-writable ancestor even if its private child is safe',
  {skip:process.platform==='win32'}, async t => {
    const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-ancestor-mode-'));
    t.after(()=>fs.rm(temp,{recursive:true,force:true}));
    const privateDir=path.join(temp,'private');
    await fs.mkdir(privateDir,{mode:0o700});
    const file=path.join(privateDir,'policy.json');
    await fs.writeFile(file,'{}',{mode:0o600});
    assert.deepEqual(Object.keys(await loadOperationWorkflowPolicy(file)),[]);
    await fs.chmod(temp,0o777);
    await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    await fs.chmod(temp,0o700);
    assert.deepEqual(Object.keys(await loadOperationWorkflowPolicy(file)),[]);
  });

test('POSIX policy rejects a directory owned by an untrusted uid',
  {skip:process.platform==='win32'}, async t => {
    const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-ancestor-owner-'));
    t.after(()=>fs.rm(temp,{recursive:true,force:true}));
    const privateDir=path.join(temp,'private');
    await fs.mkdir(privateDir,{mode:0o700});
    const file=path.join(privateDir,'policy.json');
    await fs.writeFile(file,'{}',{mode:0o600});
    const lstat=fs.lstat;
    let modified=false;
    fs.lstat=async function(candidate,...args){
      const stat=await lstat.call(fs,candidate,...args);
      if(candidate===privateDir){
        assert.equal(typeof stat.uid,'bigint');
        stat.uid=BigInt(process.geteuid())+1n;
        modified=true;
      }
      return stat;
    };
    try{
      await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    }finally{fs.lstat=lstat;}
    assert.equal(modified,true,'test injected a foreign parent owner');
  });

test('POSIX policy refuses a parent permission change after opening its checked file',
  {skip:process.platform==='win32'}, async t => {
    const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-parent-race-'));
    t.after(()=>fs.rm(temp,{recursive:true,force:true}));
    const file=path.join(temp,'policy.json');
    await fs.writeFile(file,'{}',{mode:0o600});
    const open=fs.open;
    let changed=false;
    fs.open=async function(candidate,...args){
      const handle=await open.call(fs,candidate,...args);
      if(candidate===file&&!changed){
        await fs.chmod(temp,0o777);
        changed=true;
      }
      return handle;
    };
    try{
      await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    }finally{fs.open=open;}
    assert.equal(changed,true,'fixture changed parent permissions after the open');
  });

test('POSIX rejects foreign-owned mode-0600 policy inside a private mode-0700 directory',
  {skip:process.platform==='win32'}, async t => {
    const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-foreign-file-'));
    t.after(()=>fs.rm(temp,{recursive:true,force:true}));
    const privateDir=path.join(temp,'private');
    await fs.mkdir(privateDir,{mode:0o700});
    const file=path.join(privateDir,'policy.json');
    await fs.writeFile(file,'{}',{mode:0o600});
    assert.equal((await fs.lstat(privateDir,{bigint:true})).mode&0o077n,0n);
    const original=await fs.lstat(file,{bigint:true});
    assert.equal(original.mode&0o077n,0n,'file permissions really are private');
    assert.equal(original.uid,BigInt(process.geteuid()),'owner-only positive fixture');
    assert.deepEqual(Object.keys(await loadOperationWorkflowPolicy(file)),[]);
    const lstat=fs.lstat;
    let simulated=false;
    fs.lstat=async function(target,...args){
      const stat=await lstat.call(fs,target,...args);
      if(target===file){
        assert.equal(typeof stat.uid,'bigint');
        stat.uid=BigInt(process.geteuid())+1n;
        simulated=true;
      }
      return stat;
    };
    try{
      await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    }finally{fs.lstat=lstat;}
    assert.equal(simulated,true,'foreign file UID was injected without changing its 0600 mode');
    assert.deepEqual(Object.keys(await loadOperationWorkflowPolicy(file)),[],
      'the original relay-owned file remains accepted after restoring real stat');
  });

test('POSIX rechecks file ownership after reading an already opened handle',
  {skip:process.platform==='win32'}, async t => {
    const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-file-owner-race-'));
    t.after(()=>fs.rm(temp,{recursive:true,force:true}));
    const file=path.join(temp,'policy.json');
    await fs.writeFile(file,'{}',{mode:0o600});
    const open=fs.open;
    let readCompleted=false;
    let ownerChanged=false;
    fs.open=async function(target,...args){
      const handle=await open.call(fs,target,...args);
      if(target===file){
        const read=handle.readFile.bind(handle);
        const stat=handle.stat.bind(handle);
        handle.readFile=async (...options)=>{
          const contents=await read(...options);
          readCompleted=true;
          return contents;
        };
        handle.stat=async (...options)=>{
          const result=await stat(...options);
          if(readCompleted){
            assert.equal(typeof result.uid,'bigint');
            result.uid=BigInt(process.geteuid())+1n;
            ownerChanged=true;
          }
          return result;
        };
      }
      return handle;
    };
    try{
      await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    }finally{fs.open=open;}
    assert.equal(readCompleted,true,'file was read using its open handle');
    assert.equal(ownerChanged,true,'post-read stat reported a foreign UID');
  });

test('Windows loads an owner-only policy and rejects inherited or shared access',
  {skip:process.platform!=='win32'}, async t => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-connect-policy-'));
    t.after(() => fs.rm(temp, {recursive:true,force:true}));
    const privateDir=path.join(temp,'private');
    await fs.mkdir(privateDir);
    const file = path.join(privateDir,'workflow policy.json');
    await fs.writeFile(file,'{}');
    await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    const powershell = path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
    const setAccess = ({sharedFile=false,sharedDirectory=false,inheritedDirectory=false,unsafeAncestor=false}={}) => execFileAsync(powershell, ['-NoLogo','-NoProfile','-NonInteractive','-Command',String.raw`
$ErrorActionPreference = 'Stop'
$file = $env:TGG_CONNECT_TEST_POLICY_PATH
$directory = [System.IO.Path]::GetDirectoryName($file)
$owner = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
$dirAcl = New-Object System.Security.AccessControl.DirectorySecurity
$dirAcl.SetOwner($owner)
$dirAcl.SetAccessRuleProtection($true,$false)
$dirAcl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($owner,'FullControl','ContainerInherit, ObjectInherit','None','Allow'))
if ($env:TGG_CONNECT_TEST_SHARED_DIRECTORY -eq '1') {
  $everyone = [System.Security.Principal.SecurityIdentifier]::new('S-1-1-0')
  $dirAcl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($everyone,'Modify','Allow'))
}
[System.IO.Directory]::SetAccessControl($directory,$dirAcl)
if ($env:TGG_CONNECT_TEST_INHERITED_DIRECTORY -eq '1') {
  $dirAcl.SetAccessRuleProtection($false,$true)
  [System.IO.Directory]::SetAccessControl($directory,$dirAcl)
}
$acl = New-Object System.Security.AccessControl.FileSecurity
$acl.SetOwner($owner)
$acl.SetAccessRuleProtection($true,$false)
$acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($owner,'FullControl','Allow'))
if ($env:TGG_CONNECT_TEST_SHARED_FILE -eq '1') {
  $other = [System.Security.Principal.SecurityIdentifier]::new('S-1-1-0')
  $acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($other,'Read','Allow'))
}
[System.IO.File]::SetAccessControl($file,$acl)
if ($env:TGG_CONNECT_TEST_UNSAFE_ANCESTOR -eq '1') {
  $ancestor = [System.IO.Path]::GetDirectoryName($directory)
  $ancestorAcl = [System.IO.Directory]::GetAccessControl($ancestor)
  $other = [System.Security.Principal.SecurityIdentifier]::new('S-1-1-0')
  $badRights = [System.Security.AccessControl.FileSystemRights]::DeleteSubdirectoriesAndFiles -bor
    [System.Security.AccessControl.FileSystemRights]::ChangePermissions
  $ancestorAcl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($other,$badRights,'Allow'))
  [System.IO.Directory]::SetAccessControl($ancestor,$ancestorAcl)
}
`],{env:{...process.env,TGG_CONNECT_TEST_POLICY_PATH:file,
      TGG_CONNECT_TEST_SHARED_FILE:sharedFile?'1':'0',
      TGG_CONNECT_TEST_SHARED_DIRECTORY:sharedDirectory?'1':'0',
      TGG_CONNECT_TEST_INHERITED_DIRECTORY:inheritedDirectory?'1':'0',
      TGG_CONNECT_TEST_UNSAFE_ANCESTOR:unsafeAncestor?'1':'0'},timeout:10000});
    await setAccess();
    try{
      assert.deepEqual(Object.keys(await loadOperationWorkflowPolicy(file)),[]);
    }catch(error){
      // Diagnostic only on a failed fixture: execute the same read-only ACL
      // check to reveal which ancestor or PowerShell expression was rejected.
      const source=await fs.readFile(fileURLToPath(new URL('../workflow-policy.mjs',import.meta.url)),'utf8');
      const aclScript=source.match(/const WINDOWS_POLICY_ACL=String\.raw`([\s\S]*?)`;/)?.[1];
      if(aclScript){
        try{
          const diagnosticScript=aclScript.replace("throw 'An ancestor directory has an untrusted owner.'",
            "throw ('An ancestor directory has an untrusted owner: '+$directory+' owner SID '+$dirOwner)");
          await execFileAsync(powershell,['-NoLogo','-NoProfile','-NonInteractive','-Command',diagnosticScript],{
            env:{...process.env,TGG_CONNECT_ACL_POLICY_PATH:file},timeout:10000
          });
        }catch(diagnostic){
          console.error('Windows ACL fixture rejection:',String(diagnostic.stderr||diagnostic.message).slice(0,1500));
        }
      }
      throw error;
    }
    // A junction aliases an otherwise valid owner-only directory and must be
    // rejected as a reparse-point path component, not due to a weak file ACL.
    await t.test('reject Windows junction/reparse-point parent directory', async () => {
      const junction=path.join(temp,'junction');
      await fs.symlink(privateDir,junction,'junction');
      await assert.rejects(loadOperationWorkflowPolicy(path.join(junction,'workflow policy.json')),
        /unsafe_workflow_policy_file/);
    });
    // Windows can retain a read-open file handle, so emulate the post-read
    // pathname replacement through an alternate 64-bit inode reported by
    // the final lstat. The loader must still reject the stale path identity.
    await t.test('reject simulated post-read Windows pathname replacement', async () => {
      const originalOpen=fs.open;
      const originalLstat=fs.lstat;
      let afterRead=false;
      fs.open=async function(target,...args){
        const handle=await originalOpen.call(fs,target,...args);
        if(target===file){
          const read=handle.readFile.bind(handle);
          handle.readFile=async (...options)=>{
            const result=await read(...options);
            afterRead=true;
            return result;
          };
        }
        return handle;
      };
      fs.lstat=async function(target,...args){
        const stat=await originalLstat.call(fs,target,...args);
        if(target===file&&afterRead){
          assert.equal(typeof stat.ino,'bigint');
          stat.ino+=(2n**53n)+1n;
        }
        return stat;
      };
      try{
        await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
      }finally{fs.open=originalOpen;fs.lstat=originalLstat;}
      assert.equal(afterRead,true,'valid-ACL file was read before identity swap was detected');
    });
    await setAccess({sharedFile:true});
    await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    await setAccess({sharedDirectory:true});
    await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    await setAccess({inheritedDirectory:true});
    await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    await t.test('reject non-owner ancestor delete and ACL-change grants', async () => {
      await setAccess({unsafeAncestor:true}); // resets file/containing directory first
      await assert.rejects(loadOperationWorkflowPolicy(file),/unsafe_workflow_policy_file/);
    });
});
