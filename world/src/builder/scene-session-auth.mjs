// The provider is an already authenticated host-session lookup, not a parser
// for untrusted identity/role headers. This module does not issue any session.
const SCOPES=new Set(['scene:review','scene:approve']);

export function createBuilderSceneSessionAuthenticator({readVerifiedSession,grants,now=Date.now}={}){
  const scopeById=new Map();
  const configured=typeof readVerifiedSession==='function'&&typeof now==='function'&&grants instanceof Map;
  if(configured){
    for(const [id,scopes] of grants){
      if(typeof id!=='string'||!id.trim()||id.length>200||!Array.isArray(scopes))continue;
      scopeById.set(id,Object.freeze([...new Set(scopes.filter(scope=>SCOPES.has(scope)))]));
    }
  }
  return async req=>{
    if(!configured)return null;
    // Resolve on every request. A logout/revocation must be reflected in this
    // trusted provider. Never accept a stateless bearer as evidence of logout.
    const session=await readVerifiedSession(req);
    const clock=now();
    if(!Number.isSafeInteger(clock)||typeof session?.subject!=='string'||!session.subject.trim()||
      session.subject.length>200||typeof session.sessionId!=='string'||!session.sessionId.trim()||session.sessionId.length>200||session.active!==true||session.revoked!==false||
      !Number.isSafeInteger(session.expiresAt)||session.expiresAt<=clock)return null;
    return Object.freeze({userId:session.subject,sessionId:session.sessionId,scopes:scopeById.get(session.subject)||Object.freeze([])});
  };
}
