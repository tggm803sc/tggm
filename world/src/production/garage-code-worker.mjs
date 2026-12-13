import { selectModels } from './model-router.mjs';

const BASE = 'http://127.0.0.1:11434';
export const GARAGE_FINISH_PATH = 'world/src/world/reality/garage-finishes.js';
export const GARAGE_TESTS = Object.freeze(['test/garage-finishes.test.js', 'test/tgg-mobile-night-performance.test.js']);
const LIMITS = Object.freeze({ floorTone: [124, 135], lightPool: [10, 16], doorwayLift: [5, 9] });
const DEFAULTS = Object.freeze({floorTone:129, lightPool:12, doorwayLift:7});
const SOURCE_LINE = 'const tone=129+stone+float+cured-tread-drip+practical*12+doorway*7';

export function parseGarageVisualProposal(value) {
  if (typeof value !== 'string' || value.length > 2048) throw Error('Use a bounded JSON proposal.');
  let data;
  try { data=JSON.parse(value); } catch { throw Error('Model did not return plain JSON.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)
      || Object.keys(data).sort().join(',') !== 'doorwayLift,floorTone,lightPool') throw Error('Only the three approved visual fields are allowed.');
  for (const [key,[lo,hi]] of Object.entries(LIMITS))
    if (!Number.isInteger(data[key]) || data[key]<lo || data[key]>hi) throw Error('Out-of-range visual value: '+key);
  if (Object.keys(DEFAULTS).every(key=>data[key]===DEFAULTS[key])) throw Error('The proposal does not change the finish.');
  return {floorTone:data.floorTone, lightPool:data.lightPool, doorwayLift:data.doorwayLift};
}

export function proposeSourceChange(original, raw) {
  const p = parseGarageVisualProposal(raw);
  if (typeof original !== 'string' || original.split(SOURCE_LINE).length !== 2) throw Error('The approved Garage source line moved; review before editing.');
  return {
    path:GARAGE_FINISH_PATH, values:p,
    content:original.replace(SOURCE_LINE,
      'const tone='+p.floorTone+'+stone+float+cured-tread-drip+practical*'+p.lightPool+'+doorway*'+p.doorwayLift)
  };
}

async function getLocalJson(path, fetcher, options={}, max=65536) {
  if (path !== '/api/tags' && path !== '/api/generate') throw Error('Unexpected local model route.');
  const signal=AbortSignal.timeout(path==='/api/tags'?4000:60_000);
  let response;
  try { response=await fetcher(BASE+path,{...options, signal, redirect:'error'}); }
  catch { throw Error('The local model did not respond. No model was downloaded or patch created.'); }
  if (!response.ok || !response.body || Number(response.headers.get('content-length'))>max) throw Error('Local model response unavailable or too large.');
  const reader=response.body.getReader();
  const data=new Uint8Array(max);
  let size=0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if(done) break;
      if (size+value.length>max) throw Error('Local model response too large.');
      data.set(value,size);size+=value.length;
    }
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data.subarray(0,size)));
  } finally { reader.cancel().catch(()=>{}); }
}

export async function requestGarageVisualProposal(brief, {fetcher=globalThis.fetch}={}) {
  if (typeof brief!=='string' || brief.trim().length<8 || brief.length>700) throw Error('Write one 8–700 character Family Garage visual brief.');
  const inventory=await getLocalJson('/api/tags',fetcher);
  const models=(Array.isArray(inventory?.models)?inventory.models:[]).filter(m=>
    typeof m?.name==='string' && /^[A-Za-z0-9][A-Za-z0-9._:/-]{1,120}$/.test(m.name)
    && Number.isSafeInteger(m.size) && m.size>0);
  const [model]=selectModels('quick-code',models,{maxBytes:5_000_000_000});
  const response=await getLocalJson('/api/generate',fetcher,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({model,stream:false,format:'json',
      system:'You are the TGG Garage surface designer. Reply with only an object with integer fields floorTone (124–135), lightPool (10–16), doorwayLift (5–9). Current values: 129, 12, 7. These are baked visual parameters only. Do not output code, commands, paths, additional fields, or prose.',
      prompt:brief.trim(),options:{temperature:.2,num_predict:128}}),
  },8192);
  if (response?.done!==true || response?.model!==model || typeof response?.response!=='string') throw Error('The selected local model did not finish a matching proposal.');
  return {model, values:parseGarageVisualProposal(response.response)};
}
