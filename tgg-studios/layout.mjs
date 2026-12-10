// Proposed production blockout, independent of existing game geometry.
export const apartmentLayout={width:10,depth:7,items:[
{id:'sofa',x:0.4,z:0.4,w:2.6,d:0.9,h:0.85},
{id:'coffee-table',x:1,z:2,w:1.2,d:0.65,h:0.45},
{id:'bed',x:7,z:0.4,w:2,d:2.1,h:0.6},
{id:'kitchen-counter',x:0.3,z:5.8,w:3,d:0.65,h:0.9},
{id:'bath-fixture',x:8.6,z:5,w:0.8,d:1.5,h:0.7}
],partitions:[
{id:'wall-bedroom-north',x:6,z:0,w:.12,d:1.2,h:2.7},
{id:'wall-bedroom-south',x:6,z:2.4,w:.12,d:1.1,h:2.7},
{id:'wall-bedroom-end',x:6,z:3.5,w:4,d:.12,h:2.7},
{id:'wall-bath-upper',x:7,z:4.6,w:3,d:.12,h:2.7},
{id:'wall-bath-side',x:7,z:5.8,w:.12,d:1.2,h:2.7}
],route:[[5,6.5],[5,3.5],[4,3.5],[4,1.5]]};
export function validateLayout(layout,radius=0.42){
 const errors=[];
 if(!Number.isFinite(radius)||radius<=0)throw Error('Invalid radius');
 const {width,depth,route}=layout;const items=[...layout.items,...(layout.partitions??[])];
 if(!Number.isFinite(width)||!Number.isFinite(depth)||width<=0||depth<=0)throw Error('Invalid dimensions');
 const ids=new Set();
 for(const a of items){
 if(ids.has(a.id))errors.push('duplicate:'+a.id);ids.add(a.id);
 if(![a.x,a.z,a.w,a.d,a.h].every(Number.isFinite)||a.w<=0||a.d<=0||a.h<=0||a.x<0||a.z<0||a.x+a.w>width||a.z+a.d>depth)errors.push('bounds:'+a.id);
 }
 for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){const a=items[i],b=items[j];if(a.x<b.x+b.w-1e-8&&b.x<a.x+a.w-1e-8&&a.z<b.z+b.d-1e-8&&b.z<a.z+a.d-1e-8)errors.push('overlap:'+a.id+':'+b.id)}
 if(route.length<2||route.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)))throw Error('Invalid route');
 for(let i=1;i<route.length;i++){
 const [x,z]=route[i-1],[u,v]=route[i];
 if(x!==u&&z!==v){errors.push('nonorthogonal:'+i);continue}
 const l=Math.min(x,u)-radius,r=Math.max(x,u)+radius,t=Math.min(z,v)-radius,b=Math.max(z,v)+radius;
 if(l<0||t<0||r>width||b>depth)errors.push('route-bounds:'+i);
 for(const a of items)if(l<a.x+a.w&&r>a.x&&t<a.z+a.d&&b>a.z)errors.push('route-blocked:'+a.id);
 }
 return [...new Set(errors)];
}

export const roomRoutes={
 living:[[5,6.5],[5,3.5],[4,3.5],[4,1.5]],
 bedroom:[[5,6.5],[5,1.8],[6.55,1.8]],
 kitchen:[[5,6.5],[5,5.2],[2,5.2]],
 bathroom:[[5,6.5],[5,5.25],[8,5.25]]
};
export function validateRoomRoutes(layout=apartmentLayout){
 return Object.fromEntries(Object.entries(roomRoutes).map(([name,route])=>[name,validateLayout({...layout,route})]));
}
