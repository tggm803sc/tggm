/**
 * Offline CONNECT access-review model. This is not runtime authorization:
 * no discovered devices, sockets, credentials, filesystem or policy changes.
 * The operator supplies an already reviewed snapshot; input is not attested.
 */
const SCHEMA = 'tgg.connect.access-review.v1';
const LIMIT = 64;
const MAX_LEASE_MS = 24 * 60 * 60 * 1000;
const ID = /^[a-z][a-z0-9-]{1,31}$/;
const READ_SCOPES = new Set(['registry:read','tasks:read','artifacts:read']);
const STATES = new Set(['pending','approved','denied']);
const isId = value => typeof value === 'string' && ID.test(value);
const isScope = value => READ_SCOPES.has(value);
function instant(value){
  if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return NaN;
  const ms=Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString()===value ? ms : NaN;
}
function object(x,required){
  return x!==null && typeof x==='object' && !Array.isArray(x) &&
    Object.keys(x).length===required.length && required.every(k=>Object.hasOwn(x,k));
}
function records(rows,keys,valid){
  if(!Array.isArray(rows)||rows.length>LIMIT)return null;
  const map=new Map();
  for(const row of rows){
    if(!object(row,keys)||!isId(row.id)||map.has(row.id)||!valid(row))return null;
    map.set(row.id,row);
  }
  return map;
}
function readSnapshot(snapshot){
  if(!object(snapshot,['schema','users','devices','services','grants'])||snapshot.schema!==SCHEMA)return null;
  const enabled=x=>typeof x.enabled==='boolean';
  const users=records(snapshot.users,['id','enabled'],enabled);
  if(!users)return null;
  const devices=records(snapshot.devices,['id','user_id','enabled'],x=>enabled(x)&&users.has(x.user_id));
  const services=records(snapshot.services,['id','project_id','scopes','enabled'],x=>enabled(x)&&isId(x.project_id)&&
    Array.isArray(x.scopes)&&x.scopes.length>0&&x.scopes.length<=READ_SCOPES.size&&
    x.scopes.every(isScope)&&new Set(x.scopes).size===x.scopes.length);
  if(!devices||!services)return null;
  const grants=records(snapshot.grants,
    ['id','user_id','device_id','service_id','project_id','scope','state','starts_at','expires_at','revoked_at'],x=>{
      const start=instant(x.starts_at), end=instant(x.expires_at), service=services.get(x.service_id);
      return users.has(x.user_id)&&devices.get(x.device_id)?.user_id===x.user_id&&service!=null&&service.project_id===x.project_id&&
        isScope(x.scope)&&service.scopes.includes(x.scope)&&STATES.has(x.state)&&Number.isFinite(start)&&
        Number.isFinite(end)&&end>start&&end-start<=MAX_LEASE_MS&&
        (x.revoked_at===null||Number.isFinite(instant(x.revoked_at)));
    });
  return grants?{users,devices,services,grants}:null;
}
function status(x,inv,now){
  if(x.revoked_at!==null)return 'revoked';
  if(!inv.users.get(x.user_id).enabled||!inv.devices.get(x.device_id).enabled||!inv.services.get(x.service_id).enabled)
    return 'disabled';
  if(x.state!=='approved')return x.state;
  if(now<instant(x.starts_at))return 'not-yet-active';
  if(now>=instant(x.expires_at))return 'expired';
  return 'eligible-for-review';
}
const failure=reason=>({ok:false,reason,advisory_only:true});

/** Review exactly one grant, scoped to one user, device, service, project and read permission. */
export function evaluateAccessReview(snapshot, request, at){
  const inv=readSnapshot(snapshot), now=instant(at);
  if(!inv||!Number.isFinite(now))return failure('invalid-snapshot-or-review-time');
  const keys=['grant_id','user_id','device_id','service_id','project_id','scope'];
  if(!object(request,keys)||!keys.slice(0,-1).every(k=>isId(request[k]))||!isScope(request.scope))
    return failure('invalid-request');
  const x=inv.grants.get(request.grant_id);
  if(!x||!keys.slice(1).every(k=>x[k]===request[k]))return failure('no-exact-grant');
  const disposition=status(x,inv,now);
  return disposition==='eligible-for-review'
    ? {ok:true,disposition,grant_id:x.id,expires_at:x.expires_at,advisory_only:true}
    : failure(disposition);
}

/** Build a bounded inventory without private addresses, credential material or host metadata. */
export function describeAccessInventory(snapshot, at){
  const inv=readSnapshot(snapshot), now=instant(at);
  if(!inv||!Number.isFinite(now))return failure('invalid-snapshot-or-review-time');
  return {ok:true,advisory_only:true,reviewed_at:at,
    users:[...inv.users.values()].map(({id,enabled})=>({id,enabled})),
    devices:[...inv.devices.values()].map(({id,user_id,enabled})=>({id,user_id,enabled})),
    services:[...inv.services.values()].map(({id,project_id,scopes,enabled})=>({id,project_id,scopes:[...scopes],enabled})),
    grants:[...inv.grants.values()].map(x=>({...x,disposition:status(x,inv,now)}))};
}
