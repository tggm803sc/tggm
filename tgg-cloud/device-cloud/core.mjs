import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
export const adb = async (args) => (await exec(process.env.TGG_ADB || 'adb', args, {timeout:20000,maxBuffer:16*1024*1024,encoding:'buffer'})).stdout;
export function devicesFrom(text) {
 return String(text).split(/\r?\n/).map(l=>l.trim().split(/\s+/)).filter(p=>p[1]==='device' && /^[a-zA-Z0-9_.:-]+$/.test(p[0])).map(p=>({id:p[0],platform:'android',kind:p[0].startsWith('emulator-')?'emulator':'physical'}));
}
export function createPool({run=adb,now=Date.now,ttl=120000,maxLifetime=600000}={}) {
 if(![ttl,maxLifetime].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('invalid session limits');
 const sessions=new Map(), busy=new Set();
 function reap(){for(const [id,s] of sessions)if(s.expiresAt<=now()&&!busy.has(id))sessions.delete(id);}
 async function devices(){return devicesFrom(await run(['devices','-l']));}
 function get(id){reap();const s=sessions.get(id);if(!s||s.expiresAt<=now())throw Error('session not found');return s;}
 return {
 devices,
 list(){reap();return [...sessions.values()].map(s=>({...s}));},
 async create({deviceId,platform='android'}={}){if(platform!=='android')throw Error('platform worker unavailable');const available=await devices();reap();const d=available.find(d=>(!deviceId||d.id===deviceId)&&![...sessions.values()].some(s=>s.deviceId===d.id));if(!d)throw Error('no available device');const createdAt=now(), deadlineAt=createdAt+maxLifetime;const s={id:randomUUID(),deviceId:d.id,platform,createdAt,deadlineAt,expiresAt:Math.min(createdAt+ttl,deadlineAt)};sessions.set(s.id,s);return {...s};},
 release(id){get(id);if(busy.has(id))throw Error('session busy');sessions.delete(id);return {released:true};},
 async act(id,action,input={}){const s=get(id);if(busy.has(id))throw Error('session busy');let args;
 switch(action){
 case 'screenshot': args=['exec-out','screencap','-p'];break;
 case 'tap': if(![input.x,input.y].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=16384))throw Error('invalid coordinates');args=['shell','input','tap',String(input.x),String(input.y)];break;
 case 'open-url': {const u=new URL(input.url);if(!['https:','http:'].includes(u.protocol)||!/^[a-zA-Z0-9:/._%+?=&~#-]+$/.test(u.href))throw Error('unsupported URL');if(/[&?#]/.test(u.href))throw Error('URL queries and fragments not supported by this worker');args=['shell','am','start','-a','android.intent.action.VIEW','-d',u.href];break;}
 case 'back':args=['shell','input','keyevent','4'];break;
 default:throw Error('unsupported action');
 }
 busy.add(id);try{const output=await run(['-s',s.deviceId,...args]);if(s.expiresAt<=now())throw Error('session not found');s.expiresAt=Math.min(now()+ttl,s.deadlineAt);return output;}finally{busy.delete(id);reap();}
 }
 };
}
