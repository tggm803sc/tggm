/**
 * Launch the actual Connect-hosted app in a separate, explicit local data root.
 * No API key needed: the unused Connect master is generated internally.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {fileURLToPath} from 'node:url';
const args=process.argv.slice(2);
if(args.includes('--help')||args.length===0){
  console.log('Usage: node tgg-connect/skydrive/launch.mjs --data <dedicated local directory> [--port 10052]');
  console.log('Choose a directory on a healthy drive. You will be prompted for a local unlock phrase (16+ ASCII characters).');
  process.exit(0);
}
function value(flag){const i=args.indexOf(flag);return i<0?null:args[i+1];}
const data=value('--data'),port=Number(value('--port')||10052);
if(!data||data.startsWith('--')||!Number.isInteger(port)||port<1024||port>65535)throw Error('invalid_launch_options');
const root=path.resolve(data);
let password=process.env.TGG_SKYDRIVE_PASSWORD;
if(!password){
  if(!process.stdin.isTTY)throw Error('interactive_local_unlock_phrase_required');
  // Suppress echo and do not retain in readline history.
  let muted=false;
  const output=new Writable({write(chunk,encoding,callback){if(!muted)process.stdout.write(chunk,encoding);callback();}});
  const rl=createInterface({input:process.stdin,output,terminal:true,historySize:0});
  try{
    process.stdout.write('Choose local unlock phrase (16+ ASCII characters): ');muted=true;
    password=await rl.question('');process.stdout.write('\nConfirm phrase: ');
    const confirm=await rl.question('');process.stdout.write('\n');
    if(password!==confirm)throw Error('unlock_phrase_mismatch');
  }finally{rl.close();muted=false;}
}
if(!/^[\x21-\x7e](?:[\x20-\x7e]{14,254})[\x21-\x7e]$/.test(password))throw Error('unlock_phrase_must_be_16_to_256_ASCII_characters');
const env={...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),TGG_CONNECT_DATA:root,
  TGG_CONNECT_TOKEN:crypto.randomBytes(48).toString('hex'),TGG_SKYDRIVE_PASSWORD:password};
console.log('Starting private TGG SkyDrive at http://127.0.0.1:'+port+'/skydrive/');
console.log('Use the same local unlock phrase in the app. No remote listening or account setup.');
const child=spawn(process.execPath,[fileURLToPath(new URL('../server.mjs',import.meta.url))],{env,stdio:'inherit'});
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>child.kill(sig));
child.on('error',()=>{console.error('SkyDrive server failed to start.');process.exitCode=1;});
child.on('exit',(code,signal)=>{process.exitCode=code??(signal?0:1);});
