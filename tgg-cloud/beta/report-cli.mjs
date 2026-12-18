#!/usr/bin/env node
/** Reviewed reports only. Nothing leaves this machine without projects --confirm. */
import {readFile,stat,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {MAX_BETA_BODY_BYTES,normalizeBetaReport,sealBetaReport,verifyBetaReport,digestBetaReport} from './reports.mjs';

async function readBounded(file,limit=MAX_BETA_BODY_BYTES){
  if(!file)throw new TypeError('A file path is required');
  const statInfo=await stat(file);
  if(!statInfo.isFile()||statInfo.size>limit)throw new TypeError('Input must be a bounded regular file');
  const bytes=await readFile(file);
  if(bytes.length>limit)throw new TypeError('File exceeds the size limit');
  return bytes;
}
const readReport=async file=>normalizeBetaReport(JSON.parse((await readBounded(file)).toString('utf8')));
const safeProject=value=>{
  if(typeof value!=='string'||!/^[-a-z0-9][-.a-z0-9]{0,79}$/i.test(value))throw new TypeError('Invalid Projects ID');
  return value;
};
function localProjectsURL(value){
  const url=new URL(value);
  if(!['http:','https:'].includes(url.protocol)||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||
     url.username||url.password||url.search||url.hash||url.pathname!=='/')throw new TypeError('Use the loopback TGG Projects service origin');
  return new URL('/v1/assets',url);
}

export function issueDraft(input){
  const e=normalizeBetaReport(input),r=e.report;
  // Intentionally no free-text feedback, trace, image, clip, remote URLs or identity.
  return ['## TGG Playtest report',
    '',
    '- Build: '+(r.build||'not recorded'),
    '- Scene: '+(r.scene||'not recorded'),
    '- Viewport: '+(r.device.width&&r.device.height?r.device.width+'×'+r.device.height:'not recorded'),
    '- Average FPS: '+(r.metrics.fps??'not recorded'),
    '- Report SHA-256: '+digestBetaReport(e),
    '',
    'Add your reviewed summary, reproduction steps, and only the evidence you intend to share.',
  ].join('\n')+'\n';
}

export async function publishReviewedProjectsReport(input,{origin,projectId,token,publicKey,keyId,confirm=false,request=fetch}={}){
  if(confirm!==true)throw new TypeError('Projects export requires explicit confirmation');
  if(typeof token!=='string'||!token||token.length>1024||/[\x00-\x20\x7f]/.test(token))throw new TypeError('Projects service token is missing or invalid');
  const endpoint=localProjectsURL(origin);
  projectId=safeProject(projectId);
  const envelope=normalizeBetaReport(input);
  if(!verifyBetaReport(envelope,publicKey,keyId))throw new TypeError('Report must carry a trusted signature');
  const digest=digestBetaReport(envelope);
  const payload={project_id:projectId,source_service:'tgg-beta-studio',source_id:digest,type:'beta-report',
    title:'TGG Beta Report '+envelope.report.id,status:'saved',
    // Projects' existing asset listing can be readable on the service network.
    // Register a verifiable pointer to the operator's signed file, not audio,
    // screenshots, free text, or the input trace.
    metadata:{schema:envelope.schema,sha256:digest,report_id:envelope.report.id,
      build:envelope.report.build,scene:envelope.report.scene,signature:envelope.signature}};
  const body=JSON.stringify(payload);
  if(Buffer.byteLength(body)>MAX_BETA_BODY_BYTES+4096)throw new TypeError('Projects payload exceeds the size ceiling');
  const response=await request(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{
    'Content-Type':'application/json',Authorization:'Bearer '+token,
  },body});
  if(!response.ok)throw new Error('Projects declined the report (HTTP '+response.status+')');
  const result=await response.json();
  if(result?.ok!==true||!result.asset?.id)throw new Error('Projects did not return a saved asset receipt');
  return {assetId:result.asset.id,digest};
}

async function command(args,env=process.env){
  const [op,input,third,fourth]=args;
  if(op==='seal'&&third&&args.length===3){
    const e=await readReport(input);
    const signed=sealBetaReport(e,{keyId:env.TGG_BETA_REPORT_KEY_ID,privateKey:await readBounded(env.TGG_BETA_REPORT_KEY_FILE,16384)});
    await writeFile(third,JSON.stringify(signed,null,2)+'\n',{flag:'wx',mode:0o600});
    console.log('Sealed report:',digestBetaReport(signed));
  }else if(op==='verify'&&args.length===2){
    const e=await readReport(input);
    if(!verifyBetaReport(e,await readBounded(env.TGG_BETA_REPORT_PUBLIC_KEY_FILE,16384),env.TGG_BETA_REPORT_KEY_ID))throw new Error('Report signature is not trusted');
    console.log('Verified report:',digestBetaReport(e));
  }else if(op==='issue-draft'&&third&&args.length===3){
    await writeFile(third,issueDraft(await readReport(input)),{flag:'wx',mode:0o600});
    console.log('Wrote local issue draft; nothing was posted.');
  }else if(op==='projects'&&third&&fourth==='--confirm'&&args.length===4){
    const e=await readReport(input);
    const receipt=await publishReviewedProjectsReport(e,{
      confirm:true,origin:env.TGG_PROJECTS_URL,token:env.TGG_PROJECTS_INTERNAL_TOKEN,projectId:third,
      publicKey:await readBounded(env.TGG_BETA_REPORT_PUBLIC_KEY_FILE,16384),keyId:env.TGG_BETA_REPORT_KEY_ID,
    });
    console.log(JSON.stringify(receipt));
  }else{
    throw new Error('Usage: report-cli.mjs seal <input.json> <output.json> | verify <input.json> | issue-draft <input.json> <draft.md> | projects <input.json> <project-id> --confirm');
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  command(process.argv.slice(2)).catch(error=>{console.error('TGG Beta:',error.message);process.exitCode=1;});
}
