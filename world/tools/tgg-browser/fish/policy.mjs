/**
 * TGG Fish v1: fixed public destinations and a fail-closed, read-only plan.
 * Never use public issue text to construct arbitrary browser instructions.
 */
export const TARGETS=Object.freeze({
  'tgg-world':Object.freeze({label:'TGG World on Pages',base:'https://tggm803sc.github.io/tggm/world/'}),
  'tgg-github':Object.freeze({label:'TGG GitHub repository',base:'https://github.com/tggm803sc/tggm/'}),
  'mdn':Object.freeze({label:'MDN Web Docs',base:'https://developer.mozilla.org/en-US/docs/Web/'}),
  'wikipedia':Object.freeze({label:'English Wikipedia',base:'https://en.wikipedia.org/wiki/'}),
  'example':Object.freeze({label:'Example.com (smoke testing)',base:'https://example.com/'})
});
export const MODES=Object.freeze(['inspect','extract','compare']);
const SAFE_RELATIVE=/^[A-Za-z0-9._/-]{0,180}$/;
const MAX_ITEMS=40;

export function validateRelativePath(relative){
  if(typeof relative!=='string'||!SAFE_RELATIVE.test(relative)||relative.startsWith('/')
    ||relative.includes('//')||relative.split('/').some(p=>p==='.'||p==='..'))
    throw new Error('tgg_fish_invalid_relative_path');
  return relative;
}
export function validatePlan({site,mode='inspect',path='',comparePath=''}={}){
  if(!Object.hasOwn(TARGETS,site))throw new Error('tgg_fish_unapproved_site');
  if(!MODES.includes(mode))throw new Error('tgg_fish_unsupported_mode');
  const source=TARGETS[site];
  const relative=validateRelativePath(path);
  const second=validateRelativePath(comparePath);
  if(mode==='compare'&&(!second||second===relative))
    throw new Error('tgg_fish_comparison_requires_distinct_pages');
  if(mode!=='compare'&&second)throw new Error('tgg_fish_comparison_not_requested');
  const url=new URL(relative,source.base).href;
  const compareURL=mode==='compare'?new URL(second,source.base).href:null;
  return Object.freeze({site,label:source.label,mode,url,compareURL,base:source.base,limit:MAX_ITEMS});
}
export function requestAllowed(request,plan){
  try{
    const url=new URL(request.url());
    const origin=new URL(plan.base).origin;
    return url.protocol==='https:' && url.origin===origin
      && request.method()==='GET'
      && !['websocket','eventsource'].includes(request.resourceType())
      && !url.username&&!url.password;
  }catch{return false;}
}
export function safePublicLink(raw,plan){
  try{
    const url=new URL(raw);
    const base=new URL(plan.base);
    if(url.origin!==base.origin||url.protocol!=='https:'||url.username||url.password
      ||url.search||url.hash)return null;
    return url.href.slice(0,250);
  }catch{return null;}
}
