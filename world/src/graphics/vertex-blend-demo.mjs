import {createTransitionMesh,bakeFallback} from './vertex-blend.mjs';
// A valid glTF 2.0 binary for original 35-vertex transition mesh.
// Raw authoring GLB COLOR_0 contains RGBA weights. Generic viewers must use baked GLB.
export function makeVertexBlendGLB({fallback=false}={}){
 const mesh=createTransitionMesh(), baked=bakeFallback(mesh);
 const floats=(a)=>Buffer.from(Float32Array.from(a).buffer);
 const shorts=(a)=>Buffer.from(Uint16Array.from(a).buffer);
 const inputs=[floats(mesh.positions),floats(fallback?baked.normals:Array.from({length:35},()=>[0,1,0]).flat()),
  floats(fallback?baked.colors:mesh.weights),shorts(mesh.indices)];
 const bufferViews=[];let offset=0;for(let i=0;i<inputs.length;i++){
  bufferViews.push({buffer:0,byteOffset:offset,byteLength:inputs[i].length,target:i===3?34963:34962});
  offset+=inputs[i].length;
 }
 const bytes=Buffer.concat(inputs);
 const gltf={asset:{version:'2.0',generator:'TGG Vertex Blend Original'},scene:0,scenes:[{nodes:[0]}],
 nodes:[{mesh:0,name:'TGG sidewalk transition'}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},indices:3,material:0}]}],
 materials:[{name:'TGG single opaque surface',alphaMode:'OPAQUE',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:0.8}}],
 extras:{tgg_vertex_blend:{mode:fallback?'baked_linear_color':'rgba_weights',layers:['asphalt','concrete','soil','wear'],collision:'position_index_only'}},
 buffers:[{byteLength:bytes.length}],bufferViews,accessors:[
 {bufferView:0,componentType:5126,count:35,type:'VEC3',min:[-3,0,-2],max:[3,0,2]},
 {bufferView:1,componentType:5126,count:35,type:'VEC3'},
 {bufferView:2,componentType:5126,count:35,type:'VEC4'},
 {bufferView:3,componentType:5123,count:mesh.indices.length,type:'SCALAR'}]};
 let j=Buffer.from(JSON.stringify(gltf));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);
 const b=Buffer.concat([bytes,Buffer.alloc((4-bytes.length%4)%4)]);
 const h=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8);
 h.writeUInt32LE(0x46546c67,0);h.writeUInt32LE(2,4);h.writeUInt32LE(12+8+j.length+8+b.length,8);
 jh.writeUInt32LE(j.length,0);jh.writeUInt32LE(0x4e4f534a,4);
 bh.writeUInt32LE(b.length,0);bh.writeUInt32LE(0x004e4942,4);
 return Buffer.concat([h,jh,j,bh,b]);
}
