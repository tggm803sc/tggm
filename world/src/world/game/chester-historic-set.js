/** Authored, compressed Chester streetscape, not a surveyed reproduction.
 * Typology reference: SC Department of Archives & History, Chester Historic
 * District nomination, inventory 184 and 191–192. All textures are procedural.
 * https://www.nationalregister.sc.gov/chester/S10817712006/index.htm
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chesterFinish } from './chester-residential-materials.js';

const BUILDINGS = Object.freeze([
  { id:'main-street-hardware', sign:'MAIN STREET HARDWARE', brick:0xb48975, trim:0xe6d0ab, shop:0x465649, stories:2, w:7.1, d:8.7, style:'hardware' },
  { id:'hill-barber', sign:'THE HILL BARBER', brick:0x99634e, trim:0xddd0ae, shop:0x375366, stories:2, w:6.6, d:8.4, style:'barber' },
  { id:'piedmont-diner', sign:'PIEDMONT DINER', brick:0xba9277, trim:0xeee0bd, shop:0x7b3c37, stories:3, w:8.1, d:9.5, style:'diner' },
  { id:'rail-side-records', sign:'RAILSIDE RECORDS', brick:0x865e50, trim:0xc6b7a4, shop:0x48405a, stories:2, w:8.2, d:8.9, style:'records' },
]);
const ROW_W = BUILDINGS.reduce((s,b)=>s+b.w,0);
const STONE=0xd5cec0, IRON=0x474941, GLASS=0x526e73, SHADOW=0x30382e;

function anchor(raw, id) {
  if (!raw || !Number.isFinite(raw.x) || !Number.isFinite(raw.z)) return null;
  return { id, x:raw.x, y:Number.isFinite(raw.y)?raw.y:0, z:raw.z,
    heading:Number.isFinite(raw.heading)?raw.heading:0 };
}

function meshBaker(site) {
  const groups=new Map();
  const add=(kind, geometry, color)=>{
    if(geometry.index){
      const prior=geometry;
      geometry=prior.toNonIndexed();
      prior.dispose();
    }
    const position=geometry.attributes.position;
    const col=new THREE.Color(color);
    const colors = new Float32Array(position.count*3);
    for(let i=0;i<position.count;i++) col.toArray(colors,i*3);
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    if(!groups.has(kind))groups.set(kind,[]);
    groups.get(kind).push(geometry);
  };
  const box=(kind,color,w,h,d,x,y,z,angle=0)=>{
    const g=new THREE.BoxGeometry(w,h,d);
    const uv=g.getAttribute('uv');
    if(kind==='brick' || kind==='pavers' || kind==='masonry' || kind==='stone' || kind==='asphalt') {
      const period = kind==='brick'?1.2:kind==='pavers'?1.05:kind==='masonry'?1.5:2.4;
      for(let i=0;i<uv.count;i++){
        const f = Math.floor(i/4);
        const sizeU=f<2?d:w, sizeV=f===2||f===3?d:h;
        uv.setXY(i,uv.getX(i)*sizeU/period,uv.getY(i)*sizeV/period);
      }
    }
    add(kind,g.rotateY(angle).translate(x,y,z),color);
  };
  const cylinder=(kind,color,r1,r2,h,x,y,z,n=12,axis='y')=>{
    const g=new THREE.CylinderGeometry(r1,r2,h,n);
    if(axis==='x')g.rotateZ(Math.PI/2);
    if(axis==='z')g.rotateX(Math.PI/2);
    add(kind,g.translate(x,y,z),color);
  };
  const polygon=(kind,color,coords,z,depth=.06)=>{
    const shape=new THREE.Shape();
    coords.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
    const g=new THREE.ExtrudeGeometry(shape,{ depth, bevelEnabled:false, curveSegments:8 });
    // The rest of the opaque batch doesn't use extrusion's material groups.
    g.clearGroups();
    add(kind,g.translate(0,0,z),color);
  };
  const arch=(kind,color,cx,base,w,h,z,depth)=>{
    const r=w/2, crown=base+h-r*.8;
    const pts=[[cx-r,base],[cx+r,base],[cx+r,crown]];
    for(let i=1;i<=12;i++){
      const a=i*Math.PI/12;
      pts.push([cx+Math.cos(a)*r,crown+Math.sin(a)*r*.8]);
    }
    polygon(kind,color,pts,z,depth);
  };
  const commit=()=>{
    for(const [kind,bin] of groups) {
      const geo=mergeGeometries(bin);
      bin.forEach(g=>g.dispose());
      if(!geo) throw new Error('Cannot batch Chester historic '+kind);
      const map=kind==='brick'||kind==='pavers'?chesterFinish('brick'):kind==='masonry'?chesterFinish('limestone'):kind==='stone'?chesterFinish('concrete'):kind==='asphalt'?chesterFinish('aggregate'):null;
      const material=new THREE.MeshStandardMaterial({vertexColors:true, map, roughness:kind==='glass'?.23:.83, metalness:kind==='glass'?.20:0});
      const mesh=new THREE.Mesh(geo,material);
      mesh.name='chester-historic-'+kind;
      mesh.receiveShadow=true;
      // One solid batch casts the silhouette on high-detail profiles; no
      // individual shop windows, trim, pavers, columns etc. issue shadow draws.
      mesh.castShadow=kind==='masonry';
      site.add(mesh);
    }
  };
  return {add,box,cylinder,polygon,arch,commit};
}

function makeSign(site,id,title,x,y,z,w,h,bg=0x403f36) {
  if(typeof document==='undefined') return;
  const can=document.createElement('canvas');
  can.width=768;can.height=128;
  const ctx=can.getContext('2d');if(!ctx)return;
  const hex=new THREE.Color(bg).getHexString();
  ctx.fillStyle='#'+hex;ctx.fillRect(0,0,768,128);
  ctx.strokeStyle='#cfb57e';ctx.lineWidth=4;ctx.strokeRect(9,9,750,110);
  ctx.fillStyle='#fff2cc';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold 56px Georgia, serif';ctx.fillText(title,384,65,716);
  const t=new THREE.CanvasTexture(can);t.colorSpace=THREE.SRGBColorSpace;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({ map:t }));
  mesh.name=id+'-sign';mesh.position.set(x,y,z);site.add(mesh);
}

function courtyard(site) {
  const B=meshBaker(site);
  const {box,cylinder,arch,polygon}=B;
  box('masonry',0xc8c4b4,19,9.3,15.9,0,4.65,-8.0);
  box('masonry',0xc4beac,14.3,8.4,3,0,4.2,-16.0);
  box('masonry',0xb6afa0,19.22,.66,16.04,0,9.12,-7.98);
  box('masonry',0xa9a797,19.15,3.12,.21,0,1.56,-.04);
  for(let i=1;i<=6;i++) box('solid',0x8e8a7c,19.21,.027,.038,0,i*.43,.088);
  // Give the two elevations seen from the approach a stone coursing break,
  // real sash frames and a visible depth step instead of a blank white slab.
  for(const side of [-1,1]){
    for(const [y,h,d] of [[.42,.23,15.86],[3.67,.17,15.88],[8.66,.14,15.9]]){
      box('masonry',0xbbb09a,.18,h,d,side*9.52,y,-8);
    }
    for(const z of [-13.35,-8.1,-2.85]){
      box('masonry',0xd4c6ac,.18,3.03,1.55,side*9.51,5.63,z);
      box('solid',0x53524a,.026,2.56,1.18,side*9.608,5.63,z);
      box('glass',GLASS,.018,2.39,1.05,side*9.627,5.63,z);
      box('masonry',0xd5c6ac,.28,.105,1.68,side*9.59,4.15,z);
      box('solid',0xded5c5,.026,.070,1.11,side*9.643,5.61,z);
      box('solid',0xded5c5,.026,2.44,.053,side*9.643,5.65,z);
    }
  }
  // Arcaded plinth, scored quoins and paired sash windows behind the portico.
  for(const x of [-5,-2.5,0,2.5,5]){
    arch('masonry',0xd1c6af,x,.19,1.92,2.43,.108,.17);
    arch('solid',SHADOW,x,.28,1.62,2.23,.29,.06);
    for(let j=-2;j<=2;j++)box('solid',IRON,.049,1.28,.035,x+j*.22,.91,.368);
  }
  for(const x of [-8.04,-5.18,-2.59,0,2.59,5.18,8.04]){
    box('masonry',STONE,1.57,3.05,.29,x,5.70,.17);
    box('glass',GLASS,1.24,2.63,.033,x,5.71,.347);
    box('solid',0x799089,1.14,.66,.015,x,6.56,.37);
    for(const y of [4.59,5.73,6.81])box('solid',STONE,1.3,.080,.055,x,y,.39);
    box('solid',STONE,.068,2.65,.059,x,5.70,.385);
    box('masonry',0xc4b59d,1.74,.144,.43,x,4.09,.27);
  }
  // Two side-facing runs follow the look of the actual flanking stairways.
  for(const side of [-1,1]){
    for(let i=0;i<16;i++) {
      const y=(i+1)*.203;
      const x=side*(9.02-i*.27);
      box('stone',0xc0b8a6,.30,y,1.82,x,y/2,2.15);
      if(i%3===0)for(const zz of [1.26,3.06])box('solid',IRON,.038,.974,.043,x,y+.478,zz);
    }
    const rise=15*.203,run=15*.27;
    for(const zz of [1.26,3.06]){
      const continuous=new THREE.BoxGeometry(Math.hypot(rise,run)+.09,.052,.057);
      continuous.rotateZ(-side*Math.atan2(rise,run)).translate(side*(9.02-run/2),1.16+rise/2,zz);
      B.add('solid',continuous,IRON);
    }
  }
  box('stone',0xc4beae,11.8,.21,3.61,0,3.21,1.79);
  box('masonry',STONE,12.03,.33,3.80,0,3.46,1.86);
  // Hexastyle Tuscan shaft, capital and base.
  for(let j=0;j<6;j++){
    const x=(j-2.5)*2.04;
    box('masonry',STONE,.78,.19,.80,x,3.722,3.26);
    cylinder('masonry',STONE,.31,.36,4.72,x,6.187,3.26,16);
    cylinder('masonry',STONE,.39,.31,.17,x,8.63,3.26,16);
    box('masonry',STONE,.78,.21,.83,x,8.814,3.26);
  }
  box('masonry',0xe1d8c4,12.08,.38,3.86,0,9.055,1.82);
  box('masonry',STONE,12.35,.62,3.91,0,9.54,1.81);
  box('masonry',0xe3dac6,12.59,.14,4.04,0,9.94,1.83);
  polygon('masonry',0xd8d0bd,[[-6.29,9.93],[6.29,9.93],[0,12.28]],3.72,.24);
  polygon('solid',0xbeb5a4,[[-5.57,10.05],[5.57,10.05],[0,12.02]],3.972,.019);
  B.polygon('masonry',0xe2d7c2,[[-6.40,9.94],[0,12.42],[6.40,9.94],[6.28,9.82],[0,12.25],[-6.28,9.82]],3.72,.31);
  // Recessed fascia dentils under front pediment.
  for(let i=0;i<20;i++) box('masonry',0xe4dac8,.144,.167,.25,-5.69+i*.599,9.76,3.91);
  box('pavers',0x9b7874,21,.061,1.0,0,.028,3.86);
  // Extend only the visual finish of the existing brick promenade into the
  // civic soundcheck landing. Existing downtown floor already supports all
  // these points; keep this flush below the gameplay ring at ground+.025.
  // The lateral edge touches the authored promenade, not its cypher center.
  // Nothing here is an entrance, raised curb, collider, or new ground.
  const landing = {x:3.18,z:10.25,w:4.22,d:4.22};
  box('pavers',0xa68d80,landing.w,.012,landing.d,landing.x,.010,landing.z);
  // Broad pale stone coping, flush with the existing floor. Distinct local
  // edge bands are batched into the existing stone/pavers draw groups.
  for(const x of [landing.x-landing.w/2+.18,landing.x+landing.w/2-.18])
    box('stone',0xc9bca3,.36,.012,landing.d,x,.014,landing.z);
  for(const z of [landing.z-landing.d/2+.18,landing.z+landing.d/2-.18])
    box('stone',0xc9bca3,landing.w-.72,.012,.36,landing.x,.014,z);
  for(const z of [landing.z-landing.d/2+.73,landing.z+landing.d/2-.73])
    box('pavers',0x89685c,landing.w-.84,.004,.12,landing.x,.019,z);
  makeSign(site,'chester-county-courthouse','CHESTER COUNTY COURTHOUSE',0,9.51,3.809,10.25,.49,0x5f594c);
  B.commit();
}

function shopRow(site) {
  const B=meshBaker(site);
  const {box,cylinder,arch,polygon}=B;
  let x0=-ROW_W/2;
  for (const s of BUILDINGS) {
    const x=x0+s.w/2,w=s.w-.075,h=s.stories===3?9.56:6.81;
    x0+=s.w;
    box('brick',s.brick,w,h,s.d,x,h/2,-s.d/2);
    box('masonry',0xb6a58e,w+.04,.21,s.d+.08,x,h+.06,-s.d/2);
    for (const y of [3.17,3.41,h-.48,h+.01]) box('masonry',s.trim,w+.03,.104,.24,x,y,.049);
    for(let j=0;j<Math.floor(w/.3);j++){
      const px=x-w*.46+j*.297;
      box('masonry',s.trim,.113,.20,.13,px,h-.202,.114);
    }
    for (const side of [-1,1]){
      box('brick',s.brick,.36,h,.25,x+side*(w/2-.18),h/2,.02);
      box('masonry',s.trim,.22,.55,.295,x+side*(w/2-.21),2.98,.03);
    }
    for(let f=1;f<s.stories;f++) for(const t of [-.294,0,.294]){
      const center=x+w*t,y=3.78+2.62*(f-1), width=s.style==='diner'?1.34:1.23;
      arch('masonry',s.trim,center,y,width+.18,1.94,.064,.11);
      arch('solid',SHADOW,center,y+.051,width,1.77,.174,.046);
      arch('glass',GLASS,center,y+.121,width-.17,1.57,.219,.027);
      box('masonry',s.trim,width+.43,.11,.36,center,y,.108);
      box('solid',s.trim,.065,1.52,.026,center,y+.858,.25);
      box('solid',s.trim,width-.19,.072,.026,center,y+.896,.25);
      box('solid',0x91a6a4,width-.28,.24,.012,center,y+1.31,.261);
    }
    const entrance=s.style==='hardware'?x-.23:x;
    box('masonry',s.shop,w-.46,2.76,.18,x,1.41,.064);
    box('masonry',s.shop,1.01,2.38,.17,entrance,1.217,.211);
    box('glass',GLASS,.807,1.27,.028,entrance,1.413,.318);
    box('solid',s.trim,.086,2.07,.034,entrance+.463,1.13,.329);
    box('solid',0xc0a078,.055,.093,.047,entrance+.313,1.00,.342);
    for(const side of [-1,1]){
      const cx=x+side*(w*.262);
      box('masonry',s.trim,w*.29,1.97,.18,cx,1.49,.191);
      box('glass',0x46575a,w*.277,1.74,.064,cx,1.49,.3);
      box('solid',0x78928c,w*.231,.39,.021,cx,2.02,.346);
      box('masonry',s.shop,w*.30,.57,.122,cx,.35,.276);
      box('solid',s.trim,.058,1.77,.07,cx,1.49,.343);
      box('solid',s.trim,w*.285,.075,.07,cx,1.40,.343);
      box('solid',s.trim,w*.295,.18,.163,cx,.72,.384);
      // A few silhouetted goods behind all four shopfronts.
      for (let p=-1;p<=1;p++) box('solid',p%2?0x86725c:0x645d50,.27,.34+.09*(p+1),.047,cx+p*.34,1.01,.351);
    }
    box('masonry',s.shop,w-.84,.49,.192,x,2.91,.212);
    makeSign(site,s.id,s.sign,x,2.91,.316,w-.95,.43,s.shop);
    if(s.style==='barber'){
      cylinder('solid',0xe2d4bf,.11,.11,.86,x+2.12,1.65,.66);
      for(let i=0;i<6;i++) cylinder('solid',i%2?0x9e423c:0x53798d,.113,.113,.058,x+2.12,1.30+i*.133,.66);
      for(const y of [1.21,2.08])cylinder('solid',0xb5a38b,.137,.137,.097,x+2.12,y,.66);
    } else if(s.style==='diner'){
      for(let i=0;i<16;i++){
        const dx=x-w*.435+i*w*.057;
        box('masonry',i%2?s.trim:s.shop,w*.057,.062,1.00,dx,2.652,.61);
        box('masonry',i%2?s.trim:s.shop,w*.057,.21,.095,dx,2.55,1.10);
      }
    }else if(s.style==='records'){
      cylinder('solid',0x292632,.57,.57,.096,x+2.7,1.70,.421,32,'z');
      cylinder('solid',0xb58e56,.16,.16,.101,x+2.7,1.70,.429,22,'z');
    }else{
      box('solid',0xcfad72,.53,.11,.092,x+2.05,1.84,.467);
      cylinder('solid',0xc4bd9f,.48,.48,.045,x+2.05,1.28,.45,12,'z');
    }
  }
  // Separate walkable sidewalk, shallow curb and parallel approach. Parking
  // paint fits a small setback parking strip without reaching the road edge.
  box('pavers',0x9c7468,ROW_W+.6,.051,2.86,0,.023,1.44);
  box('stone',0xc8b9a2,ROW_W+.6,.128,.235,0,.055,2.94);
  box('asphalt',0xe0dbd2,ROW_W+.6,.020,5.87,0,.0,5.975);
  for(let j=0;j<10;j++){
    const x=-13.6+j*2.81;
    box('solid',0xe1d2a2,.071,.013,4.72,x,.013,5.14,.48);
  }
  for(const x of [-12.9,.33,11.5]){
    cylinder('solid',0x454a43,.066,.082,3.1,x,1.55,2.55);
    cylinder('solid',0x35413e,.163,.177,.18,x,.09,2.55);
    cylinder('glass',0xe4d0a0,.176,.109,.34,x,3.23,2.55,8);
    cylinder('solid',0x3e463b,.061,.222,.18,x,3.496,2.55,8);
  }
  for(const x of [-8.62,7.05]){
    box('solid',IRON,.022,.371,.57,x-.67,.278,2.14);
    box('solid',IRON,.022,.371,.57,x+.67,.278,2.14);
    for(let q=0;q<4;q++)box('solid',0x87634d,1.43,.068,.099,x,.437,1.94+q*.122);
    for(let q=0;q<3;q++)box('solid',0x87634d,1.43,.099,.078,x,.55+q*.106,1.84);
  }
  B.commit();
}

function mappedBox(a, bounds, tag) {
  const c=Math.cos(a.heading),s=Math.sin(a.heading);
  const corners = [-1,1].flatMap(i=>[-1,1].map(j=>{
    const x=bounds[i<0?0:1],z=bounds[j<0?2:3];
    return [a.x+c*x+s*z,a.z-s*x+c*z];
  }));
  return { minX:Math.min(...corners.map(p=>p[0])),maxX:Math.max(...corners.map(p=>p[0])),
    minZ:Math.min(...corners.map(p=>p[1])),maxZ:Math.max(...corners.map(p=>p[1])),tag };
}

function approach(a,z) {
  return {x:a.x+Math.sin(a.heading)*z,z:a.z+Math.cos(a.heading)*z};
}

/** Caller owns placement and collision registration. This never modifies
 * the drive mesh, existing road links, handles, lights, or game state.
 * Distances measured from each façade center, +Z facing its approach. */
export function buildChesterHistoricSet({courthouse=null,row=null}={}) {
  const group=new THREE.Group();group.name='chester-historic-set';
  const colliders=[],landmarks=[];
  for(const [raw,id,build] of [[courthouse,'chester-county-courthouse',courtyard],[row,'chester-historic-storefronts',shopRow]]){
    const a=anchor(raw,id);if(!a)continue;
    const site=new THREE.Group();site.name=id;
    site.position.set(a.x,a.y,a.z);site.rotation.y=a.heading;
    build(site);group.add(site);
    landmarks.push({id,x:a.x,z:a.z,heading:a.heading,approach:approach(a,id==='chester-county-courthouse'?4.55:2.27)});
    if(id==='chester-county-courthouse'){
      colliders.push(mappedBox(a,[-9.62,9.62,-17.5,.40],id));
      colliders.push(mappedBox(a,[-9.20,9.20,.53,3.93],id+'-steps'));
    }else{
      let x=-ROW_W/2;
      for(const shop of BUILDINGS){
        colliders.push(mappedBox(a,[x,x+shop.w,-shop.d,.43],shop.id));
        x+=shop.w;
      }
      for(const x of [-8.62,7.05]) colliders.push(mappedBox(a,[x-.74,x+.74,1.78,2.45],id+'-bench'));
    }
  }
  return {group,colliders,landmarks};
}
