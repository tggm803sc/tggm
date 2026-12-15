const valid = value => value && typeof value.commit === 'string' && /^[a-f0-9]{40}$/.test(value.commit) &&
  typeof value.run === 'string' && /^[1-9][0-9]{0,15}$/.test(value.run) &&
  typeof value.attempt === 'string' && /^[1-9][0-9]{0,5}$/.test(value.attempt);

function stampUrl(pageHref) {
  const page = new URL(pageHref);
  if (!['http:', 'https:'].includes(page.protocol) || page.username || page.password ||
      !/\/game-studio\/(?:index\.html)?$/.test(page.pathname)) return null;
  return new URL('../tgg-preview-build.json', page);
}

// Identity evidence only. Neither screen size nor a browser user-agent proves
// a simulated run, physical-device run, successful gameplay or release status.
export async function inspectPreviewIdentity(embedded, pageHref, {
  fetcher=globalThis.fetch, now=Date.now, signal=AbortSignal.timeout(4000),
}={}) {
  if (!valid(embedded)) return {state:'unstamped'};
  try {
    const url=stampUrl(pageHref);
    if (!url) return {state:'unavailable'};
    const response=await fetcher(url.href, {cache:'no-store', redirect:'error', credentials:'same-origin', signal});
    if (!response.ok || response.redirected || response.url !== url.href) return {state:'unavailable'};
    const stamped=await response.json();
    if (!valid(stamped)) return {state:'unavailable'};
    if (stamped.commit!==embedded.commit||stamped.run!==embedded.run||stamped.attempt!==embedded.attempt) {
      return {state:'mismatch'};
    }
    return {state:'matched', receipt:{
      schema:'tgg.studio.preview-identity.v1',
      scope:'build-identity-only',
      build:{checkoutSha:embedded.commit, workflow:'tgg-live-preview', runId:embedded.run, runAttempt:embedded.attempt},
      environment:{surface:'browser',input:'not-recorded',physicalDevice:'not-verified'},
      evidence:{embeddedMarkerMatchesSameOriginManifest:true},
      checkedAt:new Date(now()).toISOString(),
    }};
  } catch { return {state:'unavailable'}; }
}

export function mountPreviewBuildIdentity(root, embedded) {
  const room=root.querySelector('#chester-edit-play');
  if (!room || root.querySelector('#studio-preview-identity')) return;
  const panel=root.createElement('section');
  panel.id='studio-preview-identity';
  panel.className='panel';
  panel.setAttribute('aria-labelledby','studio-preview-identity-title');
  panel.innerHTML=`<div class="section-head"><div><span class="eyebrow">TGG WORLD · PREVIEW EVIDENCE</span>
    <h2 id="studio-preview-identity-title">What build is open?</h2>
    <p>Confirm the checkout loaded by this Studio preview. The receipt identifies the build; it does not record gameplay, a benchmark, or device proof.</p>
    </div></div><div class="actions"><button class="button secondary" type="button" data-inspect>Check preview build</button>
    <button class="button secondary" type="button" data-export disabled>Download build receipt</button></div>
    <p class="note" role="status">Not checked yet.</p><code style="overflow-wrap:anywhere" data-sha hidden></code>`;
  room.before(panel);
  const check=panel.querySelector('[data-inspect]'),download=panel.querySelector('[data-export]');
  const status=panel.querySelector('[role=status]'),sha=panel.querySelector('[data-sha]');
  async function inspect(exportReceipt=false) {
    check.disabled=true;
    download.disabled=true;
    sha.hidden=true;
    status.textContent='Checking this preview…';
    const result=await inspectPreviewIdentity(embedded, window.location.href);
    if (result.state==='matched') {
      sha.textContent=result.receipt.build.checkoutSha;
      sha.hidden=false;
      status.textContent='Exact preview checkout confirmed. Browser only; device and input are not verified.';
      download.disabled=false;
      if (exportReceipt) {
        const blob=new Blob([JSON.stringify(result.receipt,null,2)+'\n'],{type:'application/json'});
        const url=URL.createObjectURL(blob),link=root.createElement('a');
        link.href=url;
        link.download='tgg-preview-identity-'+result.receipt.build.checkoutSha.slice(0,12)+'.json';
        panel.append(link);
        try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),0);}
      }
    } else {
      sha.textContent='';
      status.textContent={
        mismatch:'The preview files disagree about the build or run. Open a fresh preview before exporting.',
        unstamped:'This Studio build does not carry a Live Preview checkout marker.',
        unavailable:'The adjacent build stamp is missing or unreadable. No receipt was exported.',
      }[result.state];
    }
    check.disabled=false;
  }
  check.onclick=()=>void inspect();
  download.onclick=()=>void inspect(true); // Recheck even if the last display was green.
}
