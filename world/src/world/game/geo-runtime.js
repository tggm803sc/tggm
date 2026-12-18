import * as THREE from 'three';
import {planGeoTiles,GEO_QUALITY} from './geo-streaming.js';
import {createGeoScene} from './geo-renderer.js';
// loadTile supplies licensed, projected geographic data for one tile.
// Synchronous adapter; callers must supply preloaded data and clip features to tile bounds.
export function createGeoRuntime({loadTile,quality='desktop'}){
 if(typeof loadTile!=='function'||!GEO_QUALITY[quality])throw Error('Invalid geographic runtime options');
 const root=new THREE.Group(),resident=new Map();root.name='geographic-streaming-root';
 function update(x,z){
 const plan=planGeoTiles({x,z,...GEO_QUALITY[quality],resident:[...resident.keys()]});
 for(const id of plan.unload){const mesh=resident.get(id);root.remove(mesh);mesh.userData.dispose();resident.delete(id);}
 const missing=[];
 for(const tile of plan.load){const data=loadTile(tile);if(!data){missing.push(tile.id);continue;}const mesh=createGeoScene(data);mesh.name='geo-tile:'+tile.id;root.add(mesh);resident.set(tile.id,mesh);}
 return {center:plan.center,resident:[...resident.keys()],missing};
 }
 function dispose(){for(const mesh of resident.values()){root.remove(mesh);mesh.userData.dispose();}resident.clear();}
 return {root,update,dispose};
}
