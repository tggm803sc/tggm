/** One original near-detail mobile human across a game session. Proxies do
 * not consume this lease; neither does a pending source-model fetch. */
export const NEAR_HUMAN_RANGE=8;
export const NEAR_HUMAN_LIMITS=Object.freeze({triangles:45000,meshes:8,mixers:1});
export function createNearHumanReservation(){
  let current=null;
  const revoke=()=>{
    const old=current;current=null;
    old?.onRevoke?.();
  };
  return {
    claim(id,distance,onRevoke){
      if(typeof id!=='string'||!id||!Number.isFinite(distance)||distance<0||distance>NEAR_HUMAN_RANGE||typeof onRevoke!=='function')return null;
      if(current?.id===id&&current.onRevoke===onRevoke){current.distance=distance;return current.token;}
      if(current&&(distance>current.distance||(distance===current.distance&&id>=current.id)))return null;
      revoke();
      const token=Object.freeze({id,nonce:Symbol(id)});
      current={id,distance,onRevoke,token,report:null};return token;
    },
    owns(token){return !!token&&current?.token===token;},
    publish(token,{triangles,meshes,mixers=1}={}){
      if(!token||current?.token!==token)return false;
      if(![triangles,meshes,mixers].every(Number.isInteger)||triangles<=0||meshes<=0||mixers!==1||
        triangles>NEAR_HUMAN_LIMITS.triangles||meshes>NEAR_HUMAN_LIMITS.meshes){revoke();return false;}
      current.report={triangles,meshes,mixers};return true;
    },
    release(token){if(token&&current?.token===token)revoke();},
    clear:revoke,
    snapshot:()=>({owner:current?.id??null,pending:!!current&&!current.report,actors:current?.report?1:0,
      triangles:current?.report?.triangles??0,meshes:current?.report?.meshes??0,mixers:current?.report?.mixers??0}),
  };
}

/** Lazy, independently owned clone. Revocation is synchronous: the old
 * licensed mesh is detached before any other group can show its clone.
 * Cached source model remains owned by the existing identity loader. */
export function createNearHumanVisual({root,id,reservation=createNearHumanReservation(),load,create,onRevoke=()=>{}}){
  let lease=null,visual=null,state='proxy',active=false,disposed=false,generation=0;
  const revoke=()=>{
    generation++;lease=null;active=false;
    visual?.dispose();visual=null;
    if(state!=='unavailable')state='proxy';
    onRevoke();
  };
  function release(){if(lease)reservation.release(lease);else if(visual)revoke();}
  function request(){
    const requestGeneration=++generation;state='loading';
    Promise.resolve().then(load).then(resource=>{
      if(disposed||generation!==requestGeneration||!reservation.owns(lease))return;
      visual=create(resource);visual.model.visible=false;root.add(visual.model);state='ready';
    }).catch(()=>{
      if(disposed||generation!==requestGeneration)return;
      state='unavailable';release();
    });
  }
  return {
    setReservation(next){if(disposed||lease||visual||state!=='proxy')throw Error('reservation already in use');reservation=next;},
    update(delta,pose,height,distance,eligible=true){
      if(disposed)return false;
      if(!eligible||state==='unavailable'){release();return false;}
      const next=reservation.claim(id,distance,revoke);
      if(!next){release();return false;}
      lease=next;
      if(state==='proxy')request();
      if(!visual)return false;
      const {triangles,meshes}=visual.snapshot();
      if(!reservation.publish(lease,{triangles,meshes,mixers:1}))return false;
      active=true;visual.model.visible=true;visual.update(delta,pose,height);return true;
    },
    animate(delta,pose,height){if(active&&visual&&reservation.owns(lease))visual.update(delta,pose,height);},
    dispose(){if(disposed)return;disposed=true;release();generation++;},
    snapshot:()=>({state,active,...(visual?.snapshot()||{})}),
  };
}
