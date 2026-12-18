import test from 'node:test';
import assert from 'node:assert/strict';
import { UPTOWN_CLUBS, uptownDoor } from '../src/world/uptown-club-catalog.js';
import { readResidency, residencyBoard, residencyPlan, residencySetlist, settleResidencyShow } from '../src/world/uptown-residency.js';
import { DISTRICT_BUILDINGS, DISTRICT_LANDMARKS, DISTRICT_ROADS, FORECOURT_LINKS, collidersFromBuildings } from '../src/world/data/district.js';
import { crownPerformanceTimeline } from '../src/world/crown-show.js';
import { isVenueOpen, venueById } from '../src/world/venues.js';
import { regionalRoadRoute } from '../src/world/geo/regional-road-route.js';
import { createCareerSave, writeSave, loadSave } from '../src/world/save.js';

const track=(id,status='released')=>({id,title:id,status,percent:91,audience:170,release:{day:2}});
function save(){
  const {save}=createCareerSave({profile:{id:'jordan',name:'Jordan',careerId:'music-producer',cash:400}});
  save.world.music={tracks:[track('warm-up'),track('closing'),track('unfinished','unreleased')]};
  return save;
}
const picks=['warm-up','closing'];
const full = (s) => crownPerformanceTimeline(residencySetlist(s,picks).tracks).songs.map(song=>song.cue);
const show=(s,venueId,startedDay=3,startedHour=23.5,cueElapsed=full(s))=>
  settleResidencyShow(s,{venueId,startedDay,startedHour,trackIds:picks,cueElapsed},123);

test('both named Charlotte doors stand off traffic and connect to Studio Row from the current Chester route',()=>{
  const route=regionalRoadRoute('scene-neighborhood','scene-district');
  assert.deepEqual(route.map(e=>e.to),['scene-corridor','scene-apartments','scene-district']);
  for(const club of UPTOWN_CLUBS) {
    const found=venueById(club.id);
    assert.deepEqual(found.entrance,uptownDoor(club));
    assert.deepEqual(DISTRICT_LANDMARKS.find(l=>l.id===club.id).entrance,found.entrance);
    const building=DISTRICT_BUILDINGS.find(b=>b.id===club.id);
    assert.equal(building.landmarkId,club.id);
    assert.ok(FORECOURT_LINKS.some(r=>r.id===club.id+':forecourt'));
    const inRect=(r,x,z)=>Math.abs(r.x-x)<=r.w/2&&Math.abs(r.z-z)<=r.d/2;
    assert.ok(!DISTRICT_ROADS.some(r=>inRect(r,building.x,building.z)));
    assert.ok(!collidersFromBuildings().some(b=>found.entrance.x>=b.minX&&found.entrance.x<=b.maxX&&found.entrance.z>=b.minZ&&found.entrance.z<=b.maxZ));
    assert.equal(isVenueOpen(found,club.open),true);
    assert.equal(isVenueOpen(found,club.close),false);
    assert.equal(isVenueOpen(found,12),false);
    assert.equal(isVenueOpen(found,2),true);
  }
});
test('late slots require two distinct released masters and keep schedules local to the venue',()=>{
  const s=save();
  assert.equal(residencyPlan(s,{venueId:'afterline',day:3,hour:22.25}).status,'ready');
  assert.equal(residencyPlan(s,{venueId:'violet-switch',day:3,hour:22.25}).status,'closed');
  assert.equal(residencyPlan(s,{venueId:'afterline',day:3,hour:26}).status,'unavailable');
  assert.equal(residencyPlan(s,{venueId:'the-crown',day:3,hour:23}).status,'unavailable');
  for(const list of [[],[picks[0]],['warm-up','warm-up'],['warm-up','unfinished'],['warm-up','imaginary']]) {
    assert.equal(residencySetlist(s,list).ok,false);
  }
  assert.equal(residencyPlan({...s,world:{...s.world,music:{tracks:[]}}},{venueId:'afterline',day:3,hour:23}).status,'need-releases');
});
test('audition, earned VIP and resident payouts survive Continue without touching story or other club',()=>{
  const s=save();
  const first=show(s,'afterline');
  assert.equal(first.ok,true);
  assert.ok(first.result.score>=54);
  assert.deepEqual({hits:first.result.hits,cash:first.result.cash,vip:first.result.earnedVIP},{hits:2,cash:90,vip:true});
  assert.equal(first.save.profile.cash,490);
  assert.equal(first.save.world.story,s.world.story);
  assert.equal(first.save.world.music,s.world.music);
  const vault=new Map(), storage={getItem:k=>vault.get(k),setItem:(k,v)=>vault.set(k,v)};
  assert.equal(writeSave(first.save,storage).ok,true);
  const restored=loadSave('slot-1',storage).save;
  assert.equal(restored.profile.cash,490);
  assert.equal(residencyPlan(restored,{venueId:'afterline',day:4,hour:1.5}).vip,true);
  assert.equal(show(restored,'afterline',4,1.5).ok,false,'no midnight double pay');
  assert.equal(show(restored,'afterline',2,23.5).ok,false,'rewinding cannot replay older nights');
  const second=show(restored,'afterline',4,23.5);
  assert.equal(second.result.cash,215);
  assert.equal(second.result.earnedVIP,false);
  assert.equal(second.save.profile.cash,705);
  assert.equal(readResidency(second.save,'afterline').residentSets,1);
  const clubs=residencyBoard(second.save,{day:4,hour:23.5});
  assert.deepEqual(clubs.map(row=>[row.id,row.status,row.vip]),[
    ['afterline','played',true],['violet-switch','ready',false],['uptown-arena','ready',false],
  ]);
});
test('mismatch, daytime, abandoned and all-missed sets cannot grant VIP or payment',()=>{
  const s=save();
  assert.equal(show(s,'afterline',3,12).ok,false);
  assert.equal(show(s,'afterline',3,23.5,[]).ok,false);
  assert.equal(show(s,'afterline',3,23.5,[Infinity,2]).ok,false);
  assert.equal(show(s,'afterline',3,23.5,[0,null]).result.hits,0);
  const missed=show(s,'afterline',3,23.5,[null,null]);
  assert.equal(missed.ok,true);
  assert.equal(missed.result.success,false);
  assert.equal(missed.result.earnedVIP,false);
  assert.equal(missed.save.profile.cash,s.profile.cash);
  assert.equal(residencyPlan(missed.save,{venueId:'afterline',day:4,hour:1}).status,'played');
  assert.equal(residencyPlan(missed.save,{venueId:'afterline',day:4,hour:23.5}).status,'ready');
});
