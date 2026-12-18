/** Bounded, versioned TGG Playtest report. Inputs are action names, never raw keys. */
import {createHash,createPrivateKey,createPublicKey,sign,verify} from 'node:crypto';

export const BETA_REPORT_SCHEMA='tgg.beta.report.v1';
export const MAX_BETA_BODY_BYTES=3*1024*1024;
export const BETA_REPORT_ACTIONS=Object.freeze([
  'move-forward','move-backward','move-left','move-right','interact','run','boost','brake','handbrake',
  'steer-left','steer-right','look-left','look-right','look-up','look-down','camera','horn','exit',
  'phone','build','radio','jump','pass','back',
]);
const actions=new Set(BETA_REPORT_ACTIONS);
const imageTypes=new Map([['image/png',b=>b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))],
  ['image/jpeg',b=>b[0]===255&&b[1]===216&&b[2]===255],
  ['image/webp',b=>b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP']]);
const audioTypes=new Map([['audio/webm',b=>b.subarray(0,4).equals(Buffer.from('1a45dfa3','hex'))],
  ['audio/ogg',b=>b.subarray(0,4).toString()==='OggS'],['audio/mp4',b=>b.subarray(4,8).toString()==='ftyp']]);
const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const keys=(v,allowed,field)=>{
  if (!isRecord(v)||Object.keys(v).some(k=>!allowed.includes(k))) throw new TypeError('Invalid '+field+' fields');
  return v;
};
function label(v,field,max=100,optional=false){
  if((v===undefined||v===null||v==='')&&optional)return null;
  if(typeof v!=='string'||v.length>max||!/^[-a-zA-Z0-9_.:/]+$/.test(v)||v.includes('://'))throw new TypeError('Invalid '+field);
  return v;
}
function text(v,max,field){
  if(v===undefined||v===null)return '';
  if(typeof v!=='string'||v.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v))throw new TypeError('Invalid '+field);
  return v;
}
function number(v,max,field,integer=false){
  if(v===undefined||v===null)return null;
  if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>max||(integer&&!Number.isInteger(v)))throw new TypeError('Invalid '+field);
  return v===0?0:v;
}
function media(value,types,max,field){
  const {mime,data}=keys(value,['mime','data'],field);
  if(!types.has(mime)||typeof data!=='string'||!data.length||data.length>4*Math.ceil(max/3)||
     data.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw new TypeError('Invalid '+field+' attachment');
  const bytes=Buffer.from(data,'base64');
  if(bytes.length>max||bytes.toString('base64')!==data||!types.get(mime)(bytes))throw new TypeError('Invalid '+field+' bytes');
  return {mime,data};
}
function normalizePayload(value){
  const r=keys(value,['id','createdAt','build','scene','device','title','notes','metrics','inputs','screenshots','audio'],'report');
  const id=label(r.id,'id',80);
  const createdAt=r.createdAt;
  if(typeof createdAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(createdAt)||
     !Number.isFinite(Date.parse(createdAt))||new Date(createdAt).toISOString()!==createdAt)throw new TypeError('Invalid createdAt');
  const d=keys(r.device??{},['profile','width','height','input'],'device');
  const device={profile:label(d.profile,'profile',48,true),width:number(d.width,16384,'width',true),
    height:number(d.height,16384,'height',true),input:label(d.input,'input',32,true)};
  if(device.input&&!['keyboard','gamepad','touch','mixed','none','mouse'].includes(device.input))throw new TypeError('Invalid input device');
  const m=keys(r.metrics??{},['fps','minFps','heapBytes','durationMs'],'metrics');
  const metrics={fps:number(m.fps,1000,'FPS'),minFps:number(m.minFps,1000,'min FPS'),
    heapBytes:number(m.heapBytes,2**45,'heap',true),durationMs:number(m.durationMs,3_600_000,'duration')};
  const events=r.inputs??[];
  if(!Array.isArray(events)||events.length>300)throw new TypeError('Input trace exceeds cap');
  let last=-1;
  const inputs=events.map(event=>{
    const {tMs,action,phase}=keys(event,['tMs','action','phase'],'input');
    const t=number(tMs,3_600_000,'input time');
    if(t===null||t<last||!actions.has(action)||!['start','end'].includes(phase))throw new TypeError('Invalid bounded input action');
    last=t;
    return {tMs:t,action,phase};
  });
  const shots=r.screenshots??[];
  if(!Array.isArray(shots)||shots.length>2)throw new TypeError('Screenshot count exceeds cap');
  return {id,createdAt,build:label(r.build,'build',100,true),scene:label(r.scene,'scene',100,true),device,
    title:text(r.title,140,'title'),notes:text(r.notes,2400,'notes'),metrics,inputs,
    screenshots:shots.map(s=>media(s,imageTypes,768*1024,'screenshot')),
    audio:r.audio==null?null:media(r.audio,audioTypes,512*1024,'audio')};
}
export function normalizeBetaReport(envelope){
  const e=keys(envelope,['schema','report','signature'],'envelope');
  if(e.schema!==BETA_REPORT_SCHEMA)throw new TypeError('Unknown beta report schema');
  let signature=null;
  if(e.signature!=null){
    const s=keys(e.signature,['alg','keyId','value'],'signature');
    if(s.alg!=='Ed25519'||typeof s.value!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(s.value))throw new TypeError('Invalid beta signature');
    const bytes=Buffer.from(s.value,'base64url');
    if(bytes.length!==64||bytes.toString('base64url')!==s.value)throw new TypeError('Invalid signature encoding');
    signature={alg:s.alg,keyId:label(s.keyId,'key ID',64),value:s.value};
  }
  const result={schema:BETA_REPORT_SCHEMA,report:normalizePayload(e.report),signature};
  if(Buffer.byteLength(JSON.stringify(result))>MAX_BETA_BODY_BYTES)throw new TypeError('Report exceeds size cap');
  return result;
}
const bytesFor=(report,keyId)=>Buffer.from(JSON.stringify({schema:BETA_REPORT_SCHEMA,alg:'Ed25519',keyId,report}));
export function sealBetaReport(input,{keyId,privateKey}={}){
  keyId=label(keyId,'key ID',64);
  const e=normalizeBetaReport(input);
  if(e.signature)throw new TypeError('Report is already signed');
  const key=privateKey?.type==='private'?privateKey:createPrivateKey(privateKey);
  if(key.asymmetricKeyType!=='ed25519')throw new TypeError('An Ed25519 private key is required');
  const value=sign(null,bytesFor(e.report,keyId),key).toString('base64url');
  return {...e,signature:{alg:'Ed25519',keyId,value}};
}
export function verifyBetaReport(input,trustedPublicKey,expectedKeyId){
  try{
    const e=normalizeBetaReport(input),s=e.signature;
    if(!s||(expectedKeyId!==undefined&&s.keyId!==expectedKeyId))return false;
    const key=trustedPublicKey?.type==='public'?trustedPublicKey:createPublicKey(trustedPublicKey);
    return key.asymmetricKeyType==='ed25519'&&verify(null,bytesFor(e.report,s.keyId),key,Buffer.from(s.value,'base64url'));
  }catch{return false;}
}
export const digestBetaReport=input=>createHash('sha256').update(JSON.stringify(normalizeBetaReport(input))).digest('hex');
