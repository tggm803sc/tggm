import {createHash} from 'node:crypto';
import {lstat,realpath,open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {SEALED_FILES,SEALED_HEADER,SEALED_VALUE,SEALED_ROUTE,SEALED_RESPONSE,SEALED_LIMIT,parseSealedManifest,validateSealedFeed,digest} from '../game-studio/src/sealed-receipts-domain.mjs';
const sum=b=>createHash('sha256').update(b).digest('hex');
const samePath=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
async function checkedDir(path){
 const info=await lstat(path);
 if(!info.isDirectory()||info.isSymbolicLink()||!samePath(await realpath(path),path))throw Error('Package directory identity mismatch.');
}
async function readPinned(path,limit,expectedHash,expectedBytes=null){
 if(!digest(expectedHash))throw Error('Explicit SHA-256 pin required.');
 const info=await lstat(path);
 if(!info.isFile()||info.isSymbolicLink()||!samePath(await realpath(path),path)||info.size<=0||info.size>limit||expectedBytes!==null&&info.size!==expectedBytes)
  throw Error('Unsupported or changed package metadata file.');
 const handle=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW||0));
 try{
  const before=await handle.stat();
  if(!before.isFile()||before.size!==info.size||before.ino!==info.ino||before.dev!==info.dev)throw Error('Package metadata changed before read.');
  const buf=Buffer.alloc(before.size+1);
  let bytesRead=0;
  while(bytesRead<buf.length){const r=await handle.read(buf,bytesRead,buf.length-bytesRead,bytesRead);if(!r.bytesRead)break;bytesRead+=r.bytesRead;}
  const after=await handle.stat();
  if(bytesRead!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs||sum(buf.subarray(0,bytesRead))!==expectedHash)throw Error('Package metadata digest mismatch.');
  return buf.subarray(0,bytesRead);
 }finally{await handle.close();}
}
export function createSealedReviewProvider({packageRoot,manifestSha256,now=Date.now}){
 if(!digest(manifestSha256))throw Error('Exact manifest SHA-256 required.');
 const root=resolve(packageRoot),evidence=resolve(root,'evidence');
 if(dirname(evidence)!==root)throw Error('Invalid package root.');
 async function snapshot(){
  await checkedDir(root);await checkedDir(evidence);
  const manifest=parseSealedManifest((await readPinned(resolve(evidence,'review-receipts-manifest.json'),8192,manifestSha256)).toString('utf8'));
  if(!manifest)throw Error('Invalid sealed manifest.');
  const build=JSON.parse((await readPinned(resolve(root,'BUILD.json'),64*1024,manifest.buildSha256,manifest.buildBytes)).toString('utf8'));
  if(build.sourcePR!==manifest.sourcePR||build.commit!==manifest.packageCommit||build.runtimeBuiltFrom!==manifest.runtimeBuiltFrom||
    build.mode!=='family-house-qa'||build.qaSaveKey!=='tgg-world:qa:family-house:saves:v1'||build.regularSaveKey!=='tgg-world:saves:v1'||
    build.noInstall!==true||build.separatePreview!==true)throw Error('Sealed QA package identity mismatch.');
  const receipts=[];
  for(const item of manifest.receipts){
   // Slot filenames are constants; manifest never supplies a filesystem path.
   const path=resolve(evidence,SEALED_FILES[item.id]);
   const raw=(await readPinned(path,64*1024,item.sha256,item.bytes)).toString('utf8');
   if(!validateSealedFeed(raw,{sha:item.sha,sourcePR:manifest.sourcePR},now()))throw Error('Sealed receipt proof identity mismatch.');
   receipts.push({...item,raw});
  }
  const result={schema:SEALED_RESPONSE,manifestSha256,packageCommit:manifest.packageCommit,runtimeBuiltFrom:manifest.runtimeBuiltFrom,
   packageSha256:manifest.packageSha256,sourcePR:manifest.sourcePR,checkedAt:new Date(now()).toISOString(),receipts};
  if(Buffer.byteLength(JSON.stringify(result))>SEALED_LIMIT)throw Error('Sealed response too large.');
  return result;
 }
 return {snapshot};
}
export function isSealedReceiptRequest(req,origin){
 return req.method==='GET'&&req.url===SEALED_ROUTE&&req.headers['sec-fetch-site']==='same-origin'&&
  req.headers[SEALED_HEADER.toLowerCase()]===SEALED_VALUE&&(!req.headers.origin||req.headers.origin===origin)&&
  !req.headers.cookie&&!req.headers.authorization;
}
export async function sendSealedReceiptResponse(req,res,{provider,origin}){
 const deny=status=>{res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'});res.end('Unavailable');};
 if(!provider)return deny(404);
 if(!isSealedReceiptRequest(req,origin))return deny(403);
 try{
  const raw=JSON.stringify(await provider.snapshot());
  res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(raw),'Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'});
  res.end(raw);
 }catch{deny(409);}
}
