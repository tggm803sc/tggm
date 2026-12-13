// A guarded local adapter. Authentication must be supplied by the actual Builder host.
const ROUTES=Object.freeze({
  '/builder-api/scene-review':Object.freeze({upstream:'/api/builder/scene-review/',scope:'scene:review',limit:32768,schema:'tgg.ai-studio.builder-dry-review.v1',status:'preview_only'}),
  '/builder-api/scene-approval':Object.freeze({upstream:'/api/builder/scene-approval/',scope:'scene:approve',limit:1024,schema:'tgg.ai-studio.builder-approval.v1',status:'approved_for_local_builder_apply'}),
});
const HEX32=/^[a-f0-9]{32}$/;
const HEX64=/^[a-f0-9]{64}$/;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(k=>own(value,k));
const routeFor=path=>own(ROUTES,path)?ROUTES[path]:null;
export const isBuilderSceneRoute=path=>Boolean(routeFor(path));

function fixedOrigin(input){
  if(typeof input!=='string')return null;
  try{
    const url=new URL(input);
    return (url.protocol==='https:'||(url.protocol==='http:'&&url.hostname==='127.0.0.1'))&&url.origin===input?url.origin:null;
  }catch{return null;}
}

function json(res,status,value){
  const data=JSON.stringify(value);
  res.writeHead(status,{
    'content-type':'application/json; charset=utf-8',
    'cache-control':'no-store',
    'x-content-type-options':'nosniff',
    'content-length':Buffer.byteLength(data),
    connection:'close',
  });
  res.end(data);
}
const decline=(res,status,error)=>json(res,status,{ok:false,error});
function fail(status){return Object.assign(new Error('Invalid scene transport data'),{status});}

function parseBody(req,limit){
  const size=req.headers['content-length'];
  if(size!==undefined&&(!/^\d+$/.test(size)||Number(size)>limit)){
    req.resume();return Promise.reject(fail(413));
  }
  return new Promise((resolve,reject)=>{
    let count=0, chunks=[];
    const finish=(error,value)=>{
      clearTimeout(timer);
      req.off('data',onData);req.off('end',onEnd);req.off('error',onErr);req.off('aborted',onErr);
      if(error){req.resume();reject(error);}else resolve(value);
    };
    const onData=chunk=>{
      count+=chunk.length;
      if(count>limit){chunks=[];finish(fail(413));}else chunks.push(chunk);
    };
    const onEnd=()=>{try{finish(null,JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{finish(fail(400));}};
    const onErr=()=>finish(fail(400));
    const timer=setTimeout(()=>finish(fail(408)),5000);
    req.on('data',onData);req.once('end',onEnd);req.once('error',onErr);req.once('aborted',onErr);
  });
}

function valid(path,value){
  if(path.endsWith('scene-review')){
    return exact(value,['library','proposal'])&&object(value.library)&&
      exact(value.proposal,['assetId','expectedVersion','edits'])&&object(value.proposal.edits);
  }
  return exact(value,['reviewId','assetId','expectedVersion','baseProjectionSha256','candidateProjectionSha256','confirmed'])&&
    typeof value.reviewId==='string'&&HEX32.test(value.reviewId)&&typeof value.baseProjectionSha256==='string'&&HEX64.test(value.baseProjectionSha256)&&
    typeof value.candidateProjectionSha256==='string'&&HEX64.test(value.candidateProjectionSha256)&&value.confirmed===true;
}

const COMMON_RECEIPT=['schema','status','sourceFormat','reviewId','assetId','expectedVersion','baseProjectionSha256',
  'candidateProjectionSha256','changes','approvalGranted','filesChanged','modelInvoked'];
const CHANGE_FIELDS=new Set(['transform.lift','transform.scale','transform.rotateY','material.baseColor','material.roughness','material.metalness']);
const scalar=value=>typeof value==='string'&&value.length<=64||typeof value==='number'&&Number.isFinite(value);
function receiptMatches(route,receipt,value){
  const review=route.scope==='scene:review';
  if(!exact(receipt,review?[...COMMON_RECEIPT,'primitive']:COMMON_RECEIPT)||
    receipt.schema!==route.schema||receipt.status!==route.status||
    receipt.sourceFormat!=='tgg.world.builder.library.v1'||typeof receipt.reviewId!=='string'||!HEX32.test(receipt.reviewId)||
    typeof receipt.baseProjectionSha256!=='string'||!HEX64.test(receipt.baseProjectionSha256)||
    typeof receipt.candidateProjectionSha256!=='string'||!HEX64.test(receipt.candidateProjectionSha256)||
    receipt.filesChanged!==false||receipt.modelInvoked!==false||receipt.approvalGranted===review||
    !Array.isArray(receipt.changes)||receipt.changes.length>6||
    receipt.changes.some(row=>!exact(row,['field','before','after'])||!CHANGE_FIELDS.has(row.field)||!scalar(row.before)||!scalar(row.after)))return false;
  if(review)return receipt.approvalGranted===false&&typeof receipt.primitive==='string'&&receipt.primitive.length<=64&&
    receipt.assetId===value.proposal.assetId&&receipt.expectedVersion===value.proposal.expectedVersion;
  return receipt.approvalGranted===true&&['reviewId','assetId','expectedVersion','baseProjectionSha256','candidateProjectionSha256'].every(k=>receipt[k]===value[k]);
}

async function responseJson(response){
  if(!response.body||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''))throw fail(502);
  let bytes=0;
  const parts=[];
  for await(const chunk of response.body){
    bytes+=chunk.length;
    if(bytes>65536)throw fail(502);
    parts.push(chunk);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

// A host auth callback must validate its existing session and return a server-owned
// userId plus scopes. Never use an incoming role/identity header as the principal.
export function createBuilderSceneTransport({builderOrigin,aiStudioPort,aiStudioToken,authenticateBuilder}={}){
  const origin=fixedOrigin(builderOrigin);
  const port=Number(aiStudioPort);
  const configured=origin&&typeof authenticateBuilder==='function'&&
    /^[1-9]\d{0,4}$/.test(String(aiStudioPort))&&port<=65535&&
    typeof aiStudioToken==='string'&&/^[\x21-\x7e]{16,256}$/.test(aiStudioToken);

  return async function transport(req,res,pathname){
    const route=routeFor(pathname);
    if(!route)return false;
    if(req.method!=='POST'){decline(res,405,'scene_method_not_allowed');return true;}
    if(!configured){decline(res,503,'scene_transport_unavailable');return true;}
    if(req.url!==pathname||req.headers.origin!==origin||
      (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')){
      decline(res,403,'scene_origin_denied');return true;
    }
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')){
      decline(res,415,'scene_json_required');return true;
    }
    let principal,timer;
    try{
      principal=await Promise.race([
        authenticateBuilder(req),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(fail(503)),2500);}),
      ]);
    }catch{decline(res,503,'scene_authorization_unavailable');return true;}
    finally{clearTimeout(timer);}
    if(typeof principal?.userId!=='string'||!principal.userId.trim()){
      decline(res,401,'scene_authentication_required');return true;
    }
    if(!Array.isArray(principal.scopes)||!principal.scopes.includes(route.scope)){
      decline(res,403,'scene_permission_denied');return true;
    }
    let value;
    try{value=await parseBody(req,route.limit);}catch(error){
      decline(res,error.status||400,'scene_invalid_body');return true;
    }
    if(!valid(pathname,value)){decline(res,400,'scene_invalid_contract');return true;}
    try{
      const upstream=await fetch('http://127.0.0.1:'+port+route.upstream,{
        method:'POST',headers:{'content-type':'application/json','x-tgg-token':aiStudioToken},
        body:JSON.stringify(value),redirect:'error',signal:AbortSignal.timeout(3000),
      });
      if(!upstream.ok){
        await upstream.body?.cancel();
        const rejected=[400,409,410,422,429].includes(upstream.status);
        decline(res,rejected?upstream.status:502,rejected?'scene_review_rejected':'scene_upstream_unavailable');return true;
      }
      const receipt=await responseJson(upstream);
      if(!receiptMatches(route,receipt,value)){
        decline(res,502,'scene_upstream_receipt_invalid');return true;
      }
      json(res,200,receipt);return true;
    }catch{decline(res,502,'scene_upstream_unavailable');return true;}
  };
}
