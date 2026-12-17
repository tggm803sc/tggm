import {catalog,infrastructurePlan} from '../tgg-container/infrastructure.mjs';

const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

export function reviewContainers(config={}){
  const {plans}=infrastructurePlan(config);
  const selected=new Map(plans.map(p=>[p.id,p]));
  const services=catalog.map(s=>{
    const p=selected.get(s.id);
    return {
      id:s.id,dependencies:[...s.dependencies],state:p?'planned':'not configured',
      image:p ? config[s.id].image : null,
      memoryMiB:p ? config[s.id].memoryMiB : null,
      cpus:p ? config[s.id].cpus : null,
      runtime:p?'not probed':'not applicable'
    };
  });
  return {schema:1,kind:'tgg-container-review',state:'planning-only',
    suggestedBackend:'Rootless Podman / OCI', runtimeVerified:false, canStart:false,
    totals:{services:plans.length,memoryMiB:plans.reduce((n,p)=>n+config[p.id].memoryMiB,0),
      cpus:plans.reduce((n,p)=>n+config[p.id].cpus,0)},
    launchOrder:plans.map(p=>p.id),services};
}
export function renderContainerReview(report){
  if(report?.kind!=='tgg-container-review'||report.state!=='planning-only'||
     report.runtimeVerified!==false||report.canStart!==false||!Array.isArray(report.services))
    throw Error('Invalid planning-only review');
  const esc=escapeHtml;
  const rows=report.services.map(s=>'<tr><th scope="row">'+esc(s.id)+'</th><td>'+
    esc(s.dependencies.join(', ')||'None')+'</td><td>'+esc(s.state)+'</td><td>'+
    esc(s.memoryMiB===null?'—':s.memoryMiB+' MiB / '+s.cpus+' CPU')+'</td><td>'+esc(s.image||'—')+
    '</td><td>'+esc(s.runtime)+'</td></tr>').join('');
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;">'+
  '<title>TGG Docker | Container Review</title><style>'+
  'body{font:16px system-ui,sans-serif;background:#0c1423;color:#edf4ff;margin:0}main{max-width:1100px;margin:auto;padding:24px}'+
  '.tag{color:#81d8ff;letter-spacing:.09em;font-weight:700}.cards{display:flex;flex-wrap:wrap;gap:12px}'+
  '.cards p,.table{border:1px solid #334763;background:#14243b;padding:12px;border-radius:10px}'+
  '.table{overflow:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:9px;border-bottom:1px solid #334763}'+
  'td:nth-child(5){overflow-wrap:anywhere;min-width:135px}a{color:#81d8ff}</style><main>'+
  '<p class="tag">TGG CONTAINER ENGINE · OFFLINE REVIEW</p><h1>TGG Docker</h1>'+
  '<p>Review what would run before starting anything. This view does not connect to an engine, pull images, or start services.</p>'+
  '<div class="cards"><p><b>'+esc(report.totals.services)+'</b> planned services</p><p><b>'+esc(report.totals.memoryMiB)+
  ' MiB</b> configured memory limits</p><p><b>'+esc(report.totals.cpus)+'</b> configured CPU limits</p>'+
  '<p><b>Not probed</b> · runtime and storage</p></div><h2>Dependency order</h2><p>'+
  esc(report.launchOrder.join(' → ')||'No plan loaded. Export a digest-pinned service manifest to review a plan.')+
  '</p><h2>Service catalog</h2><div class="table"><table><thead><tr><th>Service</th><th>Depends on</th><th>Plan</th>'+
  '<th>Limits</th><th>Image digest</th><th>Runtime</th></tr></thead><tbody>'+rows+
  '</tbody></table></div><p>Starting a service requires an approved runtime and a separate operator action. CONNECT and the live queue are not started by this view.</p></main></html>';
}
