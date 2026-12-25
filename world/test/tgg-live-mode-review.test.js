import {test} from 'node:test';
import assert from 'node:assert/strict';
import { reviewSeatChoice, reviewBoutiqueDay, reviewRoyaltyDay, reviewLotPower, reviewSeatRoute, reviewLabelProgress } from '../src/world/life/live-mode-review.js';
import { emptyRoom, furnitureSlots, catalogFurniture } from '../src/world/life/furniture-room.js';
import { furnitureSeatApproaches, furniturePathClear } from '../src/world/game/furniture-seating.js';
import { dailyGross } from '../src/world/releases.js';
const clean=()=>({profile:{cash:980},world:{life:{}}});
const room={...emptyRoom('2b'),items:[{id:'chair',catalogId:'lounge-chair',x:12.25,z:7,rotation:180}]};
const seat=furnitureSlots(room)[0];
const player={x:seat.approachX,y:0,z:seat.approachZ};
const nearWall={minX:0,maxX:1,minZ:0,maxZ:1};
const boutiqueRoom={...emptyRoom('storefront-paper-lantern'),items:[{id:'display',catalogId:'tgg-night-sneaker-vitrine',x:3,z:0,rotation:0}]};
function boutiqueSave(){
 const save=clean();
 save.world.life.storefronts={properties:{'paper-lantern':{business:'boutique',purchaseDay:1,paidThrough:1,lifetime:0,room:boutiqueRoom}}};
 return save;
}
function musicSave(){
 const save=clean();
 save.world.music={tracks:[{id:'released',status:'released',quality:2,release:{day:1,channel:'independent',rate:80}},
 {id:'unreleased',status:'unreleased',quality:3}],ledger:[]};
 return save;
}
test('review chooses an actual catalog seating anchor when need is low; no movement or credit',()=>{
 const result=reviewSeatChoice({room,player,colliders:[nearWall],needs:{comfort:5}});
 assert.ok(result.ok,result.reason);
 assert.equal(result.recommendation.catalogId,'lounge-chair');
 assert.equal(result.interactionCredited,false);
 assert.ok(furnitureSeatApproaches(seat).some(a=>a.x===result.recommendation.approach.x&&a.z===result.recommendation.approach.z));
});
test('need satisfied, occupied seat, blocked starting capsule, and missing scene evidence refuse suggestion',()=>{
 const base={room,player,colliders:[nearWall]};
 assert.equal(reviewSeatChoice(base).recommendation,null);
 assert.equal(reviewSeatChoice({...base,needs:{comfort:5},occupiedSeatIds:[seat.id]}).recommendation,null);
 assert.equal(reviewSeatChoice({...base,needs:{comfort:5},colliders:[{minX:player.x-.1,maxX:player.x+.1,minZ:player.z-.1,maxZ:player.z+.1}]}).recommendation,null);
 assert.equal(reviewSeatChoice({...base,colliders:[]}).ok,false);
});
test('boutique uses existing owned property and real catalog display with finite stock; repeats deterministic, no writes',()=>{
 assert.ok(catalogFurniture('tgg-night-sneaker-vitrine'));
 const save=boutiqueSave(),before=JSON.stringify(save);
 const input={save,propertyId:'paper-lantern',day:2,stock:3,wholesale:80,visitors:200,markup:25};
 const quote=reviewBoutiqueDay(input);
 assert.ok(quote.ok,quote.reason);
 assert.equal(quote.sold,3);
 assert.equal(quote.stockAfter,0);
 assert.equal(quote.revenue,300);
 assert.equal(quote.costOfGoods,240);
 assert.equal(quote.grossProfit,60);
 assert.equal(quote.cashDelta,0);
 assert.deepEqual(reviewBoutiqueDay(input),quote);
 assert.equal(JSON.stringify(save),before);
 assert.equal(reviewBoutiqueDay({...input,stock:0}).sold,0);
});
test('rejects invented property, missing display, negative stock and same-day purchase',()=>{
 const save=boutiqueSave(), input={save,propertyId:'paper-lantern',day:2,stock:1,wholesale:80};
 assert.equal(reviewBoutiqueDay({...input,propertyId:'made-up'}).ok,false);
 assert.equal(reviewBoutiqueDay({...input,stock:-1}).ok,false);
 assert.equal(reviewBoutiqueDay({...input,day:1}).ok,false);
 save.world.life.storefronts.properties['paper-lantern'].room={...boutiqueRoom,items:[]};
 assert.equal(reviewBoutiqueDay(input).ok,false);
});
test('royalty statement reuses existing daily gross; unreleased and release day earn nothing; no settlement',()=>{
 const save=musicSave(),before=JSON.stringify(save);
 assert.equal(reviewRoyaltyDay(save,1).entries.length,0);
 const quote=reviewRoyaltyDay(save,2), gross=dailyGross(save.world.music.tracks[0],{day:2});
 assert.equal(quote.entries.length,1);
 assert.equal(quote.entries[0].id,'released:d2');
 assert.equal(quote.estimatedTotal,Math.round(gross*.8));
 assert.equal(quote.cashDelta,0);
 assert.deepEqual(reviewRoyaltyDay(save,2),quote);
 assert.equal(JSON.stringify(save),before);
});
test('an existing day in royalty ledger displays once, not an additional estimate',()=>{
 const save=musicSave();
 save.world.music.ledger=[{id:'released:d2',trackId:'released',gross:42,payout:34}];
 save.world.music.tracks.push({...save.world.music.tracks[0]});
 const statement=reviewRoyaltyDay(save,2);
 assert.equal(statement.entries.length,1);
 assert.equal(statement.entries[0].status,'recorded-in-ledger');
 assert.equal(statement.entries[0].payout,34);
 assert.equal(statement.estimatedTotal,0);
 assert.equal(reviewRoyaltyDay(save,0).ok,false);
});
test('utility estimates use known fixture watt assumptions, explicitly mark unknown devices and do not charge',()=>{
 const def=catalogFurniture('tgg-night-led-ring');
 assert.equal(def.use,'lights');
 const fixtureRoom={...emptyRoom('808'),items:[{id:'ring',catalogId:def.id,x:5,z:-3.5,rotation:0}]};
 const result=reviewLotPower({room:fixtureRoom,hoursPerWeek:100,centsPerKwh:20});
 assert.ok(result.ok,result.reason);
 assert.equal(result.estimatedKwh,1.2);
 assert.equal(result.estimatedUtilityCents,24);
 assert.equal(result.cashDelta,0);
 assert.equal(reviewLotPower({room}).unestimatedItems,1);
 assert.equal(reviewLotPower({room,hoursPerWeek:169}).ok,false);
});

test('bounded route proposes actual collision-clear waypoints around a wall, not an arrival',()=>{
 const wall={minX:10.5,maxX:13.1,minZ:5.2,maxZ:5.3};
 const start={x:12.25,z:4,y:0};
 const bounds={minX:11,maxX:15,minZ:3.5,maxZ:8.5};
 const result=reviewSeatRoute({room,player:start,colliders:[wall],bounds,seatId:seat.id});
 assert.ok(result.ok,result.reason);
 assert.ok(result.waypoints.length>2);
 assert.ok(result.waypoints.some(p=>p.x>13.52));
 assert.equal(result.arrivalVerified,false);
 assert.equal(result.groundSupportVerified,false);
 for(let i=1;i<result.waypoints.length;i++)assert.ok(furniturePathClear(result.waypoints[i-1],result.waypoints[i],[wall]));
 assert.ok(furnitureSeatApproaches(seat).some(a=>a.x===result.approach.x&&a.z===result.approach.z));
});
test('route fails closed for sealed room, occupied seat, unbounded request, and missing collision evidence',()=>{
 const input={room,player:{x:12.25,z:4,y:0},colliders:[{minX:10.5,maxX:15.5,minZ:5.2,maxZ:5.3}],
 bounds:{minX:11,maxX:15,minZ:3.5,maxZ:8.5},seatId:seat.id};
 assert.equal(reviewSeatRoute(input).ok,false);
 assert.equal(reviewSeatRoute({...input,occupiedSeatIds:[seat.id]}).ok,false);
 assert.equal(reviewSeatRoute({...input,bounds:{minX:0,maxX:100,minZ:0,maxZ:100}}).ok,false);
 assert.equal(reviewSeatRoute({...input,colliders:[]}).ok,false);
});

test('label review reads existing chart and reputation thresholds, not a parallel unlock system',()=>{
 const save=musicSave();
 save.profile.reputation=12;
 Object.assign(save.world.music.tracks[0],{title:'Review Test Master',percent:90});
 const before=JSON.stringify(save),view=reviewLabelProgress(save);
 assert.equal(view.reputation,12);
 assert.equal(view.chart[0].title,'Review Test Master');
 assert.equal(view.radioRotationCount,1);
 assert.ok(view.venueReputationReview.find(v=>v.id==='the-crown').reputationThresholdMet);
 assert.ok(view.venueReputationReview.every(v=>v.additionalBookingChecksRequired));
 assert.equal(view.unlockCommitted,false);
 assert.equal(view.cashDelta,0);
 assert.equal(JSON.stringify(save),before);
 save.profile.reputation=11;
 assert.equal(reviewLabelProgress(save).venueReputationReview.find(v=>v.id==='the-crown').reputationThresholdMet,false);
});
