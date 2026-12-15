// TGG Serve first slice: JSON proposals only. Never opens or applies a route.
const SCHEMA='tgg.private-studio-route-plan.v1';
const OBSERVATION_MS=300000;
const EXTERNAL_RESERVED=new Set([443,8443,10000]);
const LOCAL_RESERVED=new Set([10050,8789]);
const invalid=why=>{throw new Error('TGG_ROUTE_PLAN_INVALID: '+why);};
const port=n=>Number.isSafeInteger(n)&&n>=1&&n<=65535;
const time=n=>Number.isSafeInteger(n)&&n>0&&n<8_640_000_000_000_000;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&
  Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function ports(values){
  if(!Array.isArray(values)||values.length>128||!values.every(port)||new Set(values).size!==values.length) {
    invalid('expected a bounded list of unique numeric observed ports');
  }
  return [...values].sort((a,b)=>a-b);
}
function normalize(request,issuedAt){
  if(!time(issuedAt)||!exact(request,['app','origin','loopbackPort','seconds','inventory'])||request.app!=='disposable'){
    invalid('only the disposable Studio app is supported');
  }
  let url;
  try{if(typeof request.origin==='string'&&request.origin.length<=240)url=new URL(request.origin);}catch{/* checked below */}
  if(!url||url.origin!==request.origin||url.protocol!=='https:'||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){2,}ts\.net$/.test(url.hostname)){
    invalid('use an exact private .ts.net HTTPS origin without a path or credentials');
  }
  const httpsPort=Number(url.port),loopbackPort=request.loopbackPort;
  if(!port(httpsPort)||httpsPort<1024||EXTERNAL_RESERVED.has(httpsPort)){
    invalid('use a separate high HTTPS port; default and Funnel-capable ports are excluded');
  }
  if(!port(loopbackPort)||loopbackPort<1024||LOCAL_RESERVED.has(loopbackPort)||loopbackPort===httpsPort){
    invalid('use a separate high loopback port; existing Studio ports are reserved');
  }
  if(!Number.isSafeInteger(request.seconds)||request.seconds<30||request.seconds>300){
    invalid('choose a proposal window of 30 to 300 seconds');
  }
  const i=request.inventory;
  if(!exact(i,['source','observedAt','httpsPorts','loopbackPorts'])||i.source!=='operator-observation'||
      !time(i.observedAt)||i.observedAt>issuedAt||issuedAt-i.observedAt>=OBSERVATION_MS){
    invalid('provide recent read-only port observations; this does not establish access policy');
  }
  const httpsPorts=ports(i.httpsPorts),loopbackPorts=ports(i.loopbackPorts);
  if(httpsPorts.includes(httpsPort)||loopbackPorts.includes(loopbackPort)){
    invalid('a proposed port is occupied; existing routes are never overwritten');
  }
  return {app:'disposable',origin:url.origin,loopbackPort,seconds:request.seconds,
    inventory:{source:'operator-observation',observedAt:i.observedAt,httpsPorts,loopbackPorts}};
}

export function planPrivateStudioRoute(request,now=Date.now()){
  return {schema:SCHEMA,issuedAt:now,request:normalize(request,now)};
}
export function privateStudioRouteStatus(plan,now=Date.now()){
  if(!time(now)||!exact(plan,['schema','issuedAt','request'])||plan.schema!==SCHEMA||
    !time(plan.issuedAt)||plan.issuedAt>now)invalid('expected a proposal from tgg-serve plan');
  const r=normalize(plan.request,plan.issuedAt);
  const until=Math.min(plan.issuedAt+r.seconds*1000,r.inventory.observedAt+OBSERVATION_MS);
  return {
    state:now>=until?'proposal-expired':'proposal-only',proposedUntil:until,
    routeLive:false,accessVerified:false,publicAccess:'disabled',observedPortsOnly:true,
    transport:{type:'private-https-app-only',origin:r.origin,listenHost:'127.0.0.1',listenPort:r.loopbackPort},
    pages:{host:'/apps/disposable/game-studio/index.html',controller:'/apps/disposable/game-studio/truck-controller.html'},
    appAuth:'existing-scoped-one-time-studio-host-and-pad',manualGrantRequired:true,
    requirements:[
      'Independently verify only the approved phone and PC can reach the new port, including inherited rules.',
      'Obtain separate approval for one temporary private ingress; keep existing mappings intact.',
      'Keep management off the app origin. Verify exact Host, Origin and separate scoped claims.',
      'Arrange independent expiry cleanup before any live test.',
    ],
  };
}
export function privateStudioRouteRevokeRecipe(plan,now=Date.now()){
  const s=privateStudioRouteStatus(plan,now);
  return {state:'revoke-recipe-only',routeLive:false,settingsChanged:false,origin:s.transport.origin,steps:[
    'Use Take Back in the disposable game and stop the controller.',
    'Revoke both scoped sessions with the existing Studio connector.',
    'If a later test created ingress, remove only that temporary mapping and its separate loopback process.',
    'Confirm the existing routes are unchanged and the old controller cannot reconnect.',
  ]};
}
async function readProposal(input){
  const parts=[];let bytes=0;
  for await(const chunk of input){
    const part=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);
    bytes+=part.length;if(bytes>4096)invalid('proposal JSON exceeds 4096 bytes');parts.push(part);
  }
  try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{invalid('expected a JSON object on stdin');}
}
export async function runTggPrivateRouteCli(args,{
  input=process.stdin,write=console.log,now=Date.now,setFailure=()=>{process.exitCode=2;},
}={}){
  const [cmd,action,...extra]=args;
  if(cmd==='tgg-funnel'){
    write(JSON.stringify({state:'disabled',publicAccess:'disabled',routeLive:false,settingsChanged:false}));
    setFailure();return true;
  }
  if(cmd!=='tgg-serve')return false;
  if(extra.length||!['plan','status','revoke'].includes(action)||input.isTTY){
    invalid('pass JSON on stdin to plan, status or revoke; there is no apply command');
  }
  const document=await readProposal(input),clock=now();
  const result=action==='plan'?planPrivateStudioRoute(document,clock):
    action==='status'?privateStudioRouteStatus(document,clock):privateStudioRouteRevokeRecipe(document,clock);
  write(JSON.stringify(result,null,2));return true;
}
