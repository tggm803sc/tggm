import * as THREE from 'three';

/** Industrial East, off 10th Street. All hardware and navigation share this
 * same lot; the parked trigger never overlaps a city traffic lane. */
export const MOTORS_YARD = Object.freeze({
  id:'tgg-motors-yard',label:'TGG Motors Yard',kind:'location',sceneId:'scene-district',
  x:125,z:150,radius:5,
  pad:Object.freeze({x:125,z:164,radius:5.5}),
  console:Object.freeze({x:120,z:163,radius:6.5}),
});
export function isAtMotorsDyno(position){
  return Number.isFinite(position?.x)&&Number.isFinite(position?.z)&&
    Math.hypot(position.x-MOTORS_YARD.pad.x,position.z-MOTORS_YARD.pad.z)<=MOTORS_YARD.pad.radius;
}
export function buildMotorsYard(){
  const root=new THREE.Group();
  root.name=MOTORS_YARD.id;
  const colliders=[],grounds=[];
  const cache=new Map();
  const get=color=>{
    if(!cache.has(color))cache.set(color,new THREE.MeshStandardMaterial({color,roughness:.85,metalness:.08}));
    return cache.get(color);
  };
  const block=(name,x,y,z,w,h,d,color,{solid=false,pavement=false}={})=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),get(color));
    mesh.name=name;mesh.position.set(x,y,z);mesh.receiveShadow=false;root.add(mesh);
    if(solid)colliders.push({minX:x-w/2,maxX:x+w/2,minY:y-h/2,maxY:y+h/2,minZ:z-d/2,maxZ:z+d/2,tag:name});
    if(pavement)grounds.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,top:y+h/2,tag:'paved'});
    return mesh;
  };
  block('motors-apron',121,.034,-124,33,.07,40,'#393f43',{pavement:true});
  block('motors-driveway',120,.037,-103,9,.074,7,'#646765',{pavement:true});
  block('motors-dyno-bed',120,.087,-120,4.2,.02,6.4,'#171d23',{pavement:true});
  for(const x of [118,122])block('dyno-yellow-edge',x,.104,-120,.17,.025,6.4,'#e4b54f');
  for(const z of [-122.5,-117.5])block('dyno-roller',120,.115,z,2.8,.04,.35,'#394c5c');
  for(const x of [109,129]){
    block('motors-post',x,1.85,-134,.28,3.7,.28,'#3b5363',{solid:true});
    block('motors-back-post',x,1.85,-141,.28,3.7,.28,'#3b5363',{solid:true});
  }
  block('motors-hangar-roof',119,3.8,-137.5,22,.24,8.5,'#5a6470');
  for(let i=0;i<12;i++)block('motors-corrugation',109.6+1.65*i,3.92,-137.5,.065,.03,8.5,'#788896');
  block('motors-sign-back',119,3.25,-132.9,13,1.32,.16,'#172737');
  if(typeof document!=='undefined'){
    const c=document.createElement('canvas');c.width=400;c.height=64;
    const ctx=c.getContext('2d');
    if(ctx){
      ctx.fillStyle='#172737';ctx.fillRect(0,0,c.width,c.height);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f4d286';
      ctx.font='bold 35px sans-serif';ctx.fillText('TGG MOTORS YARD',200,32);
      const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
      const board=new THREE.Mesh(new THREE.PlaneGeometry(12.8,1.11),new THREE.MeshBasicMaterial({map:texture}));
      board.position.set(119,3.25,-132.81);root.add(board);
    }
  }
  block('motors-workbench',113,0.7,-124,2.3,1.4,.67,'#695e4e',{solid:true});
  block('motors-dyno-console',115,0.62,-119,.47,1.25,.47,'#537989',{solid:true});
  // A fenced-off painted exercise rectangle at the east edge. Cones are
  // paint/shape cues, not walls that affect authored navigation.
  for(const x of [132.3,136.6])block('motors-test-loop-mark',x,.09,-125,.10,.02,24,'#aabac0');
  for(const z of [-113,-137])block('motors-test-loop-turn',134.45,.09,z,4.4,.02,.11,'#aabac0');
  // Flip the authored stalls toward 10th Street and keep the yard east of
  // Pier 12. Vehicle and pavement physics get the same transform.
  root.position.set(5,0,44);
  root.scale.z=-1;
  const toWorld=box=>({...box,minX:box.minX+5,maxX:box.maxX+5,minZ:44-box.maxZ,maxZ:44-box.minZ});
  return {root,colliders:colliders.map(toWorld),grounds:grounds.map(toWorld)};
}
