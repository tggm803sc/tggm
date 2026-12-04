/* Deterministic, read-only fuzzy path ranking for TGG Navigator.
 * Operates only on the repository tree returned by TGG Source; it never reads
 * arbitrary local paths or executes repository content.
 */
function normalize(value){
  return String(value||'').toLowerCase().replace(/\\\\/g,'/').replace(/[^a-z0-9._/-]+/g,' ').trim();
}

function subsequenceScore(candidate, query){
  let qi=0, gaps=0, last=-1;
  for(let i=0;i<candidate.length && qi<query.length;i++){
    if(candidate[i]===query[qi]){
      if(last>=0)gaps+=i-last-1;
      last=i; qi++;
    }
  }
  if(qi!==query.length)return null;
  return Math.max(1, 45 - gaps - Math.max(0,candidate.length-query.length)*0.08);
}

export function rankNavigatorPaths(files, query, {limit=50, extensions=[]}={}){
  const q=normalize(query);
  if(!q)throw new Error('query_required');
  if(q.length>200)throw new Error('query_too_long');
  const terms=q.split(/\\s+/).filter(Boolean);
  const allowed=new Set((Array.isArray(extensions)?extensions:[]).map(x=>String(x).toLowerCase().replace(/^\\./,'')));
  const max=Math.max(1,Math.min(200,Number(limit)||50));
  const ranked=[];
  for(const file of Array.isArray(files)?files:[]){
    if(!file || typeof file.path!=='string')continue;
    const path=normalize(file.path);
    const basename=path.split('/').pop()||path;
    const ext=basename.includes('.')?basename.split('.').pop():'';
    if(allowed.size && !allowed.has(ext))continue;
    let score=0;
    if(path===q)score=120;
    else if(basename===q)score=115;
    else if(path.startsWith(q))score=105;
    else if(basename.startsWith(q))score=100;
    else if(path.includes(q))score=90;
    else if(basename.includes(q))score=85;
    else {
      const perTerm=terms.map(term=>{
        if(path.includes(term))return 18;
        if(basename.includes(term))return 22;
        return subsequenceScore(path,term);
      });
      if(perTerm.some(v=>v===null))continue;
      score=perTerm.reduce((a,b)=>a+b,0);
      if(terms.length>1)score+=5;
    }
    ranked.push({...file,score});
  }
  ranked.sort((a,b)=>b.score-a.score || a.path.localeCompare(b.path));
  return ranked.slice(0,max);
}
