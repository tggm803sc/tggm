import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {createDeployRuntime} from '../runtime.mjs';import {buildProject,resolveBuildCommand} from '../build.mjs';
test('builds an allowlisted project and publishes the resulting artifact',async()=>{const root=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-build-'));try{const work=path.join(root,'demo');const out=path.join(work,'dist');await fs.mkdir(work);await fs.writeFile(path.join(work,'build.mjs'),"import fs from 'node:fs/promises';import path from 'node:path';await fs.mkdir('dist',{recursive:true});await fs.writeFile(path.join('dist','index.html'),'<h1>built</h1>');");const runtime=createDeployRuntime({root:path.join(root,'store')});const result=await buildProject({projectId:'demo',workspaceRoot:root,projectsConfig:{projects:{demo:{enabled:true,workingDirectory:'demo',testCommand:[process.execPath,'-e',"console.log('test-pass')"],buildCommand:[process.execPath,'build.mjs'],artifactDirectory:'demo/dist'}}},runtime});assert.equal(result.ok,true);assert.equal(result.buildSteps.length,2);assert.deepEqual(result.buildSteps[0].command,[process.execPath,'-e',"console.log('test-pass')"]);assert.equal(await fs.readFile(path.join(await runtime.site('demo'),'index.html'),'utf8'),'<h1>built</h1>');}finally{await fs.rm(root,{recursive:true,force:true});}});
test('rejects unregistered projects and workspace path escapes',async()=>{const root=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-build-'));try{const runtime=createDeployRuntime({root:path.join(root,'store')});await assert.rejects(()=>buildProject({projectId:'unknown',workspaceRoot:root,projectsConfig:{projects:{}},runtime}),/not registered/i);await assert.rejects(()=>buildProject({projectId:'escape',workspaceRoot:root,projectsConfig:{projects:{escape:{enabled:true,workingDirectory:'..',buildCommand:[process.execPath,'-e',''],artifactDirectory:'out'}}},runtime}),/inside TGG_WORKSPACE_ROOT/i);}finally{await fs.rm(root,{recursive:true,force:true});}});

test('resolves npm through node without a shell on Windows hosts',()=>{
 const result=resolveBuildCommand(['npm','ci'],{platform:'win32',npmExecPath:'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js',nodePath:'C:\\Program Files\\nodejs\\node.exe'});
 assert.equal(result.executable,'C:\\Program Files\\nodejs\\node.exe');
 assert.deepEqual(result.args,['C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js','ci']);
 assert.throws(()=>resolveBuildCommand(['npm','ci'],{platform:'win32',npmExecPath:'',nodePath:'node.exe'}),/npm_execpath/i);
});

test('forwards only explicitly allowlisted build environment variables',async()=>{const root=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-build-env-'));const previous=process.env.TGG_TEST_ALLOWED;try{process.env.TGG_TEST_ALLOWED='visible';const work=path.join(root,'demo');await fs.mkdir(work);await fs.writeFile(path.join(work,'build.mjs'),"import fs from 'node:fs/promises';await fs.mkdir('dist',{recursive:true});await fs.writeFile('dist/env.txt',process.env.TGG_TEST_ALLOWED||'missing');");const runtime=createDeployRuntime({root:path.join(root,'store')});await buildProject({projectId:'demo',workspaceRoot:root,projectsConfig:{projects:{demo:{enabled:true,workingDirectory:'demo',buildCommand:[process.execPath,'build.mjs'],artifactDirectory:'demo/dist',environmentAllowlist:['TGG_TEST_ALLOWED']}}},runtime});assert.equal(await fs.readFile(path.join(await runtime.site('demo'),'env.txt'),'utf8'),'visible');}finally{if(previous===undefined)delete process.env.TGG_TEST_ALLOWED;else process.env.TGG_TEST_ALLOWED=previous;await fs.rm(root,{recursive:true,force:true});}});

test('preserves the active release when a required build artifact is missing or empty', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-build-artifact-'));
  try {
    const out = path.join(root, 'dist');
    await fs.mkdir(out);
    await fs.writeFile(path.join(out, 'index.html'), '<h1>Existing release</h1>');
    const runtime = createDeployRuntime({ root: path.join(root, 'store') });
    const { release } = await runtime.deploy({ project: 'demo', artifactPath: out });
    const project = {
      enabled: true,
      workingDirectory: '.',
      artifactDirectory: 'dist',
      buildCommand: [process.execPath, '-e', ''],
      requiredArtifacts: ['index.html', 'studio/index.html'],
    };
    const build = () => buildProject({
      projectId: 'demo', workspaceRoot: root, projectsConfig: { projects: { demo: project } }, runtime,
    });

    await assert.rejects(build, /Required build artifact.*studio/);
    await fs.mkdir(path.join(out, 'studio'));
    const studioEntry = path.join(out, 'studio', 'index.html');
    await fs.writeFile(studioEntry, '');
    await assert.rejects(build, /Required build artifact.*studio/);
    assert.equal((await runtime.status('demo')).current.releaseId, release.releaseId);

    await fs.writeFile(studioEntry, '<h1>Studio</h1>');
    const result = await build();
    assert.notEqual(result.deployment.releaseId, release.releaseId);
    assert.equal(await fs.readFile(path.join(await runtime.site('demo'), 'studio', 'index.html'), 'utf8'), '<h1>Studio</h1>');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
