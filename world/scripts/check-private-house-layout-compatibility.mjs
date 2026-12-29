/** Read-only compatibility helper for a minimized owner-authorized private
 * review blueprint. Never reads browser storage, profile files, regular saves
 * or full career JSON. Only fixture design, owned room and optional current
 * local player pose supplied by the approved caller are accepted. */
import {readFile} from 'node:fs/promises';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {applyFamilyFixtures,DEFAULT_FAMILY_FIXTURES,validateFamilyFixtures} from '../src/world/life/family-fixtures.js';
import {emptyRoom,FAMILY_BUILD_UNIT,validateRoom,footprint,furnitureIsSolid} from '../src/world/life/furniture-room.js';
import {blockedByCapsule} from '../src/world/game/foot-physics.js';
const path=process.argv[2];
const deny=reason=>{console.log(JSON.stringify({compatible:false,reason,readOnly:true}));process.exitCode=1;};
if(!path)deny('Provide only the authorized minimized private blueprint.');
else try{
 const data=JSON.parse(await readFile(path,'utf8'));
 const keys=['schema','fixtures','room','player'];
 if(!data||data.schema!=='tgg.private-house-layout.compat.v1'||Object.keys(data).some(k=>!keys.includes(k)))throw Error('Unsupported input schema; full career or account records are not accepted.');
 const fixtures=data.fixtures??DEFAULT_FAMILY_FIXTURES,checked=validateFamilyFixtures(fixtures);
 if(!checked.ok)throw Error('Saved fixture design is unsupported.');
 const room=data.room??emptyRoom(FAMILY_BUILD_UNIT);
 const player=data.player;
 if(player&&(Object.keys(player).some(k=>!['x','y','z','mode','seatId'].includes(k))||!['foot','seated'].includes(player.mode)||![player.x,player.y,player.z].every(Number.isFinite)))throw Error('Optional current house-local pose is unsupported.');
 const home=buildFamilyHome({settings:{mobile:true,dynamicLights:0,detail:'low'},includeThresholdView:false,livingPreset:fixtures.livingPreset||'wide'});
 const roomShape=validateRoom(room,{unit:FAMILY_BUILD_UNIT,livingMinX:home.livingStructure.wing.minX});
 if(!roomShape.ok)throw Error('Existing owned furniture blueprint format or authored socket is unsupported.');
 const additional=roomShape.room.items.filter(furnitureIsSolid).map(footprint);
 const applied=applyFamilyFixtures(home.root,fixtures,home,{player:player?.mode==='foot'?player:null,additionalColliders:additional});
 if(!applied.ok)throw Error('Existing placed furniture or saved pose conflicts with new fixture route: '+applied.reason);
 const valid=validateRoom(roomShape.room,{unit:FAMILY_BUILD_UNIT,colliders:home.colliders,livingMinX:home.livingStructure.wing.minX});
 if(!valid.ok)throw Error('Existing owned furniture layout would not hydrate intact: '+valid.reason);
 if(player?.mode==='foot'&&blockedByCapsule([...home.colliders,...additional],player.x,player.z,player.y))throw Error('Saved standing position would collide in the successor.');
 if(player?.mode==='seated'&&!home.furnitureSeats.some(s=>s.id===player.seatId))throw Error('Saved seat is not an authored compatible seat; hold switching.');
 console.log(JSON.stringify({compatible:true,readOnly:true,fixtureVersion:checked.plan.version,layout:home.livingStructure.id,ownedItemCount:valid.room.items.length,poseChecked:!!player,regularSaveRead:false}));
}catch(e){deny(e.message);}
