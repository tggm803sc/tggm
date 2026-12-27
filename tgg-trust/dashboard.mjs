/** Pure offline HTML. No CDN, model, telemetry, service worker or API. */
const esc=value=>String(value??'').replace(/[&<>"'\x00-\x1f\x7f]/g,ch=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[ch]??' '));
const safeItem=(value,max=280)=>esc(String(value??'').slice(0,max));
const indicator=(severity)=>'<span class="severity severity-'+
  esc(['critical','high','medium','low','info'].includes(severity)?severity:'info')+
  '">'+esc(severity||'info')+'</span>';
const tab=(name,label,active=false)=>'<button type="button" class="tab" data-tab="'+name+
  '" aria-pressed="'+String(active)+'">'+label+'</button>';
const panel=(name,title,body,initial=false)=>'<section class="panel" id="panel-'+name+
  '" '+(initial?'':'hidden')+'><h2>'+title+'</h2>'+body+'</section>';
const stat=(label,value,extra='')=>'<div class="stat"><span>'+esc(label)+'</span>'+
  '<strong>'+esc(value)+'</strong>'+(extra?'<small>'+esc(extra)+'</small>':'')+'</div>';
function rows(findings){
  if(!findings.length)return '<p class="muted">No configured static signals in this category. This does not prove safety.</p>';
  return '<div class="findings" id="finding-list">'+findings.slice(0,500).map(f=>
    '<article class="finding" data-severity="'+esc(f.severity)+'" data-category="'+
    esc(f.category||'review')+'" data-text="'+safeItem(
      [f.path,f.rule,f.category,f.why].join(' ').toLowerCase(),600)+'">'+
    '<div class="finding-top">'+indicator(f.severity)+'<strong>'+
    safeItem(f.rule,90)+'</strong><small>'+safeItem(f.category||f.role,80)+'</small></div>'+
    '<div class="path">'+safeItem(f.path,260)+(f.line?':'+Number(f.line):'')+'</div>'+
    '<p>'+safeItem(f.why,400)+'</p><p class="hint"><b>Next:</b> '+safeItem(f.action||f.remediation,430)+'</p>'+
    (Array.isArray(f.impactedByStaticImports)&&f.impactedByStaticImports.length?
      '<p class="hint"><b>Static import impact:</b> '+f.impactedByStaticImports.map(x=>safeItem(x,140)).join(', ')+'</p>':'')+
    '</article>').join('')+'</div>';
}
function metrics(review,report,queue){
  return '<div class="stats">'+stat('PR review findings',review?.findings?.length??'not included',
      'Changed-line heuristics')+
    stat('Repository signals',report.findings.length,'Not confirmed vulnerabilities')+
    stat('Dependency inventory',report.dependencies.total,'No advisory/CVE database used')+
    stat('Files scanned',report.coverage.scanned,'of '+report.coverage.totalSelected+' selected')+
    stat('Review queue',queue.total,'P0–P3 prioritization')+
    stat('Completeness',report.coverage.complete?'Bounded scan complete':'PARTIAL',
      report.coverage.skipped+' skipped inputs')+'</div>';
}
export function renderTrustDashboard({report,review,queue,fixes=[]}={}){
  if(report?.schema!=='tgg.trust.v1'||queue?.schema!=='tgg.trust.queue.v1'||
    !Array.isArray(fixes))throw Error('invalid_trust_dashboard_input');
  const findings=report.findings,byCategory=name=>findings.filter(f=>f.category===name);
  const all=[...findings,...(review?.findings||[]).map(x=>({...x,category:x.role,
    action:x.remediation}))];
  const dep=report.dependencies.inventory.slice(0,150).map(x=>
    '<tr><td>'+safeItem(x.name,150)+'</td><td>'+safeItem(x.version,50)+'</td><td>'+
    safeItem(x.lockfile,150)+'</td><td>'+ (x.integrityPresent?'yes':'no')+'</td><td>'+
    (x.installScript?'yes — review':'no')+'</td></tr>').join('');
  const repoHtml=metrics(review,report,queue)+
    '<p class="warn">This is a deterministic static review, NOT a full commercial AI reviewer or a vulnerability certification. A green check means the scanner ran, not that this code is secure.</p>'+
    '<div class="steps">'+['01 Review','02 Triage','03 Trace','04 Secure','05 Dependencies','06 Cloud/Containers','07 Verify','08 Fix Preview','09 Owner Gate'].map(esc).join(' → ')+'</div>'+
    '<h3>Top repository findings</h3>'+rows(findings.slice(0,35));
  const reviewHtml='<p class="hint">Reuses TGG Review Suite #595 (six roles) and its existing exact diff engine. Raw PR code is never embedded here.</p>'+
    stat('PR priority',review?.triage?.priority||'not collected','Heuristic, not authorization')+
    rows((review?.findings||[]).map(f=>({...f,category:f.role,action:f.remediation})));
  const triageHtml='<p class="hint">Review queue is computed from evidence, never auto-assigned or auto-approved.</p>'+
    '<table><thead><tr><th>Priority</th><th>Source</th><th>Rule</th><th>Location</th></tr></thead><tbody>'+
    queue.items.slice(0,100).map(item=>'<tr><td>'+safeItem(item.priority,12)+'</td><td>'+
    safeItem(item.source,45)+'</td><td>'+safeItem(item.rule,100)+'</td><td>'+
    safeItem(item.path,150)+'</td></tr>').join('')+'</tbody></table>';
  const graphHtml='<p class="hint">Cross-file context uses bounded static relative imports only (up to two edges). Dynamic calls, runtime data flow, cross-service authentication and unimported references are NOT proven.</p>'+
    rows(findings.filter(f=>f.impactedByStaticImports?.length).slice(0,90));
  const secureHtml='<p class="warn">No actual exploit reproduced. Secret values and matched code lines are deliberately absent from the artifact.</p>'+
    rows(findings.filter(f=>['code','secrets','workflow','supply-chain'].includes(f.category)));
  const depCoverage=report.dependencies.coverage||{};
  const depsHtml='<p class="hint">Bounded npm v2/v3 lockfile declarations only. No current CVE lookup, legal license assessment, verified package digest or malware verdict was performed. Inventory is not CycloneDX or SPDX certification.</p>'+
    '<p class="warn">Dependency evidence: '+esc(depCoverage.status||'HOLD')+' · known lock inputs '+esc(depCoverage.lockfilesSeen||0)+' · unknown licenses '+esc(depCoverage.unknownLicense||0)+' · missing/unknown integrity '+esc(depCoverage.unknownIntegrity||0)+' · unsupported/malformed '+esc(depCoverage.unsupportedOrMalformed||0)+' · manifest without local lock '+esc(depCoverage.manifestsWithoutLocalLock||0)+' · skipped/truncated entries '+esc((depCoverage.entriesSkipped||0)+(depCoverage.entriesTruncated||0))+'</p>'+
    '<table><thead><tr><th>Package</th><th>Version</th><th>Lockfile</th><th>Integrity</th><th>Install script</th></tr></thead><tbody>'+dep+'</tbody></table>'+
    (report.dependencies.total>150?'<p>First 150 packages displayed; full bounded inventory in dependency-inventory.json.</p>':'');
  const cloudHtml='<p class="hint">Offline heuristics for Compose, Dockerfile, Terraform and GitHub Actions. No cloud account was connected and no container or deployed app was tested.</p>'+
    rows(findings.filter(f=>['cloud','container'].includes(f.category)));
  const verifyHtml='<p class="hint">Review recommendations only; these are not executed user journeys or a live pentest.</p>'+
    '<ul><li>Retest workflows with explicit least-privilege permissions.</li>'+
    '<li>Check relevant repository CI at exact commit SHA.</li>'+
    '<li>Verify evidence-manifest.json with its independently pinned SHA-256 and exact source head using the offline verifier. Matching bytes are not approval.</li>'+
    '<li>Audit dependency vulnerabilities separately against an up-to-date advisory feed.</li>'+
    '<li>Run sandboxed browser scenarios on disposable app instances only after permission.</li>'+
    '<li>Obtain independent owner sign-off before merge and production execution.</li></ul>'+
    '<p>PR review recommended checks:</p><ul>'+((review?.checks?.recommended||[]).slice(0,20)
      .map(s=>'<li>'+safeItem(s,240)+'</li>').join('')||'<li>Not available</li>')+'</ul>';
  const fixHtml='<p class="warn">All proposed fixes are review-only. Not applied. No branch or PR was created for a fix. Changing GitHub permissions can break legitimate CI jobs.</p>'+
    (fixes.length?fixes.slice(0,20).map(x=>
      '<article class="finding"><h3>'+safeItem(x.rule,110)+'</h3>'+
      '<p>'+safeItem(x.path,200)+':'+Number(x.line)+'</p>'+
      '<pre>'+safeItem(x.diff,2000)+'</pre><p class="hint">'+safeItem(x.warning,400)+'</p>'+
      '<strong>OWNER REVIEW PENDING</strong></article>').join(''):
      '<p>No allowlisted single-line fix candidate was eligible. The scanner never fabricates a fix.</p>');
  const gateHtml='<div class="stats">'+stat('Owner approval','NOT GRANTED')+
    stat('Merge','BLOCKED')+stat('Deployment','BLOCKED')+
    stat('The-Studio','SAFE RECOVERY OFFLINE')+'</div>'+
    '<p class="warn">A review report cannot approve itself. Exploitability, whole-repository completeness, physical device acceptance, and live cloud posture each need separate evidence and authorization.</p>'+
    '<p>Release candidate remains a draft. Existing Star/Freebuff branches and protected PRs are unchanged.</p>';
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">'+
    '<title>TGG Trust Studio — Offline Review & Security</title><style>'+
    ':root{color-scheme:dark;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#091222;color:#e3edfc}*{box-sizing:border-box}body{margin:0}header{padding:26px 30px;background:#10203a;border-bottom:1px solid #314365}small,.muted,.hint{color:#93a9c8}h1{margin:8px 0;font-size:1.65rem}h2{font-size:1.25rem}h3{font-size:1rem}p{line-height:1.5}header p{margin:0;color:#a8bfdc}main{max-width:1350px;margin:auto;padding:18px}.tag{border:1px solid #526581;color:#aedcff;border-radius:99px;padding:4px 10px;font-size:.75rem}nav{display:flex;gap:7px;overflow:auto;padding:10px 2px}.tab{border:1px solid #334967;color:#cad9ec;background:#12243d;cursor:pointer;padding:9px 13px;border-radius:8px;white-space:nowrap}.tab[aria-pressed=true]{background:#225382;color:#fff;border-color:#59adea}.panel{margin-top:16px}.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:10px}.stat{display:flex;flex-direction:column;gap:5px;padding:15px;background:#11223b;border:1px solid #304260;border-radius:10px}.stat strong{font-size:1.4rem}.stat span{color:#aec2db}.stat small{font-size:.75rem}.warn{padding:12px;border-left:3px solid #eabb61;background:#231f21;color:#f6d7a9}.steps{margin:18px 0;color:#91bde5;font-size:.85rem}.findings{display:grid;grid-template-columns:repeat(auto-fit,minmax(285px,1fr));gap:10px}.finding{background:#11223b;border:1px solid #324663;border-radius:9px;padding:14px;overflow-wrap:anywhere}.finding-top{display:flex;gap:9px;align-items:center;flex-wrap:wrap}.path{font-family:monospace;color:#a7caff;font-size:.77rem;margin-top:9px}.finding p{margin:10px 0 2px;font-size:.89rem}.severity{font-size:.72rem;padding:2px 7px;border-radius:4px;background:#344760}.severity-critical,.severity-high{background:#5a3032;color:#ffd0cd}.severity-medium{background:#5d4d29;color:#fff2ba}.severity-low{background:#244e4a;color:#bde9d6}table{border-collapse:collapse;width:100%;font-size:.84rem}td,th{padding:10px;text-align:left;border-bottom:1px solid #324564;overflow-wrap:anywhere}pre{white-space:pre-wrap;background:#071323;color:#b7e4c7;padding:12px;overflow:auto}footer{padding:20px 30px;color:#8da7c9;font-size:.8rem}@media(max-width:600px){header{padding:18px}main{padding:10px}}'+
    '</style></head><body><header><span class="tag">TGG FIRST · KEYLESS · EVIDENCE ONLY</span><h1>TGG Trust Studio</h1>'+
    '<p>Review · Triage · Context · Security · Supply Chain · Cloud · Verify · Fix Preview · Owner Gate</p>'+
    '<p class="hint">Exact source head: '+esc(report.source.headSha)+'</p></header><main><nav aria-label="TGG Trust panels">'+
    tab('overview','Overview',true)+tab('review','Review')+tab('triage','Triage')+tab('trace','Trace')+
    tab('secure','Secure')+tab('dependencies','Dependencies')+tab('cloud','Cloud / Containers')+
    tab('verify','Verify')+tab('fix','Fix Preview')+tab('gate','Owner Gate')+'</nav>'+
    panel('overview','Control Tower',repoHtml,true)+panel('review','PR Review',reviewHtml)+
    panel('triage','Prioritized Review Queue',triageHtml)+panel('trace','Static Cross-File Context',graphHtml)+
    panel('secure','Static Security Findings',secureHtml)+panel('dependencies','Software Supply Chain Inventory',depsHtml)+
    panel('cloud','Cloud and Container Configuration',cloudHtml)+panel('verify','Verification Requirements',verifyHtml)+
    panel('fix','Deterministic Patch Proposals',fixHtml)+panel('gate','Independent Owner Approval',gateHtml)+
    '</main><footer>No network requests · No personal data collection · No vendor models · No background code execution</footer>'+
    '<script>(()=>{const tabs=[...document.querySelectorAll(".tab")],panels=[...document.querySelectorAll(".panel")];'+
    'tabs.forEach(button=>button.addEventListener("click",()=>{const id=button.dataset.tab;'+
    'tabs.forEach(b=>b.setAttribute("aria-pressed",String(b===button)));'+
    'panels.forEach(p=>{p.hidden=p.id!=="panel-"+id;});}));})();</script>'+
    '</body></html>';
  if(html.length>3*1024*1024)throw Error('trust_dashboard_size_exceeded');
  return html;
}
