import * as THREE from 'three';
import { box, readableSignMaterial } from './meshes.js';
import { BUS_STOP } from '../life/neighborhood.js';

export const CHESTER_TRANSIT_COPY='BUS STOP\n77X CHARLOTTE';
export const CHESTER_BILLBOARD_COPY='TGG WORLD\nCHESTER, SC\nCAROLINA ROOTS · 29706';

function billboardMaterial(){
 const canvas=globalThis.document?.createElement('canvas');
 const width=896,height=336;
 if(canvas){canvas.width=width;canvas.height=height;}
 const ctx=canvas?.getContext?.('2d');
 if(!ctx?.fillRect||!ctx?.fillText)return new THREE.MeshBasicMaterial({color:'#15382d',toneMapped:false});
 const rect=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
 const shape=(color,...points)=>{
  if(!ctx.moveTo||!ctx.lineTo)return;
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(const point of points.slice(1))ctx.lineTo(...point);
  ctx.closePath?.();ctx.fillStyle=color;ctx.fill();
 };
 rect('#102d26',0,0,width,height);
 rect('#244237',9,9,width-18,height-18);
 rect('#163128',22,21,width-44,height-42);
 rect('#b7975f',34,29,width-68,2);
 rect('#b7975f',34,305,width-68,2);
 shape('#2b5646',[558,270],[672,142],[761,209],[851,111],[851,282],[558,282]);
 shape('#407357',[568,279],[710,208],[775,245],[851,174],[851,282]);
 // Original simplified clock-tower and pines, not a painted-over photograph.
 rect('#d1ad78',692,179,116,72);
 rect('#ead0a1',732,115,36,136);
 shape('#dcb880',[726,116],[750,81],[774,116]);
 rect('#2f4738',742,136,16,16);
 rect('#2f4738',746,139,8,2);rect('#d5b97e',750,138,2,10);
 for(const x of [708,730,762,787])rect('#334c3e',x,201,8,24);
 for(const [x,y,k] of [[643,251,1],[823,258,.8],[849,252,1.22]]){
  rect('#bd9866',x-2*k,y-20*k,4*k,24*k);
  for(let i=0;i<3;i++){
   const spread=(18+i*4)*k;
   shape(i%2?'#78a37e':'#8cb08c',[x,y-(64-i*13)*k],[x-spread,y-(37-i*13)*k],[x+spread,y-(37-i*13)*k]);
  }
 }
 ctx.textBaseline='middle';ctx.textAlign='left';
 const text=(copy,color,size,y,max)=>{
  ctx.font='800 '+size+'px system-ui, sans-serif';
  const actual=Math.max(1,Math.floor(size*Math.min(1,max/Math.max(1,ctx.measureText?.(copy)?.width??0))));
  ctx.font='800 '+actual+'px system-ui, sans-serif';ctx.fillStyle=color;ctx.fillText(copy,55,y,max);return actual;
 };
 const sizes=[text('TGG WORLD','#d9b77c',48,77,545),
  text('CHESTER, SC','#fbefcd',87,151,563),
  text('CAROLINA ROOTS · 29706','#b4d3b4',29,251,530)];
 rect('#d1ad78',55,207,480,3);
 const map=new THREE.CanvasTexture(canvas);
 map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
 map.userData.tggSign={text:CHESTER_BILLBOARD_COPY,minFontPx:Math.min(...sizes),width,height};
 const mat=new THREE.MeshBasicMaterial({map,toneMapped:false});
 mat.userData.tggSign={text:CHESTER_BILLBOARD_COPY,textureReady:true};
 return mat;
}

function panel(name,w,h,depth,face,label){
 const root=new THREE.Group();
 const plate=new THREE.Mesh(new THREE.BoxGeometry(w+.12,h+.12,depth),new THREE.MeshStandardMaterial({
  color:'#415148',roughness:.76,metalness:.34,
 }));
 plate.name=name+'-backing';root.add(plate);
 const g=new THREE.PlaneGeometry(w,h);
 for(const side of [1,-1]){
  const m=new THREE.Mesh(g,face);
  m.name=name+(side===1?'':'-reverse');m.userData.tggSignText=label;
  m.position.z=side*(depth*.5+.007);
  m.rotation.y=side===1?0:Math.PI;
  root.add(m);
 }
 return root;
}

/** North/west-facing Main Street views with independently readable opposite
 * faces. Mount and plate do not share the visible face plane. */
export function buildChesterStreetSigns(){
 const root=new THREE.Group();root.name='chester-street-signs';
 const steel=new THREE.MeshStandardMaterial({color:'#465752',roughness:.70,metalness:.32});
 const stop=panel('chester-sign-bus-stop',2.25,.94,.1,
  readableSignMaterial(CHESTER_TRANSIT_COPY,{bg:'#153c69',width:720,height:300}),CHESTER_TRANSIT_COPY);
 const yaw=Math.PI+Math.PI*.18;
 stop.rotation.y=yaw;
 const stopY=2.72,postY=1.10;
 const post=box(.14,2*postY,.14,steel,[BUS_STOP.x,postY,BUS_STOP.z]);
 post.name='chester-transit-mast';
 // Translate the board toward its road-side normal. The brackets are
 // sufficiently high to leave the clear walking envelope completely open.
 stop.position.set(BUS_STOP.x+Math.sin(yaw)*.17,stopY,BUS_STOP.z+Math.cos(yaw)*.17);
 const strap=box(.27,.13,.18,steel,[0,-.49,-.158]);
 stop.add(strap);root.add(stop,post);
 const board=panel('chester-local-art-billboard',4.80,1.80,.13,billboardMaterial(),CHESTER_BILLBOARD_COPY);
 board.position.set(7,4.15,19.38);board.rotation.y=Math.PI;
 const support=box(.21,3.32,.20,steel,[7,1.66,19.42]);
 support.name='chester-local-art-billboard-mast';
 root.add(board,support);
 // Keep player cover art optional and immediately in front of stationary town
 // art. If the chart layer is disabled or cleared there is never a blank face.
 const chartCover={parent:root,name:'chester-chart-cover-billboard',at:[7,4.15,19.284],yaw:Math.PI,width:4.8,height:1.8};
 return {root,chartCover};
}
