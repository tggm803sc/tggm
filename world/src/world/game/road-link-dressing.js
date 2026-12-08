import * as THREE from 'three';
import { box, material } from './meshes.js';
import { roadLinksFor } from '../world-road-links.js';

function board(root, text, x,z,rotation) {
  const canvas=typeof document!=='undefined'?document.createElement('canvas'):null;
  if(canvas){canvas.width=768;canvas.height=256;}
  const ctx=canvas?.getContext?.('2d');
  let tex=null;
  if(ctx?.fillRect && ctx?.fillText){
    ctx.fillStyle='#154e39';ctx.fillRect(0,0,768,256);
    ctx.strokeStyle='#f0f5e9';ctx.lineWidth=8;ctx.strokeRect?.(12,12,744,232);
    ctx.fillStyle='#ffffff';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 52px Arial';const lines=text.split('\n');
    lines.forEach((line,i)=>ctx.fillText(line,384,128+(i-(lines.length-1)/2)*70,716));
    tex=new THREE.CanvasTexture(canvas);
  }
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(6.6,2.2),new THREE.MeshBasicMaterial({color:tex?'#ffffff':'#154e39',map:tex,side:THREE.FrontSide}));
  panel.position.set(x,5.3,z);panel.rotation.y=rotation;panel.name='road-link-direction-sign';root.add(panel);
  // The support is off the carriageway; the panel clears every existing vehicle.
  const offset=4.8;
  root.add(box(0.15,6.4,0.15,material('#727a80'),[x+Math.cos(rotation)*offset,3.2,z-Math.sin(rotation)*offset]));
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
  if(sceneId==='scene-district')board(info.root,'CHARLOTTE / 721 EAST\nNORTH EXIT  ↑',0,-136,0);
  info.map.markers=[...(info.map.markers||[]),...links.map(l=>({x:l.x,z:l.z,label:l.label,kind:'nav',color:'#7cf6c9'}))];
}
