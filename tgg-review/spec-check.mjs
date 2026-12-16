import {digestSpec,checkSpec} from './spec-engine.mjs';
const LIMIT=512*1024;
try{
  const argv=process.argv.slice(2);
  if(argv[0]==='digest'?argv.length!==1:
    argv[0]!=='check'||(argv.length!==3&&argv.length!==4))throw Error('invalid-command');
  const chunks=[];let length=0;
  for await(const b of process.stdin){
    const chunk=Buffer.isBuffer(b)?b:Buffer.from(b);
    if((length+=chunk.length)>LIMIT)throw Error('input-limit');
    chunks.push(chunk);
  }
  let input;
  try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
  catch{throw Error('invalid-json');}
  const out=argv[0]==='digest'?{specSha256:digestSpec(input)}:
    checkSpec(input,{revision:argv[1],specSha256:argv[2],artifactSha256:argv[3]});
  process.stdout.write(JSON.stringify(out,null,2)+'\n');
  process.exitCode=out.status==='hold'?1:0;
}catch(e){
  const known=new Set(['invalid-command','input-limit','invalid-json','invalid-spec',
    'invalid-requirement','invalid-pinned-input','invalid-packet','invalid-evidence']);
  process.stderr.write('TGG Spec Check blocked: '+(known.has(e?.message)?e.message:'invalid-input')+'\n');
  process.exitCode=2;
}
