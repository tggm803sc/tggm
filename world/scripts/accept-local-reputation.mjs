import { join } from 'node:path';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { acceptOpportunity, ensureOpportunities } from '../src/world/opportunities.js';
import { readCareer } from '../src/world/careers.js';
import { recordBookingPlayed, relationshipFor } from '../src/world/relationships.js';
import { readVenueState, applyVenueShift, venueById } from '../src/world/venues.js';
const studio = 'studio-808', host = 'maya-osei', hour = 19;
const otherVenues = ['the-vault', 'the-crown', 'harborline'];
const otherHosts = ['rome-castellanos', 'ivy-sloane', 'skye-adeyemi'];
const fixture = JSON.parse(await readFile(new URL('../test/fixtures/garage-before-load.json',import.meta.url),'utf8'));
let seed = fixture.slots[0];
assert.equal(readCareer(seed).careerId,'producer');
seed.world.venues = {
  [studio]: { following:11, attendance:13 },
  [otherVenues[0]]: { following:61, attendance:72 },
  [otherVenues[1]]: { following:121, attendance:170 },
  [otherVenues[2]]: { following:29, attendance:33 },
};
for (const night of [1,2,3]) seed = recordBookingPlayed(seed, {npcId:host,venueId:studio,night,at:night*1000});
for (const [npcId,venueId] of [[otherHosts[0],otherVenues[0]],[otherHosts[1],otherVenues[1]],[otherHosts[2],'the-current']])
  seed = recordBookingPlayed(seed,{npcId,venueId,night:2,at:2010});
let day, board, offer;
for (day=5;day<45;day++) {
  board = ensureOpportunities(seed,{day,hour,at:day*10000});
  offer = board.offers.find(item=>item.templateId==='studio-beat-pack');
  if (offer) break;
}
assert.ok(offer,'authored opportunity must appear on applicable board');
assert.equal(offer.hostId,host);
const accepted=acceptOpportunity(board.save,{id:offer.id,day,hour,at:day*10000+1});
assert.ok(accepted.ok,accepted.message);
accepted.save.world.day=day;
accepted.save.world.hour=hour;
fixture.slots[0]=accepted.save;
const shift=applyVenueShift(studio,readVenueState(accepted.save,studio),{day,hour});
assert.ok(shift);
assert.equal(relationshipFor(accepted.save,host).standing,'Trusted');

assert.equal(venueById(studio).shift.prompt,'assist the session');
const [url,out]=process.argv.slice(2);
assert.match(url ?? '', /^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out,'a local evidence folder is required');
await mkdir(out,{recursive:true});
const origin=new URL(url).origin;
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:700,height:440},serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin,localStorage:[{name:'tgg-world:saves:v1',value:JSON.stringify(fixture)}]}]}});
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  page.setDefaultTimeout(70000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const resume=async()=>{
    await page.getByRole('button',{name:/^continue\b/i}).first().click();
    await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session?.debugPose()));
  };
  const snapshot=()=>page.evaluate(()=>{
    const {save,session}=window.__TGG_WORLD__;
    return {scene:session.debugPose().scene,venues:save.world.venues,hosts:save.world.relationships,
      cash:save.profile.cash,globalReputation:save.profile.reputation,opportunities:save.world.opportunities};
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await resume();
  // Stage just the test venue, local clock and position; use the ordinary key to work and settle.
  const ring=venueById(studio).shift;
  await page.evaluate(({studio,hour,x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.debugSetHour(hour);
    s.debugEnterVenue(studio);
    s.debugTeleport(x,z,Math.PI);
  },{studio,hour,x:ring.x,z:ring.z});
  const prompt=page.locator('.w-prompt-label');
  await prompt.filter({hasText:/assist the session/i}).waitFor();
  await page.locator('canvas').first().waitFor({state:'visible'});
  const before=await snapshot();
  assert.equal(before.scene,'scene-venue-studio-808');
  assert.equal(before.opportunities.offers.find(item=>item.id===offer.id)?.status,'accepted');
  await page.screenshot({path:join(out,'before-shift.png')});
  await page.keyboard.press('e');
  await page.waitForFunction(id=>window.__TGG_WORLD__.save.world.opportunities.history.some(e=>e.id===id&&e.status==='completed'),offer.id);
  const paid=await snapshot();
  const other=(value,excluded)=>Object.fromEntries(Object.entries(value).filter(([id])=>id!==excluded));
  assert.deepEqual(other(paid.venues,studio),other(before.venues,studio),'another venue changed');
  assert.deepEqual(other(paid.hosts,host),other(before.hosts,host),'another host changed');
  for(const id of otherVenues) assert.ok(paid.venues[id]?.following>0,id);
  for(const id of otherHosts) assert.ok(paid.hosts[id]?.shows>0,id);
  assert.equal(paid.venues[studio].following,before.venues[studio].following+offer.followers);
  assert.equal(paid.hosts[host].shows,before.hosts[host].shows+1);
  const standing = snap=>relationshipFor({world:{relationships:snap.hosts}},host).standing;
  assert.equal(standing(before),'Trusted');
  assert.equal(standing(paid),'Family');
  assert.equal(paid.globalReputation,before.globalReputation+shift.reputation+offer.reputation);
  assert.equal(paid.cash,before.cash+shift.cash+offer.pay);
  assert.equal(paid.opportunities.history.filter(e=>e.id===offer.id&&e.status==='completed').length,1);
  await page.screenshot({path:join(out,'after-shift.png')});
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  const resumed=await snapshot();
  assert.deepEqual(resumed.hosts,paid.hosts);
  // Taking Continue can count a fresh venue visit; reputation/attendance/following must not change.
  for(const id of [studio,...otherVenues]) {
    const {following,attendance}=paid.venues[id];
    assert.equal(resumed.venues[id].following,following);
    assert.equal(resumed.venues[id].attendance,attendance);
  }
  assert.equal(resumed.cash,paid.cash);
  assert.equal(resumed.globalReputation,paid.globalReputation);
  assert.equal(resumed.opportunities.history.filter(e=>e.id===offer.id&&e.status==='completed').length,1);
  assert.deepEqual(errors,[]);
  const evidence={scope:'staged Studio 808 approach, real game shift and Continue, keyboard on software Chromium',
    changedVenue:studio,changedHost:host,offer:offer.id,unrelatedVenues:otherVenues,unrelatedHosts:otherHosts,
    standingBefore:standing(before),standingAfter:standing(paid),before,paid,resumed};
  await writeFile(join(out,'proof.json'),JSON.stringify(evidence,null,2));
  console.log('PASS_LOCAL_REPUTATION',JSON.stringify({venue:studio,host,followingDelta:offer.followers,
    globalRepDelta:shift.reputation+offer.reputation,unrelatedVenues:otherVenues,unrelatedHosts:otherHosts,restored:true}));
} finally { await browser.close(); }
