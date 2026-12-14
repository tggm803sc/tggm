/**
 * TGG Trust Studio v1 — bounded offline repository scanner.
 * Static heuristics and package inventory; NOT semantic AI, an authoritative
 * CVE feed, proven exploitability, malware detection or a live pentest.
 * NEVER returns scanned source lines or suspect secret values.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import {publicPath} from '../tgg-review/engine.mjs';

const MAX_FILES=5000,MAX_FILE_BYTES=262144,MAX_TOTAL_BYTES=48*1024*1024;
const MAX_FINDINGS=1000,MAX_COMPONENTS=6000;
const rank={critical:4,high:3,medium:2,low:1,info:0};
const EXT=/\.(?:[cm]?[jt]sx?|py|sh|bash|json|jsonc|ya?ml|tf|hcl|toml|ini|conf|xml|properties|env\.example)$/i;
const NAME=/(?:^|\/)(?:Dockerfile(?:\.[^/]*)?|Containerfile|Makefile|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|requirements(?:-[^/]*)?\.txt|package\.json)$/i;
const SAFE_REGISTRY=new Set(['registry.npmjs.org','npm.pkg.github.com']);
const SHA=/^[a-f0-9]{40}$/i;
const WINDOW=18;

export function eligibleSource(name){
  try{publicPath(name);}catch{return false;}
  if(name.split('/').some(x=>/^(?:node_modules|dist|build|coverage|vendor|\.git)$/i.test(x)))return false;
  if(/(?:^|\/)(?:\.env(?:\..+)?|[^/]+\.(?:pem|key|p12|pfx|keystore|jks|der|sqlite|db)|credentials?\.[^/]+|secrets?\.[^/]+)$/i.test(name))return false;
  return EXT.test(name)||NAME.test(name)||name.startsWith('.github/workflows/');
}
export const LIMITS=Object.freeze({maxFiles:MAX_FILES,maxPerFileBytes:MAX_FILE_BYTES,maxTotalBytes:MAX_TOTAL_BYTES,maxFindings:MAX_FINDINGS,maxComponents:MAX_COMPONENTS});
const digest=value=>crypto.createHash('sha256').update(value).digest('hex').slice(0,16);
function issue(rule,severity,category,file,line,why,action,confidence='heuristic'){
  return {id:digest([rule,file,line].join(':')),rule,severity,category,
    path:publicPath(file),line,why,action,confidence,
    evidence:'bounded static source signal; source values intentionally omitted',
    verifiedExploit:false,ownerApproved:false};
}
// Mask fully closed inert JS/TS string literals, comments and regular expressions.
// Ambiguous multiline syntax and interpolated templates remain reviewable.
function executableJsSourceLine(line){
  const out=Array.from(line),n=line.length;
  const blank=(a,b)=>{for(let k=a;k<b;k++)out[k]=' ';};
  for(let i=0;i<n;){
    const ch=line[i];
    if(ch==="'"||ch==='"'||ch===String.fromCharCode(96)){
      let j=i+1,escaped=false;
      for(;j<n;j++){
        if(escaped){escaped=false;continue;}
        if(line[j]===String.fromCharCode(92)){escaped=true;continue;}
        if(line[j]===ch)break;
      }
      if(j===n){i++;continue;}
      if(ch===String.fromCharCode(96)&&line.slice(i,j+1).includes(String.fromCharCode(36,123))){i++;continue;}
      blank(i,j+1);i=j+1;continue;
    }
    if(ch==='/'&&line[i+1]==='/'){blank(i,n);break;}
    if(ch==='/'&&line[i+1]==='*'){
      const stop=line.indexOf('*/',i+2);
      if(stop<0){i++;continue;}
      blank(i,stop+2);i=stop+2;continue;
    }
    if(ch==='/'){
      const preceding=out.slice(0,i).join('').trimEnd().at(-1)||'';
      if('=(,:!{[>?'.includes(preceding)){
        let j=i+1,escaped=false,inClass=false;
        for(;j<n;j++){
          const x=line[j];
          if(escaped){escaped=false;continue;}
          if(x===String.fromCharCode(92)){escaped=true;continue;}
          if(x==='['){inClass=true;continue;}
          if(x===']'){inClass=false;continue;}
          if(x==='/'&&!inClass)break;
        }
        if(j<n){j++;while(j<n&&/[a-z]/i.test(line[j]))j++;
          blank(i,j);i=j;continue;}
      }
    }
    i++;
  }
  return out.join('');
}
function detectLines(file,content){
  const findings=[],lines=content.split('\n'),workflow=/^\.github\/workflows\/[^/]+\.ya?ml$/i.test(file);
  const compose=/(?:^|\/)(?:compose|docker-compose)(?:\.[\w-]+)?\.ya?ml$/i.test(file);
  const docker=/(?:^|\/)(?:Dockerfile|Containerfile)(?:\.[^/]*)?$/i.test(file);
  const tf=/\.(?:tf|hcl)$/.test(file);
  const code=/\.(?:[cm]?[jt]sx?|py|sh|bash)$/.test(file);
  const add=(rule,severity,category,i,why,action,confidence)=>findings.push(issue(rule,severity,category,file,i+1,why,action,confidence));
  for(let i=0;i<Math.min(lines.length,8000);i++){
    const line=lines[i];
    if(line.length>20000)continue;
    if(/^\s*(?:#|\/\/|\*|<!--)/.test(line))continue;
    if(workflow){
      if(/^\s*pull_request_target\s*:/.test(line))add('privileged-pr-event','high','workflow',i,'Privileged PR trigger needs source trust review.','Use pull_request and least-privilege credentials where possible.');
      if(/^\s*permissions\s*:\s*write-all\b/.test(line))add('workflow-write-all','high','workflow',i,'Broad workflow write permissions.','Pin only essential permission scopes and owner-review all writes.');
      if(/^\s*runs-on\s*:\s*self-hosted\b/.test(line))add('persistent-runner','high','workflow',i,'Persistent runner may process untrusted PR code.','Use disposable hosted runners for untrusted pull requests.');
      const uses=line.match(/^\s*-?\s*uses:\s*([a-z0-9_.-]+\/[a-z0-9_.\/-]+)@([^\s#]+)/i);
      if(uses&&!/^[a-f0-9]{40}$/.test(uses[2]))add('unpinned-action','low','supply-chain',i,'Third-party action pinned by mutable tag/ref, not immutable SHA.','Review publisher provenance and pin to a reviewed full commit SHA.');
      if(/\$\{\{\s*secrets\.[^}]+\}\}/.test(line)&&/\b(?:run|env|with):/.test(line))add('workflow-secret-exposure-review','medium','workflow',i,'Secrets used in workflow stanza require PR trust-boundary review.','Restrict secrets to trusted jobs; avoid untrusted PR execution.');
    }
    if(compose){
      if(/^\s*privileged:\s*true\b/.test(line))add('privileged-container','critical','container',i,'Container requests privileged mode.','Remove privileged and use scoped capabilities only when justified.');
      if(/^\s*network_mode:\s*host\b/.test(line))add('host-network-container','high','container',i,'Container shares host network namespace.','Use an isolated internal bridge and loopback host binds.');
      if(/\/var\/run\/docker\.sock/.test(line))add('docker-socket-mount','critical','container',i,'Docker socket mount grants powerful host control.','Remove the mount and isolate build operations.');
      if(/-\s*["']?0\.0\.0\.0:\d+:\d+/.test(line))add('all-interface-host-port','high','container',i,'Container port explicitly published to all host interfaces.','Bind to 127.0.0.1 or require an owner-reviewed firewall and TLS front end.');
    }
    if(docker){
      if(/^\s*FROM\s+\S+:latest\b/i.test(line))add('mutable-base-image','medium','supply-chain',i,'Base container image uses mutable latest tag.','Pin a reviewed immutable image digest.');
      if(/^\s*USER\s+(?:root|0)\s*$/i.test(line))add('container-root-user','medium','container',i,'Container explicitly runs as root.','Use a least-privilege UID if compatible with the workload.');
    }
    if(tf){
      if(/0\.0\.0\.0\/0/.test(line)&&/cidr|ingress|source|security_group/i.test(line))add('public-ingress-cidr','high','cloud',i,'Infrastructure source may allow access from all IPv4 addresses.','Review intended exposure and narrow network ranges.');
      if(/["']\*["']/.test(line)&&/\b(?:actions?|resources?)\b/i.test(line))add('cloud-wildcard-policy','medium','cloud',i,'Infrastructure policy may grant wildcard rights.','Constrain actions and resources to required values.');
    }
    if(code){
      const js=/\.[cm]?[jt]sx?$/i.test(file);
      const executable=js?executableJsSourceLine(line):line;
      if(/\b(?:eval\s*\(|new\s+Function\s*\()/i.test(executable))add('dynamic-evaluation','medium','code',i,'Dynamic code execution may introduce injection.','Replace dynamic evaluation with an explicit allowlist.');
      if(/\brejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*0\b/.test(executable))add('tls-verification-disabled','high','code',i,'TLS verification may be disabled.','Keep certificate validation enabled.');
      if(/\b(?:exec|execSync)\s*\(/.test(executable))add('shell-execution-review','medium','code',i,'Shell execution requires careful input and escaping review.','Prefer execFile with fixed arguments and no shell interpolation.');
      if(/\b(?:innerHTML|outerHTML)\s*=/.test(executable))add('html-injection-review','medium','code',i,'HTML assignment may process untrusted data.','Use textContent or trusted sanitization with an explicit threat model.');
      const shellPipe=/\b(?:curl|wget)\b.{0,160}\|\s*(?:bash|sh)\b/;
      if(shellPipe.test(executable)||(js&&/\b(?:execSync|exec|spawnSync|spawn)\s*\(/.test(executable)&&shellPipe.test(line)))
        add('download-execute-pipe','high','supply-chain',i,'Pipeline downloads and immediately executes unverified code.','Download separately, pin hash and validate publisher.');
      // Embedded credentials are string assignments; raw candidate is inspected
      // but the reporter never emits the value or original source line.
      if(/\b(?:password|api[_-]?key|client[_-]?secret|private[_-]?key)\s*[:=]\s*['"][^'"]{16,}['"]/i.test(line))add('possible-hardcoded-secret','high','secrets',i,'Possible embedded credential literal; value redacted.','Verify and rotate any real exposed credential; use secret storage.');
    }
  }
  return findings;
}
export function packageInventory(file,content){
  const components=[],findings=[];
  if(!file.endsWith('package-lock.json'))return {components,findings,processed:false};
  let parsed;
  try{parsed=JSON.parse(content);}catch{
    return {components,findings:[issue('invalid-lockfile','medium','dependencies',file,null,
      'Package lock cannot be parsed.','Regenerate a reviewed, reproducible lockfile.')],processed:false};
  }
  if(!parsed||typeof parsed!=='object'||!parsed.packages||typeof parsed.packages!=='object')
    return {components,findings:[issue('unsupported-lockfile','medium','dependencies',file,null,
      'Lockfile lacks supported npm package inventory.','Review lockfileVersion and package manager.')],processed:false};
  const entries=Object.entries(parsed.packages);
  for(const [at,p] of entries.slice(0,MAX_COMPONENTS)){
    if(!at||!p||typeof p!=='object')continue;
    const name=at.replace(/^.*?node_modules\//,'').slice(0,180);
    const version=typeof p.version==='string'?p.version.slice(0,80):'unknown';
    if(!/^[\w@.+/-]{1,180}$/.test(name)||!(/^[\w.+~^:-]{1,80}$/.test(version)))continue;
    const entry={name,version,lockfile:file,license:typeof p.license==='string'?p.license.slice(0,70):null,
      integrityPresent:typeof p.integrity==='string'&&p.integrity.length>16,
      installScript:Boolean(p.hasInstallScript)};
    components.push(entry);
    if(p.hasInstallScript)findings.push(issue('dependency-install-script','low','dependencies',file,null,
      'A locked dependency has an install script; this is not proof of malware.','Review package provenance and lifecycle scripts.'));
    if(typeof p.resolved==='string'&&p.resolved.startsWith('http')){
      try{const u=new URL(p.resolved);if(u.protocol!=='https:'||!SAFE_REGISTRY.has(u.hostname))
        findings.push(issue('nonstandard-dependency-source','medium','supply-chain',file,null,
        'Locked dependency fetched from a nonstandard or insecure registry.','Review and allowlist the intended package registry.'));}catch{
        findings.push(issue('invalid-dependency-source','medium','supply-chain',file,null,
          'Locked dependency has an invalid source URL.','Pin reviewed HTTPS registry origin.'));
      }
    }
  }
  if(entries.length>MAX_COMPONENTS)findings.push(issue('dependency-inventory-truncated','medium','coverage',file,null,
    'Package inventory exceeds bounded parser budget.','Perform a larger independent inventory before release.'));
  return {components,findings,processed:true};
}
function importsOf(content){
  const values=[];let match;
  const rules=[/\b(?:import|export)\s+(?:[^'"\n]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g];
  for(const re of rules)while((match=re.exec(content))!==null&&values.length<100)values.push(match[1]);
  return values.filter(v=>v.startsWith('.'));
}
function dependencyGraph(files){
  const names=new Set(files.map(x=>x.path)),reverse=new Map();
  for(const f of files){
    if(!/\.[cm]?[jt]sx?$/.test(f.path))continue;
    for(const imp of importsOf(f.content)){
      const src=path.posix.normalize(path.posix.join(path.posix.dirname(f.path),imp));
      if(src.startsWith('../')||src.startsWith('/'))continue;
      const target=[src,src+'.js',src+'.mjs',src+'.ts',src+'.tsx',src+'/index.js',src+'/index.ts'].find(x=>names.has(x));
      if(target){if(!reverse.has(target))reverse.set(target,new Set());reverse.get(target).add(f.path);}
    }
  }
  return reverse;
}
function usedBy(graph,name){
  const out=new Set(),queue=[{p:name,n:0}];
  while(queue.length&&out.size<25){
    const next=queue.shift();if(next.n>=2)continue;
    for(const p of graph.get(next.p)||[])if(!out.has(p)&&p!==name){
      out.add(p);queue.push({p,n:next.n+1});
    }
  }
  return [...out].sort().slice(0,10);
}
export function scanRepository({files=[],headSha='0'.repeat(40),review=null,skipped=[]}={}){
  if(!SHA.test(headSha)||!Array.isArray(files)||files.length>MAX_FILES||!Array.isArray(skipped))
    throw Error('trust_invalid_or_oversized_input');
  const safe=[],localSkipped=skipped.map(x=>({path:publicPath(x.path),reason:String(x.reason).slice(0,80)}));
  let bytes=0;
  for(const f of files){
    if(!f||!eligibleSource(f.path)||typeof f.content!=='string')throw Error('trust_invalid_file');
    const size=Buffer.byteLength(f.content);
    if(size>MAX_FILE_BYTES||bytes+size>MAX_TOTAL_BYTES){
      localSkipped.push({path:f.path,reason:'file_or_total_byte_limit'});continue;
    }
    bytes+=size;safe.push({path:publicPath(f.path),content:f.content});
  }
  safe.sort((a,b)=>a.path.localeCompare(b.path));
  const graph=dependencyGraph(safe),found=[],components=[];
  let npmLocks=0;
  for(const f of safe){
    found.push(...detectLines(f.path,f.content));
    if(f.path.endsWith('package-lock.json')){
      const pkg=packageInventory(f.path,f.content);npmLocks+=Number(pkg.processed);
      found.push(...pkg.findings);components.push(...pkg.components);
    }
  }
  const unique=new Map();
  for(const item of found){const key=item.path+':'+item.line+':'+item.rule;
    if(!unique.has(key))unique.set(key,item);}
  const all=[...unique.values()].sort((a,b)=>rank[b.severity]-rank[a.severity]||
    a.path.localeCompare(b.path)||(a.line??0)-(b.line??0)||a.rule.localeCompare(b.rule));
  const trimmed=all.slice(0,MAX_FINDINGS).map(f=>({...f,
    impactedByStaticImports:usedBy(graph,f.path),triagePriority:
    rank[f.severity]>=4?'P0':rank[f.severity]===3?'P1':rank[f.severity]===2?'P2':'P3'}));
  const deps=[...new Map(components.map(c=>[c.lockfile+':'+c.name+'@'+c.version,c])).values()]
    .slice(0,MAX_COMPONENTS).sort((a,b)=>a.name.localeCompare(b.name)||a.version.localeCompare(b.version));
  const incomplete=localSkipped.length>0||all.length>MAX_FINDINGS||components.length>MAX_COMPONENTS;
  const severe=trimmed.filter(x=>rank[x.severity]>=3).length;
  const reviewPriority=review?.triage?.priority||null;
  const overall=incomplete?'REVIEW_INCOMPLETE':severe>0?'SECURITY_REVIEW_REQUIRED':'NO_HIGH_STATIC_SIGNAL';
  return Object.freeze({
    schema:'tgg.trust.v1',status:overall,engine:'deterministic-keyless-static-analysis',
    source:{repository:'tggm803sc/tggm',headSha,readOnly:true,networkCalls:0,
      sourceUploads:0,executedUntrustedProjectCode:false},
    coverage:{totalSelected:files.length,scanned:safe.length,bytesScanned:bytes,
      skipped:localSkipped.length,skippedFiles:localSkipped.slice(0,50),
      findingsTruncated:Math.max(0,all.length-MAX_FINDINGS),
      componentsTruncated:Math.max(0,components.length-MAX_COMPONENTS),
      complete:!incomplete,npmLockfilesParsed:npmLocks,staticImportGraphOnly:true},
    findings:trimmed,
    dependencies:{inventory:deps,total:deps.length,cveDatabaseConsulted:false,
      malwareTested:false,sbomFormat:'tgg-internal-package-inventory-v1'},
    risk:{highOrCriticalSignals:severe,priority:incomplete?'MANUAL':severe>0?'P1':reviewPriority||'P3',
      requiresHumanReview:true,fixesApplied:0},
    capabilities:{pullRequestReview:Boolean(review),wholeRepoStaticScan:true,
      dependencyInventory:true,liveCVEVerification:false,cloudLiveVerification:false,
      pentestExecuted:false,aiReasoning:false,autofixMerged:false},
    approval:{ownerApproved:false,readyToMerge:false,merge:false,deploy:false,
      liveScanning:false,studioStartup:false},
    note:'Static heuristics can miss real vulnerabilities and produce false positives. No CVE, exploitability, malware or deployed cloud assertion without independent evidence.'
  });
}
+'{')){i++;continue;}
      let j=i+1,escaped=false;
      for(;j<n;j++){
        if(escaped){escaped=false;continue;}
        if(line[j]==='\\'){escaped=true;continue;}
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
      if('=(,:!{[>?'.includes(previous)){
        let j=i+1,escaped=false,inClass=false;
        for(;j<n;j++){
          const x=line[j];
          if(escaped){escaped=false;continue;}
          if(x==='\\'){escaped=true;continue;}
          if(x==='['){inClass=true;continue;}
          if(x===']'){inClass=false;continue;}
          if(x==='/'&&!inClass)break;
        }
        if(j<n){j++;while(j<n&&/[a-z]/i.test(line[j]))j++;
          blank(i,j);i=j;continue;}
      }
    }
    i++;
  }
  return out.join('');
}
function detectLines(file,content){
  const findings=[],lines=content.split('\n'),workflow=/^\.github\/workflows\/[^/]+\.ya?ml$/i.test(file);
  const compose=/(?:^|\/)(?:compose|docker-compose)(?:\.[\w-]+)?\.ya?ml$/i.test(file);
  const docker=/(?:^|\/)(?:Dockerfile|Containerfile)(?:\.[^/]*)?$/i.test(file);
  const tf=/\.(?:tf|hcl)$/.test(file);
  const code=/\.(?:[cm]?[jt]sx?|py|sh|bash)$/.test(file);
  const add=(rule,severity,category,i,why,action,confidence)=>findings.push(issue(rule,severity,category,file,i+1,why,action,confidence));
  for(let i=0;i<Math.min(lines.length,8000);i++){
    const line=lines[i];
    if(line.length>20000)continue;
    if(/^\s*(?:#|\/\/|\*|<!--)/.test(line))continue;
    if(workflow){
      if(/^\s*pull_request_target\s*:/.test(line))add('privileged-pr-event','high','workflow',i,'Privileged PR trigger needs source trust review.','Use pull_request and least-privilege credentials where possible.');
      if(/^\s*permissions\s*:\s*write-all\b/.test(line))add('workflow-write-all','high','workflow',i,'Broad workflow write permissions.','Pin only essential permission scopes and owner-review all writes.');
      if(/^\s*runs-on\s*:\s*self-hosted\b/.test(line))add('persistent-runner','high','workflow',i,'Persistent runner may process untrusted PR code.','Use disposable hosted runners for untrusted pull requests.');
      const uses=line.match(/^\s*-?\s*uses:\s*([a-z0-9_.-]+\/[a-z0-9_.\/-]+)@([^\s#]+)/i);
      if(uses&&!/^[a-f0-9]{40}$/.test(uses[2]))add('unpinned-action','low','supply-chain',i,'Third-party action pinned by mutable tag/ref, not immutable SHA.','Review publisher provenance and pin to a reviewed full commit SHA.');
      if(/\$\{\{\s*secrets\.[^}]+\}\}/.test(line)&&/\b(?:run|env|with):/.test(line))add('workflow-secret-exposure-review','medium','workflow',i,'Secrets used in workflow stanza require PR trust-boundary review.','Restrict secrets to trusted jobs; avoid untrusted PR execution.');
    }
    if(compose){
      if(/^\s*privileged:\s*true\b/.test(line))add('privileged-container','critical','container',i,'Container requests privileged mode.','Remove privileged and use scoped capabilities only when justified.');
      if(/^\s*network_mode:\s*host\b/.test(line))add('host-network-container','high','container',i,'Container shares host network namespace.','Use an isolated internal bridge and loopback host binds.');
      if(/\/var\/run\/docker\.sock/.test(line))add('docker-socket-mount','critical','container',i,'Docker socket mount grants powerful host control.','Remove the mount and isolate build operations.');
      if(/-\s*["']?0\.0\.0\.0:\d+:\d+/.test(line))add('all-interface-host-port','high','container',i,'Container port explicitly published to all host interfaces.','Bind to 127.0.0.1 or require an owner-reviewed firewall and TLS front end.');
    }
    if(docker){
      if(/^\s*FROM\s+\S+:latest\b/i.test(line))add('mutable-base-image','medium','supply-chain',i,'Base container image uses mutable latest tag.','Pin a reviewed immutable image digest.');
      if(/^\s*USER\s+(?:root|0)\s*$/i.test(line))add('container-root-user','medium','container',i,'Container explicitly runs as root.','Use a least-privilege UID if compatible with the workload.');
    }
    if(tf){
      if(/0\.0\.0\.0\/0/.test(line)&&/cidr|ingress|source|security_group/i.test(line))add('public-ingress-cidr','high','cloud',i,'Infrastructure source may allow access from all IPv4 addresses.','Review intended exposure and narrow network ranges.');
      if(/["']\*["']/.test(line)&&/\b(?:actions?|resources?)\b/i.test(line))add('cloud-wildcard-policy','medium','cloud',i,'Infrastructure policy may grant wildcard rights.','Constrain actions and resources to required values.');
    }
    if(code){
      if(/\b(?:eval\s*\(|new\s+Function\s*\()/i.test(line)&&!/\b(?:test\s*\(|assert|\.match\()/i.test(line))add('dynamic-evaluation','medium','code',i,'Dynamic code execution may introduce injection.','Replace dynamic evaluation with an explicit allowlist.');
      if(/\brejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0\b/.test(line))add('tls-verification-disabled','high','code',i,'TLS verification may be disabled.','Keep certificate validation enabled.');
      if(/\b(?:exec|execSync)\s*\(\s*(?:`|\w+\b)/.test(line)&&!file.endsWith('.test.js'))add('shell-execution-review','medium','code',i,'Shell execution requires careful input and escaping review.','Prefer execFile with fixed arguments and no shell interpolation.');
      if(/\b(?:innerHTML|outerHTML)\s*=/.test(line))add('html-injection-review','medium','code',i,'HTML assignment may process untrusted data.','Use textContent or trusted sanitization with an explicit threat model.');
      if(/\b(?:curl|wget)\b.{0,160}\|\s*(?:bash|sh)\b/.test(line))add('download-execute-pipe','high','supply-chain',i,'Pipeline downloads and immediately executes unverified code.','Download separately, pin hash and validate publisher.');
      if(/\b(?:password|api[_-]?key|client[_-]?secret|private[_-]?key)\s*[:=]\s*['"][^'"]{16,}['"]/i.test(line))add('possible-hardcoded-secret','high','secrets',i,'Possible embedded credential literal; value redacted.','Verify and rotate any real exposed credential; use secret storage.');
    }
  }
  return findings;
}
export function packageInventory(file,content){
  const components=[],findings=[];
  if(!file.endsWith('package-lock.json'))return {components,findings,processed:false};
  let parsed;
  try{parsed=JSON.parse(content);}catch{
    return {components,findings:[issue('invalid-lockfile','medium','dependencies',file,null,
      'Package lock cannot be parsed.','Regenerate a reviewed, reproducible lockfile.')],processed:false};
  }
  if(!parsed||typeof parsed!=='object'||!parsed.packages||typeof parsed.packages!=='object')
    return {components,findings:[issue('unsupported-lockfile','medium','dependencies',file,null,
      'Lockfile lacks supported npm package inventory.','Review lockfileVersion and package manager.')],processed:false};
  const entries=Object.entries(parsed.packages);
  for(const [at,p] of entries.slice(0,MAX_COMPONENTS)){
    if(!at||!p||typeof p!=='object')continue;
    const name=at.replace(/^.*?node_modules\//,'').slice(0,180);
    const version=typeof p.version==='string'?p.version.slice(0,80):'unknown';
    if(!/^[\w@.+/-]{1,180}$/.test(name)||!(/^[\w.+~^:-]{1,80}$/.test(version)))continue;
    const entry={name,version,lockfile:file,license:typeof p.license==='string'?p.license.slice(0,70):null,
      integrityPresent:typeof p.integrity==='string'&&p.integrity.length>16,
      installScript:Boolean(p.hasInstallScript)};
    components.push(entry);
    if(p.hasInstallScript)findings.push(issue('dependency-install-script','low','dependencies',file,null,
      'A locked dependency has an install script; this is not proof of malware.','Review package provenance and lifecycle scripts.'));
    if(typeof p.resolved==='string'&&p.resolved.startsWith('http')){
      try{const u=new URL(p.resolved);if(u.protocol!=='https:'||!SAFE_REGISTRY.has(u.hostname))
        findings.push(issue('nonstandard-dependency-source','medium','supply-chain',file,null,
        'Locked dependency fetched from a nonstandard or insecure registry.','Review and allowlist the intended package registry.'));}catch{
        findings.push(issue('invalid-dependency-source','medium','supply-chain',file,null,
          'Locked dependency has an invalid source URL.','Pin reviewed HTTPS registry origin.'));
      }
    }
  }
  if(entries.length>MAX_COMPONENTS)findings.push(issue('dependency-inventory-truncated','medium','coverage',file,null,
    'Package inventory exceeds bounded parser budget.','Perform a larger independent inventory before release.'));
  return {components,findings,processed:true};
}
function importsOf(content){
  const values=[];let match;
  const rules=[/\b(?:import|export)\s+(?:[^'"\n]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g];
  for(const re of rules)while((match=re.exec(content))!==null&&values.length<100)values.push(match[1]);
  return values.filter(v=>v.startsWith('.'));
}
function dependencyGraph(files){
  const names=new Set(files.map(x=>x.path)),reverse=new Map();
  for(const f of files){
    if(!/\.[cm]?[jt]sx?$/.test(f.path))continue;
    for(const imp of importsOf(f.content)){
      const src=path.posix.normalize(path.posix.join(path.posix.dirname(f.path),imp));
      if(src.startsWith('../')||src.startsWith('/'))continue;
      const target=[src,src+'.js',src+'.mjs',src+'.ts',src+'.tsx',src+'/index.js',src+'/index.ts'].find(x=>names.has(x));
      if(target){if(!reverse.has(target))reverse.set(target,new Set());reverse.get(target).add(f.path);}
    }
  }
  return reverse;
}
function usedBy(graph,name){
  const out=new Set(),queue=[{p:name,n:0}];
  while(queue.length&&out.size<25){
    const next=queue.shift();if(next.n>=2)continue;
    for(const p of graph.get(next.p)||[])if(!out.has(p)&&p!==name){
      out.add(p);queue.push({p,n:next.n+1});
    }
  }
  return [...out].sort().slice(0,10);
}
export function scanRepository({files=[],headSha='0'.repeat(40),review=null,skipped=[]}={}){
  if(!SHA.test(headSha)||!Array.isArray(files)||files.length>MAX_FILES||!Array.isArray(skipped))
    throw Error('trust_invalid_or_oversized_input');
  const safe=[],localSkipped=skipped.map(x=>({path:publicPath(x.path),reason:String(x.reason).slice(0,80)}));
  let bytes=0;
  for(const f of files){
    if(!f||!eligibleSource(f.path)||typeof f.content!=='string')throw Error('trust_invalid_file');
    const size=Buffer.byteLength(f.content);
    if(size>MAX_FILE_BYTES||bytes+size>MAX_TOTAL_BYTES){
      localSkipped.push({path:f.path,reason:'file_or_total_byte_limit'});continue;
    }
    bytes+=size;safe.push({path:publicPath(f.path),content:f.content});
  }
  safe.sort((a,b)=>a.path.localeCompare(b.path));
  const graph=dependencyGraph(safe),found=[],components=[];
  let npmLocks=0;
  for(const f of safe){
    found.push(...detectLines(f.path,f.content));
    if(f.path.endsWith('package-lock.json')){
      const pkg=packageInventory(f.path,f.content);npmLocks+=Number(pkg.processed);
      found.push(...pkg.findings);components.push(...pkg.components);
    }
  }
  const unique=new Map();
  for(const item of found){const key=item.path+':'+item.line+':'+item.rule;
    if(!unique.has(key))unique.set(key,item);}
  const all=[...unique.values()].sort((a,b)=>rank[b.severity]-rank[a.severity]||
    a.path.localeCompare(b.path)||(a.line??0)-(b.line??0)||a.rule.localeCompare(b.rule));
  const trimmed=all.slice(0,MAX_FINDINGS).map(f=>({...f,
    impactedByStaticImports:usedBy(graph,f.path),triagePriority:
    rank[f.severity]>=4?'P0':rank[f.severity]===3?'P1':rank[f.severity]===2?'P2':'P3'}));
  const deps=[...new Map(components.map(c=>[c.lockfile+':'+c.name+'@'+c.version,c])).values()]
    .slice(0,MAX_COMPONENTS).sort((a,b)=>a.name.localeCompare(b.name)||a.version.localeCompare(b.version));
  const incomplete=localSkipped.length>0||all.length>MAX_FINDINGS||components.length>MAX_COMPONENTS;
  const severe=trimmed.filter(x=>rank[x.severity]>=3).length;
  const reviewPriority=review?.triage?.priority||null;
  const overall=incomplete?'REVIEW_INCOMPLETE':severe>0?'SECURITY_REVIEW_REQUIRED':'NO_HIGH_STATIC_SIGNAL';
  return Object.freeze({
    schema:'tgg.trust.v1',status:overall,engine:'deterministic-keyless-static-analysis',
    source:{repository:'tggm803sc/tggm',headSha,readOnly:true,networkCalls:0,
      sourceUploads:0,executedUntrustedProjectCode:false},
    coverage:{totalSelected:files.length,scanned:safe.length,bytesScanned:bytes,
      skipped:localSkipped.length,skippedFiles:localSkipped.slice(0,50),
      findingsTruncated:Math.max(0,all.length-MAX_FINDINGS),
      componentsTruncated:Math.max(0,components.length-MAX_COMPONENTS),
      complete:!incomplete,npmLockfilesParsed:npmLocks,staticImportGraphOnly:true},
    findings:trimmed,
    dependencies:{inventory:deps,total:deps.length,cveDatabaseConsulted:false,
      malwareTested:false,sbomFormat:'tgg-internal-package-inventory-v1'},
    risk:{highOrCriticalSignals:severe,priority:incomplete?'MANUAL':severe>0?'P1':reviewPriority||'P3',
      requiresHumanReview:true,fixesApplied:0},
    capabilities:{pullRequestReview:Boolean(review),wholeRepoStaticScan:true,
      dependencyInventory:true,liveCVEVerification:false,cloudLiveVerification:false,
      pentestExecuted:false,aiReasoning:false,autofixMerged:false},
    approval:{ownerApproved:false,readyToMerge:false,merge:false,deploy:false,
      liveScanning:false,studioStartup:false},
    note:'Static heuristics can miss real vulnerabilities and produce false positives. No CVE, exploitability, malware or deployed cloud assertion without independent evidence.'
  });
}
