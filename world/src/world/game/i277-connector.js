import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';
import { I277_EXIT_PATH,I277_RETURN_PATH,I277_RAMP_WIDTH } from '../data/i277-connector.js';

const asphaltEdge=material('#717577',{roughness:.95});
const lanePaint=new THREE.MeshBasicMaterial({color:'#f1e6c5'});
const posts=material('#707977',{roughness:.6,metalness:.24});

export function i277RampPoints(path, count=60) {
  const curve=new THREE.CatmullRomCurve3(path.map(({x,z})=>new THREE.Vector3(x,0,z)),false,'centripetal');
  return curve.getSpacedPoints(count);
}

function ribbon(points, offset, width, y, mat) {
  const pos=[],uv=[],idx=[];
  let station=0;
  for(let i=0;i<points.length;i++) {
    const p=points[i],before=points[Math.max(0,i-1)],after=points[Math.min(points.length-1,i+1)];
    if(i)station+=p.distanceTo(points[i-1]);
    const dx=after.x-before.x,dz=after.z-before.z,length=Math.hypot(dx,dz)||1;
    for (const side of [-1,1]){
      const lateral=offset+side*width*.5;
      pos.push(p.x-dz/length*lateral,y,p.z+dx/length*lateral);
      uv.push((lateral+width)/6,station/6);
    }
    if(i<points.length-1){const k=2*i;idx.push(k,k+1,k+2,k+2,k+1,k+3);}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,mat);mesh.receiveShadow=true;return mesh;
}

export function addI277Connector(root,{roadMat,grounds,colliders}) {
  const group=new THREE.Group();group.name='i277-john-belk-connector';root.add(group);
  const roads=[];
  for(const [id,path,label] of [
    ['out',I277_EXIT_PATH,'Exit 9 · I-277 East / Uptown'],
    ['in',I277_RETURN_PATH,'I-277 West · I-77 North'],
  ]){
    const pts=i277RampPoints(path);
    const deck=ribbon(pts,0,I277_RAMP_WIDTH,.084,roadMat);
    deck.name='i277-ramp-'+id; group.add(deck);
    const half=I277_RAMP_WIDTH/2;
    for(const side of [-1,1]){
      group.add(ribbon(pts,side*(half+.36),.71,.078,asphaltEdge));
      const line=ribbon(pts.slice(id==='out'?7:0,id==='out'?undefined:-8),side*(half-.24),.12,.092,lanePaint);
      line.name='i277-ramp-edge-'+id;group.add(line);
    }
    for(let i=0;i<pts.length;i++){
      const p=pts[i];const next=i%5===0?pts[i+5]:null;
      if(next)roads.push({from:{x:p.x,z:p.z},to:{x:next.x,z:next.z},width:I277_RAMP_WIDTH,label});
      grounds.push({minX:p.x-half,maxX:p.x+half,minZ:p.z-half,maxZ:p.z+half,top:.084,y:.084,tag:'i277-ramp-'+id});
    }
  }
  for(const {x,z,label,direction} of [
    {x:-4.6,z:741,label:'EXIT 9\nI-277 EAST · UPTOWN',direction:0},
    {x:-75,z:818,label:'I-77 NORTH\nMERGE AHEAD',direction:Math.PI/2},
  ]){
    const pole=box(.16,3.7,.16,posts,[x,1.85,z]);group.add(pole);
    const panel=box(5.65,1.65,.12,readableSignMaterial(label,{bg:'#1b5437'}),[x,3.73,z]);
    panel.rotation.y=direction;panel.name='i277-direction-sign';panel.userData.tggSignText=label;group.add(panel);
    colliders.push({minX:x-.12,maxX:x+.12,minZ:z-.12,maxZ:z+.12,maxY:4.55,tag:'i277-sign-pole'});
  }
  return roads;
}
