/** Bundle 2 is opt-in for physics. Ordinary driving uses the exact stock spec. */
export const BOOST_CAPACITY=2.4;
export const STREET_CASH_LIMIT=72;
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export const initialStreetControl=()=>({charge:BOOST_CAPACITY,cooldown:0,drift:0,boost:false,burnout:false});
export function streetControlStep(previous,{enabled,canDrive,boost,brake,steer,throttle,speed,delta}={}){
  if(!enabled||!canDrive)return {...previous,drift:0,boost:false,burnout:false};
  const dt=clamp(Number(delta)||0,0,.1);
  const absSteer=Math.abs(steer||0);
  let charge=clamp(previous.charge,0,BOOST_CAPACITY);
  let cooldown=Math.max(0,previous.cooldown-dt);
  const drift=brake&&throttle>.35&&speed>6&&absSteer>.2?clamp(absSteer*1.2,.28,1):0;
  const burnout=!!brake&&throttle>.7&&Math.abs(speed)<3&&absSteer<.25;
  const use=boost&&!brake&&throttle>.55&&speed>1.8&&charge>0&&cooldown===0;
  if(use){
    charge=Math.max(0,charge-dt);
    if(charge===0)cooldown=1.6;
  }else if(!boost&&cooldown===0)charge=Math.min(BOOST_CAPACITY,charge+dt*.38);
  return {charge,cooldown,drift,boost:!!use,burnout};
}
export function streetDriveProposal(stockInput,stockSpec,state) {
  if(!state?.boost&&!state?.drift)return {input:stockInput,spec:stockSpec};
  if(state.boost)return {
    input:stockInput,
    spec:{...stockSpec,acceleration:stockSpec.acceleration+5.4,maxSpeed:stockSpec.maxSpeed+4.0},
  };
  return {
    input:{...stockInput,brake:.38,handbrake:true},
    spec:{...stockSpec,handbrakeYaw:Math.max(stockSpec.handbrakeYaw||1,1.7)},
  };
}

/** Cash from checked, non-repeatable gameplay receipts only. Daily cap also
 * blocks reload farming and survives Continue without trusting client inputs. */
export function bankStreetStyle(save,receipts,{scene,day}={}){
  if(!save?.profile||!Array.isArray(receipts)||!scene||!Number.isFinite(day))return null;
  const prior=save.world?.streetStyle;
  const priorDay=Number(prior?.day);
  if(Number.isFinite(priorDay)&&priorDay>day)return null;
  const ids=new Set(priorDay===day&&Array.isArray(prior.ids)?prior.ids.filter(id=>typeof id==='string').slice(-36):[]);
  let today=priorDay===day?clamp(Number(prior.earned)||0,0,STREET_CASH_LIMIT):0;
  let paid=0;
  const lines=[];
  for(const receipt of receipts.slice(0,5)){
    if(!['near-miss','drift','insane-drift'].includes(receipt?.kind)||typeof receipt.id!=='string'||receipt.id.length>72)continue;
    const key=scene+':'+receipt.id;
    if(ids.has(key))continue;
    const amount=clamp(Math.round(Number(receipt.cash)||0),0,Math.min(receipt.kind==='near-miss'?15:30,STREET_CASH_LIMIT-today));
    if(!amount)continue;
    ids.add(key);
    today+=amount;
    paid+=amount;
    lines.push(`${receipt.kind!=='near-miss'?'Insane Drift':'Near Miss'} · +$${amount}`);
  }
  if(!paid)return null;
  return {paid,lines,save:{...save,profile:{...save.profile,cash:(Number(save.profile.cash)||0)+paid},world:{
    ...save.world,streetStyle:{day,earned:today,ids:[...ids].slice(-36)},
  }}};
}
