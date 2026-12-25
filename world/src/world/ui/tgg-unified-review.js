/** Existing Build/Buy dock companion. Read-only, no game actions or save API.
 * Live quotes are hypothetical; only existing career ledger/chart is observed.
 */
import {validateRoom,buildZones,catalogFurniture} from '../life/furniture-room.js';
import {reviewArchitecture} from '../life/tgg-architecture-review.js';
import {reviewSeatChoice,reviewSeatRoute,reviewLotPower,reviewRoyaltyDay,reviewLabelProgress,reviewBoutiqueDay} from '../life/live-mode-review.js';
import {createScenePackage} from '../studio/tgg-scene-package.js';

export function architectureSceneLines(unit,zoneId,edges=[]){
 if(!edges.length)return {lines:[],omitted:0};
 const r=reviewArchitecture({unit,zoneId,after:edges});
 if(!r.ok)throw new Error(r.reason);
 const zone=buildZones(unit).find(z=>z.id===zoneId),step=r.report.grid.stepMetres;
 const walls=r.report.edges.filter(e=>e.kind==='wall');
 // Door, archway and window segments deliberately NOT converted into walls.
 return {lines:walls.map(e=>{
  const x=zone.minX+e.x*step,z=zone.minZ+e.z*step;
  return {a:[x,z],b:[x+(e.axis==='H'?step:0),z+(e.axis==='V'?step:0)]};
 }),omitted:r.report.edges.length-walls.length};
}
const make=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
const button=(label,action)=>{const b=make('button',label);b.type='button';b.className='w-btn';b.addEventListener('click',action);return b;};
const money=n=>'$'+n.toLocaleString('en-US');
function integerInput(label,value,min,max){const i=make('input');i.type='number';i.value=String(value);i.min=String(min);i.max=String(max);i.step='1';i.setAttribute('aria-label',label);return i;}
const readInt=node=>node.value.trim()===''?NaN:Number(node.value);
function download(blob,name){
 const url=URL.createObjectURL(new Blob([blob],{type:'application/json'})),a=make('a');
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function mountUnifiedReview(getContext){
 const panel=make('details');panel.className='w-build-catalog-inspector';
 panel.append(make('summary','TGG Live & Unreal review'),
  make('p','Review the staged draft and existing game authorities. Nothing here moves a character, settles income, changes stock, charges cash or opens Unreal.'));
 const liveInfo=make('div');liveInfo.setAttribute('aria-label','Live review report');
 const day=integerInput('Hypothetical city day',2,1,1000000);
 const stock=integerInput('Hypothetical boutique stock',10,0,1000);
 const wholesale=integerInput('Hypothetical wholesale price',80,1,1000000);
 const report=()=> {
  if(!panel.open)return;
  const {room,options,save,needs,zoneId,propertyId}=getContext();
  const valid=validateRoom(room,options);
  if(!valid.ok){liveInfo.replaceChildren(make('p',valid.reason));return;}
  try{
   const power=reviewLotPower({room:valid.room});
   const seat=reviewSeatChoice({room:valid.room,player:options.player,colliders:options.colliders,needs});
   const q=seat.ok&&seat.recommendation;
   const lines=[];
   if(q){
    lines.push('Clear approach suggestion: '+catalogFurniture(q.catalogId).label+' · '+q.distance.toFixed(2)+'m · draft estimate; occupancy, walking and arrival unverified.');
    const bounds=buildZones(room.unit).find(z=>z.id===zoneId);
    if(bounds){
     const route=reviewSeatRoute({room:valid.room,player:options.player,colliders:options.colliders,bounds,seatId:q.seatId});
     lines.push(route.ok?'Collision-clear route proposal: '+route.waypoints.length+' waypoints · ground support and arrival unverified.':'Route unavailable: '+route.reason);
    }
   }else lines.push(seat.ok?'No collision-clear seat suggestion for current needs.':'Reachability unavailable: '+seat.reason);
   if(power.ok)lines.push('Utility estimate: '+power.estimatedKwh.toFixed(2)+' kWh/week · '+money(power.estimatedUtilityCents/100)+' · '+power.unestimatedItems+' unknown fixture(s); no bill. Assumes 14 hours/week at 16 cents/kWh.');
   const royalties=reviewRoyaltyDay(save,readInt(day)),label=reviewLabelProgress(save);
   if(royalties.ok)lines.push('Day '+royalties.day+' royalty review: '+royalties.entries.filter(e=>e.status==='recorded-in-ledger').length+' recorded statement(s) · '+money(royalties.estimatedTotal)+' estimated, not paid.');
   else lines.push('Royalty review unavailable: '+royalties.reason);
   if(label.ok)lines.push('Existing chart: '+label.chart.length+' entry/entries · reputation '+label.reputation+' · radio rotation '+label.radioRotationCount+' · no new unlocks.');
   if(propertyId){
    const retail=reviewBoutiqueDay({save,propertyId,day:readInt(day),stock:readInt(stock),wholesale:readInt(wholesale)});
    lines.push(retail.ok?'Owned boutique hypothetical: '+retail.sold+' sold from '+retail.stockBefore+' stock · gross profit '+money(retail.grossProfit)+' · no stock or money changed. Uses saved displays only.':'Boutique estimate unavailable: '+retail.reason);
   }else lines.push('Boutique quote unavailable outside an owned storefront.');
   liveInfo.replaceChildren(...lines.map(line=>make('p',line)));
  }catch(err){liveInfo.replaceChildren(make('p','Live review unavailable: '+err.message));}
 };
 for(const n of [day,stock,wholesale])n.addEventListener('change',report);
 panel.append(make('label','Hypothetical city day'),day,make('label','Boutique stock assumption'),stock,make('label','Wholesale cost assumption'),wholesale,
  button('Refresh live review',report),liveInfo,make('h3','Detached Unreal review package'));
 const budget=integerInput('Disposable export budget',2000,0,100000000),sceneStatus=make('p');
 sceneStatus.setAttribute('aria-label','Unreal scene review status');sceneStatus.setAttribute('role','status');
 const output=make('textarea');output.rows=4;output.readOnly=true;output.setAttribute('aria-label','Detached scene package JSON');
 const receiptText=make('textarea');receiptText.rows=2;receiptText.readOnly=true;receiptText.setAttribute('aria-label','Scene package integrity receipt');
 let serial=0,current=null,lastSignature='',disposed=false;
 const signature=()=>{const {room,zoneId,edges}=getContext();return JSON.stringify([room,zoneId,edges,budget.value]);};
 function invalidate(){
  ++serial;current=null;output.value='';receiptText.value='';packageButton.disabled=receiptButton.disabled=true;
 }
 function refresh(){
  const next=signature();
  if(next!==lastSignature){lastSignature=next;invalidate();sceneStatus.textContent='Draft changed. Prepare a new review package.';}
  report();
 }
 async function prepare(){
  const id=++serial;current=null;output.value='';receiptText.value='';packageButton.disabled=receiptButton.disabled=true;
  sceneStatus.textContent='Preparing detached review…';
  try{
   const {room,options,edges,zoneId}=getContext(),checked=validateRoom(room,options);
   if(!checked.ok)throw new Error(checked.reason);
   const sketch=architectureSceneLines(room.unit,zoneId,edges);
   const pkg=await createScenePackage(checked.room,{reviewBudget:readInt(budget),reviewEdges:sketch.lines});
   if(disposed||id!==serial)return;
   current=pkg;lastSignature=signature();output.value=pkg.document;receiptText.value=JSON.stringify(pkg.receipt);
   packageButton.disabled=receiptButton.disabled=false;
   sceneStatus.textContent='Review ready · SHA-256 '+pkg.receipt.sha256+' · Native asset bindings HOLD · '+sketch.omitted+' opening segment(s) omitted, not made into walls. No save or cash changed.';
  }catch(err){if(!disposed&&id===serial)sceneStatus.textContent='Review refused: '+err.message;}
 }
 const prepareButton=button('Prepare detached Unreal review',prepare);
 const packageButton=button('Download scene review JSON',()=>{if(current&&lastSignature===signature())download(current.document,'tgg-scene-package.json');});
 const receiptButton=button('Download scene SHA-256 receipt',()=>{if(current&&lastSignature===signature())download(JSON.stringify(current.receipt),'tgg-scene-package-receipt.json');});
 packageButton.disabled=receiptButton.disabled=true;
 budget.addEventListener('input',refresh);
 panel.append(make('p','Disposable fresh-purchase budget only, not career cash. Actual item paths remain HOLD; the package contains no private source record IDs. Ground-level sketch wall lines are review evidence, not native geometry. Conceptual upper floors and portals remain separate review data; they are not exported as ground walls.'),
  make('label','Disposable review budget'),budget,prepareButton,sceneStatus,output,receiptText,packageButton,receiptButton);
 panel.addEventListener('toggle',refresh);
 return {panel,refresh,dispose(){disposed=true;invalidate();}};
}
