import { buildReviewPacket } from './review-packet.mjs';

const esc=v=>String(v).replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;',
})[c]);
const statusText={
  needs_independent_review:'Waiting for a human reviewer',
  approval_recorded_hold:'Human approval recorded · shipping still on hold',
  draft_not_ready:'Draft · not ready to ship',held:'Blocked or still in draft',
};
export function renderHumanReview(input){
  const packet=buildReviewPacket(input);
  const order={needs_independent_review:0,held:1,draft_not_ready:2,approval_recorded_hold:3};
  const cards=[...packet.packets].sort((a,b)=>order[a.state]-order[b.state]).map(p=>[
    '<article><h2>PR #'+p.number+'</h2>',
    '<p class="state">'+esc(statusText[p.state]??'Evidence unavailable')+'</p>',
    '<p>Commit: <code>'+esc(p.head??'unverified')+'</code></p>',
    p.reasons.length?'<p>Still needed: '+p.reasons.map(s=>esc(s.replaceAll('_',' '))).join('; ')+'</p>':'',
    p.checks.length?'<ul>'+p.checks.map(c=>'<li>'+esc(c.name)+' · '+esc(c.state==='passed'?'passed':c.state.replaceAll('_',' '))+
      (c.url?' · <a href="'+esc(c.url)+'">check details</a>':'')+'</li>').join('')+'</ul>':'<p>No exact check evidence to display.</p>',
    '<p><a href="'+esc(p.changesUrl)+'">Read the changes</a> · <a href="'+esc(p.reviewUrl)+'">Open in GitHub</a></p></article>',
  ].join('')).join('');
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; form-action &#39;none&#39;; base-uri &#39;none&#39;">',
    '<title>TGG Human Review</title><style>body{margin:0 auto;max-width:56rem;padding:1.5rem;font:16px/1.55 system-ui;color:#eee;background:#111827}article{background:#1f2937;padding:1rem;margin:1rem 0;border:1px solid #475569;border-radius:10px}code{overflow-wrap:anywhere}h2,p{margin:.35rem 0 .7rem}.state{color:#fde68a}a{color:#93c5fd}a:focus-visible{outline:2px solid #fde68a}</style></head>',
    '<body><main><h1>TGG Human Review</h1><p><strong>Release hold is on.</strong> This is a read-only snapshot, not an approval form.</p>',
    '<p>Star prepared the evidence. Superstar grouped the next steps. An eligible person reviews and decides in GitHub. Only a later, separate release instruction can change the hold.</p>',
    cards||'<p>No reviewable evidence was provided.</p>',
    '<p>Recheck the current commit in GitHub before deciding. Nothing is submitted from this page.</p></main></body></html>',
  ].join('\n');
}
