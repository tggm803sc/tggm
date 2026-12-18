/** A read-only roadmap for existing modern World receipts.
 * The separate the-room.html preview uses save-v3 and is not read or copied
 * here. An authored prototype is not an approved canon scene or Act V ending. */
import { missionById } from './data/story.js';
import { missionAvailable } from './progression.js';
import { mayaUnlocked, MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID, LEGACY_ROOM_MISSION_ID } from './maya-story.js';
import { ACT4_CAREER_MISSION_IDS } from './act4-festival.js';
import { ACT4_ENDING_MISSION_ID, endingRecord } from './act4-offer.js';
import { readMusic } from './releases.js';
import { truFestGate } from './tru-fest-headliner.js';

const SIGNATURE = 'm3-04-signature';
const FESTIVAL = 'm4-04-meridian-festival';
const LAST_TWENTY = 'm4-28-last-twenty';
const RELEASE_CHANNELS = new Set(['independent','northside']);
const SIGNATURE_CHOICES = [
  ['signature-own', 'Kept the masters'],
  ['signature-share', 'Shared the masters'],
  ['signature-sell', 'Sold the masters'],
];

const completions = save => new Set(Array.isArray(save?.progress?.missionsCompleted) ? save.progress.missionsCompleted : []);
const portfolio = save => {
  const tracks = readMusic(save).tracks.filter(track => track.sessionId && Number.isFinite(track.recordedAt));
  const released = tracks.filter(track => track.status === 'released' && RELEASE_CHANNELS.has(track.release?.channel)
    && Number.isFinite(track.release?.at));
  return { masterCount:tracks.length, releaseCount:released.length };
};

export function readRiseReceipts(save) {
  const complete = completions(save);
  const flags = save?.world?.story?.flags || {};
  const signature = complete.has(SIGNATURE) ? SIGNATURE_CHOICES.find(([flag]) => flags[flag] === true) : null;
  const festivalOpen = complete.has(FESTIVAL) && flags['festival-open'] === true;
  const careerRooms = festivalOpen ? ACT4_CAREER_MISSION_IDS.filter(id => complete.has(id)) : [];
  const lastTwenty = festivalOpen && careerRooms.length > 0 && complete.has(LAST_TWENTY);
  return { signatureChoice:signature?.[0] ?? null, signatureLabel:signature?.[1] ?? null,
    festivalOpen, careerRooms, lastTwenty, portfolio:portfolio(save) };
}

export function campaignActStatus(save) {
  const complete = completions(save);
  const freightReturned = mayaUnlocked(save);
  const metMaya = freightReturned && (complete.has(MAYA_INTRO_MISSION_ID) || complete.has(LEGACY_ROOM_MISSION_ID));
  const takeSaved = metMaya && complete.has(MAYA_TAKE_MISSION_ID);
  const { signatureLabel, festivalOpen, careerRooms, lastTwenty, portfolio:{masterCount,releaseCount} } = readRiseReceipts(save);
  const legacyEnding = lastTwenty && complete.has(ACT4_ENDING_MISSION_ID) ? endingRecord(save) : null;
  const canEnter = id => missionAvailable(save, missionById(id)).available;
  const headliner=truFestGate(save);
  const headline=headliner.status==='complete'?'Saved live headliner · three owned masters'
    :headliner.status==='ready'?'Go to the Meridian Festival stage · check in 4 p.m. – 2 a.m.'
      :headliner.line;
  return [
    {
      id:'act-iii', title:'Act III · Building a Name',
      state:freightReturned ? 'Playable in part' : 'Maya locked',
      rows:[
        {label:'Freight and van return',value:freightReturned?'Saved':'Return the van in The Freight Run to unlock Maya.'},
        {label:'Maya and Studio 808',value:metMaya?'Maya meeting saved':freightReturned?'The Room Answers is playable':'Locked'},
        {label:'Dante and the approved story sequence',value:'Not yet authored in this 3D career. The separate browser preview has its own save.'},
        {label:'Studio take',value:takeSaved?'First Take saved':'Not yet recorded in the story'},
        {label:'Portfolio',value:`${masterCount} saved masters · ${releaseCount} released. A release is not a Dante or story-review receipt.`},
      ],
    },
    {
      id:'act-iv', title:'Act IV · Rise',
      state:legacyEnding ? 'Existing Act IV route finished' : 'Existing production route',
      rows:[
        {label:'Masters decision',value:signatureLabel || 'Finish The Signature and make the ownership choice.'},
        {label:'Meridian Festival',value:festivalOpen?'Opened through its mission':canEnter(FESTIVAL)?'Festival opening is playable':'Unlock through its existing mission prerequisites.'},
        {label:'Festival career chapter',value:careerRooms.length?`${careerRooms.length} room${careerRooms.length===1?'':'s'} complete`:'Finish one festival career room; no career is forced.'},
        {label:'The Last Twenty',value:lastTwenty?'Festival closing choice saved':canEnter(LAST_TWENTY)?'Festival finale is playable':'Open the festival and complete a festival career room first.'},
        ...(legacyEnding ? [{label:'Pier Twelve',value:`${legacyEnding.title} · existing Act IV outcome, not an Act V ending.`}] : []),
        {label:'Tru Go Getta Fest',value:headline},
      ],
    },
    {
      id:'act-v', title:'Act V · Legacy', state:'Planned',
      rows:[{label:'Final conflicts and endings',value:'No approved playable Act V ending is available. Free roam and current careers remain playable.'}],
    },
  ];
}
