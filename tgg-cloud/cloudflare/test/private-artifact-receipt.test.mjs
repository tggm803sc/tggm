import test from "node:test";
import assert from "node:assert/strict";
import { createCloudArtifactRelay, readPrivateArtifactBody } from "../src/index.mjs";
const base="https://tgg.example.test", build="d".repeat(40);
const data=new TextEncoder().encode("ordinary test package");
const checksum=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),
  x=>x.toString(16).padStart(2,"0")).join("");
function setup(){
  const objects=new Map();
  const r2={
    async put(key,body,meta){
      const bytes=typeof body==="string"?new TextEncoder().encode(body):new Uint8Array(body);
      objects.set(key,{key,size:bytes.length,customMetadata:meta?.customMetadata,bytes});
    },
    async delete(key){objects.delete(key);},
    async head(key){return objects.get(key)??null;},
    async get(key){const x=objects.get(key);return x&&{...x,body:new Blob([x.bytes]).stream()};},
  };
  const relay=createCloudArtifactRelay({verify:async request=>{
    if(request.headers.get("x-fixture-verified")!=="yes")throw Error("not authenticated");
    return {email:"tester@example.test"};
  }});
  const run=(path,opts={})=>relay.fetch(new Request(base+path,opts),{ARTIFACTS:r2,ALLOWED_ORIGIN:base});
  return {objects,run};
}
async function put(run,override={}){
  return run("/v1/artifacts",{method:"POST",body:data,
    headers:{"x-fixture-verified":"yes","content-length":String(data.length),
      "x-tgg-filename":"preview.apk","x-content-sha256":await checksum(data),"x-tgg-build-sha":build,...override}});
}
test("upload yields a private stable link, signed build receipt, and identical bytes",async()=>{
  const {run}=setup();
  const upload=await put(run);
  assert.equal(upload.status,201);
  const {artifact}=await upload.json();
  assert.equal(artifact.access,"private");
  assert.match(artifact.downloadPath,/^\/v1\/artifacts\/[0-9a-f-]+\/preview\.apk$/);
  const head=await run(artifact.downloadPath,{method:"HEAD",headers:{"x-fixture-verified":"yes"}});
  assert.equal(head.status,200);
  assert.equal(head.headers.get("x-tgg-sha256"),await checksum(data));
  assert.equal(head.headers.get("x-tgg-build-sha"),build);
  assert.equal(head.headers.get("content-length"),String(data.length));
  assert.equal(await head.text(),"");
  const response=await run(artifact.downloadPath,{headers:{"x-fixture-verified":"yes"}});
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),data);
});
test("knowing a link never grants a download or receipt",async()=>{
  const {run}=setup();
  const {artifact}=await (await put(run)).json();
  for(const method of ["GET","HEAD"]){
    assert.equal((await run(artifact.downloadPath,{method})).status,401);
  }
  assert.equal((await run(artifact.downloadPath+"/suffix",{headers:{"x-fixture-verified":"yes"}})).status,404);
});
test("a mismatched digest, body length or malformed build reference is not stored",async()=>{
  const {run,objects}=setup();
  assert.equal((await put(run,{"x-content-sha256":"0".repeat(64)})).status,422);
  assert.equal((await put(run,{"content-length":String(data.length-1)})).status,400);
  assert.equal((await put(run,{"x-tgg-build-sha":"main"})).status,400);
  assert.equal(objects.size,0);
});
test("read boundary rejects a growing body and an invalid declared size",async()=>{
  await assert.rejects(readPrivateArtifactBody(new Blob([data]).stream(),data.length-1,100),/content_length_mismatch/);
  await assert.rejects(readPrivateArtifactBody(new Blob([data]).stream(),data.length,5),/upload_size_invalid/);
});
test("an inconsistent stored receipt fails closed",async()=>{
  const {run,objects}=setup();
  const {artifact}=await (await put(run)).json();
  objects.get(artifact.key).customMetadata.bytes="1";
  const r=await run(artifact.downloadPath,{method:"HEAD",headers:{"x-fixture-verified":"yes"}});
  assert.equal(r.status,409);
});
