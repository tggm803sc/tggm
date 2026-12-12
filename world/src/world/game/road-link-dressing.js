import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';
import { roadLinksFor } from '../world-road-links.js';

function board(root, text, x,z,rotation) {
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(6.6,2.2),readableSignMaterial(text,{width:768,height:256}));
  panel.userData.tggSignText=text;
  panel.position.set(x,5.3,z);panel.rotation.y=rotation;panel.name='road-link-direction-sign-'+text.split('\n')[0].toLowerCase().replace(/[^a-z0-9]+/g,'-');root.add(panel);
  // The support is off the carriageway; the panel clears every existing vehicle.
  // It also has to touch the panel. The old post was offset 4.8 m along the
  // panel's own width, past its 3.3 m half width, so every guide sign floated
  // beside a pole. One post now stands behind the panel centre, on its normal.
  const back=0.12;
  root.add(box(0.15,6.4,0.15,material('#727a80'),[x-Math.sin(rotation)*back,3.2,z-Math.cos(rotation)*back]));
}
export function dressRoadLinks(sceneId, info) {
  const links=roadLinksFor(sceneId);if(!links.length || !info?.root)return;
  // Chester's physical gantry is owned by buildNeighbourhood; avoid the
  // duplicate signs that previously advertised two different crossing points.
  if(sceneId==='scene-apartments'){
    // Connect the existing lot to a paved, visible exit, with no new barriers.
    info.root.add(box(19,0.06,10,material('#30353b'),[23.5,0.04,24]));
    for(let x=16;x<32;x+=4)info.root.add(box(2,0.02,0.12,material('#e4c87b'),[x,0.08,24]));
    info.map.roads.push({from:{x:0,z:24},to:{x:32,z:24},width:10});
    board(info.root,'MAIN CITY / MERIDIAN\nCONTINUE STRAIGHT  ↑',23,24,-Math.PI/2);
    const returnRoad=box(19,0.06,10,material('#30353b'),[-23.5,0.04,24]);
    returnRoad.name='721-east-i77-south-road';
    info.root.add(returnRoad);
    for(let x=-16;x>-32;x-=4)info.root.add(box(2,0.02,0.12,material('#e4c87b'),[x,0.08,24]));
    info.map.roads.push({from:{x:0,z:24},to:{x:-32,z:24},width:10,label:'I-77 South / Chester'});
    board(info.root,'I-77 SOUTH / CHESTER\nCONTINUE STRAIGHT  ↑',-23,24,Math.PI/2);
  }
  if(sceneId==='scene-district') {
    board(info.root,'CHARLOTTE / 721 EAST\nNORTH EXIT  ↑',0,-136,0);
    board(info.root,'AIRPORT / AIR CARGO\nSOUTH EXIT  ↑',0,194,Math.PI);
  }
  if(sceneId==='scene-airport')board(info.root,'MERIDIAN / MAIN CITY\nEAST EXIT  ↑',151,80,-Math.PI/2);
  info.map.markers=[...(info.map.markers||[]),...links.map(l=>({x:l.x,z:l.z,label:l.label,kind:'nav',color:'#7cf6c9'}))];
}
