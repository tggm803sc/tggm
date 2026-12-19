import * as T from 'three';
import { enhancedHairId } from '../avatar/grooming.js';

const vector = p => new T.Vector3(...p);
const TAU=2*Math.PI;
function bead(parts,p,s,low,color){
  const g=new T.SphereGeometry(1,low?5:7,low?3:4);
  parts.push([g.scale(...s).translate(...p),color]);
}
function strand(parts,points,r,low,color,tip=null){
  const g=new T.TubeGeometry(new T.CatmullRomCurve3(points.map(vector)),low?6:11,r,low?4:5,false);
  const uv=g.attributes.uv, tints=[];
  for(let i=0;i<uv.count;i++){
    const along=uv.getX(i), turn=uv.getY(i);
    const spiral=Math.cos(TAU*(turn*2-along*(low?2:3.5)));
    const tone=color.clone();
    if(tip)tone.lerp(tip,T.MathUtils.smoothstep(along,.66,1));
    tone.multiplyScalar(.89+.13*along+.085*spiral);
    tints.push(tone.r,tone.g,tone.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  parts.push([g,color]);
}
function shell(parts,low,color,{floor=-.34,height=1.05,radius=1.015,temple=0,skin=null}={}){
  const g=new T.SphereGeometry(1,low?14:24,low?8:13);
  const a=g.attributes.position;
  const colours=[];
  for(let i=0;i<a.count;i++){
    const x=a.getX(i), y=a.getY(i),z=a.getZ(i),front=Math.max(0,z),side=Math.abs(x);
    const border=floor+(front?.38*Math.pow(front,.65):0)+temple*side*side;
    const inset=y<border?.87:radius;
    // Blend the clipper cut near its edge, not across the hair silhouette.
    const sideBlend=skin?T.MathUtils.clamp((y-border)/.55,0,1):1;
    const c=color.clone();
    if(skin)c.lerp(skin,.51*(1-sideBlend));
    if(y>=border){
      const grain=.92+.065*Math.cos(15.5*x+10.6*z)+.055*y;
      c.multiplyScalar(grain);
    }
    colours.push(c.r,c.g,c.b);
    a.setXYZ(i,x*inset,y<border ? Math.max(y*height*inset,(floor-.13)*height) : y*height*inset,z*inset);
  }
  g.computeVertexNormals();
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  parts.push([g,color]);
}
function merge(parts){
  let vertices=0;
  const flat=parts.map(([g,c])=>{
    const out=g.index?g.toNonIndexed():g;
    if(out!==g)g.dispose();
    vertices+=out.attributes.position.count;
    return [out,c];
  });
  const p=new Float32Array(vertices*3),n=new Float32Array(vertices*3),col=new Float32Array(vertices*3);
  let at=0;
  for(const [g,c] of flat){
    const a=g.attributes.position; p.set(a.array,at);n.set(g.attributes.normal.array,at);
    if(g.hasAttribute('color'))col.set(g.attributes.color.array,at);
    else for(let i=0;i<a.count;i++){col[at+i*3]=c.r;col[at+i*3+1]=c.g;col[at+i*3+2]=c.b;}
    at+=a.array.length;g.dispose();
  }
  return new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(p,3))
    .setAttribute('normal',new T.BufferAttribute(n,3)).setAttribute('color',new T.BufferAttribute(col,3));
}
const paint=(color,shade)=>color.clone().multiplyScalar(shade);
const material=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.73,metalness:0,envMapIntensity:.58});
const loop=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const metrics=({w=.104,h=.121,d=.099}={})=>[w,h,d];

export function buildAvatarHair({style, color='#21191a', trim, skin, low=false, dimensions}={}){
  const id=enhancedHairId(style);
  if(!id)return null;
  const base=new T.Color(color),ends=trim?new T.Color(trim):null;
  const shade=new T.Color(skin||'#483023');
  const parts=[];
  const tuft=(p,s,i)=>bead(parts,p,s,low,paint(base,.75+(i%7)*.06));
  const braid=(curve,i,r)=>{
    const colour=paint(base,.83+(i%5)*.08);
    strand(parts,curve,r,low,colour,ends);
    // A rounded tip closes exposed tubular geometry. Both tones are woven
    // into the strand tint, not separate strips laying above the cut.
    bead(parts,curve.at(-1),[r*.94,r*.94,r*.94],true,ends||colour);
  };
  switch(id){
    case 'taper-fade':
    case 'temp-fade': {
      const temple=id==='temp-fade';
      shell(parts,low,base,{floor:temple?-.28:-.17,temple:temple?.28:.09,skin:shade,height:1.06});
      loop(low?14:24,i=>{
        const f=Math.sqrt((i+.6)/(low?14:24)),a=i*2.39996;
        tuft([Math.cos(a)*f*.73,1.00-.38*f*f,Math.sin(a)*f*.75],[.18,.095,.17],i);
      });
      break;
    }
    case 'ponytail': {
      shell(parts,low,base,{floor:-.12,height:1.042,temple:.11});
      loop(low?4:7,i=>{
        const x=(i%3-1)*.10, lift=(i%4)*.042;
        braid([[x,.64,-.78],[x,.72+lift,-1.02],[x*1.22,.45+lift,-1.28],
          [x*1.65,-.01+lift,-1.47],[x*1.1,-.53+lift,-1.61]],i,.105);
      });
      bead(parts,[0,.63,-.97],[.21,.15,.14],low,paint(base,.56));
      break;
    }
    case 'waves': {
      shell(parts,low,base,{floor:-.29,height:1.018,skin:shade});
      loop(low?5:7,i=>{
        const r=.20+i*.107;
        const path=loop(11,j=>{const a=j*.64+.4*i;return [
          Math.sin(a)*r,Math.sqrt(1-r*r)*1.03+.018*Math.cos(a*3+i),Math.cos(a)*r,
        ];});
        strand(parts,path,.029,low,paint(base,1.21+(i%2)*.11));
      });
      break;
    }
    case 'cornrows': {
      shell(parts,low,paint(base,.62),{floor:.08,radius:.987,height:1.004});
      loop(low?6:8,i=>{
        const x=(i/(low?5:7)-.5)*1.56;
        const lift=Math.sqrt(Math.max(.1,1-x*x));
        braid(loop(7,k=>{
          const a=.32+k*.47;return [x+Math.sin(k*1.65+i)*.021,Math.sin(a)*lift*1.055,Math.cos(a)*lift*1.04];
        }),i,.072);
      });
      break;
    }
    case 'afro':
    case 'sponge-curls': {
      const high=id==='afro';
      shell(parts,low,base,{floor:high?-.02:.1,height:high?1.26:1.10,radius:high?1.13:1.027});
      const count=low?high?26:21:high?54:38;
      loop(count,i=>{
        const a=i*2.39996,f=Math.sqrt((i+.5)/count),r=f*(high?1.01:.84);
        tuft([Math.cos(a)*r,(high?1.25:1.06)-f*f*(high?.60:.42),Math.sin(a)*r],
          high?[.27,.26,.26]:[.135,.17+((i%5)*.014),.13],i);
      });
      break;
    }
    case 'high-top-locs':
    case 'short-locs': {
      const high=id==='high-top-locs', count=low?(high?12:10):(high?19:15);
      shell(parts,low,base,{floor:high?-.01:-.31,temple:high?.15:0,skin:high?shade:null,height:1.047});
      loop(count,i=>{
        const a=i*2.39996,f=Math.sqrt((i+.6)/count),x=Math.sin(a)*f*.72,z=Math.cos(a)*f*.76,
          y=Math.sqrt(1-f*f*.7);
        const path=high?
          [[x,y,z],[x*.98,y+.23,z*.98],[x*1.30,y+.34+(i%5)*.045,z*1.22],[x*1.45,y+.30+(i%5)*.054,z*1.35]]:
          [[x,y,z],[x*1.2,y-.06,z*1.22],[x*1.32,y-.3,z*1.4],[x*1.24,y-.62,z*1.35]];
        braid(path,i,high?.109:.104);
      });
      break;
    }
    case 'box-braids':
    case 'shoulder-twists': {
      const twist=id==='shoulder-twists',count=low?10:16;
      shell(parts,low,paint(base,.7),{floor:-.02,height:1.012,radius:1.001});
      loop(count,i=>{
        const a=(i/(count-1)-.5)*4.7+Math.PI,x=Math.sin(a),z=Math.cos(a);
        const bottom=-(twist?1.50:1.24)-(i%4)*.12;
        const path=[[x*.57,.73,z*.59],[x*.93,.40,z*.93],[x*1.085,-.20,z*1.04],
          [x*1.10,-.78,z*1.02],[x*(twist?1.27:1.14),bottom,z*.99]];
        braid(path,i,twist?.087:.101);
        if(twist&&!low)strand(parts,path.map(([xx,y,zz],n)=>[xx+.025*Math.sin(n*1.7),y,zz+.024*Math.cos(n*1.7)]),.056,low,paint(base,1.3));
      });
      break;
    }
  }
  const [w,h,d]=metrics(dimensions);
  const g=merge(parts).scale(w,h,d);
  const mesh=new T.Mesh(g,material());
  mesh.name='avatar-groom-hair-'+id;
  mesh.castShadow=!low;
  return mesh;
}

/** Headwear is mutually exclusive with removable hair geometry. The chosen cut stays saved. */
export function buildAvatarHeadwear({id,color,trim,low=false,dimensions}={}){
  if(!color || !['chester-cap','808-beanie'].includes(id))return null;
  const parts=[],c=new T.Color(color),t=new T.Color(trim||'#cbad74'),cap=id==='chester-cap';
  const crown=new T.SphereGeometry(1,low?12:20,low?7:12);
  parts.push([crown.scale(1.19,.64,1.24).translate(0,.58,-.10),c]);
  if(cap)bead(parts,[0,.26,1.16],[1.02,.112,.74],low,paint(c,.87));
  else {
    const cuff=new T.TorusGeometry(1,.13,low?4:6,low?14:24);
    parts.push([cuff.rotateX(Math.PI/2).scale(1.02,.61,1.06).translate(0,.35,-.035),paint(c,.73)]);
  }
  parts.push([new T.BoxGeometry(.34,.15,.044).translate(0,cap?.57:.39,1.14),t]);
  const mesh=new T.Mesh(merge(parts).scale(...metrics(dimensions)),material());
  mesh.name='avatar-groom-headwear-'+id;
  mesh.castShadow=!low;
  return mesh;
}

/** Original stylized beard on baked identities. Coordinates use a portable head socket. */
export function buildAvatarBeard({id,color='#21191a',low=false,dimensions}={}){
  if(!id||id==='original'||id==='clean')return null;
  const p=[],c=new T.Color(color),thick=id==='full-beard'?.125:id==='short-beard'?.095:id.includes('stubble')?.035:.061;
  if(!['mustache','goatee'].includes(id)) {
    strand(p,[[-.72,-.30,.57],[-.62,-.56,.69],[-.37,-.79,.63],[0,-.86,.58],
      [.37,-.79,.63],[.62,-.56,.69],[.72,-.30,.57]],thick,low,c);
  }
  if(!['chin-strap','stubble','designer-stubble'].includes(id)) {
    if(id!=='mustache') bead(p,[0,-.78,.75],[.225,thick*1.08,.102],low,c);
    for(const side of [-1,1])strand(p,[[0,-.37,.94],[side*.15,-.38,.955],[side*.32,-.43,.876]],thick*.47,low,c);
  }
  if(!p.length)return null;
  const mesh=new T.Mesh(merge(p).scale(...metrics(dimensions)),material());
  mesh.name='avatar-groom-beard-'+id;
  return mesh;
}

const zig=(rows)=>rows.map(([x,y])=>[x,y]);
const STENCILS=Object.freeze({
  'north-star':[zig([[0,-1],[.17,-.17],[.83,0],[.17,.17],[0,1],[-.17,.17],[-.83,0],[-.17,-.17],[0,-1]])],
  'signal-band':[zig([[-1,0],[-.66,0],[-.42,.45],[-.22,-.45],[.05,.63],[.27,-.38],[.47,0],[1,0]]),
    zig([[-.9,-.70],[-.28,-.70],[.18,-.70],[.9,-.70]])],
  'stackhouse-rays':[zig([[-.92,-.44],[0,.48],[.92,-.44]]),zig([[-.67,-.52],[0,.13],[.67,-.52]]),
    zig([[-.41,-.58],[0,-.18],[.41,-.58]]),zig([[-.57,.16],[-.86,.55]]),zig([[.57,.16],[.86,.55]])],
  'laurel-line':[zig([[-.88,.61],[-.68,-.12],[-.36,-.66],[0,-.87],[.36,-.66],[.68,-.12],[.88,.61]]),
    ...[-1,1].flatMap(s=>[[[s*.64,-.12],[s*.97,-.11],[s*.88,.16]],[[s*.38,-.60],[s*.71,-.52],[s*.62,-.29]],
      [[s*.74,.27],[s*.98,.37],[s*.88,.57]]])],
  'uptown-crown':[zig([[-.82,-.40],[-.94,.62],[-.45,.15],[0,.81],[.45,.15],[.94,.62],[.82,-.40],[-.82,-.40]]),
    zig([[-.68,-.67],[.68,-.67]]),zig([[0,-.09],[-.15,-.24],[0,-.39],[.15,-.24],[0,-.09]])],
});
/** A small opaque ribbon mapped flush to the exposed skin, not floating text or a texture request. */
export function buildAvatarInk({id,placement,project,color='#222628'}={}){
  if(!Object.hasOwn(STENCILS,id)||typeof project!=='function')return null;
  const points=[];
  for(const stroke of STENCILS[id])for(let i=1;i<stroke.length;i++){
    const [ax,ay]=stroke[i-1],[bx,by]=stroke[i];
    const len=Math.hypot(bx-ax,by-ay);
    if(len<.001)continue;
    const px=-(by-ay)/len*.046,py=(bx-ax)/len*.046;
    // Subdivide to follow cylindrical/curved surfaces, even on long straight strokes.
    for(let k=0;k<3;k++){
      const u=k/3,v=(k+1)/3,x=ax+(bx-ax)*u,y=ay+(by-ay)*u,q=ax+(bx-ax)*v,r=ay+(by-ay)*v;
      const a=project(x-px,y-py),b=project(q-px,r-py),c=project(q+px,r+py),d=project(x+px,y+py);
      points.push(...a,...b,...c,...a,...c,...d);
    }
  }
  const geom=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3));
  geom.computeVertexNormals();
  const mesh=new T.Mesh(geom,new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.93,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  mesh.name='avatar-ink-'+placement+'-'+id;
  return mesh;
}
