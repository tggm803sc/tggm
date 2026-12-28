import * as THREE from 'three';
/** Local image geometry, not neural inference. Inputs are bounded RGBA maps. */
export function pixels(rgba,width,height){if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>2048||height>2048||rgba.length!==width*height*4)throw Error('Invalid image pixels');return {rgba,width,height};}
function sample(p,u,v){const x=Math.max(0,Math.min(p.width-1,Math.floor(u*p.width))),y=Math.max(0,Math.min(p.height-1,Math.floor(v*p.height)));return p.rgba.subarray((y*p.width+x)*4,(y*p.width+x)*4+4);}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
/** Watertight relief slab; coordinates are metres and front faces +Z. */
export function relief(p,{resolution=48,depth=.22,width=1,invert=false}={}){
 const n=clamp(Math.round(resolution),8,96),w=clamp(width,.1,5),h=w*p.height/p.width;
 const d=clamp(depth,.025,1),pos=[],uv=[],idx=[],row=n+1,layer=row*row;
 for(let z=0;z<2;z++)for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
  const u=i/n,v=j/n,c=sample(p,u,1-v),l=(c[0]*.2126+c[1]*.7152+c[2]*.0722)/255;
  pos.push((u-.5)*w,(v-.5)*h,z===0?d*(.15+.85*(invert?1-l:l)):0);uv.push(u,v);
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*row+i,b=a+1,c=a+row+1,e=a+row;idx.push(a,b,c,a,c,e,layer+a,layer+c,layer+b,layer+a,layer+e,layer+c);}
 const loop=[];for(let i=0;i<n;i++)loop.push(i);for(let j=0;j<n;j++)loop.push(j*row+n);for(let i=n;i>0;i--)loop.push(n*row+i);for(let j=n;j>0;j--)loop.push(j*row);
 for(let i=0;i<loop.length;i++){let a=loop[i],b=loop[(i+1)%loop.length];idx.push(a,layer+a,layer+b,a,layer+b,b);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingBox();return g;
}
/** Orthographic silhouette intersection. Transparent backgrounds are required.
 * Result is a conservative shape envelope, not inferred anatomy or hidden detail. */
export function visualHull(front,side,back=null,{resolution=32,width=1,depth=.65}={}){
 const n=clamp(Math.round(resolution),12,48),w=clamp(width,.1,5),d=clamp(depth,.05,5),h=w*front.height/front.width,occ=new Uint8Array(n*n*n);
 const at=(x,y,z)=>x>=0&&y>=0&&z>=0&&x<n&&y<n&&z<n?occ[(z*n+y)*n+x]:0;
 const mask=(p,u,v)=>sample(p,u,v)[3]>=128;
 let occupied=0;for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
 const u=(x+.5)/n,v=1-(y+.5)/n,s=(z+.5)/n;
 if(mask(front,u,v)&&mask(side,1-s,v)&&(!back||mask(back,1-u,v))){occ[(z*n+y)*n+x]=1;occupied++;}
 }
 if(!occupied)throw Error('No overlapping silhouettes. Align the views and use transparent PNG backgrounds.');
 const dirs=[[-1,0,0,[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]],[1,0,0,[[1,0,1],[1,0,0],[1,1,0],[1,1,1]]],[0,-1,0,[[0,0,1],[0,0,0],[1,0,0],[1,0,1]]],[0,1,0,[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]],[0,0,-1,[[1,0,0],[0,0,0],[0,1,0],[1,1,0]]],[0,0,1,[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]]];
 const pos=[],colors=[];let linear=new THREE.Color();
 for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(at(x,y,z)){
 for(const [dx,dy,dz,corners] of dirs){if(at(x+dx,y+dy,z+dz))continue;const v=1-(y+.5)/n;const color=dx?sample(side,1-(z+.5)/n,v):dz<0&&back?sample(back,1-(x+.5)/n,v):sample(front,(x+.5)/n,v);
 linear.setRGB(color[0]/255,color[1]/255,color[2]/255,THREE.SRGBColorSpace);
 for(const j of [0,1,2,0,2,3]){const a=corners[j];pos.push(((x+a[0])/n-.5)*w,((y+a[1])/n-.5)*h,((z+a[2])/n-.5)*d);colors.push(linear.r,linear.g,linear.b);}
 }}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();g.computeBoundingBox();return g;
}
export function buildProp(text='speaker',color='#9e774a'){
 const root=new THREE.Group(),material=new THREE.MeshStandardMaterial({color,roughness:.54}),dark=new THREE.MeshStandardMaterial({color:0x202326,roughness:.69}),steel=new THREE.MeshStandardMaterial({color:0xaaaaaa,metalness:.7,roughness:.35});
 const add=(geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);root.add(m);return m;},box=(w,h,d,x,y,z,mat=material)=>add(new THREE.BoxGeometry(w,h,d),mat,x,y,z);
 const t=text.toLowerCase();
 if(/speaker|monitor/.test(t)){box(.56,.78,.42,0,.39,0);for(const [r,y] of [[.19,.25],[.085,.60]]){let m=add(new THREE.CylinderGeometry(r,r,.04,32),dark,0,y,.225);m.rotation.x=Math.PI/2;add(new THREE.SphereGeometry(r*.45,24,16),steel,0,y,.25).scale.z=.3;}}
 else if(/table|desk/.test(t)){box(1.4,.09,.65,0,.78,0);for(const x of [-.60,.60])for(const z of [-.25,.25])box(.08,.72,.08,x,.36,z,dark);}
 else if(/microphone|mic\b/.test(t)){add(new THREE.CylinderGeometry(.14,.18,.05,32),dark,0,.025,0);add(new THREE.CylinderGeometry(.018,.018,.65,16),steel,0,.35,0);add(new THREE.CapsuleGeometry(.06,.14,8,24),steel,0,.78,0);}
 else if(/bottle|vase/.test(t)){let points=[new THREE.Vector2(0,0),new THREE.Vector2(.13,0),new THREE.Vector2(.16,.04),new THREE.Vector2(.16,.45),new THREE.Vector2(.055,.57),new THREE.Vector2(.055,.70),new THREE.Vector2(0,.70)];add(new THREE.LatheGeometry(points,48),material,0,0,0);}
 else if(/building|house/.test(t)){box(1.4,.8,1,0,.40,0);let roof=add(new THREE.CylinderGeometry(0,.95,.48,4),dark,0,1.025,0);roof.rotation.y=Math.PI/4;box(.23,.44,.02,0,.22,.51,dark);for(const x of [-.42,.42])box(.24,.24,.02,x,.55,.51,steel);}
 else throw Error('Choose a supported prop: speaker, desk, microphone, bottle or building.');
 root.name='TGG_Original_Prop';return root;
}
export function meshStats(root){let meshes=0,triangles=0,vertices=0,uvMeshes=0;root.traverse(o=>{if(!o.isMesh)return;meshes++;const g=o.geometry,n=g.attributes.position?.count||0;vertices+=n;triangles+=(g.index?.count||n)/3;if(g.attributes.uv)uvMeshes++;});return {meshes,triangles,vertices,uvMeshes};}
