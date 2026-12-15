import { safeFilename, verifyAccessAssertion } from "./security.mjs";

const DEFAULT_UPLOAD_BYTES = 25 * 1024 * 1024;
const HARD_UPLOAD_BYTES = 48 * 1024 * 1024;
const BUILD_SHA = /^[a-f0-9]{40}$/;
function uploadLimit(env) {
  const desired=Number(env.TGG_ARTIFACT_MAX_BYTES ?? DEFAULT_UPLOAD_BYTES);
  return Number.isSafeInteger(desired)&&desired>0 ? Math.min(desired,HARD_UPLOAD_BYTES) : DEFAULT_UPLOAD_BYTES;
}
export async function readPrivateArtifactBody(body,length,max) {
  if(!Number.isSafeInteger(length)||length<=0||length>max)throw Error("upload_size_invalid");
  const reader=body.getReader(), bytes=new Uint8Array(length);
  let written=0;
  try{
    for(;;){
      const next=await reader.read();
      if(next.done)break;
      if(next.value.byteLength>length-written){
        void reader.cancel("content_length_mismatch").catch(()=>{});
        throw Error("content_length_mismatch");
      }
      bytes.set(next.value,written);
      written+=next.value.byteLength;
    }
    if(written!==length)throw Error("content_length_mismatch");
    return bytes;
  }finally{reader.releaseLock();}
}

const HEX_SHA256 = /^[a-f0-9]{64}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}

function corsHeaders(request, env) {
  const origin = request.headers.get("origin");
  const allowed = String(env.ALLOWED_ORIGIN ?? "").trim();
  if (origin && allowed && origin !== allowed) return null;
  if (origin && !allowed) return null;
  return origin ? {
    "access-control-allow-origin": allowed,
    "access-control-allow-methods": "GET, HEAD, POST, OPTIONS",
    "access-control-allow-headers": "authorization, content-type, x-tgg-filename, x-content-sha256, x-tgg-build-sha",
    "access-control-expose-headers": "content-length, x-tgg-sha256, x-tgg-build-sha",
    "vary": "Origin"
  } : {};
}

async function audit(env, event) {
  const key = "audit/" + new Date().toISOString().slice(0, 10) + "/" + crypto.randomUUID() + ".json";
  await env.ARTIFACTS.put(key, JSON.stringify({ ...event, recordedAt: new Date().toISOString() }), {
    httpMetadata: { contentType: "application/json" }
  });
}

async function authenticate(request, env) {
  return verifyAccessAssertion(request.headers.get("cf-access-jwt-assertion"), env);
}

async function upload(request, env, actor) {
  const length = Number(request.headers.get("content-length"));
  const max=uploadLimit(env);
  if (!Number.isSafeInteger(length) || length <= 0 || length > max) {
    return json({ ok: false, error: "upload_size_invalid", maxBytes: max }, 413);
  }
  const filename = safeFilename(request.headers.get("x-tgg-filename"));
  const expected = String(request.headers.get("x-content-sha256") ?? "").toLowerCase();
  if (!HEX_SHA256.test(expected)) return json({ ok: false, error: "sha256_header_required" }, 400);
  if (!request.body) return json({ ok: false, error: "upload_body_required" }, 400);

  const build=String(request.headers.get("x-tgg-build-sha") ?? "").toLowerCase();
  if(build&&!BUILD_SHA.test(build))return json({ok:false,error:"invalid_build_sha"},400);
  let bytes;
  try{bytes=await readPrivateArtifactBody(request.body,length,max);}
  catch{return json({ok:false,error:"content_length_mismatch"},400);}
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const actual = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (actual !== expected) return json({ ok: false, error: "sha256_mismatch" }, 422);

  const id = crypto.randomUUID();
  const key = "artifacts/" + id + "/" + filename;
  await env.ARTIFACTS.put(key, bytes, {
    httpMetadata: { contentType: "application/octet-stream" },
    customMetadata: { id, filename, sha256: actual, bytes: String(length), uploadedBy: actor.email, ...(build?{build}:{}) }
  });
  try {
    await audit(env, { action: "artifact.upload", artifactId: id, key, sha256: actual, bytes: length, actor: actor.email });
  } catch {
    await env.ARTIFACTS.delete(key).catch(() => {});
    return json({ ok: false, error: "audit_persistence_failed" }, 503);
  }
  return json({ ok: true, artifact: { id, filename, key, bytes: length, sha256: actual, build:build||null,
    access:"private", downloadPath:"/v1/artifacts/"+id+"/"+encodeURIComponent(filename) } }, 201);
}

async function listArtifacts(env, cors) {
  const result = await env.ARTIFACTS.list({ prefix: "artifacts/", limit: 50, include: ["customMetadata"] });
  const objects = result.objects.map((object) => ({
    key: object.key,
    size: object.size,
    uploaded: object.uploaded?.toISOString?.() ?? null,
    sha256: object.customMetadata?.sha256 ?? null,
    filename: object.customMetadata?.filename ?? object.key.split("/").pop()
  }));
  return json({ ok: true, artifacts: objects, truncated: result.truncated, cursor: result.cursor ?? null }, 200, cors);
}

async function download(url, env, cors, method) {
  const route=/^\/v1\/artifacts\/([a-f0-9-]+)\/([^/]+)$/i.exec(url.pathname);
  const id=route?.[1];
  if(!UUID.test(id ?? ""))return json({ok:false,error:"artifact_not_found"},404,cors);
  let filename;
  try{filename=decodeURIComponent(route[2]);}catch{return json({ok:false,error:"artifact_not_found"},404,cors);}
  if(safeFilename(filename)!==filename)return json({ok:false,error:"artifact_not_found"},404,cors);
  const key="artifacts/"+id+"/"+filename;
  const object=method==="HEAD"?await env.ARTIFACTS.head(key):await env.ARTIFACTS.get(key);
  if(!object)return json({ok:false,error:"artifact_not_found"},404,cors);
  const meta=object.customMetadata??{};
  if(!HEX_SHA256.test(meta.sha256??"")||meta.filename!==filename||meta.id!==id||
     String(object.size)!==meta.bytes||meta.build&&!BUILD_SHA.test(meta.build)) {
    if(object.body)void object.body.cancel().catch(()=>{});
    return json({ok:false,error:"artifact_receipt_invalid"},409,cors);
  }
  return new Response(method==="HEAD"?null:object.body, {
    headers: {
      "content-type": "application/octet-stream",
      "content-length": String(object.size),
      "content-disposition": 'attachment; filename="' + filename + '"',
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "x-tgg-sha256": meta.sha256,
      ...(meta.build?{"x-tgg-build-sha":meta.build}:{}),
      ...cors
    }
  });
}

export function createCloudArtifactRelay({verify=authenticate}={}) {
return {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);
    if (cors === null) return json({ ok: false, error: "origin_not_allowed" }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    if (url.pathname === "/health" && request.method === "GET") {
      return json({
        ok: true,
        service: "tgg-cloud-relay",
        storageConfigured: Boolean(env.ARTIFACTS),
        accessConfigured: Boolean(env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD && env.ALLOWED_EMAILS)
      }, 200, cors);
    }

    if (!url.pathname.startsWith("/v1/")) return json({ ok: false, error: "not_found" }, 404, cors);
    let actor;
    try {
      actor = await verify(request, env);
    } catch {
      return json({ ok: false, error: "access_denied" }, 401, cors);
    }

    if (url.pathname === "/v1/identity" && request.method === "GET") {
      return json({ ok: true, identity: { email: actor.email, subject: actor.subject } }, 200, cors);
    }
    if (url.pathname === "/v1/artifacts" && request.method === "GET") return listArtifacts(env, cors);
    if (url.pathname === "/v1/artifacts" && request.method === "POST") {
      const response = await upload(request, env, actor);
      return new Response(response.body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
    }
    if (url.pathname.startsWith("/v1/artifacts/") && ["GET","HEAD"].includes(request.method)) return download(url, env, cors, request.method);
    return json({ ok: false, error: "method_or_route_not_allowed" }, 405, cors);
  }
};
}
export default createCloudArtifactRelay();
