const repo = 'tggm803sc/tggm';
const gh = 'https://github.com/' + repo;
const api = 'https://api.github.com/repos/' + repo;
export const plan = [
  {
    "id": "chester-driving",
    "title": "Chester driving performance",
    "pr": 644,
    "sha": "472b6b5138fa4e438cbb75c3a68f913a441ef0e7",
    "run": 49242704391,
    "workflow": "TGG World Chester same-session matched A/B proof",
    "owner": "World rendering / performance",
    "next": "Measure normal driving with matched camera, traffic and settings; keep the draw-call gate intact.",
    "jobs": [
      {
        "name": "unmodified-normal-touch-functional",
        "label": "Normal-touch gameplay",
        "environment": "Hosted Chromium touch"
      },
      {
        "name": "matched-chester-benchmark",
        "label": "Draw-call benchmark",
        "environment": "Hosted software renderer"
      }
    ]
  },
  {
    "id": "moving-day",
    "title": "Moving Day and Chester return",
    "pr": 624,
    "sha": "7286b384c4353c1158009da6297dcde671383deb",
    "run": 49227067039,
    "workflow": "TGG World Opening Chapter QA",
    "owner": "World QA",
    "next": "Keep the strict route as the hosted baseline; physical feedback is separate.",
    "jobs": [
      {
        "name": "opening-touch",
        "label": "Opening, Continue and return",
        "environment": "Hosted Chromium touch"
      }
    ]
  },
  {
    "id": "porch",
    "title": "Stackhouse porch continuity",
    "pr": 628,
    "sha": "a9d048ebfcf876e597a13d49e60e60beefc56d85",
    "run": 49232500223,
    "workflow": "TGG Stackhouse matched porch visual",
    "owner": "Device QA / owner",
    "next": "Verify the exact build on physical Android via an approved owner-only preview and disposable career.",
    "jobs": [
      {
        "name": "compare",
        "label": "Matched porch continuity",
        "environment": "Hosted Chromium"
      }
    ]
  },
  {
    "id": "bedroom-play",
    "title": "Apply Builder revision in the actual game",
    "pr": 640,
    "sha": "2c85fca77c03afd6073b584991205a1ea9cb6cd6",
    "run": 49240448167,
    "workflow": "TGG Game Studio bedroom study",
    "owner": "Code Studio / playtest",
    "next": "Diagnose the phone-player wait before claiming the edited lamp renders; preserve isolated career storage.",
    "jobs": [
      {
        "name": "bedroom",
        "label": "Playable revision proof",
        "environment": "Hosted Chromium, disposable session"
      }
    ]
  }
];
const byConclusion = {success:'passed',failure:'failed',timed_out:'failed',cancelled:'not run',skipped:'not run'};
function evidence(spec, pr, run, jobs) {
  const exact = pr?.number === spec.pr && pr?.head?.sha === spec.sha &&
    pr?.head?.repo?.full_name === repo && pr?.state === 'open' && pr?.draft === true;
  const bound = exact && run?.id === spec.run && run?.head_sha === spec.sha &&
    run?.head_repository?.full_name === repo && run?.event === 'pull_request' &&
    run?.name === spec.workflow;
  const receipts = spec.jobs.map(({name,label,environment}) => {
    const matches = (bound && Array.isArray(jobs?.jobs) ? jobs.jobs : []).filter(j=>j.name===name);
    const job = matches.length === 1 ? matches[0] : null;
    const trusted = job?.run_id === spec.run && job?.head_sha === spec.sha && Number.isSafeInteger(job?.id);
    const result = trusted ? (job.status === 'completed' ? byConclusion[job.conclusion] ?? 'unknown' : 'pending') : 'unknown';
    return {label,environment,result,jobUrl:trusted ? gh+'/actions/runs/'+spec.run+'/job/'+job.id : null};
  });
  return {id:spec.id,title:spec.title,pr:spec.pr,commit:spec.sha,prUrl:gh+'/pull/'+spec.pr,
    exactHead:exact,receipts,suggestedOwner:spec.owner,nextAction:spec.next,
    physicalDevice:'not verified here',approval:'not granted',dispatch:'disabled'};
}
export {evidence};
const makeReport = cards=>({schema:1,kind:'tgg-code-studio-handoff-inbox',mode:'read-only',cards});
export async function collectHandoffs(fetcher=fetch,token=process.env.GITHUB_TOKEN) {
  if(!token)throw Error('github_read_token_required');
  async function get(suffix){
    const r=await fetcher(api+suffix,{headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw Error('github_read_failed');
    return r.json();
  }
  return makeReport(await Promise.all(plan.map(async spec=>{
    const reads=await Promise.allSettled([get('/pulls/'+spec.pr),get('/actions/runs/'+spec.run),get('/actions/runs/'+spec.run+'/jobs?per_page=100')]);
    return evidence(spec,...reads.map(x=>x.status==='fulfilled' ? x.value : null));
  })));
}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function addInbox(html,report){
  if(report?.kind!=='tgg-code-studio-handoff-inbox'||report.mode!=='read-only'||!Array.isArray(report.cards))throw Error('invalid_handoff_report');
  if(html.split('</nav>').length!==2||html.split('<section class="module">').length!==2)throw Error('code_studio_layout_changed');
  const rows=report.cards.map(c=>{
    const link=gh+'/pull/'+c.pr;
    const checks=c.receipts.map(r=>{
      const job = typeof r.jobUrl==='string' && r.jobUrl.startsWith(gh+'/actions/runs/') &&
        /^\/actions\/runs\/\d+\/job\/\d+$/.test(r.jobUrl.slice(gh.length)) ? r.jobUrl : null;
      return '<li><strong>'+esc(r.label)+': '+esc(r.result)+'</strong> · '+esc(r.environment)+
        (job?' · <a rel="noopener noreferrer" href="'+esc(job)+'">Open receipt</a>':'')+'</li>';
    }).join('');
    return '<article class="stat"><h3>'+esc(c.title)+'</h3><p><a rel="noopener noreferrer" href="'+esc(link)+'">Draft #'+esc(c.pr)+
      '</a> · <code>'+esc(c.commit)+'</code>'+(!c.exactHead?' · pinned evidence is stale or unavailable':'')+
      '</p><ul>'+checks+'</ul><p><b>Suggested next owner:</b> '+esc(c.suggestedOwner)+
      '</p><p><b>Next action:</b> '+esc(c.nextAction)+'</p><p class="hint">Physical device unverified here. No approval or dispatch.</p></article>';
  }).join('');
  const nav='<button type="button" class="tabbtn" data-tab="handoffs" aria-pressed="false">06 · Handoff Inbox</button></nav>';
  const section='<section id="panel-handoffs" class="panel mainpanel" hidden><div class="kicker">READ-ONLY / EXACT HEAD / SEPARATE TEST GATES</div>'+
    '<h2>Handoff Inbox</h2><p class="hint">Hosted evidence only. This inbox suggests where work goes next; it does not assign, claim, start, approve, or deploy anything. See handoff-inbox.json beside this page for machine-readable receipts.</p>'+
    rows+'</section>';
  return html.replace('</nav>',nav).replace('<section class="module">',section+'<section class="module">');
}
