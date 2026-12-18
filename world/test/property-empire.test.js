import test from 'node:test';
import assert from 'node:assert/strict';
import {createCareerSave,loadSave,writeSave} from '../src/world/save.js';
import {propertyEmpireView,propertyForUnit,applyPropertyEmpireAction,propertyAccess,PROPERTY_OFFERS,MAX_RENT_WEEKS} from '../src/world/property-empire.js';
import {writeApartment,rentStatus,payRent} from '../src/world/life/apartments.js';
import {applyStorefrontAction,readStorefronts} from '../src/world/storefront-empire.js';
import {emptyRoom,changeRoom,readRoom} from '../src/world/life/furniture-room.js';

function career(){
 const original=createCareerSave({profile:{id:'empire-jordan',careerId:'producer',name:'Jordan',cash:30000}}).save;
 return writeApartment(original,{lease:{unitId:'2b',number:'2B',monthly:860,nextDueDay:31},keys:true,rentPaid:[1]});
}
function act(save,action,id,day,extra={}){
 return applyPropertyEmpireAction(save,action,{...(id?{id}:{}),...extra},{day,now:day*1000});
}
function buy(save,id,day=1){
 const offer=PROPERTY_OFFERS.find(x=>x.id===id);
 return act(save,'purchase',id,day,{confirm:true,total:offer.price});
}

test('five unique deeds reuse existing zones and preserve historical Apartment 2B lease without a new tenant bill',()=>{
 let save=career();
 assert.equal(rentStatus(save,{day:31}).due,true);
 for(const offer of PROPERTY_OFFERS){
  const prior=save;const purchase=buy(save,offer.id);
  assert.equal(purchase.ok,true,purchase.reason);
  assert.equal(purchase.save.profile.cash,prior.profile.cash-offer.price);
  assert.equal(act(purchase.save,'purchase',offer.id,1).ok,false);
  assert.equal(propertyForUnit(offer.unit).id,offer.id);
  save=purchase.save;
 }
 assert.equal(rentStatus(save,{day:31}).owned,true);
 assert.equal(payRent(save,{day:31}).ok,false);
 assert.equal(save.world.life.apartment.lease.unitId,'2b');
 assert.deepEqual(save.world.life.apartment.rentPaid,[1]);
 assert.equal(readStorefronts(save)['uptown-penthouse'].business,'residence');
 assert.equal(propertyEmpireView(save,1).properties.filter(x=>x.owned).length,5);
});

test('no invalid/stale purchase may spend credits or accept a first apartment without keys',()=>{
 const bare=createCareerSave({profile:{id:'empire-bare',careerId:'producer',name:'Jordan',cash:25000}}).save;
 assert.equal(buy(bare,'apartment-2b').save,bare);
 for(const quoted of [17,NaN,1401]){
   const denied=act(bare,'purchase','chester-family-house',1,{total:quoted,confirm:true});
   assert.equal(denied.save,bare);
 }
 assert.equal(act(bare,'purchase','chester-family-house',1,{total:1400}).ok,false);
 assert.equal(act(bare,'constructor','chester-family-house',1).ok,false);
});

test('weekly rent survives the actual storage format, cannot pay twice, and resets partial weeks only after changing use',()=>{
 let save=buy(career(),'harbor-row-loft').save;
 save=act(save,'lease','harbor-row-loft',3).save;
 assert.equal(propertyAccess(save,'harbor-row-loft').canVisit,false);
 assert.equal(act(save,'collect',null,9).save,save);
 const first=act(save,'collect',null,10);
 assert.equal(first.amount,210);save=first.save;
 const d=new Map();
 const storage={getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,v)};
 assert.equal(writeSave(save,storage).ok,true);
 save=loadSave(save.slot,storage).save;
 assert.ok(save);
 assert.equal(act(save,'collect',null,10).save,save);
 const moved=act(save,'occupy','harbor-row-loft',20);
 assert.equal(moved.amount,210);
 assert.equal(propertyAccess(moved.save,'harbor-row-loft').canVisit,true);
 assert.equal(act(moved.save,'lease','harbor-row-loft',19).save,moved.save);
 assert.equal(act(moved.save,'collect',null,27).save,moved.save);
 save=act(moved.save,'lease','harbor-row-loft',21).save;
 const catchup=act(save,'collect',null,600);
 assert.equal(catchup.amount,MAX_RENT_WEEKS*210);
 assert.equal(act(catchup.save,'collect',null,600).ok,false);
});

test('a legacy penthouse can rent without paying again, retains rooms, and only one home is primary',()=>{
 let save=career();
 save=applyStorefrontAction(save,'purchase',{id:'uptown-penthouse',business:'residence',confirm:true,total:3200},{day:1}).save;
 assert.equal(buy(save,'uptown-penthouse').save,save);
 save=act(save,'occupy','uptown-penthouse',1).save;
 save=buy(save,'harbor-row-loft').save;
 save=act(save,'occupy','harbor-row-loft',2).save;
 assert.equal(propertyAccess(save,'uptown-penthouse').mode,'vacant');
 assert.equal(propertyAccess(save,'harbor-row-loft').mode,'home');
});

test('Harbor Loft keeps its own safely validated furniture; tenants block edits on all five zones',()=>{
 let save=career();
 const unit='harbor-row-loft';
 const room={...emptyRoom(unit),items:[{id:'monitor',catalogId:'studio-monitor-stand',x:3,z:-1,rotation:25,swatch:'amber-oak'}]};
 assert.equal(changeRoom(save,room,{unit}).save,save);
 save=buy(save,unit).save;
 const furnish=changeRoom(save,room,{unit});
 assert.equal(furnish.ok,true,furnish.reason);
 assert.equal(furnish.cost,105);
 assert.equal(readRoom(furnish.save,unit).items[0].swatch,'amber-oak');
 assert.equal(readRoom(furnish.save,'2b').items.length,0);
 assert.equal(readRoom(furnish.save,'808').items.length,0);
 save=act(furnish.save,'lease',unit,2).save;
 assert.equal(changeRoom(save,emptyRoom(unit),{unit}).save,save);
 assert.equal(readRoom(save,unit).items.length,1);
 for(const id of ['chester-family-house','apartment-2b','studio-808-flagship','uptown-penthouse']){
   save=buy(save,id,2).save;
   save=act(save,'lease',id,2).save;
   const offer=PROPERTY_OFFERS.find(x=>x.id===id);
   assert.equal(changeRoom(save,emptyRoom(offer.unit),{unit:offer.unit}).save,save);
 }
});

test('phone property panel confirms quoted purchases and hides tenant Visit / Build buttons',async()=>{
 const {installDom}=await import('./fixtures/headless-dom.js');
 const {renderPropertyEmpirePanel}=await import('../src/world/game/property-empire-panel.js');
 const dom=installDom();
 try{
  const initial=career();
  const acts=[];
  const panel=save=>renderPropertyEmpirePanel({data:{propertyEmpire:{...propertyEmpireView(save,2),inside:'harbor-row-loft'}},
    act:(...args)=>{acts.push(args); return {ok:true,line:'Done'};}});
  const buttons=node=>[...node.querySelectorAll('button')];
  const initialPanel=panel(initial);
  assert.ok(!buttons(initialPanel).some(b=>b.textContent.startsWith('Confirm Harbor')));
  buttons(initialPanel).find(b=>b.textContent==='Review purchase of Harbor Row Loft').click();
  assert.deepEqual(acts,[]);
  buttons(initialPanel).find(b=>b.textContent.startsWith('Confirm Harbor')).click();
  assert.deepEqual(acts,[['propertyEmpire',{kind:'purchase',id:'harbor-row-loft',total:2800,confirm:true}]]);
  const owned=buy(initial,'harbor-row-loft').save;
  assert.ok(buttons(panel(owned)).some(b=>b.textContent==='Open Build / Buy Pro at Harbor Row Loft'));
  const leased=act(owned,'lease','harbor-row-loft',2).save;
  const landlord=panel(leased),loft=[...landlord.querySelectorAll('section')].find(card=>card.dataset.property==='harbor-row-loft');
  assert.ok(loft);
  assert.deepEqual(buttons(loft).map(b=>b.textContent),['End lease for Harbor Row Loft']);
  assert.equal(propertyAccess(leased,'harbor-row-loft').canBuild,false);
 }finally{dom.restore();}
});

test('one day-rollover collect settles several independent leases exactly once and leaves a second career untouched',()=>{
 const untouched=career();
 let save=untouched;
 for(const id of ['chester-family-house','studio-808-flagship']){
   save=buy(save,id).save;
   save=act(save,'lease',id,1).save;
 }
 const payout=act(save,'collect',null,8);
 assert.equal(payout.amount,370);
 assert.equal(payout.save.profile.cash,save.profile.cash+370);
 const props=propertyEmpireView(payout.save,8).properties;
 assert.deepEqual(props.filter(row=>row.mode==='rent').map(row=>[row.lifetime,row.pending]),[[110,0],[260,0]]);
 assert.equal(act(payout.save,'collect',null,8).save,payout.save);
 assert.equal(act(untouched,'collect',null,8).save,untouched);
});
