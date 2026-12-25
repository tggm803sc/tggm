import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { createHash, webcrypto } from "node:crypto";
import { SKYDRIVE_JS } from "../src/skydrive.mjs";

class Element {
  constructor(){this.textContent="";this.children=[];this.handlers={};this.files=[];this.checked=false;this.disabled=false;this.value="";}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  addEventListener(name,handler){this.handlers[name]=handler;}
  remove(){}
}
test("UI asks explicit file consent and rejects tampered download before save", async()=>{
  const keys=["identity","limit","file","consent","upload","refresh","status","files","count"];
  const nodes=Object.fromEntries(keys.map(k=>[k,new Element()]));
  const file=Buffer.from("synthetic QA proof");const digest=createHash("sha256").update(file).digest("hex");
  const path="/v1/artifacts/12345678-1234-4234-9234-123456789abc/test.txt";
  let uploaded=false, corrupted=false, writes=0, downloads=0;
  const document={getElementById:id=>nodes[id],body:new Element(),createElement:tag=>Object.assign(new Element(),tag==="a"?{click(){downloads++;}}:{})};
  const fetch=async(url,opts={})=>{
    if(url==="/v1/identity")return Response.json({ok:true,identity:{email:"owner@example.test"}});
    if(url==="/health")return Response.json({accessConfigured:true,storageConfigured:true,uploadLimitBytes:1024});
    if(url==="/v1/artifacts"&&opts.method==="POST"){
      writes++;assert.equal(opts.headers["x-content-sha256"],digest);uploaded=true;
      return Response.json({ok:true,artifact:{sha256:digest,bytes:file.length,downloadPath:path}});
    }
    if(url==="/v1/artifacts")return Response.json({ok:true,artifacts:uploaded?[{downloadPath:path,sha256:digest,size:file.length,filename:"test.txt"}]:[]});
    if(url===path){
      const headers={"x-tgg-sha256":digest,"content-length":String(file.length)};
      return new Response(opts.method==="HEAD"?null:corrupted?Buffer.alloc(file.length):file,{headers});
    }
    throw Error("Unexpected route "+url);
  };
  const vmContext={document,fetch,crypto:webcrypto,Uint8Array,Blob,URL:{createObjectURL:()=>"blob:fixture",revokeObjectURL(){}},setTimeout:()=>0};
  vm.runInNewContext(SKYDRIVE_JS,vmContext);
  for(let i=0;i<100&&nodes.status.textContent!=="Ready.";i++)await new Promise(r=>setTimeout(r,2));
  assert.equal(nodes.status.textContent,"Ready.");
  nodes.file.files=[{size:file.length,name:"test.txt",arrayBuffer:async()=>file}];nodes.file.handlers.change();
  assert.equal(nodes.upload.disabled,true);
  await nodes.upload.handlers.click();assert.equal(writes,0);
  nodes.consent.checked=true;nodes.consent.handlers.change();
  assert.equal(nodes.upload.disabled,false);
  await nodes.upload.handlers.click();assert.equal(writes,1);
  assert.equal(nodes.status.textContent,"Upload and stored checksum verified.");
  assert.equal(nodes.consent.checked,false);
  const btn=nodes.files.children[0].children[1];
  corrupted=true;await btn.handlers.click();assert.equal(downloads,0);assert.match(nodes.status.textContent,/checksum mismatch/);
  corrupted=false;await btn.handlers.click();assert.equal(downloads,1);assert.match(nodes.status.textContent,/Checksum verified/);
});
