import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import worker from "../src/index.mjs";
import { SKYDRIVE_JS } from "../src/skydrive.mjs";

test("SkyDrive routes require the existing strict owner JWT and serve no-store CSP", async t=>{
  const domain="skydrive-fixture.example.test", origin="https://cloud.example.test";
  const {publicKey,privateKey}=generateKeyPairSync("rsa",{modulusLength:2048});
  const kid="skydrive-fixture";
  const enc=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
  const prefix=enc({alg:"RS256",kid})+"."+enc({iss:"https://"+domain,aud:"fixture",sub:"fixture",email:"owner@example.test",exp:Math.floor(Date.now()/1000)+60});
  const token=prefix+"."+sign("sha256",Buffer.from(prefix),privateKey).toString("base64url");
  t.mock.method(globalThis,"fetch",async()=>Response.json({keys:[{...publicKey.export({format:"jwk"}),kid}]}));
  const files=new Map();
  const env={ACCESS_TEAM_DOMAIN:domain,ACCESS_AUD:"fixture",ALLOWED_EMAILS:"owner@example.test",MAX_UPLOAD_BYTES:"16",ARTIFACTS:{put:async(k,b,m)=>files.set(k,{b,m}),delete:async k=>files.delete(k)}};
  const call=(path,{method="GET",tokenValue=token,originValue=origin,headers={},body}={})=>worker.fetch(new Request(origin+path,{method,headers:{origin:originValue,...(tokenValue?{"cf-access-jwt-assertion":tokenValue}:{}),...headers},body}),env);
  for(const path of ["/v1/skydrive","/v1/skydrive.js"]){
    assert.equal((await call(path,{tokenValue:null})).status,401);
    assert.equal((await call(path,{originValue:"https://evil.example.test"})).status,403);
    const res=await call(path);assert.equal(res.status,200);
    assert.equal(res.headers.get("cache-control"),"private, no-store");assert.match(res.headers.get("content-security-policy"),/frame-ancestors 'none'/);
  }
  const html=await (await call("/v1/skydrive")).text();
  assert.match(html,/TGG SkyDrive/);assert.match(html,/type="file"/);assert.match(html,/id="upload" disabled/);assert.doesNotMatch(html,/webkitdirectory/);
  assert.equal((await call("/v1/skydrive",{method:"POST"})).status,405);
  const bytes=Buffer.from("fixture");const sha=createHash("sha256").update(bytes).digest("hex");
  const upload=opts=>call("/v1/artifacts",{method:"POST",headers:{"x-tgg-filename":"fixture.txt","x-content-sha256":sha,"content-length":String(bytes.length)},body:bytes,...opts});
  assert.equal((await upload({originValue:"https://evil.example.test"})).status,403);
  assert.equal((await upload({tokenValue:null})).status,401);
  assert.equal(files.size,0);
  assert.equal((await upload({})).status,201);
  assert.equal([...files.keys()].filter(k=>k.startsWith("artifacts/")).length,1);
  // Static JS contains no credentials, direct filesystem API or arbitrary commands.
  assert.doesNotMatch(SKYDRIVE_JS,/localStorage|showDirectoryPicker|eval\(/);
  assert.match(SKYDRIVE_JS,/subtle\.digest/);
});
