/**
 * ONE TGG OS — TGG Review Suite.
 * Deterministic, evidence-linked PR review with no external model or API key.
 * Findings are heuristics, not proof of exploitable vulnerabilities.
 */
const MAX_FILES=300,MAX_LINES=2000;
const CODE_EXT=/\.(?:[cm]?[jt]sx?|py|sh|bash|vue|svelte)$/i;
const WORKFLOW_FILE=/^\.github\/workflows\/[^/]+\.ya?ml$/i;
const SECRET_ASSIGN=/\b(?:api[_-]?key|password|client[_-]?secret|private[_-]?key)\b\s*[:=]\s*["'][A-Za-z0-9+/_=-]{16,}["']/i;
export const ROLES=Object.freeze([
  {id:'review',name:'TGG Review',purpose:'Patch-level defect signals'},
  {id:'govern',name:'TGG Govern',purpose:'Workflow and ownership governance'},
  {id:'trace',name:'TGG Trace',purpose:'Bounded change impact'},
  {id:'shield',name:'TGG Shield',purpose:'Static security heuristics'},
  {id:'triage',name:'TGG Triage',purpose:'Review priority'},
  {id:'verify',name:'TGG Verify',purpose:'CI evidence recommendations'}
]);
export function publicPath(value){
  if(typeof value!=='string'||!value||value.length>300||
    /[\x00-\x1f\x7f]/.test(value)||value.includes('\\')||
    value.startsWith('/')||value.split('/').some(s=>s==='..'||s===''))
    throw new Error('review_unsafe_file_path');
  return value;
}
const advisory=(role,rule,severity,file,line,why,fix)=>({
  role,rule,severity,path:publicPath(file),line,why,remediation:fix,
  confidence:'heuristic',source:'added-diff-line'
});
export function addedLines(patch,limit=MAX_LINES){
  if(typeof patch!=='string')throw new Error('review_invalid_patch');
  const results=[];let lineNo=0,opened=false;
  for(const line of patch.split('\n')){
    if(line.startsWith('@@')){
      const match=line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if(match){lineNo=Number(match[1]);opened=true;}
    }else if(opened&&line.startsWith('+')&&!line.startsWith('+++')){
      results.push({number:lineNo,text:line.slice(1).slice(0,4000)});
      lineNo++;
      if(results.length>=limit)break;
    }else if(opened&&line.startsWith(' '))lineNo++;
  }
  return results;
}
const SENSITIVE_PREFIX=[
  ['.github/workflows/','GitHub Actions policy'],
  ['tgg-connect/','CONNECT authentication and transport'],
  ['tgg-deploy/','Release and deployment controls'],
  ['tgg-coordination/','Cross-worker coordination'],
  ['tgg-cloud/','Cloud infrastructure'],
  ['tgg-ci/','Release activation policies']
];
const rank={critical:4,high:3,medium:2,low:1,info:0};
// Mask only closed, nonexecuting JavaScript/TypeScript literals, regexes and
// same-line comments. Never suppress an entire test file; executable test
// statements still produce findings. Incomplete/ambiguous syntax fails open.
function executableLine(line,file){
  if(!/\.[cm]?[jt]sx?$/i.test(file))return line;
  const out=Array.from(line),n=line.length;
  const blank=(a,b)=>{for(let k=a;k<b;k++)out[k]=' ';};
  for(let i=0;i<n;){
    const ch=line[i];
    if(ch==="'"||ch==='"'||ch===String.fromCharCode(96)){
      // Template interpolations may execute, so do not mask them.
      if(ch===String.fromCharCode(96)&&line.slice(i).includes('$'+'{')){i++;continue;}
      let j=i+1,escape=false;
      for(;j<n;j++){
        if(escape){escape=false;continue;}
        if(line[j]==='\\'){escape=true;continue;}
        if(line[j]===ch)break;
      }
      if(j===n){i++;continue;}
      blank(i,j+1);i=j+1;continue;
    }
    if(ch==='/'&&line[i+1]==='/'){blank(i,n);break;}
    if(ch==='/'&&line[i+1]==='*'){
      const end=line.indexOf('*/',i+2);
      if(end<0){i++;continue;}
      blank(i,end+2);i=end+2;continue;
    }
    if(ch==='/'){
      const previous=out.slice(0,i).join('').trimEnd().at(-1)||'';
      if('=(,:!{[>'.includes(previous)){
        let j=i+1,escape=false,inClass=false;
        for(;j<n;j++){
          const x=line[j];
          if(escape){escape=false;continue;}
          if(x==='\\'){escape=true;continue;}
          if(x==='['){inClass=true;continue;}
          if(x===']'){inClass=false;continue;}
          if(x==='/'&&!inClass)break;
        }
        if(j<n){
          j++;
          while(j<n&&/[a-z]/i.test(line[j]))j++;
          blank(i,j);i=j;continue;
        }
      }
    }
    i++;
  }
  return out.join('');
}
function lineSignals(line,file,number){
  const found=[],excluded=[];
  const code=executableLine(line,file);
  const add=(role,rule,severity,why,fix)=>found.push(advisory(role,rule,severity,file,number,why,fix));
  const probe=(role,rule,severity,pattern,why,fix,guard)=>{
    if(!pattern.test(line))return;
    const active=guard?guard(code):pattern.test(code);
    if(active)add(role,rule,severity,why,fix);
    else excluded.push({role,rule,severity:'info',path:publicPath(file),line:number,
      classification:'inert-literal-or-regex',
      reason:'Match is confined to a closed literal or regex on this source line; verify unusual syntax manually.'});
  };
  if(WORKFLOW_FILE.test(file)){
    if(/^\s*pull_request_target\s*:/.test(line))
      add('govern','privileged-pr-event','high','Privileged PR event needs a trust-boundary review.','Use pull_request with read-only permissions and no untrusted secrets.');
    if(/^\s*permissions\s*:\s*write-all\b/i.test(line))
      add('govern','workflow-write-all','high','Workflow grants broad repository writes.','Pin individual least-privilege permissions.');
    if(/^\s*runs-on\s*:\s*self-hosted\b/i.test(line))
      add('govern','self-hosted-pr-runner','medium','PR job may run on a persistent machine.','Prefer an isolated hosted runner.');
  }
  if(!CODE_EXT.test(file)&&!WORKFLOW_FILE.test(file))return {found,excluded};
  probe('shield','remote-shell-pipe','high',/\b(?:curl|wget)\b.*\|\s*(?:sh|bash)\b/,
    'New line downloads content directly into a shell.','Pin and verify the artifact before execution.',
    x=>/\b(?:curl|wget)\b.*\|\s*(?:sh|bash)\b/.test(x)||
       /\b(?:execSync|exec|spawnSync|spawn)\s*\(/.test(x));
  probe('shield','dynamic-code-evaluation','medium',/\b(?:eval\s*\(|new\s+Function\s*\()/,
    'Dynamic code evaluation can create an injection boundary.','Prefer fixed dispatch or a parser.');
  probe('shield','disabled-tls-validation','high',
    /\b(?:NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*["']?0|rejectUnauthorized\s*:\s*false)/,
    'Possible TLS certificate validation bypass.','Keep certificate validation enabled.',
    x=>/\b(?:NODE_TLS_REJECT_UNAUTHORIZED\s*=|rejectUnauthorized\s*:)/.test(x));
  probe('shield','possible-embedded-credential','high',SECRET_ASSIGN,
    'Possible long credential literal added; value omitted.','Use a secret reference and rotate exposed credentials.',
    x=>/\b(?:api[_-]?key|password|client[_-]?secret|private[_-]?key)\b\s*[:=]/i.test(x));
  probe('review','html-string-assignment','medium',/\b(?:innerHTML|outerHTML)\s*=/,
    'HTML assignment needs untrusted-input review.','Use textContent or sanitized markup.');
  if(/\.[cm]?[jt]sx?$/i.test(file))
    probe('shield','process-exec-review','medium',/\b(?:execSync|exec)\s*\(/,
      'Process execution needs argument and source auditing.',
      'Use fixed execFile arguments without shell interpolation.');
  return {found,excluded};
}
function domainOf(file){
  const parts=file.split('/');
  return parts.length>1?parts[0]+'/':'repository-root';
}
export function reviewSnapshot(snapshot){
  if(!snapshot||!Array.isArray(snapshot.files)||snapshot.files.length>MAX_FILES)
    throw new Error('review_invalid_or_oversized_snapshot');
  const findings=[],excludedCandidates=[],domains=new Map(),checks=new Set(),files=[];
  let added=0,deleted=0,truncated=0,sensitiveFiles=0,workflowFiles=0;
  for(const file of snapshot.files){
    const name=publicPath(file.path);
    if(typeof file.patch!=='string'||file.patch.length>400000)
      throw new Error('review_invalid_or_oversized_patch');
    const plus=Number(file.added)||0,minus=Number(file.deleted)||0;
    if(plus<0||minus<0||!Number.isFinite(plus+minus))throw new Error('review_invalid_churn');
    added+=plus;deleted+=minus;
    const domain=domainOf(name);domains.set(domain,(domains.get(domain)||0)+1);
    const sensitive=SENSITIVE_PREFIX.find(([prefix])=>name.startsWith(prefix));
    if(sensitive){
      sensitiveFiles++;
      findings.push({role:'govern',rule:'sensitive-module-change',severity:'medium',
        path:name,line:null,why:'Touches '+sensitive[1]+'.',
        remediation:'Require the relevant TGG owner to review this change.',
        confidence:'rule',source:'file-path'});
    }
    if(WORKFLOW_FILE.test(name))workflowFiles++;
    if(name.startsWith('tgg-connect/'))checks.add('CONNECT unit and negative-security regression suite');
    if(name.startsWith('world/'))checks.add('World App Check and relevant browser acceptance');
    if(name.startsWith('tgg-app/'))checks.add('TGG App TypeScript and unit tests');
    if(name.startsWith('tgg-deploy/'))checks.add('Deploy Control Plane contract and smoke checks');
    if(name.startsWith('.github/workflows/'))checks.add('Actions YAML syntax, event and permission review');
    if(/(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|requirements[^/]*\.txt|poetry\.lock)$/i.test(name))
      checks.add('Dependency audit and lockfile integrity check');
    const lines=addedLines(file.patch);
    const partial=!!file.truncated||lines.length>=MAX_LINES;
    if(partial)truncated++;
    for(const line of lines){
      const scanned=lineSignals(line.text,name,line.number);
      findings.push(...scanned.found);
      excludedCandidates.push(...scanned.excluded);
    }
    files.push({path:name,added:plus,deleted:minus,sensitive:!!sensitive,partialReview:partial});
  }
  findings.sort((a,b)=>rank[b.severity]-rank[a.severity]||
    a.path.localeCompare(b.path)||(a.line||0)-(b.line||0));
  const high=findings.filter(x=>rank[x.severity]>=3).length;
  const churn=added+deleted;
  // Workflow changes keep a governance-review floor after filtering inert examples.
  const score=Math.max(workflowFiles?25:0,Math.min(100,Math.round(Math.min(25,churn/50)+
    Math.min(20,sensitiveFiles*7)+Math.min(15,workflowFiles*8)+
    Math.min(35,high*12)+Math.min(15,truncated*5))));
  const priority=score>=75?'P0':score>=50?'P1':score>=25?'P2':'P3';
  return Object.freeze({
    schema:'tgg.review.v1',engine:'deterministic-no-external-llm',
    roles:ROLES.map(r=>r.id),
    change:{base:snapshot.base||null,head:snapshot.head||null,
      files:files.length,added,deleted,domains:[...domains].map(([name,count])=>({name,count})),
      sensitiveFiles,workflowFiles,partiallyReviewedFiles:truncated},
    triage:{score,priority,reason:'Heuristic review priority, not severity certification'},
    checks:{recommended:[...checks].sort(),executedByReviewer:['TGG Review engine negative tests']},
    findings,excludedCandidates,files,
    securityNote:'No model-based reasoning, whole-repository semantic audit, CVE matching or live exploit proof is claimed.'
  });
}
function mdEsc(value){
  return String(value??'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/[|<>]/g,' ').slice(0,450);
}
export function reviewMarkdown(r){
  const tick=String.fromCharCode(96);
  const lines=[
    '# TGG PR Review — '+r.triage.priority,'',
    '> Read-only deterministic reviewer. Findings require human confirmation.','',
    '| Metric | Value |','| --- | --- |',
    '| Files | '+r.change.files+' |','| Added / removed | +'+r.change.added+' / -'+r.change.deleted+' |',
    '| Risk score | '+r.triage.score+'/100 |',
    '| Partially reviewed | '+r.change.partiallyReviewedFiles+' |',
    '','## Findings'
  ];
  if(!r.findings.length)lines.push('No configured static pattern found. This is NOT security certification.');
  for(const f of r.findings.slice(0,100))
    lines.push('- **'+f.severity.toUpperCase()+'** '+mdEsc(f.rule)+' — '+tick+mdEsc(f.path)+
      (f.line?':'+f.line:'')+tick+' ('+f.role+'): '+mdEsc(f.why)+' Next: '+mdEsc(f.remediation));
  if(r.findings.length>100)lines.push('- Additional findings in the JSON artifact.');
  lines.push('','## Classified inert examples ('+r.excludedCandidates.length+')',
    'These informational observations are not counted as executable findings.');
  for(const x of r.excludedCandidates.slice(0,60))
    lines.push('- INFO '+mdEsc(x.rule)+' — '+tick+mdEsc(x.path)+':'+x.line+tick+
      ' ('+mdEsc(x.classification)+')');
  if(r.excludedCandidates.length>60)lines.push('- Additional observations in JSON.');
  lines.push('','## Affected areas');
  for(const d of r.change.domains)lines.push('- '+mdEsc(d.name)+' ('+d.count+' changed files)');
  lines.push('','## Suggested checks');
  for(const item of r.checks.recommended)lines.push('- '+mdEsc(item));
  if(!r.checks.recommended.length)lines.push('- Run relevant project CI and manual functional review.');
  lines.push('','**Limitations:** '+r.securityNote,'',
    '**No merges, fixes, deployments, PR comments, or live-save changes were performed.**');
  return lines.join('\n')+'\n';
}
