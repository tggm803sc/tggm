// Original TGG concept asset approval and production handoff.
export function createConcept({id, title, kind, brief}) {
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id) || !['character','environment','vehicle','prop','storyboard'].includes(kind) || !title?.trim() || !brief?.trim()) throw Error('Invalid concept');
  return {id,title,kind,brief,versions:[],approved:null};
}
export function addVersion(concept,{asset,provenance,rights}) {
  if(typeof asset!=='string'||!asset.trim()||typeof provenance!=='string'||!provenance.trim()||!['original','licensed','public-domain'].includes(rights)) throw Error('Asset provenance and rights required');
  return {...concept,versions:[...concept.versions,{version:concept.versions.length+1,asset,provenance,rights}],approved:null};
}
export function approve(concept,version,reviewer) {
  if(!concept.versions.some(v=>v.version===version)||typeof reviewer!=='string'||!reviewer.trim()) throw Error('Invalid approval');
  return {...concept,approved:{version,reviewer}};
}
export function handoff(concept) {
  const v=concept.versions.find(v=>v.version===concept.approved?.version);
  if(!v) throw Error('Approval required');
  return {conceptId:concept.id,kind:concept.kind,...v,reviewer:concept.approved.reviewer,target:'world/',status:'awaiting-production'};
}
