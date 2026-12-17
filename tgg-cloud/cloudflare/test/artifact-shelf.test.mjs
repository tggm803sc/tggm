import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import worker, { uploadLimit } from "../src/index.mjs";

test("keeps the existing default, allows a bounded owner-configured cap and rejects invalid configuration", () => {
  assert.equal(uploadLimit({}),25*1024**2);
  assert.equal(uploadLimit({MAX_UPLOAD_BYTES:"50331648"}),48*1024**2);
  assert.equal(uploadLimit({MAX_UPLOAD_BYTES:"50331649"}),null);
  assert.equal(uploadLimit({MAX_UPLOAD_BYTES:"Infinity"}),null);
});
test("the same private path verifies headers before download, and rejects invalid uploads", async t => {
  const files=new Map(), calls={head:0,get:0};
  const env={ACCESS_TEAM_DOMAIN:"access.example.test",ACCESS_AUD:"fixture",ALLOWED_EMAILS:"owner@example.test",
    ALLOWED_ORIGIN:"https://cloud.example.test",MAX_UPLOAD_BYTES:"16",
    ARTIFACTS:{
      put:async(key,body,meta)=>files.set(key,{body:typeof body==="string"?Buffer.from(body):body.slice(),size:typeof body==="string"?Buffer.byteLength(body):body.length,customMetadata:meta.customMetadata}),
      delete:async key=>files.delete(key),
      head:async key=>{calls.head++;const r=files.get(key);return r?{size:r.size,customMetadata:r.customMetadata}:null;},
      get:async key=>{calls.get++;return files.get(key)??null;},
      list:async({prefix})=>({objects:[...files].filter(([key])=>key.startsWith(prefix)).map(([key,o])=>({key,...o}))})
    }};
  const {publicKey,privateKey}=generateKeyPairSync("rsa",{modulusLength:2048});
  const kid="tgg-shelf-fixture";
  const enc=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
  const prefix=enc({alg:"RS256",kid})+"."+enc({iss:"https://access.example.test",aud:"fixture",sub:"fixture",email:"owner@example.test",exp:Math.floor(Date.now()/1000)+60});
  const token=prefix+"."+sign("sha256",Buffer.from(prefix),privateKey).toString("base64url");
  t.mock.method(globalThis,"fetch",async()=>Response.json({keys:[{...publicKey.export({format:"jwk"}),kid}]}));
  const call=(path,{method="GET",headers={},body,authorized=true}={})=>worker.fetch(new Request("https://cloud.example.test"+path,{method,headers:{
    ...(authorized?{"cf-access-jwt-assertion":token}:{}),origin:"https://cloud.example.test",...headers},body}),env);
  const bytes=Buffer.from("offline test");
  const expected=createHash("sha256").update(bytes).digest("hex");
  const upload=(headers,body=bytes)=>call("/v1/artifacts",{method:"POST",headers:{
    "x-tgg-filename":"test.apk","x-content-sha256":expected,"content-length":String(bytes.length),...headers},body});
  assert.equal((await upload({"content-length":"17"})).status,413);
  assert.equal((await upload({"content-length":"4"})).status,400);
  assert.equal((await upload({"x-content-sha256":"0".repeat(64)})).status,422);
  assert.equal(files.size,0);
  const stored=await upload({});
  assert.equal(stored.status,201);
  const {artifact}=await stored.json();
  assert.match(artifact.downloadPath,/^\/v1\/artifacts\/.+\/test\.apk$/);
  assert.equal((await call(artifact.downloadPath,{method:"HEAD",authorized:false})).status,401);
  assert.equal((await call(artifact.downloadPath,{authorized:false})).status,401);
  const head=await call(artifact.downloadPath,{method:"HEAD"});
  assert.equal(head.status,200);
  assert.equal(head.headers.get("x-tgg-sha256"),expected);
  assert.equal(head.headers.get("content-length"),String(bytes.length));
  assert.match(head.headers.get("access-control-expose-headers"),/x-tgg-sha256/);
  assert.equal(await head.text(),"");
  assert.deepEqual(calls,{head:1,get:0});
  assert.equal((await call(artifact.downloadPath+"/unexpected")).status,404);
  const got=await call(artifact.downloadPath);
  assert.equal(got.headers.get("cache-control"),"private, no-store");
  assert.deepEqual(Buffer.from(await got.arrayBuffer()),bytes);
  let {artifacts}=await (await call("/v1/artifacts")).json();
  assert.equal(artifacts[0].downloadPath,artifact.downloadPath);
  delete files.get(artifact.key).customMetadata.sha256;
  assert.equal((await call(artifact.downloadPath,{method:"HEAD"})).status,409);
});
