/**
 * Self-contained, offline, mobile-first status dashboard.
 * Read-only markup, no external scripts, links or browser credentials.
 */
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const gh=(pr)=>'https://github.com/tggm803sc/tggm/pull/'+pr;
function tile(label,state,details,href){
  const badge=state==='verified'?'passed':state==='blocked'?'blocked':state==='pending'?'pending':'review';
  const link=href?'<a rel="noreferrer noopener" href="'+escapeHtml(href)+'">Open evidence</a>':'';
  return '<article class="tile"><header><h3>'+escapeHtml(label)+'</h3><span class="status '+badge+'">'+escapeHtml(state)+'</span></header>'+
    '<p>'+escapeHtml(details)+'</p>'+link+'</article>';
}
export function renderDashboard(report){
  if(!report||typeof report!=='object')throw Error('dashboard_report_required');
  const c=report?.evidence?.chester||{},s=report?.evidence?.connect||{};
  const isVerified=Boolean(c.verifiedFailure);
  const mode=report.repair?.stage||'blocked';
  const diag=isVerified?'Verified CI failure: A/B compare gate. No performance pass.':
    'Live diagnosis unavailable or exact-head evidence changed. Do not auto-repair.';
  const cards=[
    tile('WATCH',isVerified?'verified':'blocked',
      'GitHub run #49236901401, current PR #634 head check and artifact metadata.',gh(634)),
    tile('DIAGNOSE',isVerified?'verified':'blocked',diag,
      'https://github.com/tggm803sc/tggm/actions/runs/49236901401'),
    tile('AUTO FIX',mode==='proposed'?'review':'blocked',
      'Bounded Chester matched-camera and frozen-traffic recipe, proposal only. Max 2 attempts. No repo writes.',gh(634)),
    tile('AUTO TEST','pending',
      'Same-session 240-frame A/B and real PNG differences need an authorized draft implementation. Strict draw gate remains 215.'),
    tile('REVIEW',s.readyForIndependentReview?'review':'blocked',
      'CONNECT #637 CI does not grant security approval or authorize Docker deployment.',gh(637)),
    tile('AUTO NEXT','pending',
      'Queues independently verified work only; no merge, deploy, spend, live saves or Studio startup.'),
  ];
  const rows=[
    ['Chester #634',c.exactHead?'exact SHA verified':'stale/unverified',c.conclusion||'unknown'],
    ['CONNECT #637',s.exactHead?'exact SHA verified':'stale/unverified',s.conclusion||'unknown'],
    ['Chester repair',mode,report.repair?.reason||'none'],
    ['Owner approval','required','not issued by Autopilot'],
    ['The-Studio','offline','Safe Recovery Mode'],
  ];
  const tbody=rows.map(r=>'<tr><th>'+escapeHtml(r[0])+'</th><td>'+escapeHtml(r[1])+'</td><td>'+escapeHtml(r[2])+'</td></tr>').join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TGG AUTOPILOT V1 · Offline Control Tower</title>
<style>
:root{color-scheme:dark;font-family:ui-sans-serif,system-ui,Arial,sans-serif;background:#0c1220;color:#edf2fb}
*{box-sizing:border-box}body{margin:0}main{max-width:1150px;margin:auto;padding:clamp(16px,4vw,40px)}
h1{font-size:clamp(26px,5vw,42px);letter-spacing:-.03em;margin:.2rem 0}h2{font-size:21px;margin:30px 0 14px}
small,.muted{color:#adc0d4}p{line-height:1.55}a{color:#9ed0ff;text-underline-offset:3px}
.hero{padding:26px 24px;border:1px solid #36485b;border-radius:18px;background:#14223a}
.kicker{letter-spacing:.15em;font-size:12px;color:#80c7ff;font-weight:700}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:12px}
.tile{background:#17253c;border:1px solid #3b5067;border-radius:14px;padding:18px;min-height:166px}
header{display:flex;gap:8px;justify-content:space-between;align-items:center}
h3{margin:0;font-size:16px}.tile p{font-size:14px;color:#cad8e7}.status{font-size:11px;font-weight:700;border-radius:99px;padding:5px 9px;background:#435168;text-transform:uppercase}
.status.passed{background:#235a40;color:#bdf8d6}.status.blocked{background:#64383e;color:#ffd2d9}
.status.review{background:#65562f;color:#ffe7a0}table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:12px;border-bottom:1px solid #304154;text-align:left;vertical-align:top}
.warning{border-left:3px solid #eab65c;background:#332d22;padding:14px 18px;border-radius:4px}
footer{color:#adc0d4;font-size:12px;margin-top:36px}
</style></head><body><main><section class="hero">
<div class="kicker">ONE TGG OS / REVIEW-ONLY</div><h1>TGG AUTOPILOT V1</h1>
<p>Development Control Tower · verified read-only GitHub evidence · offline mobile view</p>
<p class="muted">No browser tokens. No self-approval. No autonomous repository writes.</p>
</section><h2>Control plane</h2><section class="cards">${cards.join('')}</section>
<h2>Current gates</h2><table aria-label="GitHub workstream status"><tbody>${tbody}</tbody></table>
<h2>Hard safety boundary</h2><p class="warning">Draft-only proposals. No merge, deployment, publication, paid infrastructure, protected branch mutation, Safe Recovery exit or live save modifications. Physical Android and Samsung TV validation require the owner.</p>
<footer>Offline snapshot · exact-commit provenance is stored in adjacent control-tower-report.json. Unmerged upstream drafts #533, #592, #595, #599 are referenced, not activated.</footer>
</main></body></html>`;
}
