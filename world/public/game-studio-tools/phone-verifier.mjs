const COMMIT=/^[a-f0-9]{40}$/;
export function screenGate({ target, actual, expected, protocol, hostname, screen, touch }) {
  if(target==='windows-local')return 'windows-only';
  if(target!=='phone-private')return 'invalid-package';
  if(protocol!=='https:'||!hostname.endsWith('.ts.net'))return 'unsupported-origin';
  if(!COMMIT.test(expected||'')||actual!==expected)return 'build-mismatch';
  if(!screen?.android||!screen.coarse||screen.points<1||screen.narrow!==true)return 'screen-mismatch';
  return touch===true?'touch-observed':'touch-required';
}
export function phoneReceipt({actual, screen, touch}) {
  return {schema:'tgg-phone-playtest-v1',build:actual,input:'trusted-touch-event',
    observedAt:new Date().toISOString(),phoneSized:screen.narrow===true,
    physicalDeviceVerified:false,privateNetworkVerified:false,releaseAuthorized:false,
    touchObserved:touch===true};
}
const messages={
  'windows-only':'This is a Windows-local package. The phone verifier will not open it.',
  'invalid-package':'No eligible phone package was found on this build.',
  'unsupported-origin':'The phone preview needs an approved HTTPS Tailscale host. This check does not verify Serve or Funnel settings.',
  'build-mismatch':'The preview commit does not match the pinned test build.',
  'screen-mismatch':'The browser does not report Android, a phone-sized screen, and touch input.',
  'touch-required':'Build matches. Tap the touch test to record a browser input signal.',
  'touch-observed':'Build and touch signal recorded. Physical hardware and tailnet access are not independently verified.',
};
export async function mountVerifier(document) {
  const page=document.defaultView;
  const status=document.querySelector('#status'), button=document.querySelector('#touch'), save=document.querySelector('#save');
  const expected=new URL(page.location.href).searchParams.get('build');
  let manifest, touch=false, verifying=false;
  const screen=()=>({android:/Android/i.test(page.navigator.userAgent),
    coarse:page.matchMedia('(pointer: coarse)').matches,points:page.navigator.maxTouchPoints||0,
    narrow:Math.min(page.innerWidth,page.innerHeight)<=700});
  function state(){
    const {protocol,hostname}=page.location;
    const state=screenGate({target:manifest?.target,actual:manifest?.commit,expected,protocol,hostname,screen:screen(),touch});
    status.textContent=verifying?'Rechecking the exact build…':messages[state];
    status.dataset.state=verifying?'rechecking':state;
    button.disabled=verifying||state!=='touch-required'&&state!=='touch-observed';
    save.disabled=verifying||state!=='touch-observed';
    return state;
  }
  // Same-origin build metadata only: no save access, URL supplied by the player,
  // external service, analytics, uploads, or public posting.
  async function readManifest() {
    try {
      const url=new URL('../build-receipt.json',page.location.href);
      const response=await page.fetch(url,{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)});
      if(response.ok && response.headers.get('content-type')?.includes('json')) {
        const data=await response.json();
        return {target:data?.target,commit:data?.commit};
      }
    }catch{/* Fail closed. */}
    return null;
  }
  manifest=await readManifest();
  button.addEventListener('pointerup',event=>{
    if(!verifying&&!button.disabled&&event.isTrusted&&event.pointerType==='touch'){touch=true;state();}
  });
  save.addEventListener('click',async()=>{
    if(verifying||state()!=='touch-observed')return;
    const before=manifest;
    verifying=true;state();
    const fresh=await readManifest();
    verifying=false;
    manifest=fresh;
    if(!fresh||fresh.commit!==before.commit||fresh.target!==before.target){
      touch=false;state();return;
    }
    if(state()!=='touch-observed')return;
    const data=phoneReceipt({actual:manifest.commit,screen:screen(),touch});
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='tgg-phone-playtest-receipt.json';a.click();
    page.setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  page.addEventListener('resize',state);state();
}
if(typeof document!=='undefined')void mountVerifier(document);
