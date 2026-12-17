/**
 * TGG Reef public-browser policy.
 * The only inputs accepted from an operator are IDs of reviewed mission files.
 * No arbitrary URLs, arbitrary scripts, login state, or mutation commands.
 */
export const MISSION_ORIGINS=Object.freeze({
  example:'https://example.com',
  'tgg-world':'https://tggm803sc.github.io'
});
export const MAX_STEPS=12;
const ACTION_FIELDS=Object.freeze({
  goto:['action','path'],
  wait:['action','selector'],
  extract:['action','key','selector'],
  links:['action','key','selector'],
  screenshot:['action','name'],
  assertText:['action','selector','contains'],
  openLink:['action','selector']
});
const ID=/^[a-z][a-z0-9-]{0,49}$/;
const SELECTOR_MAX=160;
const TEXT_MAX=500;
const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);

export function safePageUrl(raw,origin){
  if(typeof raw!=='string'||raw.length>1000||!raw||/[\u0000-\u0020\\]/.test(raw))
    throw new Error('unsafe_url');
  let target;
  try{target=new URL(raw,origin);}catch{throw new Error('unsafe_url');}
  if(target.protocol!=='https:'||target.origin!==origin||target.username||target.password||
    target.port||target.hash||!MISSION_ORIGINS||!Object.values(MISSION_ORIGINS).includes(origin))
    throw new Error('url_outside_approved_origin');
  // Run reports never retain query strings. Site paths are known before execution.
  return target.href;
}
export function displayUrl(raw){
  try{const u=new URL(String(raw));return u.origin+u.pathname;}catch{return '[unavailable]';}
}
export function safeSelector(selector){
  if(typeof selector!=='string'||selector.length<1||selector.length>SELECTOR_MAX||
    /[\u0000-\u001f]/.test(selector))throw new Error('invalid_selector');
  return selector;
}
export function validateMission(raw,id){
  if(!own(MISSION_ORIGINS,id))throw new Error('unknown_mission');
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('invalid_mission');
  if(Object.keys(raw).sort().join(',')!=='name,origin,steps,version')
    throw new Error('invalid_mission_fields');
  if(raw.version!==1||typeof raw.name!=='string'||raw.name.length<2||raw.name.length>80
    ||raw.origin!==MISSION_ORIGINS[id]||!Array.isArray(raw.steps)
    ||!raw.steps.length||raw.steps.length>MAX_STEPS)throw new Error('invalid_mission');
  const steps=raw.steps.map((step,index)=>{
    if(!step||typeof step!=='object'||Array.isArray(step)||!own(ACTION_FIELDS,step.action))
      throw new Error('unsupported_step_'+index);
    if(Object.keys(step).sort().join(',')!==[...ACTION_FIELDS[step.action]].sort().join(','))
      throw new Error('invalid_step_fields_'+index);
    switch(step.action){
      case 'goto':
        safePageUrl(step.path,raw.origin);
        break;
      case 'extract':
      case 'links':
        if(!ID.test(step.key))throw new Error('invalid_result_key');
        safeSelector(step.selector);
        break;
      case 'wait':
      case 'openLink':
        safeSelector(step.selector);
        break;
      case 'assertText':
        safeSelector(step.selector);
        if(typeof step.contains!=='string'||!step.contains||step.contains.length>TEXT_MAX)
          throw new Error('invalid_assertion');
        break;
      case 'screenshot':
        if(!ID.test(step.name))throw new Error('invalid_screenshot_name');
        break;
    }
    return Object.freeze({...step});
  });
  if(steps[0].action!=='goto')throw new Error('first_step_must_navigate');
  return Object.freeze({version:1,name:raw.name,origin:raw.origin,steps:Object.freeze(steps)});
}
export function validateOutboundRequest(request,origin){
  const method=request.method();
  if(method!=='GET'&&method!=='HEAD')return false;
  const raw=request.url();
  if(raw.startsWith('data:')||raw.startsWith('blob:'))return true;
  try{return !!safePageUrl(raw,origin);}catch{return false;}
}
export function publicText(raw){
  return String(raw??'')
    .replace(/\b(?:Bearer\s+[^\s]+|gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,})\b/gi,'[redacted]')
    .replace(/\s+/g,' ').trim().slice(0,2400);
}
