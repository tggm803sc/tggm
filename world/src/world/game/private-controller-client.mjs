// Opt-in private controller clients. All requests are fixed same-origin game
// input and use an existing authenticated session. No localStorage or tokens.
const PREFIX='/__tgg/controller/';
const PAIR=/^[a-f0-9]{32}$/;
const CODE=/^[a-f0-9]{20}$/;
const DIRECTIONS=new Set(['north','south','west','east','neutral']);
const neutral=()=>({direction:'neutral',interact:false});
function inputError(code){return Object.assign(Error(code),{code});}
async function call(op,body,fetchImpl){
  const response=await fetchImpl(PREFIX+op,{method:'POST',credentials:'same-origin',
    headers:{'content-type':'application/json'},redirect:'error',
    signal:AbortSignal.timeout(1500),body:JSON.stringify(body)});
  if(!response.ok)throw inputError(response.status===429?'controller_busy':'controller_unavailable');
  const value=await response.json();
  if(value?.ok!==true)throw inputError('controller_unavailable');
  return value;
}

export function createControllerHostClient({fetchImpl=globalThis.fetch,now=Date.now}={}){
  let id=null, latest=neutral(), lastAt=0, pulseAt=0, inFlight=false, generation=0;
  return Object.freeze({
    async start(){
      if(id)throw inputError('controller_already_started');
      const started=await call('start',{},fetchImpl);
      if(typeof started.pairId!=='string'||!PAIR.test(started.pairId)||typeof started.code!=='string'||
        !CODE.test(started.code)||!Number.isSafeInteger(started.expiresAt))throw inputError('controller_unavailable');
      id=started.pairId;generation++;
      return {code:started.code,expiresAt:started.expiresAt};
    },
    async poll(){
      if(!id||inFlight)return false;
      const epoch=generation;
      inFlight=true;
      try{
        const result=await call('poll',{pairId:id},fetchImpl);
        if(epoch!==generation)return false;
        if(result.paired!==true){latest=neutral();lastAt=0;pulseAt=0;return false;}
        if(!DIRECTIONS.has(result.direction)||typeof result.interact!=='boolean')throw inputError('controller_unavailable');
        if(result.interact)pulseAt=now()+250;
        latest={direction:result.direction,interact:false};
        // The server never extends a pair past ten minutes. Its authenticated
        // result is authoritative; this client only keeps a fresh brief sample.
        lastAt=now();return true;
      }catch(error){
        if(epoch===generation){latest=neutral();lastAt=0;pulseAt=0;}
        throw error;
      }finally{inFlight=false;}
    },
    sample(){
      if(!id||lastAt+250<=now()){latest=neutral();return neutral();}
      const state={...latest,interact:pulseAt>now()};pulseAt=0;return state;
    },
    async stop(){
      const prior=id;
      id=null;latest=neutral();lastAt=0;pulseAt=0;generation++;
      if(prior)await call('stop',{pairId:prior},fetchImpl);
    },
  });
}

export function createControllerPadClient({fetchImpl=globalThis.fetch}={}){
  let id=null, seq=0, inFlight=false;
  return Object.freeze({
    async join(code){
      if(id)throw inputError('controller_already_paired');
      if(typeof code!=='string'||!CODE.test(code))throw inputError('controller_invalid_code');
      const joined=await call('join',{code},fetchImpl);
      if(typeof joined.pairId!=='string'||!PAIR.test(joined.pairId))throw inputError('controller_unavailable');
      id=joined.pairId;seq=0;return {expiresAt:joined.expiresAt};
    },
    async send(direction,interact=false){
      if(!id||inFlight)return false;
      if(!DIRECTIONS.has(direction)||typeof interact!=='boolean')throw inputError('controller_invalid_input');
      inFlight=true;
      try{
        const answer=await call('input',{pairId:id,seq:++seq,direction,interact},fetchImpl);
        return answer.accepted===true;
      }catch(error){
        if(error.code!=='controller_busy')id=null;
        throw error;
      }finally{inFlight=false;}
    },
    clear(){id=null;},
  });
}
