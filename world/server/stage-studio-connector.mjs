// Isolated TGG Studio candidate. No existing preview, network settings or saves are changed.
import { createHash,randomBytes } from 'node:crypto';
import { mkdtemp,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { createTggServer } from './server/lib/tgg-server.mjs';
import { createStudioConnector } from './server/lib/studio-connector.mjs';
import { deployZip } from './server/lib/deploy-zip.mjs';

const root=fileURLToPath(new URL('./',import.meta.url));
const pinned='86833df3cbca48b2f881fc63c6cfcf029bc9e915735884b5ec0ac0bbb30886d5';
const expectedFiles=[["cli.mjs","fb2ba2a03752b01c0c921f0801c45a675efc3c05"],["panel.html","9ccd745826e798d8092c1dfa6ec2dcc2689b727b"],["lib/auth.mjs","1764c9c5021c880d142ba85a40f0f9a18abd2384"],["lib/backup.mjs","5ec738d02fe8477e52687c771235c7bb78fa02d7"],["lib/deploy-zip.mjs","7929283e8a0ae6bddcb225355986f3f421af6daf"],["lib/deploy.mjs","e97fe99c84b4d71d442e893c468a96a19fe70332"],["lib/local-coop-boundary.mjs","475acabe8d518007d57c656b601b123f91ef07d9"],["lib/lock.mjs","da4fd9134d4731dff88755daf91b380631fcc87e"],["lib/private-controller-relay.mjs","55600e4adce940cfbcdd770586d819dd55da7a1c"],["lib/storage.mjs","6f6af226efac6aa0760ef79e9ec2f3b24da4a656"],["lib/studio-connector.mjs","ee0f20ae529156cb9343c7004c9a7ce291896ab3"],["lib/tgg-server.mjs","b5b0e35a4dec674c9b1938b70f80087da5d52353"],["lib/zip.mjs","aecf21598553b61777de1567f4f3cac7c466ae7b"]];
const zipPath=join(root,'tgg-live-preview.zip');
const mode=process.argv[2]||'verify';
if(!['verify','serve'].includes(mode))throw Error('Use verify or serve.');
if(mode==='serve'&&(!process.stdin.isTTY||!process.stdout.isTTY))throw Error('Serve requires the Studio operator terminal.');
for(const [name,expected] of expectedFiles){
  const data=await readFile(join(root,'server',name));
  const got=createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
  if(got!==expected)throw Error('Server file digest mismatch: '+name);
}
const zip=await readFile(zipPath);
if(createHash('sha256').update(zip).digest('hex')!==pinned)throw Error('Game archive digest mismatch.');
const port=41859;
const appOrigin='http://127.0.0.1:'+port;
const connector=createStudioConnector({origin:appOrigin});
const dataDir=await mkdtemp(join(tmpdir(),'tgg-studio-private-qa-'));
let host,terminal;
async function clean(){
  connector.revoke();terminal?.close();await host?.close();
  await rm(dataDir,{recursive:true,force:true});
}
try{
  host=await createTggServer({dataDir,port,host:'127.0.0.1',appHost:'127.0.0.1:'+port,appOrigin,
    controlHost:'localhost:'+port,controlOrigin:'http://localhost:'+port,
    adminToken:randomBytes(24).toString('hex'),studioConnector:connector});
  await host.deploy.createApp({id:'studio',name:'Disposable Studio connector QA'});
  await deployZip({deploy:host.deploy,storage:host.storage,dataDir,appId:'studio',archive:zip,version:'connector-qa'});
  const room=appOrigin+'/apps/studio/game-studio/index.html';
  const controller=appOrigin+'/apps/studio/game-studio/truck-controller.html';
  for(const path of [room,controller]){
    const r=await fetch(path,{signal:AbortSignal.timeout(4000)});if(!r.ok)throw Error('Private page failed to load.');
    await r.text();
  }
  const unauthorized=await fetch(appOrigin+'/__tgg/controller/start',{method:'POST',
    headers:{origin:appOrigin,'sec-fetch-site':'same-origin','content-type':'application/json'},body:'{"mode":"vehicle"}',signal:AbortSignal.timeout(4000)});
  if(unauthorized.status!==401)throw Error('Unauthenticated pairing must be denied.');
  console.log('VERIFIED: exact Studio and controller pages, private pairing locked.');
  if(mode==='verify'){await clean();process.exit(0);}
  console.log('Disposable Studio: '+room+'#shared-test-room');
  console.log('Controller: '+controller);
  console.log('This is a separate loopback test. Your normal bookmark and game are unchanged.');
  console.log('Type pair for two one-use codes; revoke to close access; quit to stop.');
  terminal=createInterface({input:process.stdin,output:process.stdout});
  terminal.on('line',async line=>{
    const cmd=line.trim();
    if(cmd==='pair'){
      const {host,pad}=connector.issuePair();console.log('Game claim: '+host);console.log('Controller claim: '+pad);
    }else if(cmd==='revoke'){connector.revoke();console.log('Pairing revoked.');}
    else if(cmd==='quit'){await clean();process.exit(0);}
  });
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await clean();process.exit(0);});
}catch(e){await clean();console.error(e.message);process.exitCode=1;}
