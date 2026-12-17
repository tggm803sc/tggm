/**
 * Responsive offline code review workspace. Deliberately no local model,
 * terminal, approval, CONNECT, or GitHub write transport in the browser.
 */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const tag=(text,tone)=>'<span class="pill '+tone+'">'+esc(text)+'</span>';
const list=items=>'<ol>'+items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol>';
function diffLines(patch){
  return patch.split('\n').slice(0,600).map(x=>{
    const type=x.startsWith('@@')?'hunk':x.startsWith('+')?'add':x.startsWith('-')?'remove':'context';
    return '<span class="diffline '+type+'">'+esc(x||' ')+'</span>';
  }).join('');
}
export function renderCodeStudio(packet){
  if(!packet||packet.schema!==1||packet.product!=='TGG Code Studio')
    throw Error('invalid_studio_packet');
  const diffs=packet.diffs||[],task=packet.task,receipt=packet.receipt,gate=packet.approval;
  const buttons=diffs.map((f,i)=>'<button type="button" class="filebtn '+(i===0?'selected':'')+
    '" data-file="'+i+'" aria-pressed="'+(i===0?'true':'false')+'">'+
    '<span class="fileicon">JS</span><span class="filename">'+esc(f.path)+'</span></button>').join('');
  const panes=diffs.map((f,i)=>'<section class="codepane" data-code="'+i+'" '+(i?'hidden':'')+'>'+
    '<header class="filemeta"><strong>'+esc(f.path)+'</strong><span>'+esc(f.status)+' · +'+esc(f.additions??'?')+' / -'+esc(f.deletions??'?')+'</span></header>'+
    '<pre class="diff" aria-label="Existing PR 634 patch, not proposed repair">'+diffLines(f.patch)+'</pre>'+
    '<p class="footnote">'+esc(f.source)+'</p></section>').join('');
  const sources=packet.sources.map(s=>'<span class="source">PR #'+esc(s.pr)+' · '+esc(s.role)+'</span>').join('');
  const head=task.targetSha,positive=task.state==='proposal-ready';
  const route='<a href="https://github.com/tggm803sc/tggm/pull/634" rel="noopener noreferrer" target="_blank">GitHub PR #634</a>';
  const receiptRows=[
    ['Chester browser benchmark','#'+receipt.chester.run,receipt.chester.conclusion,
      receipt.chester.verifiedExactHead?'Verified exact SHA':'BLOCKED stale/missing SHA'],
    ['CONNECT security','#'+receipt.connect.run,receipt.connect.conclusion,
      receipt.connect.verifiedExactHead?'Hosted CI verified · owner approval pending':'BLOCKED stale/missing SHA'],
    ['Local terminal','Not run','disabled','The-Studio offline'],
    ['Chester matched A/B','Not run','pending','Unimplemented browser adapter'],
  ].map(r=>'<tr>'+r.map((v,i)=>(i===0?'<th>':'<td>')+esc(v)+(i===0?'</th>':'</td>')).join('')+'</tr>').join('');
  const data=JSON.stringify(packet).replace(/</g,'\\u003c').replace(/>/g,'\\u003e')
    .replace(/&/g,'\\u0026').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>TGG Code Studio · Review Workspace</title>
<style>
:root{color-scheme:dark;font-family:Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif;background:#0b111d;color:#e7edf6}
*{box-sizing:border-box}body{margin:0;line-height:1.5}button{font:inherit;cursor:pointer}
.top{height:63px;border-bottom:1px solid #253249;display:flex;gap:14px;align-items:center;padding:0 22px;background:#121c2e}
.brand{font-size:15px;font-weight:800;letter-spacing:.05em;color:#e9f3ff}.mark{background:#68c1ed;color:#0b111d;border-radius:8px;padding:5px 8px;font-weight:900}
.topright{margin-left:auto;color:#aabdd2;font-size:12px}.work{max-width:1440px;margin:auto;padding:24px}
h1{font-size:clamp(23px,4vw,32px);letter-spacing:-.03em;margin:5px 0}h2{font-size:18px;margin:0 0 12px}h3{font-size:14px;margin:0 0 8px}
.sub{color:#9bb3ca;font-size:13px;line-height:1.6}.kicker{font-size:10px;letter-spacing:.15em;text-transform:uppercase;font-weight:800;color:#7fc9f6}
.intro{padding:24px;background:linear-gradient(110deg,#1b304d,#172538 65%,#121e30);border:1px solid #314760;border-radius:17px;display:flex;gap:16px;justify-content:space-between;align-items:center}
.pill{font-size:11px;font-weight:700;border-radius:99px;padding:6px 9px;white-space:nowrap}.warn{background:#514129;color:#ffe0a0}.ok{background:#245343;color:#b5f8da}.mutedpill{background:#28374c;color:#ccdae9}
.ribbon{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}
.stage{border:1px solid #2d4059;border-radius:9px;background:#172336;padding:8px 12px;font-size:12px;color:#c6d8e9}
.layout{display:grid;grid-template-columns:225px minmax(0,1fr);gap:16px}
.sidebar,.mainpanel,.module{border:1px solid #2d4057;border-radius:13px;background:#152238;padding:18px}
.sidebar{align-self:start}.workspace{display:flex;flex-direction:column;gap:15px}.tabbtn{display:block;width:100%;text-align:left;background:transparent;border:0;color:#a9c0d6;padding:12px;border-radius:9px;margin:4px 0}
.tabbtn.selected{background:#254467;color:#eff9ff;font-weight:750;box-shadow:inset 3px 0 #68c1ed}
.tabbtn:focus-visible,.filebtn:focus-visible,.export:focus-visible{outline:2px solid #79d2ff;outline-offset:2px}
.panel[hidden],.codepane[hidden]{display:none!important}.statrow{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:11px;margin-bottom:15px}
.stat{padding:12px;border-radius:10px;background:#111c30;border:1px solid #293c53}.stat b{display:block;margin-top:3px}.stat small{color:#8faccc}
ol{padding-left:23px}li{margin:10px 0}.hint{color:#a6bdd1;font-size:13px}
.filelayout{display:grid;grid-template-columns:minmax(165px,32%) minmax(0,1fr);gap:10px}
.filelist{max-height:540px;overflow:auto;border-radius:8px;background:#111a29;padding:6px}
.filebtn{display:flex;align-items:center;gap:9px;width:100%;background:transparent;border:0;color:#b1c7da;text-align:left;border-radius:7px;padding:9px}
.filebtn.selected{background:#27415d;color:white}.fileicon{font-size:10px;font-weight:750;background:#534c25;color:#f9df91;padding:4px;border-radius:4px}
.filename{overflow-wrap:anywhere;font-size:12px}.filemeta{display:flex;flex-wrap:wrap;justify-content:space-between;gap:7px;padding:10px;background:#1b314c;font-size:11px}
.diff{overflow:auto;max-height:520px;margin:0;padding:6px 0;background:#0d1524;border-radius:0 0 9px 9px;font-size:11px;line-height:1.75}
.diffline{display:block;white-space:pre;min-height:16px;padding:0 12px}.diffline.add{background:#16453580;color:#b8f6d2}.diffline.remove{background:#522a3380;color:#ffccd1}.diffline.hunk{background:#273752;color:#9ccffa}.diffline.context{color:#c4d4e4}
.footnote{font-size:11px;color:#b6c6d8}table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:11px 8px;border-bottom:1px solid #314158;text-align:left;vertical-align:top}
.warnbox{border-left:4px solid #e7b363;background:#2e2a25;padding:14px 17px;border-radius:7px;margin:13px 0}
.actionbar{display:flex;flex-wrap:wrap;gap:10px;margin:17px 0}.export{background:#69c5fb;color:#091524;border:0;border-radius:10px;padding:11px 16px;font-weight:800}
.locked{background:#273449;color:#92a9bd;border:1px solid #40536c;border-radius:10px;padding:10px 16px;cursor:not-allowed}
.codecommand{background:#0d1625;border:1px solid #2d3b4f;border-radius:8px;padding:12px;overflow:auto;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px}
.sources{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}.source{font-size:11px;border-radius:7px;background:#243750;padding:5px 8px;color:#b3cfe7}
.footer{margin:20px 0 4px;color:#8ea6bd;font-size:11px}
a{color:#94d8ff;text-underline-offset:3px}
@media(max-width:800px){.work{padding:12px}.intro{padding:18px;display:block}.layout{grid-template-columns:1fr}.sidebar{display:flex;flex-wrap:wrap;gap:4px;padding:8px}.sidebar h2{width:100%;padding-left:6px}.tabbtn{width:auto;flex:1;min-width:105px;text-align:center}.filelayout{grid-template-columns:1fr}.filelist{max-height:160px}.mainpanel{padding:13px}.top{padding:0 13px}}
</style></head><body>
<header class="top"><div class="mark">TGG</div><div class="brand">CODE STUDIO <span style="font-weight:400;color:#8fb1cf">/ V1</span></div><div class="topright">OFFLINE · NO TOKEN · NO TERMINAL</div></header>
<main class="work"><section class="intro"><div><div class="kicker">ONE TGG OS / REVIEW WORKSPACE</div>
<h1>${esc(packet.title)}</h1>
<p class="sub">Exact head <code>${esc(head.slice(0,12))}</code> · ${route} · ${esc(packet.repository)}</p></div>
${tag(positive?'PROPOSAL READY':'BLOCKED',positive?'warn':'mutedpill')}</section>
<div class="ribbon"><span class="stage">01 PLAN</span><span class="stage">02 DIFF PREVIEW</span><span class="stage">03 TEST RECEIPT</span><span class="stage">04 OWNER GATE</span></div>
<div class="layout"><nav class="sidebar" aria-label="Workspace sections"><h2>WORKSPACE</h2>
<button type="button" class="tabbtn selected" data-tab="plan" aria-pressed="true">01 · Plan</button>
<button type="button" class="tabbtn" data-tab="diff" aria-pressed="false">02 · Diff Preview</button>
<button type="button" class="tabbtn" data-tab="tests" aria-pressed="false">03 · Terminal / Tests</button>
<button type="button" class="tabbtn" data-tab="gate" aria-pressed="false">04 · Owner Gate</button></nav>
<div class="workspace">
<section id="panel-plan" class="panel mainpanel"><div class="kicker">BOUNDED TASK PLAN</div><h2>${esc(task.goal)}</h2>
<div class="statrow"><div class="stat"><small>Target PR</small><b>#634</b></div>
<div class="stat"><small>Repair attempts</small><b>0 / 2</b></div>
<div class="stat"><small>Automatic writes</small><b>DISABLED</b></div></div>
<p class="hint">${esc(task.diagnosis)}</p>${list(task.steps)}
<div class="warnbox">The next repair is a proposal only. The matched-camera toggle and frozen-traffic benchmark have not been implemented or executed.</div></section>
<section id="panel-diff" class="panel mainpanel" hidden><div class="kicker">EXISTING PR #634 DIFF / NOT A PROPOSED FIX</div>
<h2>Multi-file source preview</h2><p class="hint">Read-only GitHub diff snapshots. Select a file to inspect its patch. New model-generated edits are not enabled.</p>
<div class="filelayout"><div class="filelist">${buttons||'<p class="hint">No approved diff files available.</p>'}</div>
<div class="codearea">${panes||'<p class="hint">No diff available. Review is blocked.</p>'}</div></div></section>
<section id="panel-tests" class="panel mainpanel" hidden><div class="kicker">VERIFIED REMOTE RECEIPTS · LOCAL TERMINAL DISABLED</div>
<h2>Terminal &amp; Test Receipt</h2><p class="hint">Past GitHub CI evidence, not a new code execution. Exact-head statuses are tied to the original runs.</p>
<table><thead><tr><th>Source</th><th>Run</th><th>Result</th><th>Proof</th></tr></thead><tbody>${receiptRows}</tbody></table>
<h3 style="margin-top:18px">Sample allowlisted developer test commands (NOT EXECUTED HERE)</h3>
${packet.terminal.illustrativeCommands.map(c=>'<div class="codecommand">'+esc(c)+'</div>').join('')}
<div class="warnbox">Terminal blocked. Ollama and CONNECT are not connected; no local PC access. Use a scoped adapter credential later, never a master token in the browser.</div></section>
<section id="panel-gate" class="panel mainpanel" hidden><div class="kicker">INDEPENDENT OWNER APPROVAL REQUIRED</div>
<h2>Review &amp; approval boundary</h2>
<p class="hint">A green CI check does not authorize merge, deployment, live-save editing or Safe Recovery exit. Export a packet to request separate owner review.</p>
<div class="statrow"><div class="stat"><small>Security approval</small><b>NOT GRANTED</b></div>
<div class="stat"><small>Studio recovery</small><b>OFFLINE</b></div>
<div class="stat"><small>Sandbox access</small><b>NOT AUTHORIZED</b></div></div>
<div class="actionbar"><button type="button" class="export" id="export-packet">Export review packet JSON</button>
<button type="button" class="locked" disabled title="Owner approval requires an authorized external workflow">Approve / Execute (locked)</button></div>
<p id="export-feedback" class="hint" role="status" aria-live="polite"></p>
<div class="warnbox">This UI cannot grant permission or run a model. The local router and CONNECT integration must undergo owner-approved private sandbox testing after Safe Recovery ends.</div></section>
<section class="module"><div class="kicker">REFERENCE CONTRACTS (NOT ACTIVATED)</div><div class="sources">${sources}</div></section>
</div></div><div class="footer">TGG Code Studio V1 · GitHub Actions artifact · No remote scripts, browser credentials, network requests, PR writes or secrets.</div>
</main>
<script type="application/json" id="review-packet">${data}</script>
<script>
'use strict';
const tabs=Array.from(document.querySelectorAll('[data-tab]'));
for(const b of tabs)b.addEventListener('click',()=>{
  for(const item of tabs){
    const active=item===b;
    item.classList.toggle('selected',active);
    item.setAttribute('aria-pressed',String(active));
    document.getElementById('panel-'+item.dataset.tab).hidden=!active;
  }
});
const fileButtons=Array.from(document.querySelectorAll('[data-file]'));
for(const b of fileButtons)b.addEventListener('click',()=>{
  for(const item of fileButtons){
    const active=item===b;
    item.classList.toggle('selected',active);
    item.setAttribute('aria-pressed',String(active));
    document.querySelector('[data-code="'+item.dataset.file+'"]').hidden=!active;
  }
});
document.getElementById('export-packet').addEventListener('click',()=>{
  const output=document.getElementById('review-packet').textContent;
  const blob=new Blob([output],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=url;link.download='tgg-code-studio-owner-review.json';
  document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
  document.getElementById('export-feedback').textContent='A review packet was generated locally; no approval or execution was performed.';
});
</script>
</body></html>`;
}
