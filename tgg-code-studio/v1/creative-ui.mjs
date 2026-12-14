/**
 * Add a fifth READ-ONLY panel to the existing offline Code Studio tabs.
 * Original Plan/Diff/Terminal/Owner panels are retained unchanged.
 */
import {renderCodeStudio} from './workspace.mjs';
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
function fileSection(f,i){
  return '<details'+(i===0?' open':'')+'><summary>'+escapeHtml(f.path)+
    ' · +'+escapeHtml(f.additions??'?')+' / -'+escapeHtml(f.deletions??'?')+'</summary>'+
    '<pre class="diff">'+escapeHtml(f.patch).slice(0,10000)+'</pre></details>';
}
function card(heading,result,details,href,linkText){
  return '<div class="stat"><small>'+escapeHtml(heading)+'</small>'+
    '<b>'+escapeHtml(result)+'</b><p class="hint">'+escapeHtml(details)+'</p>'+
    (href?'<a href="'+escapeHtml(href)+'" rel="noopener noreferrer" target="_blank">'+
      escapeHtml(linkText)+'</a>':'')+'</div>';
}
export function renderIntegratedStudio(studio,creative){
  if(!creative||creative.schema!==1||creative.mode!=='read-only-creative-evidence')
    throw Error('invalid_creative_report');
  const c=creative.chester,h=creative.higgsfield;
  const chLink='https://github.com/tggm803sc/tggm/actions/runs/'+c.run;
  const hgLink='https://github.com/tggm803sc/tggm/actions/runs/'+h.run;
  const metrics=c.measured;
  const comparison=metrics?
    '<table><thead><tr><th>Checkpoint</th><th>Baseline</th><th>Instanced</th><th>Saved</th><th>Pixel change</th></tr></thead><tbody>'+
    [['Handoff',metrics.handoff],['Family frontage',metrics.frontage]].map(([label,v])=>
      '<tr><th>'+label+'</th><td>'+v.baselineDraws+'</td><td>'+v.instancedDraws+
      '</td><td>'+v.saved+'</td><td>'+v.pixelDelta+'%</td></tr>').join('')+
    '</tbody></table><p class="hint">Strict requirement: 215 calls saved; measured 11/47. '+ 
    'Source: exact, previously inspected immutable #644 artifact. Performance gate FAILED; no physical Android claim.</p>':
    '<p class="warnbox">Chester source head or artifact missing; no performance evidence may be claimed.</p>';
  const diffs=(creative.diffs||[]).map(fileSection).join('')||
    '<p class="hint">Exact-head diff unavailable. Do not approve.</p>';
  const html=renderCodeStudio(studio);
  const nav='<button type="button" class="tabbtn" data-tab="creative" aria-pressed="false">05 · Creative Evidence</button></nav>';
  const section='<section id="panel-creative" class="panel mainpanel" hidden>'+
    '<div class="kicker">GITHUB-ONLY / REAL PR DIFFS / KEYLESS PREVIEW</div>'+
    '<h2>Chester #644 + Higgsfield #645</h2>'+
    '<p class="hint">This panel observes separate drafts. It never dispatches a render, code edit or approval.</p>'+
    '<div class="statrow">'+
    card('Chester #644',c.headExact?'Exact SHA':'STALE SOURCE',
      'Run '+c.run+' · matched job '+(c.matchedJobConclusion||'pending')+
      '; normal-touch '+(c.normalTouchStatus||'unknown')+'; strict A/B threshold red.',
      chLink,'Open Chester CI')+
    card('Higgsfield #645',h.status,
      'Run '+h.run+' · '+(h.conclusion||'pending')+' · offline Canvas/storyboard only.',
      hgLink,'Open Higgsfield CI')+
    card('Owner gate','LOCKED',
      'No merges, provider credentials, execution, Studio startup or save writes.',
      null,null)+'</div>'+
    '<h3>Matched fixed-scene render measurements</h3>'+comparison+
    '<h3 style="margin-top:18px">New isolated Chester #644 source diffs</h3>'+
    '<p class="hint">These are the actual PR #644 GitHub patches, never model-generated replacement code.</p>'+
    '<div style="max-height:500px;overflow:auto">'+diffs+'</div>'+
    '<h3 style="margin-top:18px">Keyless Higgsfield review artifact</h3>'+
    '<p class="hint">The separate offline storyboard bundle includes storyboard.json, shot list, camera manifest, SVG frame studies and an animated Canvas HTML player. It is not AI video output.</p>'+
    (h.artifactId?'<a href="https://github.com/tggm803sc/tggm/actions/runs/'+h.run+'/artifacts/'+h.artifactId+'" rel="noopener noreferrer" target="_blank">Open verified Higgsfield offline bundle</a>':
      '<p class="warnbox">Exact-head hosted Higgsfield artifact not verified. Review must remain pending.</p>')+
    '</section>';
  if(html.split('</nav>').length!==2||html.split('<section class="module">').length!==2)
    throw Error('upstream_code_studio_layout_changed');
  return html.replace('</nav>',nav).replace('<section class="module">',section+'<section class="module">');
}
