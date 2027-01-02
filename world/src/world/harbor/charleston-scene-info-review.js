/** Existing game's sceneInfo shape for review only.
 * No session registration, save mutation, map unlock, automatic entry or HTTP.
 */
import {HARBOR} from './charleston-layout.js';
import {buildCharlestonHarborReview} from './charleston-blockout.js';
import {prepareHarborFootWorld} from './charleston-foot-physics-review.js';
export function buildCharlestonSceneInfoReview(options={}){
 const built=buildCharlestonHarborReview(options);
 const {root}=built,physics=prepareHarborFootWorld(root);
 if(!physics.passed){built.dispose();throw new Error('Charleston review collision data: '+physics.reason)}
 const materialFor=name=>root.children.find(m=>m.userData.semanticNames?.includes(name))?.material;
 const asphalt=materialFor('arrival-street'),steel=materialFor('shore-rail-post'),concrete=materialFor('land');
 if(!asphalt||!steel||!concrete){built.dispose();throw new Error('Charleston review materials unavailable')}
 const road=HARBOR.road,park=HARBOR.footRoute[0];
 return {
  root,asphalt,steel,concrete,roads:[asphalt],grounds:physics.grounds,colliders:physics.colliders,npcs:[],
  bounds:{...HARBOR.bounds},spawn:{...park,heading:0},vanSpawn:{...HARBOR.spawn},
  map:{
   roads:[{from:{x:road.x-road.width/2,z:road.z},to:{x:road.x+road.width/2,z:road.z},width:road.depth,label:'Harbor review street'}],
   buildings:HARBOR.blocked.map(b=>({minX:b.x-b.width/2,maxX:b.x+b.width/2,minZ:b.z-b.depth/2,maxZ:b.z+b.depth/2,label:b.id})),
   markers:[{x:park.x,z:park.z,label:'Review parking',kind:'location'},{...HARBOR.contact,label:'Review pier contact',kind:'location'}],
  },
  reviewContract:{localOnly:true,planned:true,locked:true,registered:false,releaseAllowed:false},
  dispose:built.dispose,
 };
}
