/** Read-only planning/receipt guard for the existing South Carolina Atlas.
 * This does not create alternate navigation data, issue a route, or unlock.
 */
export const CHARLESTON_LANDMARKS=Object.freeze(['Rainbow Row','The Battery','Port of Charleston','Waterfront Park','City Market','Ravenel Bridge','Charleston Harbor']);
export const CHARLESTON_TRIP_STAGES=Object.freeze([
 'public-lock','columbia-departure','i26-outbound','harbor-park','walk-to-pier','pier-contact','walk-back','same-vehicle-reentry','save-reload','i26-return','columbia-return',
]);
const deny=reason=>Object.freeze({structuralPass:false,releaseAllowed:false,reason});
const sha40=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const sha256=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const nonempty=v=>typeof v==='string'&&v.trim().length>0;

/** Inspect the existing pinned regional module, not a second list of places.
 * Schematic coordinates and all unrelated region links remain untouched.
 */
export function inspectCharlestonAtlasReview(region){
 const places=region?.SC_PLACES,links=region?.SC_LINKS;
 if(!Array.isArray(places)||!Array.isArray(links)||typeof region.scVisitAction!=='function')return deny('missing-existing-atlas');
 const one=(a,id)=>a.filter(p=>p?.id===id);
 const harbor=one(places,'charleston'),capital=one(places,'columbia');
 if(harbor.length!==1||capital.length!==1||new Set(places.map(p=>p?.id)).size!==places.length)return deny('duplicate-or-missing-atlas-place');
 const h=harbor[0],c=capital[0];
 if(h.status!=='planned'||region.scVisitAction('charleston')?.kind!=='blocked')return deny('public-charleston-lock-changed');
 if(!Array.isArray(h.landmarks)||h.landmarks.length!==CHARLESTON_LANDMARKS.length||!CHARLESTON_LANDMARKS.every((name,i)=>h.landmarks[i]===name))return deny('landmark-contract-changed');
 const edge=links.filter(l=>l?.a==='columbia'&&l?.b==='charleston');
 if(edge.length!==1||edge[0].road!=='I-26 southeast'||edge[0].status!=='planned')return deny('existing-i26-link-changed');
 if(!['planned','playable','corridor'].includes(c.status))return deny('unexpected-columbia-state');
 return Object.freeze({
  structuralPass:true,releaseAllowed:false,scope:'read-only authored Atlas; schematic coordinates, not route geodata',
  from:Object.freeze({id:c.id,status:c.status}),to:Object.freeze({id:h.id,status:h.status}),
  link:Object.freeze({...edge[0]}),landmarks:Object.freeze([...h.landmarks]),
  requiresVerifiedColumbiaGate:true,requiredStages:CHARLESTON_TRIP_STAGES,
 });
}

/** Validate structure only. This never infers gameplay from self-reported JSON.
 * An independent reviewer must confirm the exact linked run + artifact.
 */
export function inspectCharlestonTripReceipt(r){
 if(!r||r.scope!=='charleston-full-trip-review'||!sha40(r.sourceCommit)||!sha256(r.buildSha256)||!nonempty(r.evidenceRef))return deny('missing-exact-evidence-identity');
 if(!r.columbiaPrerequisite||r.columbiaPrerequisite.outcome!=='pass'||!sha40(r.columbiaPrerequisite.testedCommit)||!nonempty(r.columbiaPrerequisite.evidenceRef))return deny('missing-columbia-prerequisite');
 if(r.disposableSave!==true||r.publicPinLockedBefore!==true||r.publicPinLockedAfter!==true||r.startRegion!=='columbia'||r.endRegion!=='columbia')return deny('wrong-origin-save-or-lock');
 if(r.sceneSetters!==0||r.teleports!==0||r.debugTicks!==0||r.checkpointRestart!==false)return deny('shortcut-or-unproven-input');
 if(!nonempty(r.sessionId)||!Array.isArray(r.steps)||r.steps.length!==CHARLESTON_TRIP_STAGES.length)return deny('incomplete-trip');
 for(let i=0;i<CHARLESTON_TRIP_STAGES.length;i++){
  const s=r.steps[i];
  if(!s||s.stage!==CHARLESTON_TRIP_STAGES[i]||s.sessionId!==r.sessionId||s.passed!==true||s.ordinaryInput!==true)return deny('out-of-order-or-unproven-stage:'+CHARLESTON_TRIP_STAGES[i]);
 }
 const by=Object.fromEntries(r.steps.map(s=>[s.stage,s]));
 for(const id of ['i26-outbound','walk-to-pier','walk-back','i26-return'])if(!Number.isFinite(by[id].metres)||by[id].metres<=0)return deny('missing-travel-distance:'+id);
 if(by['public-lock'].locked!==true||by['pier-contact'].interaction!==true)return deny('missing-lock-or-contact-proof');
 const v=by['columbia-departure'].vehicleId;
 if(!nonempty(v)||['harbor-park','same-vehicle-reentry','save-reload','i26-return','columbia-return'].some(id=>by[id].vehicleId!==v))return deny('vehicle-identity-mismatch');
 if(by['save-reload'].positionPreserved!==true||by['save-reload'].careerPreserved!==true||by['save-reload'].garagePreserved!==true||by['save-reload'].ownerSaveGuardPreserved!==true)return deny('save-continuity-unproven');
 return Object.freeze({structuralPass:true,releaseAllowed:false,reason:'requires-independent-verification-of-exact-runtime-receipt',sourceCommit:r.sourceCommit,evidenceRef:r.evidenceRef});
}
