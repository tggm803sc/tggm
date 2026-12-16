/** Chaptered presentation for the existing deterministic TGG Review report. */
import {createHash} from 'node:crypto';
import {publicPath} from './engine.mjs';

const SHA=/^[0-9a-f]{40}$/i;
const chapterByRoot=Object.freeze({
  world:'TGG World', 'tgg-connect':'TGG CONNECT', 'tgg-app':'TGG App',
  'tgg-review':'TGG Review and Trust', 'tgg-trust':'TGG Review and Trust',
  'tgg-deploy':'Release and operations', 'tgg-cloud':'Release and operations',
  '.github':'GitHub workflows and policy', docs:'Documentation'
});
const rank={critical:4,high:3,medium:2,low:1,info:0};
function chapter(path){
  return Object.hasOwn(chapterByRoot,path.split('/')[0]) ? chapterByRoot[path.split('/')[0]] : 'Other changes';
}
function kind(path){
  if(/(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Cargo\.lock|poetry\.lock|generated|dist)(?:\/|$)/i.test(path))return 'generated-or-lock';
  if(/(?:^|\/)(?:tests?|__tests__|fixtures)(?:\/|$)|\.(?:test|spec)\.[^.]+$/i.test(path))return 'test-and-fixture';
  return 'source-and-config';
}
function ids(s){
  if(s?.schema!=='tgg.review.v1'||!SHA.test(s.change?.base||'')||!SHA.test(s.change?.head||'')||
     !Array.isArray(s.findings)||s.findings.length>50_000)throw Error('invalid_review_receipt');
  return [s.change.base.toLowerCase(),s.change.head.toLowerCase()];
}
function row(f){
  if(!f||!Object.hasOwn(rank,f.severity)||typeof f.rule!=='string'||!/^[a-z0-9-]{1,80}$/.test(f.rule)||
     !['review','govern','shield','trace','triage','verify'].includes(f.role)||
     (f.line!==null&&(!Number.isSafeInteger(f.line)||f.line<1)))throw Error('invalid_review_finding');
  const path=publicPath(f.path);
  const id=createHash('sha256').update(JSON.stringify([path,f.rule,f.role,f.line])).digest('hex');
  return {id,path,rule:f.rule,role:f.role,line:f.line,severity:f.severity};
}
export function reviewGuide(report, previous=null){
  const [base,head]=ids(report);
  if(!Array.isArray(report.files)||report.files.length>300)throw Error('invalid_guide_file_inventory');
  const groups=new Map(),fileByPath=new Map();
  for(const f of report.files){
    const path=publicPath(f.path);
    if(fileByPath.has(path))throw Error('duplicate_guide_file');
    const name=chapter(path);
    if(!groups.has(name))groups.set(name,{name,files:[],findings:[],partialFiles:0,rank:-1});
    const bucket=groups.get(name);
    bucket.files.push({path,kind:kind(path),partialReview:f.partialReview===true});
    if(f.partialReview===true)bucket.partialFiles++;
    fileByPath.set(path,bucket);
  }
  let older=null,diff=null;
  if(previous!==null){
    const [oldBase,oldHead]=ids(previous);
    if(oldBase!==base||oldHead===head||previous.engine!==report.engine)throw Error('incompatible_previous_review');
    older=new Map(previous.findings.map(f=>{const item=row(f);return [item.id,item.severity];}));
    diff={previousHead:oldHead,newAtThisLocation:0,seenAtThisLocation:0,severityChanged:0,
      notSeenAtThisLocation:0,previousPartial:Number(previous.change.partiallyReviewedFiles)||0};
  }
  const current=new Set();
  for(const signal of report.findings){
    const item=row(signal),bucket=fileByPath.get(item.path);
    if(!bucket)throw Error('finding_outside_review_inventory');
    if(current.has(item.id))continue;
    current.add(item.id);
    if(diff){
      item.comparison=!older.has(item.id)?'new-at-location':older.get(item.id)===item.severity?'seen-at-location':'severity-changed';
      diff[item.comparison==='new-at-location'?'newAtThisLocation':item.comparison==='seen-at-location'?
        'seenAtThisLocation':'severityChanged']++;
    }
    bucket.findings.push(item);
    bucket.rank=Math.max(bucket.rank,rank[item.severity]);
  }
  if(diff)diff.notSeenAtThisLocation=[...older.keys()].filter(id=>!current.has(id)).length;
  const chapters=[...groups.values()].sort((a,b)=>b.rank-a.rank||b.partialFiles-a.partialFiles||
    a.name.localeCompare(b.name)).map(({rank,...group})=>group);
  return {schema:'tgg.review-guide.v1',base,head,chapters,comparison:diff,
    limitations:'Advisory added-line checks only. File labels do not suppress findings. Comparison uses exact file, rule, role and line; moved lines can appear new, and absent findings are not confirmed fixes. Full current review still runs.'};
}
const esc=s=>String(s).replace(/[^a-z0-9./:_ -]/gi,c=>'\\'+c);
export function guideMarkdown(g){
  const lines=['# TGG Review Guide','','Base: '+g.base+'  ','Head: '+g.head,'',
    '> '+g.limitations,''];
  if(g.comparison){
    const c=g.comparison;
    lines.push('## Compared with '+c.previousHead,'',
      'New '+c.newAtThisLocation+' · seen '+c.seenAtThisLocation+' · severity changed '+c.severityChanged+
      ' · not seen '+c.notSeenAtThisLocation+' · prior partial files '+c.previousPartial,'');
  }
  for(const group of g.chapters){
    lines.push('## '+group.name,'',group.files.length+' changed files · '+group.findings.length+
      ' findings · '+group.partialFiles+' partial files','');
    for(const file of group.files)
      lines.push('- '+esc(file.path)+' — '+file.kind+(file.partialReview?' (partial)':''));
    for(const item of group.findings.slice(0,30))
      lines.push('- **'+item.severity+'** '+item.rule+' — '+esc(item.path)+(item.line?':'+item.line:''));
    if(group.findings.length>30)lines.push('- See guide JSON for other findings in this chapter.');
    lines.push('');
  }
  if(!g.chapters.length)lines.push('No changed files in this exact comparison.','');
  return lines.join('\n');
}
