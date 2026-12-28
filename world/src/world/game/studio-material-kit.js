/** Original offline PBR surfaces for the studio quality preset.
 * Authored deterministic noise, not photos from another game or a paid API. */
import * as THREE from 'three';

const clamp=(n,min=0,max=255)=>Math.max(min,Math.min(max,n));
function hash(x,y,seed){
  let n=Math.imul(x+4096+seed*163,374761393)^Math.imul(y+4096,668265263);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967295;
}
function noise(u,v,frequency,seed){
  const x=u*frequency,y=v*frequency,ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
  const s=fx*fx*(3-2*fx),t=fy*fy*(3-2*fy);
  const wrap=i=>(i%frequency+frequency)%frequency;
  const a=hash(wrap(ix),wrap(iy),seed),b=hash(wrap(ix+1),wrap(iy),seed),
    c=hash(wrap(ix),wrap(iy+1),seed),d=hash(wrap(ix+1),wrap(iy+1),seed);
  return (a+(b-a)*s)*(1-t)+(c+(d-c)*s)*t;
}
function texture(data,size,repeat,space){
  const map=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  if(space)map.colorSpace=space;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(...repeat);
  map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
  return map;
}
const SURFACES=Object.freeze({
  walnut:{rgb:[104,68,42],rough:.63,normal:.40,seed:7},
  graphite:{rgb:[43,47,48],rough:.68,normal:.21,seed:11},
  brushed:{rgb:[91,98,98],rough:.39,normal:.16,seed:17,metalness:.72},
  acoustic:{rgb:[36,42,43],rough:.93,normal:.48,seed:19},
  leather:{rgb:[71,49,37],rough:.56,normal:.43,seed:23},
  plaster:{rgb:[59,65,65],rough:.85,normal:.32,seed:29},
});
function sample(kind,u,v,x,y,size,s){
  const low=noise(u,v,8,s.seed)-.5, mid=noise(u,v,32,s.seed+1)-.5;
  const fine=hash(x,y,s.seed+2)-.5;
  let height=mid*.25+fine*.15,mark=low*12+mid*8+fine*5,rough=s.rough;
  if(kind==='walnut'||kind==='floor'){
    const warp=noise(u,v,8,s.seed+3)*.065+noise(u,v,16,s.seed+4)*.014;
    const grain=Math.sin((v+warp)*Math.PI*2*53)*.38+Math.sin((v+warp)*Math.PI*2*117)*.20;
    mark+=grain*15+low*10;height+=grain*.18;rough+=grain*.035;
    if(kind==='floor'){
      const rows=12,row=Math.floor(v*rows),offset=(row%4)*.25;
      const seamX=(u+offset)%0.5,seamY=(v*rows)%1;
      const seam=seamX<.006||seamX>.494||seamY<.022||seamY>.978;
      mark+=(hash(Math.floor((u+offset)*2),row,s.seed)-.5)*25;
      if(seam){mark-=20;height-=.36;rough+=.12;}
    }
  }else if(kind==='brushed'){
    const brush=(noise(u,v,64,s.seed+4)-.5)*.4+Math.sin(v*Math.PI*2*113)*.08;
    mark+=brush*9;height+=brush*.07;rough+=brush*.1;
  }else if(kind==='acoustic'){
    const weave=Math.sin(u*Math.PI*2*64)*Math.sin(v*Math.PI*2*64);
    mark+=weave*6;height+=weave*.27;rough+=.04;
  }else if(kind==='leather'){
    const wrinkle=Math.sin((u+noise(u,v,16,s.seed+2)*.027)*Math.PI*2*39)*
      Math.sin((v+noise(u,v,16,s.seed+4)*.027)*Math.PI*2*31);
    mark+=wrinkle*5;height+=wrinkle*.16;rough+=mid*.12;
  }
  return {mark,height,rough:Math.max(.12,Math.min(.98,rough+low*.08+fine*.025))};
}
export function studioSurface(kind,{mobile=false,repeat=[1,1]}={}){
  const s=kind==='floor'?{...SURFACES.walnut,rgb:[90,77,65],rough:.67,seed:31}:SURFACES[kind];
  if(!s)throw new RangeError('Unknown studio surface');
  const n=mobile?128:(kind==='floor'?512:256),count=n*n;
  const rgb=new Uint8Array(count*4),normal=new Uint8Array(count*4),roughness=new Uint8Array(count*4),heights=new Float32Array(count);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const a=y*n+x,i=a*4,p=sample(kind,x/n,y/n,x,y,n,s);heights[a]=p.height;
    for(let c=0;c<3;c++){rgb[i+c]=clamp(s.rgb[c]+p.mark);roughness[i+c]=Math.round(p.rough*255);}
    rgb[i+3]=roughness[i+3]=255;
  }
  const at=(x,y)=>heights[((y+n)%n)*n+((x+n)%n)];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const dx=(at(x+1,y)-at(x-1,y))*.45,dy=(at(x,y+1)-at(x,y-1))*.45;
    const length=Math.hypot(dx,dy,1),i=(y*n+x)*4;
    normal[i]=Math.round((.5-.5*dx/length)*255);
    normal[i+1]=Math.round((.5-.5*dy/length)*255);
    normal[i+2]=Math.round((.5+.5/length)*255);normal[i+3]=255;
  }
  return {map:texture(rgb,n,repeat,THREE.SRGBColorSpace),roughnessMap:texture(roughness,n,repeat),
    normalMap:texture(normal,n,repeat),normalScale:new THREE.Vector2(s.normal,s.normal),
    roughness:1,metalness:s.metalness||0};
}
export function studioMaterial(kind,options={}){
  return new THREE.MeshStandardMaterial({color:'#ffffff',...studioSurface(kind,options)});
}
export function finishStudioSurface(material,kind,options={}){
  Object.assign(material,studioSurface(kind,options));material.color.set('#ffffff');material.needsUpdate=true;
  return material;
}
/** Baked local occlusion for furniture bases on low profiles; real contact
 * shadows are expensive on a 3.6GB phone and this is a single tiny texture. */
export function studioContactTexture(){
  const n=64,bytes=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=(x+.5)/n*2-1,v=(y+.5)/n*2-1,d=Math.hypot(u,v);
    const a=Math.round(Math.max(0,1-d)**1.55*108),i=(y*n+x)*4;
    bytes[i]=bytes[i+1]=bytes[i+2]=0;bytes[i+3]=a;
  }
  const m=new THREE.DataTexture(bytes,n,n);m.magFilter=m.minFilter=THREE.LinearFilter;m.needsUpdate=true;return m;
}
