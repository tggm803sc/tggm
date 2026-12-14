/**
 * TGG Fix/Triage: advisory only. Fixed template substitutions, no model output,
 * no repository writes, and no self-approval. Never includes scanned source.
 */
import crypto from 'node:crypto';
import {publicPath} from '../tgg-review/engine.mjs';
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const rank={critical:4,high:3,medium:2,low:1,info:0};
export function previewSafeFix({finding,content,headSha}={}){
  if(!finding||finding.rule!=='workflow-write-all'||
    !/^\.github\/workflows\/[^/]+\.ya?ml$/.test(publicPath(finding.path))||
    !Number.isInteger(finding.line)||finding.line<1||
    !/^[a-f0-9]{40}$/i.test(String(headSha))||typeof content!=='string')
    throw Error('fix_recipe_not_allowlisted');
  const lines=content.split('\n'),before=lines[finding.line-1];
  if(!/^\s*permissions\s*:\s*write-all\s*(?:#.*)?$/.test(before||''))
    throw Error('fix_source_drift');
  // This is intentionally not auto-applied; it can remove needed permissions.
  const replace=before.replace(/\bwrite-all\b/,'read-all');
  return Object.freeze({
    schema:'tgg.fix.preview.v1',status:'PENDING_OWNER_REVIEW',
    rule:finding.rule,path:finding.path,line:finding.line,
    sourceHeadSha:headSha,originalLineSha256:hash(before),
    // Never include an original inline comment (which might contain a token).
    proposedSingleLine:'permissions: read-all',
    diff:'@@ -'+finding.line+',1 +'+finding.line+',1 @@\n- permissions: write-all\n+ permissions: read-all\n',
    warning:'A read-only workflow permission may break required write operations. Review job-specific permissions and CI before any manual application.',
    changesApplied:0,branchCreated:false,ownerApproved:false,
    mergePermitted:false,deployPermitted:false});
}
const priority=(finding)=>rank[finding.severity]>=4?'P0':
  rank[finding.severity]===3?'P1':rank[finding.severity]===2?'P2':'P3';
export function buildTrustQueue(repoReport,prReview=null){
  if(repoReport?.schema!=='tgg.trust.v1')throw Error('trust_report_required');
  const items=[];
  for(const finding of repoReport.findings){
    items.push({id:finding.id,source:'whole-repository-static',priority:priority(finding),
      path:finding.path,line:finding.line,rule:finding.rule,
      category:finding.category,severity:finding.severity,
      evidence:'static-rule',confidence:finding.confidence,
      humanReviewRequired:true,fixState:'NOT_APPLIED'});
  }
  for(const finding of prReview?.findings||[]){
    if(!finding.path||!finding.rule)continue;
    items.push({id:'pr-'+hash(finding.path+':'+finding.line+':'+finding.rule).slice(0,16),
      source:'pull-request-added-lines',priority:priority(finding),
      path:publicPath(finding.path),line:finding.line,rule:finding.rule,
      category:finding.role,severity:finding.severity,
      evidence:'diff-only',confidence:finding.confidence,
      humanReviewRequired:true,fixState:'NOT_APPLIED'});
  }
  items.sort((a,b)=>{
    const pa=Number(a.priority.slice(1)),pb=Number(b.priority.slice(1));
    return pa-pb||a.path.localeCompare(b.path)||(a.line||0)-(b.line||0)||
      a.rule.localeCompare(b.rule);
  });
  return Object.freeze({
    schema:'tgg.trust.queue.v1',status:'ADVISORY_NOT_APPROVED',
    reviewCapacityHint:'Owner selects daily capacity; no automatic assignment.',
    items:items.slice(0,600),
    total:items.length,truncated:Math.max(0,items.length-600),
    approvals:{reviewer:false,owner:false,merge:false,deploy:false},
    automation:{maxAutoRepairAttempts:0,autoComment:false,
      autoPRCreation:false,autoFixApply:false,autoApprove:false}});
}
