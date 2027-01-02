/**
 * Regional planning layer for the existing World Map. Schematic placements,
 * NOT precise geographic coordinates or a claim that a planned scene exists.
 * No save mutations, travel unlocks, teleports or external map requests.
 */
const city = (id, name, region, x, y, status, landmarks, blurb) => Object.freeze({
  id, name, region, x, y, status, landmarks: Object.freeze(landmarks), blurb,
});
export const SC_PLACES = Object.freeze([
  city('chester','Chester','Hometown',49,18,'playable',['Family home','Downtown Chester','Studio 808 opportunity'],'The existing hometown scene remains playable.'),
  city('rock-hill','Rock Hill','Catawba',54,10,'corridor',['Fuel & Go','I-77 interchange'],'The existing Chester–Charlotte corridor has a Rock Hill stop; this is not a new city scene.'),
  city('charlotte','Charlotte, NC','Regional connection',57,3,'playable',['721 East','Existing I-77 corridor'],'North Carolina connection; existing playable destination.'),
  city('greenville','Greenville','Upstate',18,17,'planned',['Downtown','Foothills','Music venues'],'A future Upstate district.'),
  city('spartanburg','Spartanburg','Upstate',30,13,'planned',['Town center','Industrial district'],'Future regional employment and entertainment.'),
  city('anderson','Anderson','Upstate',12,28,'planned',['Lake Hartwell','Country roads'],'Future lake and rural district.'),
  city('columbia','Columbia','Midlands',49,44,'planned',['State capital','Colleges','Businesses'],'Planned capital and first southern road corridor hub.'),
  city('lexington','Lexington','Midlands',41,45,'planned',['Lake Murray','Lakeside recreation'],'Future Midlands community.'),
  city('florence','Florence','Pee Dee',76,34,'planned',['Interstate junction','Business district'],'Planned Pee Dee hub.'),
  city('darlington','Darlington','Pee Dee',73,29,'planned',['Town center','Motorsport-inspired recreation'],'Future recreational location.'),
  city('myrtle-beach','Myrtle Beach','Grand Strand',92,54,'planned',['Beachfront','Hotels','Entertainment'],'Future coastal resort.'),
  city('charleston','Charleston','Lowcountry',67,75,'planned',['Rainbow Row','The Battery','Port of Charleston','Waterfront Park','City Market','Ravenel Bridge','Charleston Harbor'],'Future harbor district with ferry, boating, culture and music opportunities.'),
  city('beaufort','Beaufort','Lowcountry',49,86,'planned',['Waterfront','Marshes','Historic streets'],'Future coastal city.'),
  city('hilton-head','Hilton Head','Lowcountry',48,94,'planned',['Beaches','Marinas','Resort businesses'],'Future island destination.'),
]);
const link = (a,b,road,status='planned') => Object.freeze({a,b,road,status});
export const SC_LINKS = Object.freeze([
  link('chester','rock-hill','Existing I-77 corridor','existing'),
  link('rock-hill','charlotte','Existing I-77 corridor','existing'),
  link('chester','columbia','I-77 south'),
  link('columbia','charleston','I-26 southeast'),
  link('columbia','lexington','Midlands connection'),
  link('columbia','florence','I-20 east'),
  link('florence','darlington','Pee Dee connection'),
  link('florence','myrtle-beach','US-501 corridor'),
  link('spartanburg','greenville','I-85 corridor'),
  link('greenville','anderson','Upstate connection'),
  link('columbia','spartanburg','I-26 northwest'),
  link('charleston','beaufort','Lowcountry corridor'),
  link('beaufort','hilton-head','Coastal connection'),
]);
export const scPlace = id => SC_PLACES.find(row=>row.id===id) || null;
export const scConnections = id => SC_LINKS.filter(row=>row.a===id||row.b===id);
export function scVisitAction(id) {
  const p=scPlace(id);
  if(!p||p.status==='planned')return Object.freeze({kind:'blocked',reason:'Planned destination: no playable street or scene yet.'});
  // Always open the existing corridor, let its own gates govern travel.
  return Object.freeze({kind:'corridor'});
}
