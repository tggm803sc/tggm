// Optional bridge for the existing TGG World Three.js scene.
// No registration, save access or world-level side effects.
export function createWorldCollideArena(THREE,scene){
 const group=new THREE.Group();group.name='TGG.WorldCollide.Arena';
 const materials=new Map(),geometries=[];const actors=new Map();
 const material=color=>{if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.75}));return materials.get(color);};
 const cube=(name,w,h,d,x,y,z,color,parent=group)=>{const geometry=new THREE.BoxGeometry(w,h,d);geometries.push(geometry);const m=new THREE.Mesh(geometry,material(color));m.name=name;m.position.set(x,y,z);parent.add(m);return m;};
 cube('platform',10.6,.65,10.6,0,-.4,0,0x101723);cube('mat',10.1,.12,10.1,0,-.04,0,0x40506a);
 for(const x of [-5,5])for(const z of [-5,5])cube('corner post',.25,1.75,.25,x,.86,z,0xd8a74c);
 for(const y of [.65,1.1,1.55]){for(const z of [-5,5])cube('rope',10,.055,.055,0,y,z,0xe7bc66);for(const x of [-5,5])cube('rope',.055,.055,10,x,y,0,0xe7bc66);}
 scene.add(group);
 function sync(frame){const seen=new Set();for(const a of frame.actors){if(!a.id||!Number.isFinite(a.x)||!Number.isFinite(a.z))continue;seen.add(a.id);let m=actors.get(a.id);if(!m){m=new THREE.Group();m.name='wrestler:'+a.id;cube('body',.72,1.22,.42,0,.85,0,0xb89b60,m);cube('head',.42,.42,.42,0,1.68,0,0xa77750,m);group.add(m);actors.set(a.id,m);}m.position.set(a.x/1000,0,a.z/1000);m.visible=!a.out;}for(const [id,m] of actors)if(!seen.has(id))m.visible=false;}
 return {group,sync,dispose(){scene.remove(group);for(const g of geometries)g.dispose();for(const m of materials.values())m.dispose();actors.clear();}};
}
