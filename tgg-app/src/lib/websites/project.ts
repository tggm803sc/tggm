export const MAX_WEBSITE_DOCUMENT_BYTES = 512 * 1024;
export const MAX_WEBSITE_SECTIONS = 80;
export type WebsiteDocument = { name:string; slug:string; accent:string; background:string; sections:{id:string;kind:"hero"|"feature"|"cta"|"footer";title:string;body:string;action:string}[] };
export type WebsiteParseResult = {ok:true;value:WebsiteDocument}|{ok:false;error:string};
const record=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const bounded=(v:unknown,n:number):v is string=>typeof v==="string"&&v.length<=n;
export function parseWebsiteDocument(input:unknown):WebsiteParseResult {
 if(!record(input)) return {ok:false,error:"invalid_document"};
 const doc=record(input.project)?input.project:input;
 if(!bounded(doc.name,100)||!doc.name.trim()) return {ok:false,error:"invalid_name"};
 if(typeof doc.slug!=="string"||!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(doc.slug)) return {ok:false,error:"invalid_slug"};
 if(!bounded(doc.accent,7)||!/^#[0-9a-fA-F]{6}$/.test(doc.accent)||!bounded(doc.background,7)||!/^#[0-9a-fA-F]{6}$/.test(doc.background)) return {ok:false,error:"invalid_theme"};
 if(!Array.isArray(doc.sections)||doc.sections.length<1||doc.sections.length>MAX_WEBSITE_SECTIONS) return {ok:false,error:"invalid_sections"};
 const ids=new Set<string>(), sections:WebsiteDocument["sections"]=[];
 for(const item of doc.sections) {
  if(!record(item)||!bounded(item.id,80)||!/^[A-Za-z0-9_-]+$/.test(item.id)||ids.has(item.id)) return {ok:false,error:"invalid_section_id"};
  if(!["hero","feature","cta","footer"].includes(String(item.kind))) return {ok:false,error:"invalid_section_kind"};
  if(!bounded(item.title,180)||!bounded(item.body,4000)||!bounded(item.action,100)) return {ok:false,error:"invalid_section_content"};
  ids.add(item.id); sections.push({id:item.id,kind:item.kind as WebsiteDocument["sections"][number]["kind"],title:item.title,body:item.body,action:item.action});
 }
 const value={name:doc.name.trim(),slug:doc.slug,accent:doc.accent,background:doc.background,sections};
 if(Buffer.byteLength(JSON.stringify(value),"utf8")>MAX_WEBSITE_DOCUMENT_BYTES) return {ok:false,error:"document_too_large"};
 return {ok:true,value};
}
