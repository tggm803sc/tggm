/** Policy-only review for a selected disposable Game Studio canvas.
 * No capture, native/OS input, listener, execution callback or persistence.
 * The in-process host must independently authenticate every observation.
 */
export const SCOPE='tgg-disposable-game-control-v1';
export const MAX_LEASE_MS=30_000, FRAME_LIMIT_MS=700;
const ID=/^[A-Za-z0-9_-]{1,80}$/;
const KEYS=['windowId','roomId','sessionId','receiverId'];
const MODES=new Set(['view_only','game_input']);
const PULSES=new Set(['w','a','s','d',' ','e']); // strict subset of #853 game-only-commands.js
const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const identity=x=>record(x)&&KEYS.every(k=>typeof x[k]==='string'&&ID.test(x[k]));
const same=(a,b)=>identity(a)&&identity(b)&&KEYS.every(k=>a[k]===b[k]);
const idOf=x=>Object.freeze(Object.fromEntries(KEYS.map(k=>[k,x[k]])));
const targetValid=x=>identity(x)&&x.kind==='studio-shared-test-room'&&x.surface==='disposable-game-canvas'&&
  x.disposable===true&&x.isolatedSave===true&&x.protected===false&&x.visible===true&&x.focused===true;
const noNative=Object.freeze({nativeConnected:false,captureAvailable:false,inputAvailable:false,forwarded:false,screenBytesRetained:false});
function checked(verify,value){try{return verify(value)===true;}catch{return false;}}
export function createSelectedSessionPolicy({now=()=>performance.now(),random=()=>crypto.randomUUID(),verifyTarget,verifyReceiver,verifyGame}={}){
  if(![verifyTarget,verifyReceiver,verifyGame].every(fn=>typeof fn==='function'))throw new TypeError('Independent in-process proof verifiers required.');
  let target=null,selected=false,beat=-Infinity,frame=0,grant=null,reason='read-only-default';
  const issued=new Set();
  const fresh=()=>Boolean(target&&selected&&targetValid(target)&&now()-beat>=0&&now()-beat<FRAME_LIMIT_MS);
  function takeBack(why='take-back'){
    grant=null;reason=why;return true; // local state cleared before any future notification
  }
  function check(){
    if(grant&&(now()>=grant.expires||!fresh()||!same(target,grant.target)))takeBack(now()>=grant.expires?'expired':'stale-or-target-lost');
    return grant!==null;
  }
  function bind(descriptor,proof){
    if(!targetValid(descriptor)||!checked(verifyTarget,{purpose:'bind',descriptor,proof})){
      takeBack('target-unverified');target=null;selected=false;beat=-Infinity;frame=0;return false;
    }
    takeBack('target-selected-required');target=Object.freeze({...idOf(descriptor),kind:descriptor.kind,surface:descriptor.surface,
      disposable:true,isolatedSave:true,protected:false,visible:true,focused:true});
    selected=false;beat=-Infinity;frame=0;return true;
  }
  function select(chosen){
    check();
    if(!target||!same(target,chosen)||!targetValid(target))return false;
    takeBack('view-only-selected');selected=true;return true;
  }
  // No API route accepts this observation. Only an authenticated host adapter
  // may call it in process. For this draft that adapter is a synthetic fixture.
  function observe(observation,proof){
    if(!target||!selected||!record(observation)||!same(observation,target)||
       !checked(verifyTarget,{purpose:'observe',descriptor:observation,proof})){
      takeBack('host-unverified');selected=false;beat=-Infinity;return false;
    }
    check(); // an intervening stale interval cannot be repaired by a fresh observation
    const good=observation.visible===true&&observation.focused===true&&observation.protected===false&&
      Number.isSafeInteger(observation.frame)&&observation.frame>frame&&Number.isFinite(observation.observedAt)&&
      now()-observation.observedAt>=0&&now()-observation.observedAt<FRAME_LIMIT_MS;
    if(!good){takeBack(observation.protected?'protected-target':'focus-or-frame-lost');beat=-Infinity;selected=false;return false;}
    frame=observation.frame;beat=observation.observedAt;return true;
  }
  function allow({target:chosen,mode='view_only',leaseMs=MAX_LEASE_MS}={}){
    check();
    if(!fresh()||!same(target,chosen)||!MODES.has(mode)||!Number.isInteger(leaseMs)||leaseMs<1||leaseMs>MAX_LEASE_MS)return null;
    const grantId=random();
    if(typeof grantId!=='string'||!ID.test(grantId)||issued.has(grantId)||issued.size>=10000)return null;
    issued.add(grantId);
    takeBack('owner-consent-rehearsal');
    grant={grantId,target:idOf(target),mode,expires:now()+leaseMs,receiver:false,game:false,sequence:0};
    return Object.freeze({grantId,target:grant.target,mode,scope:SCOPE});
  }
  function confirm(which,ack,proof){
    if(!check()||!record(ack)||ack.grantId!==grant.grantId||ack.scope!==SCOPE||
      !same(ack.target,grant.target)||grant[which])return false;
    const verify=which==='receiver'?verifyReceiver:verifyGame;
    if(!checked(verify,{grantId:grant.grantId,target:grant.target,mode:grant.mode,proof}))return false;
    grant[which]=true;return true;
  }
  function ready(){return check()&&grant.receiver&&grant.game;}
  // Review-only typed action predicate. Even when eligible, never forwards a
  // game or OS input. No HTTP route exposes it. #853 remains authority later.
  function reviewPulse(value){
    const denied=()=>({policyEligible:false,...noNative});
    if(!ready()||grant.mode!=='game_input'||!record(value)||Object.keys(value).sort().join(',')!=='command,grantId,scope,sequence,target'||
      value.scope!==SCOPE||value.grantId!==grant.grantId||!same(value.target,grant.target)||
      !Number.isSafeInteger(value.sequence)||value.sequence!==grant.sequence+1||
      !record(value.command)||Object.keys(value.command).sort().join(',')!=='key,kind'||
      value.command.kind!=='pulse'||!PULSES.has(value.command.key))return denied();
    grant.sequence=value.sequence;
    return {policyEligible:true,...noNative}; // policy simulation only, no execution
  }
  function disconnect(why='disconnected'){takeBack(why);selected=false;target=null;beat=-Infinity;frame=0;}
  function status(){
    check();
    return {
      scope:SCOPE,kind:'synthetic_policy_review',defaultMode:'view_only',...noNative,
      state:grant?(grant.receiver&&grant.game?'simulated-acknowledged':'awaiting-synthetic-ack'):(selected?'view-only':'unselected'),
      target:selected&&target?idOf(target):null,reason,reviewReady:Boolean(grant&&grant.receiver&&grant.game),
      grant:grant?{grantId:grant.grantId,mode:grant.mode,receiverConfirmed:grant.receiver,gameConfirmed:grant.game,
       expiresInMs:Math.max(0,Math.ceil(grant.expires-now()))}:null,
    };
  }
  return Object.freeze({bind,select,observe,allow,confirmReceiver:(ack,proof)=>confirm('receiver',ack,proof),
    confirmGame:(ack,proof)=>confirm('game',ack,proof),reviewPulse,takeBack,disconnect,status});
}
