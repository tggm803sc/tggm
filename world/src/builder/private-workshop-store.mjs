// Private Workshop repository. Import only in an explicitly configured Node 24 host.
// This module never starts an HTTP listener or uses Builder browser state as authority.
import { DatabaseSync } from 'node:sqlite';
import { closeSync, lstatSync, openSync, realpathSync } from 'node:fs';
import { dirname, extname, isAbsolute, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const APP_ID=0x54474757; // TGGW
const DB_SCHEMA=1;
const FORMAT='tgg.world.builder.library.v1';
const MAX_REVISION=2147483647;
const ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const TOKEN=/^[a-f0-9]{32}$/;
const HASH=/^[a-f0-9]{64}$/;
const COLOR=/^#[a-f0-9]{6}$/i;
const PRIMITIVES=new Set(['cube','sphere','cylinder','torus','capsule']);
const SAFE_NAME=/^[\p{L}\p{N} ._-]{1,48}$/u;
const FIELDS=Object.freeze({
  'transform.lift':[0,2], 'transform.scale':[0.2,3], 'transform.rotateY':[0,2*Math.PI],
  'material.baseColor':null, 'material.roughness':[0,1], 'material.metalness':[0,1],
});
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const own=(value,key)=>Object.hasOwn(value,key);
const version=value=>Number.isSafeInteger(value)&&value>=1&&value<=MAX_REVISION;
const assetId=value=>typeof value==='string'&&ID.test(value);
const actorId=value=>typeof value==='string'&&value.length>0&&value.length<=200&&value.trim()===value&&!/[\x00-\x1f\x7f]/.test(value);
const inRange=(value,min,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
const hash=payload=>createHash('sha256').update(payload).digest('hex');
const validToken=value=>typeof value==='string'&&TOKEN.test(value);
const validHash=value=>typeof value==='string'&&HASH.test(value);
function error(code){return Object.assign(Error(code),{code});}
function transaction(db,body){
  db.exec('BEGIN IMMEDIATE');
  try{const result=body();db.exec('COMMIT');return result;}
  catch(cause){try{db.exec('ROLLBACK');}catch{}throw cause;}
}
function diskPath(input){
  if(typeof input!=='string'||!isAbsolute(input)||input.startsWith('\\\\')||input.startsWith('//')||
    extname(input)!=='.sqlite'||resolve(input)!==input)throw error('private_storage_path_required');
  const directory=dirname(input);
  const parent=lstatSync(directory);
  if(!parent.isDirectory()||parent.isSymbolicLink()||realpathSync(directory)!==directory||
    (process.platform!=='win32'&&(parent.mode&0o077)!==0))throw error('private_storage_directory_required');
  try{
    const file=lstatSync(input);
    if(!file.isFile()||file.isSymbolicLink()||(process.platform!=='win32'&&(file.mode&0o077)!==0)){
      throw error('private_storage_file_required');
    }
  }catch(cause){if(cause.code!=='ENOENT')throw cause;}
  return input;
}

function migrate(db){
  transaction(db,()=>{
    const app=db.prepare('PRAGMA application_id').get().application_id;
    const schema=db.prepare('PRAGMA user_version').get().user_version;
    if(app===APP_ID&&schema===DB_SCHEMA){
      // Verify the expected tables and columns before allowing this repository.
      db.prepare('SELECT id,owner_id,current_version FROM workshop_scenes LIMIT 0').all();
      db.prepare('SELECT scene_id,version,payload,payload_sha256 FROM workshop_revisions LIMIT 0').all();
      db.prepare('SELECT id,scene_id,result_version,action,actor_id FROM workshop_events LIMIT 0').all();
      return;
    }
    const tables=db.prepare("SELECT name FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'").all();
    if(app!==0||schema!==0||tables.length)throw error('private_storage_schema_mismatch');
    db.exec(`
      CREATE TABLE workshop_scenes(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL,
        current_version INTEGER NOT NULL CHECK(current_version BETWEEN 1 AND 2147483647)) STRICT;
      CREATE TABLE workshop_revisions(scene_id TEXT NOT NULL REFERENCES workshop_scenes(id), version INTEGER NOT NULL,
        payload TEXT NOT NULL, payload_sha256 TEXT NOT NULL, PRIMARY KEY(scene_id,version)) STRICT;
      CREATE TABLE workshop_events(id TEXT PRIMARY KEY, scene_id TEXT NOT NULL REFERENCES workshop_scenes(id),
        actor_id TEXT NOT NULL, action TEXT NOT NULL CHECK(action IN ('apply','undo')),
        before_version INTEGER NOT NULL, result_version INTEGER NOT NULL, source_event_id TEXT,
        base_projection_sha256 TEXT, candidate_projection_sha256 TEXT,
        UNIQUE(scene_id,result_version),
        FOREIGN KEY (scene_id,before_version) REFERENCES workshop_revisions(scene_id,version),
        FOREIGN KEY (scene_id,result_version) REFERENCES workshop_revisions(scene_id,version)) STRICT;
      PRAGMA application_id=${APP_ID};
      PRAGMA user_version=${DB_SCHEMA};
    `);
  });
}

function valueFor(field,value){
  const rule=FIELDS[field];
  if(rule===null&&typeof value==='string'&&COLOR.test(value))return value.toLowerCase();
  if(rule&&inRange(value,...rule))return value===0?0:value;
  throw error('invalid_scene_value');
}
function normalize(input){
  if(!object(input)||input.mode!=='primitive'||!PRIMITIVES.has(input.primitive)||
    !object(input.transform)||!object(input.material)||
    Object.keys(input).some(k=>!['mode','primitive','transform','material'].includes(k))||
    Object.keys(input.transform).some(k=>!['lift','scale','rotateY'].includes(k))||
    Object.keys(input.material).some(k=>!['id','label','baseColor','roughness','metalness','emissive','emissiveIntensity','opacity'].includes(k))){
    throw error('unsupported_scene_payload');
  }
  const out={mode:'primitive',primitive:input.primitive,transform:{},material:{}};
  for(const field of Object.keys(FIELDS)){
    const [group,key]=field.split('.');
    out[group][key]=valueFor(field,input[group][key]);
  }
  const material=input.material;
  for(const key of ['id','label']){
    if(own(material,key)){
      if(typeof material[key]!=='string'||!SAFE_NAME.test(material[key]))throw error('unsupported_scene_payload');
      out.material[key]=material[key];
    }
  }
  if(own(material,'emissive')){
    if(typeof material.emissive!=='string'||!COLOR.test(material.emissive))throw error('invalid_scene_value');
    out.material.emissive=material.emissive.toLowerCase();
  }
  for(const [key,max] of [['opacity',1],['emissiveIntensity',10]]){
    if(own(material,key)){
      if(!inRange(material[key],0,max))throw error('invalid_scene_value');
      out.material[key]=material[key];
    }
  }
  return out;
}
function receiptFor(input,id,expectedVersion){
  if(!object(input)||input.schema!=='tgg.ai-studio.builder-approval.v1'||
    input.status!=='approved_for_local_builder_apply'||input.sourceFormat!==FORMAT||
    input.assetId!==id||input.expectedVersion!==expectedVersion||!validToken(input.reviewId)||
    !validHash(input.baseProjectionSha256)||!validHash(input.candidateProjectionSha256)||
    input.baseProjectionSha256===input.candidateProjectionSha256||
    input.approvalGranted!==true||input.filesChanged!==false||input.modelInvoked!==false||
    !Array.isArray(input.changes)||input.changes.length<1||input.changes.length>6)throw error('trusted_approval_required');
  const seen=new Set();
  return {...input,changes:input.changes.map(row=>{
    if(!object(row)||Object.keys(row).length!==3||!own(row,'field')||!own(row,'before')||!own(row,'after')||
      typeof row.field!=='string'||!own(FIELDS,row.field)||seen.has(row.field))throw error('unsupported_approval_change');
    seen.add(row.field);
    const before=valueFor(row.field,row.before),after=valueFor(row.field,row.after);
    if(before===after)throw error('unsupported_approval_change');
    return {field:row.field,before,after};
  })};
}
function readRevision(row){
  if(!row||hash(row.payload)!==row.payload_sha256)throw error('private_storage_integrity_failure');
  return normalize(JSON.parse(row.payload));
}
function newRevision(db,id,next,payload){
  const body=JSON.stringify(payload);
  db.prepare('INSERT INTO workshop_revisions VALUES(?,?,?,?)').run(id,next,body,hash(body));
}
function owned(db,id,subject){
  const row=db.prepare('SELECT id,owner_id,name,current_version FROM workshop_scenes WHERE id=? AND owner_id=?').get(id,subject);
  if(!row)throw error('scene_unavailable');
  return row;
}
function changed(db,id,subject,expected){
  const result=db.prepare('UPDATE workshop_scenes SET current_version=current_version+1 WHERE id=? AND owner_id=? AND current_version=?')
    .run(id,subject,expected);
  if(result.changes!==1)throw error('scene_revision_conflict');
}
const currentRevision=(db,id,current)=>db.prepare('SELECT payload,payload_sha256 FROM workshop_revisions WHERE scene_id=? AND version=?').get(id,current);
function requireSession(result,scope){
  if(!actorId(result?.subject)||!actorId(result.sessionId)||result.active!==true||result.revoked!==false||
    !Number.isSafeInteger(result.expiresAt)||result.expiresAt<=Date.now()||
    !Array.isArray(result.scopes)||!result.scopes.includes(scope))throw error('scene_authorization_required');
  return {subject:result.subject,sessionId:result.sessionId};
}

// authorizeActor is the existing private host auth adapter, not a header parser.
// redeemApproval is a trusted live, subject-bound approval broker; caller input
// is only the opaque handle, never a proposed receipt or candidate payload.
export function openPrivateWorkshopStore({databasePath,authorizeActor,redeemApproval}={}){
  if(typeof authorizeActor!=='function'||typeof redeemApproval!=='function')throw error('private_authority_not_configured');
  const filename=diskPath(databasePath);
  // Reserve missing file with restricted permissions; never truncate one.
  try{closeSync(openSync(filename,'wx',0o600));}
  catch(cause){if(cause.code!=='EEXIST')throw cause;}
  diskPath(filename);
  const db=new DatabaseSync(filename);
  try{
    if(process.platform!=='win32'){
      const fsFile=lstatSync(filename);
      if((fsFile.mode&0o077)!==0)throw error('private_storage_file_required');
    }
    db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;');
    migrate(db);
  }catch(cause){db.close();throw cause;}
  const actor=async(credential,scope)=>requireSession(await authorizeActor(credential,scope),scope);
  return Object.freeze({
    async provision({credential,id,ownerId,name,payload,initialVersion=1}){
      await actor(credential,'scene:provision');
      if(!assetId(id)||!actorId(ownerId)||typeof name!=='string'||!SAFE_NAME.test(name)||!version(initialVersion))throw error('invalid_scene_provision');
      const validated=normalize(payload);
      return transaction(db,()=>{
        if(db.prepare('SELECT 1 FROM workshop_scenes WHERE id=?').get(id))throw error('scene_already_provisioned');
        db.prepare('INSERT INTO workshop_scenes VALUES(?,?,?,?)').run(id,ownerId,name,initialVersion);
        newRevision(db,id,initialVersion,validated);
        return {id,version:initialVersion};
      });
    },
    async resolveOwnedScene({credential,id}){
      const {subject}=await actor(credential,'scene:review');
      if(!assetId(id))throw error('scene_unavailable');
      const scene=owned(db,id,subject);
      const payload=readRevision(currentRevision(db,id,scene.current_version));
      return {ownerId:subject,version:scene.current_version,library:{format:FORMAT,schemaVersion:1,assets:[
        {id,name:scene.name,kind:'scene',version:scene.current_version,payload},
      ]}};
    },
    async applyApproved({credential,id,expectedVersion,approvalHandle}){
      const {subject,sessionId}=await actor(credential,'scene:approve');
      if(!assetId(id)||!version(expectedVersion)||expectedVersion===MAX_REVISION||!validToken(approvalHandle))throw error('invalid_approval_target');
      // Verify ownership before a broker call, and again under the write lock.
      if(owned(db,id,subject).current_version!==expectedVersion)throw error('scene_revision_conflict');
      const receipt=receiptFor(await redeemApproval(approvalHandle,{subject,sessionId,id,expectedVersion}),id,expectedVersion);
      if(receipt.reviewId!==approvalHandle)throw error('trusted_approval_required');
      const currentActor=await actor(credential,'scene:approve');
      if(currentActor.subject!==subject||currentActor.sessionId!==sessionId)throw error('scene_authorization_required');
      return transaction(db,()=>{
        const scene=owned(db,id,subject);
        if(scene.current_version!==expectedVersion)throw error('scene_revision_conflict');
        if(db.prepare('SELECT 1 FROM workshop_events WHERE id=?').get(receipt.reviewId))throw error('scene_receipt_replay');
        const payload=readRevision(currentRevision(db,id,expectedVersion));
        for(const approved of receipt.changes){
          const [group,key]=approved.field.split('.');
          if(payload[group][key]!==approved.before)throw error('scene_approval_base_mismatch');
          payload[group][key]=approved.after;
        }
        changed(db,id,subject,expectedVersion);
        const next=expectedVersion+1;
        newRevision(db,id,next,payload);
        db.prepare('INSERT INTO workshop_events VALUES(?,?,?,?,?,?,?,?,?)').run(receipt.reviewId,id,subject,'apply',
          expectedVersion,next,null,receipt.baseProjectionSha256,receipt.candidateProjectionSha256);
        return {id,version:next,eventId:receipt.reviewId};
      });
    },
    async undoApproved({credential,id,eventId,undoId,expectedVersion}){
      const {subject}=await actor(credential,'scene:undo');
      if(!assetId(id)||!validToken(eventId)||!validToken(undoId)||!version(expectedVersion)||expectedVersion===MAX_REVISION)throw error('invalid_undo_target');
      return transaction(db,()=>{
        const scene=owned(db,id,subject);
        if(scene.current_version!==expectedVersion)throw error('scene_revision_conflict');
        const prior=db.prepare("SELECT before_version,result_version FROM workshop_events WHERE id=? AND scene_id=? AND actor_id=? AND action='apply'").get(eventId,id,subject);
        if(!prior||prior.result_version!==expectedVersion)throw error('undo_target_is_not_current');
        if(db.prepare('SELECT 1 FROM workshop_events WHERE id=?').get(undoId))throw error('scene_receipt_replay');
        const payload=readRevision(currentRevision(db,id,prior.before_version));
        changed(db,id,subject,expectedVersion);
        const next=expectedVersion+1;
        newRevision(db,id,next,payload);
        db.prepare('INSERT INTO workshop_events VALUES(?,?,?,?,?,?,?,?,?)').run(undoId,id,subject,'undo',
          expectedVersion,next,eventId,null,null);
        return {id,version:next,eventId:undoId};
      });
    },
    async history({credential,id}){
      const {subject}=await actor(credential,'scene:review');
      if(!assetId(id))throw error('scene_unavailable');
      const scene=owned(db,id,subject);
      const revisions=db.prepare('SELECT version,payload_sha256 AS sha256 FROM workshop_revisions WHERE scene_id=? ORDER BY version DESC LIMIT 200').all(id);
      const events=db.prepare('SELECT id,action,before_version AS beforeVersion,result_version AS resultVersion,source_event_id AS sourceEventId FROM workshop_events WHERE scene_id=? ORDER BY result_version DESC LIMIT 200').all(id);
      return {id,version:scene.current_version,revisions,events};
    },
    close(){db.close();},
  });
}
