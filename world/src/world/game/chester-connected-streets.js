import * as THREE from 'three';
import { material } from './meshes.js';
import { chesterFinish } from './chester-residential-materials.js';
import { planChesterDowntown } from '../geo/chester-downtown.js';
import { sc9LanePoints, sc9PointAt, SC9_WIDTH } from '../life/chester-sc9-route.js';

const p=(x,z)=>({x,z});
const xy=([x,z])=>p(x,z);
const cross=(a,b)=>a.x*b.z-a.z*b.x;
const sub=(a,b)=>p(a.x-b.x,a.z-b.z);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const nearest=(a,b,q)=>{
  const dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.min(1,Math.max(0,((q.x-a.x)*dx+(q.z-a.z)*dz)/(dx*dx+dz*dz)));
  return distance(q,p(a.x+t*dx,a.z+t*dz));
};
const intersects=(a,b,c,d)=>{
  const u=sub(b,a),v=sub(d,c),w=sub(c,a),det=cross(u,v);
  if(Math.abs(det)<.0001)return null;
  const t=cross(w,v)/det,s=cross(w,u)/det;
  return t>=-.00001&&t<=1.00001&&s>=-.00001&&s<=1.00001?p(a.x+t*u.x,a.z+t*u.z):null;
};
const west='Saluda Street / West End collector';
const south='Chester Park neighborhood loop';
// These short, authored gameplay connectors close the edges of the compressed
// map. They are not new assertions about OSM or real-world street locations.
const aliases=[
  [west,7.2,[[-170,12],[-170,94],[-117.8,94]]],
  [south,7.2,[[-117.8,94],[-99,94],[0,94],[99,94]]],
  ['East 7th Street extension',7,[[0,70],[0,94]]],
  ['Woods Ferry Road / State Park loop',6.5,[[-117.8,83.4],[-117.8,94]]],
  ['Cochran Bypass western return',10,[[750,36],[750,57]]],
  ['Cochran Bypass eastern return',10,[[874,36],[874,57]]],
];
const downtown=planChesterDowntown();
const downtownPoint=(x,z)=>downtown.flatMap(s=>[s.from,s.to]).find(v=>distance(v,p(x,z))<.021);
export const CHESTER_STREET_LINKS=Object.freeze([
  ...aliases.map(([label,width,points])=>({label,width,points:points.map(xy)})),
  {label:'Gadsden Street neighborhood loop',width:7,points:[downtownPoint(-36.24,-143.81),p(-36.24,-64),p(-65,-64),p(-65,-45),p(-160,-45)]},
  {label:'Pinckney Street courthouse loop',width:7,points:[downtownPoint(-332.89,-165.57),p(-337,-133),p(-328,-78),p(-218,-78),p(-212,-60),p(-160,-60)]},
  {label:'Saluda Street / York Street return',width:7,points:[downtownPoint(-85.2,-261.62),downtownPoint(-84.01,-332.68)]},
  {label:'Hudson Street return',width:6.3,points:[downtownPoint(-108.83,-156.9),p(-105,-173),p(-96,-185),downtownPoint(-157.45,-198.04)]},
]);
const links=CHESTER_STREET_LINKS.flatMap(({label,width,points})=>points.slice(1).map((to,i)=>({from:points[i],to,width,label})));
const asphaltTop=.074,walkTop=.101, curbTop=.127;
const concrete=material('#c3b8a1',{map:chesterFinish('concrete'),roughness:.94});
const curb=material('#aea69a',{map:chesterFinish('concrete'),roughness:.92});
const white=new THREE.MeshBasicMaterial({color:'#eee9d9',toneMapped:false});
const steel=material('#474541',{metalness:.33,roughness:.55});
const bulb=new THREE.MeshStandardMaterial({color:'#ffebc7',emissive:'#efb35e',emissiveIntensity:1.3});
/** This is the existing authored SW Main/Saluda pedestrian mark, not a new
 * crossing or route. The painted mark is already calculated at Main half
 * width +1m in the intersection loop below. */
export function saludaMainCrossingArt(roads){
  const saluda=links.find(s=>s.label===west&&s.from.x===s.to.x&&s.from.z===12);
  const main=roads.find(s=>s.id==='main'&&s.from.z===s.to.z&&intersects(saluda.from,saluda.to,s.from,s.to));
  if(!main)return null;
  const z=saluda.from.z+main.width/2+1, half=saluda.width/2;
  return {x:saluda.from.x,z,halfDepth:.63,roadHalf:half,walkInner:half+.37,walkCenter:half+1.34};
}
function mountSaludaMainCrossingFinish(root,a){
  if(!a)return;
  const group=new THREE.Group();group.name='chester-saluda-main-crossing-finish';root.add(group);
  // A visual-only strip slopes from the exact existing road edge to the
  // existing sidewalk edge. No change to ground solver, collision or grade.
  const vertices=[],uv=[],indices=[];
  for(const side of [-1,1]){
    const road=a.x+side*a.roadHalf,walk=a.x+side*a.walkInner,start=a.z-a.halfDepth,end=a.z+a.halfDepth;
    const k=vertices.length/3;
    vertices.push(road,asphaltTop+.004,start,walk,walkTop+.002,start,road,asphaltTop+.004,end,walk,walkTop+.002,end);
    uv.push(0,0,1,0,0,2,1,2);
    if(side===-1)indices.push(k,k+1,k+2,k+1,k+3,k+2);
    else indices.push(k,k+2,k+1,k+1,k+2,k+3);
  }
  const rampGeo=new THREE.BufferGeometry();
  rampGeo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  rampGeo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));rampGeo.setIndex(indices);rampGeo.computeVertexNormals();
  const ramp=new THREE.Mesh(rampGeo,concrete);ramp.name='chester-saluda-main-existing-curb-cuts';ramp.receiveShadow=true;group.add(ramp);
  // Original limestone paver landings are confined to the already rendered
  // west/east sidewalk surfaces. The east turn joins the existing Main slab
  // at its original .12m top, without a new physical walking surface.
  const landingMat=material('#bdad96',{map:chesterFinish('limestone'),roughness:.94});
  const landing=new THREE.InstancedMesh(new THREE.BoxGeometry(.435,.005,.465),landingMat,44);
  landing.name='chester-saluda-main-existing-landing-finish';const ld=new THREE.Object3D();
  let index=0;
  for(const side of [-1,1]){
    const center=a.x+side*a.walkCenter,centerZ=side===1?a.z+1.05:a.z;
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      ld.position.set(center+(i-1.5)*.45,walkTop+.004,centerZ+(j-1.5)*.48);ld.updateMatrix();landing.setMatrixAt(index++,ld.matrix);
    }
  }
  for(let i=0;i<3;i++)for(let j=0;j<4;j++){
    ld.position.set(a.x+4.48+i*.45,.124,a.z+.31+j*.48);ld.updateMatrix();landing.setMatrixAt(index++,ld.matrix);
  }
  landing.computeBoundingSphere();landing.receiveShadow=true;group.add(landing);
  const border=new THREE.InstancedMesh(new THREE.BoxGeometry(1.78,.006,.095),
    material('#9f7157',{map:chesterFinish('brick'),roughness:.95}),4);
  border.name='chester-saluda-main-original-brick-landing-edge';let borderIndex=0;
  for(const side of [-1,1])for(const end of [-1,1]){
    ld.position.set(a.x+side*a.walkCenter,walkTop+.007,a.z+(side===1?1.05:0)+end*.98);
    ld.updateMatrix();border.setMatrixAt(borderIndex++,ld.matrix);
  }
  border.computeBoundingSphere();group.add(border);
  // Warm, flush textured approach pavers and small raised-pattern visual dots.
  // Their positions stay on the original walk, outside the existing road.
  const tileMat=material('#a88b52',{map:chesterFinish('limestone'),roughness:.96});
  const tile=new THREE.InstancedMesh(new THREE.BoxGeometry(.40,.006,1.22),tileMat,2);
  tile.name='chester-saluda-main-crossing-approach-pavers';const d=new THREE.Object3D();
  for(const [i,side] of [-1,1].entries()){
    d.position.set(a.x+side*(a.walkInner+.205),walkTop+.004,a.z);d.updateMatrix();tile.setMatrixAt(i,d.matrix);
  }
  tile.computeBoundingSphere();tile.receiveShadow=true;group.add(tile);
  const dots=new THREE.InstancedMesh(new THREE.BoxGeometry(.060,.006,.060),material('#d1b975',{roughness:.94}),24);
  dots.name='chester-saluda-main-crossing-texture-pattern';let n=0;
  for(const side of [-1,1])for(let i=0;i<2;i++)for(let j=0;j<6;j++){
    d.position.set(a.x+side*(a.walkInner+.12+i*.16),walkTop+.010,a.z-.48+j*.19);d.updateMatrix();dots.setMatrixAt(n++,d.matrix);
  }
  dots.computeBoundingSphere();group.add(dots);
}


function ribbon(){
  const vertices=[],uv=[],faces=[];
  const put=(v,y)=>{const i=vertices.length/3;vertices.push(v.x,y,v.z);uv.push(v.x/3,v.z/3);return i;};
  function span(a,b,left,right,y,from=0,to=1){
    if(to-from<.00001)return;
    const d=sub(b,a),n=distance(a,b),o=p(-d.z/n,d.x/n);
    const at=(t,k)=>p(a.x+d.x*t+o.x*k,a.z+d.z*t+o.z*k);
    const i=put(at(from,left),y);
    put(at(from,right),y);put(at(to,left),y);put(at(to,right),y);
    faces.push(i,i+2,i+1,i+1,i+2,i+3);
  }
  function round(a,r,y){
    const i=put(a,y);
    for(let j=0;j<12;j++){
      const t=j*Math.PI/6;put(p(a.x+r*Math.cos(t),a.z-r*Math.sin(t)),y);
    }
    for(let j=0;j<12;j++)faces.push(i,i+1+j,i+1+(j+1)%12);
  }
  function mount(root,name,finish){
    if(!faces.length)return;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(faces);
    g.computeVertexNormals();g.computeBoundingSphere();
    const mesh=new THREE.Mesh(g,finish);mesh.name=name;mesh.receiveShadow=true;root.add(mesh);
  }
  return {span,round,mount};
}

export function buildChesterConnectedStreets({roadMat,roads=[],colliders=[],hudsonReturnCut=null}){
  const root=new THREE.Group();root.name='chester-connected-street-network';
  const asphalt=ribbon(),walk=ribbon(),edge=ribbon(),paint=ribbon();
  const occupied=[...roads,...links];
  const grounds=[],clearings=[],junctions=new Map(),lamps=[];
  const saludaArt=saludaMainCrossingArt(roads);
  const blocked=(q,pad=.01)=>colliders.some(b=>q.x>b.minX-pad&&q.x<b.maxX+pad&&q.z>b.minZ-pad&&q.z<b.maxZ+pad);
  for(const {from,to,width,label} of links){
    const l=distance(from,to),half=width/2,dx=(to.x-from.x)/l,dz=(to.z-from.z)/l;
    asphalt.span(from,to,half,-half,asphaltTop);
    const row={minX:Math.min(from.x,to.x)-half,maxX:Math.max(from.x,to.x)+half,
      minZ:Math.min(from.z,to.z)-half,maxZ:Math.max(from.z,to.z)+half};
    // Geometry is raycast by the ground solver. Do not supply an axis-aligned
    // elevated rectangle for a diagonal road or the grass would become paved.
    if(from.x===to.x||from.z===to.z){
      const a=from.x===to.x?Math.abs(from.z-to.z):Math.abs(from.x-to.x);
      const x=(from.x+to.x)/2,z=(from.z+to.z)/2,w=from.x===to.x?width:a,d=from.x===to.x?a:width;
      grounds.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,y:asphaltTop,top:asphaltTop,tag:'chester-continuous-street'});
    }
    // Only use the wide rectangle to grade short, narrow seams. Preserve
    // block terrain and vegetation alongside diagonal connectors.
    if(from.x===to.x||from.z===to.z)clearings.push(row);
    function addJunction(q,r){
      const key=q.x.toFixed(2)+':'+q.z.toFixed(2);
      const old=junctions.get(key);
      if(!old||old.r<r)junctions.set(key,{...q,r});
    }
    addJunction(from,half);addJunction(to,half);
    for(const other of occupied){
      if(other.label===label||!other.from||!other.to)continue;
      const q=intersects(from,to,other.from,other.to);
      if(!q)continue;
      addJunction(q,half);
      const t=distance(from,q);
      if(width<10&&other.width>=6&&other.width<=10){
        for(const dir of [-1,1]){
          const gate=t+dir*(other.width/2+1.0);
          if(gate<1||gate>l-1)continue;
          for(let j=-2;j<=2;j++){
            const mid=j*(width-1.2)/5;
            paint.span(from,to,mid+.19,mid-.19,.088,(gate-.42)/l,(gate+.42)/l);
          }
          const stop=gate+dir*1.45;
          if(stop>.3&&stop<l-.3)paint.span(from,to,dir>0?-half+.48:half-.48,.07*dir,.087,(stop-.12)/l,(stop+.12)/l);
        }
      }
    }
    const stride=Math.ceil(l/.55);
    for(const side of [-1,1]){
      const offset=side*(half+1.34);
      const at=t=>p(from.x+(to.x-from.x)*t-dz*offset,from.z+(to.z-from.z)*t+dx*offset);
      const open=q=>!blocked(q,.60)&&!occupied.some(s=>s.label!==label&&nearest(s.from,s.to,q)<s.width/2+.96);
      let start=null;
      for(let i=0;i<=stride;i++){
        const t=i/stride;
        const allowed=i<stride&&open(at((i+.5)/stride));
        if(allowed&&start===null)start=t;
        if(!allowed&&start!==null){
          walk.span(from,to,offset+.97,offset-.97,walkTop,start,t);
          const lip=side*(half+.37);
          // Keep every original curb span except the small visual cut at the
          // actual already-painted Saluda/Main crossing. The route floor and
          // traffic remain unchanged.
          const selectedSaluda=saludaArt&&label===west&&from.x===to.x&&from.z===12;
          const selectedHudson=hudsonReturnCut&&label===hudsonReturnCut.label&&distance(from,hudsonReturnCut.from)<.001&&distance(to,hudsonReturnCut.to)<.001;
          const selected=selectedSaluda||selectedHudson;
          const cutStart=selectedSaluda?(saludaArt.z-saludaArt.halfDepth-from.z)/l:selectedHudson?hudsonReturnCut.start/l:null;
          const cutEnd=selectedSaluda?(saludaArt.z+saludaArt.halfDepth-from.z)/l:selectedHudson?hudsonReturnCut.end/l:null;
          const spans=selected?[[start,Math.min(t,cutStart)],[Math.max(start,cutEnd),t]]:[[start,t]];
          for(const [a,b] of spans)if(b>a)edge.span(from,to,lip+.115,lip-.115,curbTop,a,b);
          const capAllowed=q=>!selected||q<cutStart||q>cutEnd;
          if(capAllowed(start))edge.round(p(from.x+(to.x-from.x)*start-dz*lip,from.z+(to.z-from.z)*start+dx*lip),.115,curbTop);
          if(capAllowed(t))edge.round(p(from.x+(to.x-from.x)*t-dz*lip,from.z+(to.z-from.z)*t+dx*lip),.115,curbTop);
          start=null;
        }
      }
      for(let run=13;run<l-10;run+=42){
        const q=at(run/l);
        if(side===1&&open(q))lamps.push(q);
      }
    }
  }
  // The northern SC-9 verge is the town-facing side, not an interstate
  // sidewalk. Follow the actual Lancaster polyline to the local bypass
  // crossing, then return into the existing shop-front sidewalk.
  const byX=(a,b,x)=>p(x,a.z+(b.z-a.z)*(x-a.x)/(b.x-a.x));
  const lane=sc9LanePoints(-SC9_WIDTH/2-1.45);
  const westAp=750,eastAp=874;
  const extendedWalk=[
    p(188,5.57),...lane.filter(q=>q.x<westAp-7.6),byX(lane[6],lane[7],westAp-7.6),
  ];
  const finishWalk=(line)=>{
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],l=distance(a,b),d=sub(b,a);
      walk.span(a,b,1.01,-1.01,walkTop);
      if(i>1)walk.round(a,1.0,walkTop);
      if(a.x===b.x||a.z===b.z)grounds.push({minX:Math.min(a.x,b.x)-(d.x===0?1.01:0),
        maxX:Math.max(a.x,b.x)+(d.x===0?1.01:0),minZ:Math.min(a.z,b.z)-(d.z===0?1.01:0),
        maxZ:Math.max(a.z,b.z)+(d.z===0?1.01:0),y:walkTop,top:walkTop,tag:'chester-continuous-walk'});
      // Exclude existing mapped terrain trees from the rural pedestrian path;
      // use small bounds along the actual bend, not a whole block rectangle.
      if(l>3)for(let k=0;k<l;k+=7){
        const x=a.x+k/l*d.x,z=a.z+k/l*d.z;
        clearings.push({minX:x-4.1,maxX:x+4.1,minZ:z-4.1,maxZ:z+4.1});
      }
    }
  };
  finishWalk(extendedWalk);
  const accessY=extendedWalk.at(-1).z;
  finishWalk([p(westAp-7.6,accessY),p(westAp-7.6,42),p(westAp-7,64.9),
    p(westAp-3,64.9),p(762,64.9)]);
  // Pass across both aprons on paint instead of putting a raised slab in
  // traffic. The vestibules meet the original commercial sidewalks.
  const bypassCrossing=(x,z)=>{
    const a=p(x-7.6,z),b=p(x+7.6,z);
    for(let j=0;j<15;j++){
      const t=.018+j*.066;
      paint.span(a,b,.64,-.64,.087,t,t+.031);
    }
  };
  bypassCrossing(westAp,62.1);bypassCrossing(eastAp,62.1);
  finishWalk([p(862,64.9),p(eastAp+6.1,64.9),p(eastAp+7.6,61),p(eastAp+7.6,28.2),p(862,28.2)]);
  finishWalk([p(762,28.2),p(westAp+7.1,28.2)]);
  for(const [a,b] of [[p(-170,99.2),p(103,99.2)],[p(103,99.2),p(103,12)]]){
    // Southern collector ties the old disconnected outer sidewalk ends
    // together. Keep the stop at Main on the existing crossing.
    if(distance(a,b)>0)finishWalk([a,b]);
  }
  junctions.forEach(q=>asphalt.round(q,q.r,asphaltTop));
  asphalt.mount(root,'chester-closed-loop-asphalt',roadMat);
  walk.mount(root,'chester-connected-sidewalks',concrete);
  edge.mount(root,'chester-round-curb-ends',curb);
  paint.mount(root,'chester-intersection-crossings-stop-bars',white);
  mountSaludaMainCrossingFinish(root,saludaArt);
  // One instanced poll and one luminous lens per lamp, no dynamic lights.
  const poleGeometry=new THREE.BoxGeometry(.135,4.8,.135).translate(0,2.4,0);
  const lampGeometry=new THREE.BoxGeometry(.38,.16,.38).translate(0,4.83,0);
  for(const [g,m,name] of [[poleGeometry,steel,'chester-loop-streetlamps'],[lampGeometry,bulb,'chester-loop-lamp-lenses']]){
    if(!lamps.length)break;
    const mesh=new THREE.InstancedMesh(g,m,lamps.length);
    const transform=new THREE.Matrix4();lamps.forEach((q,i)=>mesh.setMatrixAt(i,transform.makeTranslation(q.x,walkTop,q.z)));
    mesh.computeBoundingSphere();mesh.name=name;root.add(mesh);
  }
  return {root,roads:links,grounds,clearings,junctions:[...junctions.values()]};
}
