import { mountLiveProgress } from './chester-progress.js';
/** One discoverability surface in the existing Game Studio application.
 * Route cards never start a career, open Unreal, enable co-build or contact
 * another service. The optional furnishing lab reuses the real World editor.
 */
export const WORLD_WORKSPACES = Object.freeze([
 {id:'build',title:'Build / Buy & room design',state:'REVIEW + EDITOR',summary:'Real catalog, swatches, furnishing placement and budget; architecture floor plans, conceptual levels and Live & Unreal review.',action:'lab',label:'Open disposable 3D furnishing editor',route:'No career save. Uses the existing Family House scene and editor with disposable funds.'},
 {id:'world',title:'TGG World · playable career',state:'PLAYABLE BROWSER',summary:'Existing World runtime, character studio and actual property interactions.',action:'link',href:'../world.html',label:'Open existing World',route:'In an eligible property, on foot: B or the phone Build / Buy action. Career progress still controls access.'},
 {id:'television',title:'Family House TV & remote',state:'PLAYABLE BROWSER',summary:'Original six fictional channels, game-clock programs, sit/grip/tune/stand and local-service caption voice.',action:'link',href:'../world.html',label:'Open World · Family House route',route:'Reach the Family House living room, use the right sofa. E / ACT / A toggles TV when seated; bracket, touch or D-pad changes channels. Not an external television feed.'},
 {id:'audio',title:'Studio 808 audio',state:'PLAYABLE BROWSER',summary:'Existing recording console and separate original procedural beat preview with local WAV export.',action:'link',href:'../world.html',label:'Open World · Studio 808 route',route:'Enter Studio 808 in the existing career and use the console. Preview does not release or modify a track.'},
 {id:'unreal',title:'Unreal Engine handoff',state:'REVIEW / NATIVE HOLD',summary:'The furnishing editor prepares a detached scene package and SHA receipt. Existing detached House / Car GLB workshop is also available.',action:'link',href:'../world.html?unrealExport=1',label:'Open existing GLB workshop',route:'Native asset binding, scene import and Unreal playtesting are separate gates. Nothing opens an Unreal level from this browser.'},
 {id:'maps',title:'TGG Maps · Chester',state:'GEOGRAPHY REVIEW',summary:'Local pinned roads, building footprints, terrain and public rail centerlines; compare with authored compressed game streets.',action:'link',href:'#tgg-maps-desk',label:'Open Chester map review',route:'Same Game Studio page; no live GPS or navigation, property boundaries or world changes.'},
 {id:'co-build',title:'Private co-build authority',state:'BACKEND REVIEW · DISABLED',summary:'Versioned, authenticated disposable Family House authoring review contract. Existing co-build API is opt-in and disabled by default.',action:'none',route:'No browser co-build authoring control yet. Requires a separately authorized private server configuration; no credentials or room creation here.'}
].map(Object.freeze));
// Pinned source evidence, not the served runtime identity or a worker heartbeat.
export const LAST_REVIEW_CANDIDATE=Object.freeze({
 pr:1208,head:'2456d7bc3d1eb6783ae59a16e3f192a6f44afe4a',
 contracts:95,editorSmokes:8,seatedContracts:20,seatedProfiles:3,
 evidence:'https://github.com/tggm803sc/tggm/actions/runs/51823407105',
 seatedEvidence:'https://github.com/tggm803sc/tggm/actions/runs/51823407078'
});
export function describeCheckout(value){
 if(!value||typeof value.sha!=='string'||!/^[a-f0-9]{40}$/.test(value.sha)||typeof value.dirty!=='boolean')return 'Checkout revision unavailable in this build.';
 return 'Checkout at build/start: '+value.sha+' · '+(value.dirty?'tracked edits present':'no tracked edits detected')+'. Not a runtime or release certificate.';
}
const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
export function mountWorldWorkstation(root=document) {
 const existing=root.querySelector('[aria-labelledby="production-workspaces"]');
 if(!existing||root.getElementById('world-workstation'))return;
 const section=make('section');section.id='world-workstation';section.className='panel';section.setAttribute('aria-labelledby','world-workstation-title');
 const head=make('div');head.className='section-head';
 const copy=make('div'),title=make('h2','TGG Game Studio · World Workstation');title.id='world-workstation-title';
 const note=make('p','One production workspace, one World runtime. Open the actual editor or follow its existing playable routes; review and native holds stay clearly marked.');
 copy.append(title,note);head.append(copy);section.append(head);
 const progress=make('section');progress.className='tgg-workstation-progress';progress.setAttribute('aria-labelledby','world-workstation-progress');
 const progressTitle=make('h3','Candidate & build progress');progressTitle.id='world-workstation-progress';
 const checkout=typeof __TGG_STUDIO_CHECKOUT__==='undefined'?null:__TGG_STUDIO_CHECKOUT__;
 const checkoutLine=make('p',describeCheckout(checkout));checkoutLine.setAttribute('aria-label','Served checkout revision');
 const last=LAST_REVIEW_CANDIDATE;
 const summary=make('p','Last verified parent candidate #'+last.pr+' · '+last.head+' · '+last.contracts+'/'+last.contracts+' combined tests, '+last.editorSmokes+' Chromium editor checks; '+last.seatedContracts+'/'+last.seatedContracts+' seated TV tests and '+last.seatedProfiles+' browser profiles. Draft, not published.');
 const links=make('div');links.className='tgg-workstation-progress-links';
 for(const [label,url] of [['Candidate PR','https://github.com/tggm803sc/tggm/pull/'+last.pr],['Combined verification',last.evidence],['Seated TV verification',last.seatedEvidence],['Check any exact draft','#ai-build-desk']]){
  const a=make('a',label);a.href=url;a.className='button secondary';if(url.startsWith('https://')){a.target='_blank';a.rel='noopener';}links.append(a);
 }
 progress.append(progressTitle,checkoutLine,summary,links,
  make('p','Live worker / Auto Next status: unavailable. This workspace has no verified controller heartbeat. The existing Build Desk prepares a handoff and checks draft evidence when requested; it does not start workers, merge or deploy.'));
 section.append(progress);mountLiveProgress(section);
 const grid=make('div');grid.className='tgg-workstation-grid';
 const status=make('p');status.className='note';status.setAttribute('role','status');status.setAttribute('aria-label','Workstation status');
 for(const work of WORLD_WORKSPACES){
  const card=make('article');card.className='tgg-workstation-card';card.dataset.workspace=work.id;
  const state=make('span',work.state);state.className='tgg-workstation-state';
  card.append(state,make('h3',work.title),make('p',work.summary),make('p',work.route));
  if(work.action==='lab'){
   const button=make('button',work.label);button.type='button';button.className='button primary';
   button.addEventListener('click',async()=>{
    button.disabled=true;status.textContent='Preparing original authored Family House editor…';
    try{
     const {openDisposableFurnishingReview}=await import('./world-furnishing-review.js');
     await openDisposableFurnishingReview(()=>{button.disabled=false;status.textContent='Disposable furnishing session closed. Career and production project untouched.';});
     status.textContent='Original World editor open · disposable review only.';
    }catch(err){button.disabled=false;status.textContent='3D review unavailable: '+err.message+'. Use the existing World route instead.';}
   });card.append(button);
  }else if(work.action==='link'){
   const a=make('a',work.label);a.href=work.href;a.className='button secondary';card.append(a);
  }
  grid.append(card);
 }
 section.append(grid,status);existing.after(section);
 // The anchor stays inside the same Game Studio page, not another app.
 const nav=root.querySelector('.sidebar nav');
 if(nav){const a=make('a');a.href='#world-workstation';a.append(make('span','◈'),make('span','World Workstation'));nav.prepend(a);}
 return section;
}
