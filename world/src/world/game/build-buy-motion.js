/** Presentation only. Layout coordinates, rotation, price and colliders stay
 * exact in the authoritative draft/save. A single reusable particle buffer
 * lives only while the editor does. */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial } from 'three';

const TAU=Math.PI*2;
const shortest=(from,to)=>((to-from+Math.PI)%TAU+TAU)%TAU-Math.PI;
const EPS=.00025;
const MOVE_RATE=21;
const TURN_DAMPING=10.5;
const TURN_FREQUENCY=16;
const DROP_TIME=.29;
const MAX_DRAFT_DROPS=8;
const DUST_TIME=.32;
const VERT=`
 void main(){
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
   gl_PointSize=4.0;
 }`;
const FRAG=`
 uniform float fade;
 void main(){
   float feather=1.0-smoothstep(.12,.50,length(gl_PointCoord-vec2(.50)));
   gl_FragColor=vec4(.77,.67,.48,feather*fade);
 }`;

const remove=(rows,index)=>{rows[index]=rows[rows.length-1];rows.pop();};
function alignFootprint(row){
 if(!row.foot)return;
 const node=row.node,heading=node.rotation.y,dx=row.x-node.position.x,dz=row.z-node.position.z;
 row.foot.rotation.y=-heading;
 // Transform the authoritative target back through the animated model's
 // current pivot so the footprint stays on that exact snapped target.
 const c=Math.cos(heading),s=Math.sin(heading);
 row.foot.position.set(c*dx-s*dz,row.y-node.position.y,s*dx+c*dz);
}
function rest(row){
 row.node.position.set(row.x,row.y,row.z);
 row.node.rotation.y=row.angle;
 alignFootprint(row);
 row.vx=0;row.vz=0;row.va=0;
}

/** One controller per editor, not per item or move event. */
export function createBuildBuyMotion({root,low=false}={}){
 const ghosts=[],drops=[];
 const count=low?7:13;
 const positions=new Float32Array(count*3);
 const position=new BufferAttribute(positions,3).setUsage(DynamicDrawUsage);
 const geometry=new BufferGeometry();geometry.setAttribute('position',position);
 const material=new ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,
  uniforms:{fade:{value:0}},transparent:true,depthWrite:false});
 const dust=new Points(geometry,material);
 dust.name='build-buy-drop-dust';dust.frustumCulled=false;dust.visible=false;
 let x=0,y=0,z=0,age=DUST_TIME,dustStarted=false,dead=false;
 function clearDust(){
  dust.visible=false;age=DUST_TIME;
 }
 function aim(node,gx,gy,gz,yaw,options){
  if(dead||!node||!Number.isFinite(gx)||!Number.isFinite(gy)||!Number.isFinite(gz)||!Number.isFinite(yaw))return;
  let row;
  for(let i=0;i<ghosts.length;i++)if(ghosts[i].node===node){row=ghosts[i];break;}
  if(!row){
   const foot=node.getObjectByName('build-footprint-counter-rotation');
   const plane=foot?.children[0];
   row={node,foot,plane,x:gx,y:gy,z:gz,angle:yaw,vx:0,vz:0,va:0,moving:false};
   ghosts.push(row);
  }
  row.x=gx;row.y=gy;row.z=gz;row.angle=yaw;
  const plane=row.plane;
  if(plane&&options?.width>0&&options?.depth>0){
   // The grid overlay stays parallel to the actual world collision rectangle
   // even while the pretty mesh is swinging into its new orientation.
   plane.scale.x=options.width/plane.geometry.parameters.width;
   plane.scale.y=options.depth/plane.geometry.parameters.height;
  }
  if(options?.reducedMotion){rest(row);row.moving=false;}
  else{row.moving=true;alignFootprint(row);}
 }
 function drop(node,options){
  if(dead||!node)return;
  let ground=node.position.y;
  for(let i=drops.length-1;i>=0;i--)if(drops[i].node===node){ground=drops[i].y;remove(drops,i);break;}
  if(options?.reducedMotion){node.position.y=ground;clearDust();return;}
  if(drops.length>=MAX_DRAFT_DROPS){
   drops[0].node.position.y=drops[0].y;remove(drops,0);
  }
  drops.push({node,y:ground,t:0});
  node.position.y=ground+.085;
  if(options?.dust===false||!root)return;
  x=node.position.x;y=ground+.024;z=node.position.z;age=0;
  if(!dustStarted){root.add(dust);dustStarted=true;}
  drawDust(0);
 }
 function drawDust(t){
  for(let i=0;i<count;i++){
   const angle=i*2.399963229728653;
   const speed=.17+(i%4)*.054;
   const radial=.07+speed*t;
   const j=i*3;
   positions[j]=x+Math.cos(angle)*radial;
   positions[j+1]=y+Math.sin(t*Math.PI)*(.07+(i%3)*.028);
   positions[j+2]=z+Math.sin(angle)*radial;
  }
  position.needsUpdate=true;
  dust.visible=true;material.uniforms.fade.value=.30*(1-t)*(1-t);
 }
 function tick(delta,reducedMotion=false){
  if(dead)return;
  // Don't create matrices, vectors, functions, materials, sprites or particle
  // arrays in the frame loop. Stop touching settled nodes.
  const dt=Number.isFinite(delta)?Math.max(0,Math.min(.10,delta)):0;
  if(!dt&&!reducedMotion)return;
  const damp=Math.exp(-MOVE_RATE*dt),turn=Math.exp(-TURN_DAMPING*dt);
  const c=Math.cos(TURN_FREQUENCY*dt),s=Math.sin(TURN_FREQUENCY*dt);
  for(let i=ghosts.length-1;i>=0;i--){
   const row=ghosts[i],node=row.node;
   if(!node.parent){remove(ghosts,i);continue;}
   if(!row.moving)continue;
   if(reducedMotion){rest(row);row.moving=false;continue;}
   const px=node.position.x-row.x,pz=node.position.z-row.z;
   const ax=row.vx+MOVE_RATE*px,az=row.vz+MOVE_RATE*pz;
   const nx=(px+ax*dt)*damp,nz=(pz+az*dt)*damp;
   row.vx=(row.vx-MOVE_RATE*ax*dt)*damp;row.vz=(row.vz-MOVE_RATE*az*dt)*damp;
   const displacement=-shortest(node.rotation.y,row.angle);
   const b=(row.va+TURN_DAMPING*displacement)/TURN_FREQUENCY;
   const next=(displacement*c+b*s)*turn;
   const angular=(b*TURN_FREQUENCY*c-displacement*TURN_FREQUENCY*s)*turn-TURN_DAMPING*next;
   row.va=angular;
   const heading=row.angle+next;
   node.position.set(row.x+nx,row.y,row.z+nz);
   node.rotation.y=heading;
   alignFootprint(row);
   if(Math.abs(nx)+Math.abs(nz)+Math.abs(next)<EPS&&
      Math.abs(row.vx)+Math.abs(row.vz)+Math.abs(row.va)<EPS*12){rest(row);row.moving=false;}
  }
  for(let i=drops.length-1;i>=0;i--){
   const effect=drops[i];
   if(!effect.node.parent){remove(drops,i);continue;}
   effect.t+=dt;
   if(reducedMotion||effect.t>=DROP_TIME){effect.node.position.y=effect.y;remove(drops,i);continue;}
   const t=effect.t/DROP_TIME;
   // One tiny secondary rebound; no underground overshoot.
   effect.node.position.y=effect.y+.085*Math.abs(Math.cos(t*6.8))*Math.pow(1-t,2.9);
  }
  if(reducedMotion){clearDust();return;}
  if(age<DUST_TIME){
   age+=dt;
   if(age>=DUST_TIME)clearDust();else drawDust(age/DUST_TIME);
  }
 }
 function forget(node){
  for(let i=ghosts.length-1;i>=0;i--)if(ghosts[i].node===node)remove(ghosts,i);
  for(let i=drops.length-1;i>=0;i--)if(drops[i].node===node)remove(drops,i);
 }
 function dispose(){
  if(dead)return;
  for(let i=0;i<ghosts.length;i++)rest(ghosts[i]);
  for(let i=0;i<drops.length;i++)drops[i].node.position.y=drops[i].y;
  ghosts.length=0;drops.length=0;
  clearDust();dust.removeFromParent();geometry.dispose();material.dispose();dead=true;
 }
 return {aim,drop,tick,forget,dispose};
}
