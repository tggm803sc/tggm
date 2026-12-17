import { buildApartments } from '../src/world/game/apartment-scene.js';
import { emptyRoom } from '../src/world/life/furniture-room.js';
import { reviewRoomFit, suggestRoomFit } from '../src/world/life/room-fit.mjs';

const requested=process.argv.slice(2);
const ids=requested.length?requested:['lounge-chair','studio-stool','side-table','two-seat-sofa'];
if(ids.length>8 || ids.some(id=>!/^[a-z0-9-]{1,80}$/.test(id)))throw Error('Choose up to eight catalogue IDs.');
const scene=buildApartments({settings:{detail:'low',dynamicLights:0}});
const {colliders}=scene;
const base=reviewRoomFit(emptyRoom(),colliders);
const samples=ids.map(id=>suggestRoomFit(id,{colliders,max:3}));
console.log(JSON.stringify({schema:'tgg.room-fit.v1',unit:'2b',baseline:base.probes,footprintSuggestions:samples,
  note:'Read-only geometry probes in the authored 2B scene. No game session, wallet, inventory, mailbox or save was accessed.'},null,2));
if(samples.some(s=>s.ok===false))process.exitCode=1;
