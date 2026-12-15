export function fixture({remote=false}={}){
 const meta={
  asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:36,...(remote?{uri:'https://example.invalid/model.bin'}:{})}],
  bufferViews:[{buffer:0,byteOffset:0,byteLength:36,target:34962}],
  accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]}],
 };
 const text=Buffer.from(JSON.stringify(meta)), json=Buffer.alloc(Math.ceil(text.length/4)*4,0x20);text.copy(json);
 const out=Buffer.alloc(28+json.length+36);
 out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);
 out.writeUInt32LE(json.length,12);out.writeUInt32LE(0x4e4f534a,16);json.copy(out,20);
 const end=20+json.length;out.writeUInt32LE(36,end);out.writeUInt32LE(0x004e4942,end+4);
 [0,0,0,1,0,0,0,1,0].forEach((n,i)=>out.writeFloatLE(n,end+8+i*4));return out;
}
