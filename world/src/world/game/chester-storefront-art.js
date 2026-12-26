/** Original TGG masonry and shop fitting art. No imported assets or collision changes. */
import * as T from 'three';
import {material,box} from './meshes.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const supported=new Set(['chester-counter','eastside-hardware']);
export const hasStorefrontArt=id=>supported.has(id);
const hash=(x,y)=>((Math.imul(x+13,73856093)^Math.imul(y+31,19349663))>>>0)%101/100;
// Two rows per repeating tile. Physical repeat is 0.52 x 0.18 metres.
export function masonryMaps(id){
 const w=128,h=64,rgba=new Uint8Array(w*h*4),bump=new Uint8Array(w*h*4);
 const base=id==='eastside-hardware'?[151,112,80]:[162,94,70];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const row=Math.floor(y/32),xx=(x+(row%2)*32)%64,yy=y%32,i=(y*w+x)*4;
  const grout=xx<3||yy<3,brick=Math.floor((x+row*32)/64),gain=.88+hash(brick,row)*.19;
  const noise=(hash(x,y)-.5)*15;
  for(let c=0;c<3;c++){rgba[i+c]=grout?[164,154,135][c]:Math.max(0,Math.min(255,Math.round(base[c]*gain+noise)));bump[i+c]=grout?67:Math.round(188+noise);}
  rgba[i+3]=bump[i+3]=255;
 }
 function texture(data,color=false){const t=new T.DataTexture(data,w,h,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;if(color)t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return t;}
 return {map:texture(rgba,true),bumpMap:texture(bump),bumpScale:.015};
}
export function applyMasonryScale(geometry,w,h,d){
 const uv=geometry.attributes.uv;
 // BoxGeometry default order +X,-X,+Y,-Y,+Z,-Z. Four unique vertices per face.
 for(let face=0;face<6;face++)for(let v=0;v<4;v++){
  const i=face*4+v;
  const sx=face<2?d:w,sy=face===2||face===3?d:h;
  uv.setXY(i,uv.getX(i)*sx/.52,uv.getY(i)*sy/.18);
 }
 uv.needsUpdate=true;
}
// All detailed pieces are restricted to the existing wall, roof, or furniture
// envelope. The one small visual-only facade batch has no new solids and no light.
export function addStorefrontArt(root,row,site){
 if(!supported.has(row.id))return null;
 const hardware=row.id==='eastside-hardware',front=site.minZ,back=site.maxZ,x=row.x;
 const art=new T.MeshStandardMaterial({vertexColors:true,roughness:.67,metalness:.08});
 const pieces=[];
 function piece(name,w,h,d,xx,yy,zz,color){
  const g=new T.BoxGeometry(w,h,d).translate(xx,yy,zz);
  const c=new T.Color(color),colors=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b;}
  g.setAttribute('color',new T.BufferAttribute(colors,3));pieces.push({name,g});
 }
 const trim=hardware?'#4a5049':'#e0c9a3',dark=hardware?'#37433e':'#573b36',metal=hardware?'#88918a':'#b9b5a6';
 const left=site.door.x-.925,right=site.door.x+.925;
 for(const [a,b] of [[site.minX,left],[right,site.maxX]]){
  const w=b-a,c=(a+b)/2;
  if(w<.1)continue;
  piece('sill-cap',w,.045,.14,c,.767,front,trim);
  piece('glazing-head',w,.052,.10,c,2.414,front,dark);
  piece('glazing-base',w,.055,.10,c,.817,front,dark);
  for(let i=1;i<Math.ceil(w/1.15);i++){
   const xx=a+w*i/Math.ceil(w/1.15);
   piece('glazing-mullion',.043,1.58,.10,xx,1.614,front,dark);
  }
  piece('glazing-transom',w,.041,.10,c,2.05,front,dark);
  piece('stone-plinth',w,.14,.175,c,.10,front,hardware?'#77766b':'#8e7a68');
 }
 // Fascia cornice fits within the original roof overhang and height.
 for(let side of [-1,1]){
  piece('roof-side-trim',.052,.055,row.d,x+side*(row.w/2+.10),3.19,row.z,trim);
  piece('roofline',row.w+.24,.055,.055,x,3.19,row.z+side*(row.d/2+.10),trim);
 }
 piece('cap-shadow',row.w,.07,.175,x,3.015,front,dark);
 // Shop-specific fixture detail stays on existing floor-blocking furniture.
 if(hardware){
  const counterZ=back-1.55;
  piece('counter-front',3.70,.15,.025,x,.86,counterZ-.332,metal);
  piece('counter-toekick',3.70,.12,.025,x,.10,counterZ-.332,dark);
  for(let s of [-1,1]){
   const shelfX=x+s*3.55;
   for(let y of [.18,.82,1.46,1.72]){
    piece('steel-shelf-rail',.055,.035,2.85,shelfX-s*.347,y,row.z+.25,metal);
   }
   for(let i=0;i<3;i++)for(let j=0;j<2;j++){
    // label faces just inside the existing shelf collider.
    piece('stock-label',.018,.10,.24,shelfX-s*.366,.47+j*.65,row.z-.63+i*.73,
      (i+j)%2?'#f0d4a1':'#d5d9c1');
   }
  }
 }else{
  const counterZ=back-1.62;
  piece('counter-chrome-band',4.06,.075,.025,x,.91,counterZ-.419,metal);
  piece('counter-toekick',4.06,.12,.025,x,.10,counterZ-.419,dark);
  for(let i=0;i<8;i++)piece('counter-rib',.025,.61,.025,x-1.75+i*.5,.45,counterZ-.421,trim);
  for(let s of [-1,1]){
   const boothX=x+s*4.05;
   piece('booth-upholstery-edge',.024,.25,2.52,boothX-s*.49,.61,row.z+.2,'#9b5042');
   for(let i=0;i<4;i++)piece('booth-stitch',.024,.024,.12,boothX-s*.49,.68,row.z-.83+i*.63,'#dfc6ac');
  }
 }
 const geometry=mergeGeometries(pieces.map(p=>p.g));pieces.forEach(p=>p.g.dispose());
 const mesh=new T.Mesh(geometry,art);mesh.name=row.id+'-storefront-art';
 mesh.userData.artReceipt={version:1,original:true,pieceCount:pieces.length,drawCalls:1,triangles:geometry.index.count/3,details:[...new Set(pieces.map(p=>p.name))]};
 root.add(mesh);return mesh;
}
