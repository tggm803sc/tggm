import { safeFilename, verifyAccessAssertion } from "./security.mjs";
import { skyDriveResponse } from "./skydrive.mjs";

const DEFAULT_UPLOAD_BYTES = 25 * 1024 * 1024;
const HARD_UPLOAD_BYTES = 48 * 1024 * 1024;

export function uploadLimit(env) {
  const value = String(env.MAX_UPLOAD_BYTES ?? "").trim();
  if (!value) return DEFAULT_UPLOAD_BYTES;
  if (!/^\d+$/.test(value)) return null;
  const bytes = Number(value);
  return Number.isSafeInteger(bytes) && bytes > 0 && bytes <= HARD_UPLOAD_BYTES ? bytes : null;
}

// Cloud Workers have a fixed memory budget. Never buffer beyond the exact,
// already bounded Content-Length, even if the transport sends extra chunks.
async function readUpload(body, declared) {
  const bytes = new Uint8Array(declared);
  const reader = body.getReader();
  let offset = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return offset === declared ? bytes : null;
      if (value.byteLength > declared - offset) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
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
  // Same-origin SkyDrive requests do not require a cross-origin grant.
  if (origin && origin === new URL(request.url).origin && origin !== allowed) return {};
  if (origin && allowed && origin !== allowed) return null;
  if (origin && !allowed) return null;
  return origin ? {
    "access-control-allow-origin": allowed,
    "access-control-allow-methods": "GET, HEAD, POST, OPTIONS",
    "access-control-allow-headers": "authorization, content-type, x-tgg-filename, x-content-sha256",
    "access-control-expose-headers": "content-length, x-tgg-sha256",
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
  const maxBytes = uploadLimit(env);
  if (!maxBytes) return json({ ok: false, error: "upload_limit_misconfigured" }, 503);
  const rawLength = request.headers.get("content-length");
  const length = Number(rawLength);
  if (!/^\d+$/.test(rawLength ?? "") || !Number.isSafeInteger(length) || length <= 0 || length > maxBytes) {
    return json({ ok: false, error: "upload_size_invalid", maxBytes }, 413);
  }
  const filename = safeFilename(request.headers.get("x-tgg-filename"));
  const expected = String(request.headers.get("x-content-sha256") ?? "").toLowerCase();
  if (!HEX_SHA256.test(expected)) return json({ ok: false, error: "sha256_header_required" }, 400);
  if (!request.body) return json({ ok: false, error: "upload_body_required" }, 400);

  let bytes;
  try { bytes = await readUpload(request.body, length); }
  catch { return json({ ok: false, error: "upload_read_failed" }, 400); }
  if (!bytes) return json({ ok: false, error: "content_length_mismatch" }, 400);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const actual = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (actual !== expected) return json({ ok: false, error: "sha256_mismatch" }, 422);

  const id = crypto.randomUUID();
  const key = "artifacts/" + id + "/" + filename;
  await env.ARTIFACTS.put(key, bytes, {
    httpMetadata: { contentType: "application/octet-stream" },
    customMetadata: { id, filename, sha256: actual, bytes: String(length), uploadedBy: actor.email }
  });
  try {
    await audit(env, { action: "artifact.upload", artifactId: id, key, sha256: actual, bytes: length, actor: actor.email });
  } catch {
    await env.ARTIFACTS.delete(key).catch(() => {});
    return json({ ok: false, error: "audit_persistence_failed" }, 503);
  }
  return json({ ok: true, artifact: { id, filename, key, bytes: length, sha256: actual, downloadPath: downloadPath(id, filename) } }, 201);
}

function downloadPath(id, filename) {
  return "/v1/artifacts/" + id + "/" + encodeURIComponent(filename);
}

async function listArtifacts(env, cors) {
  const result = await env.ARTIFACTS.list({ prefix: "artifacts/", limit: 50, include: ["customMetadata"] });
  const objects = result.objects.map((object) => ({
    key: object.key,
    size: object.size,
    uploaded: object.uploaded?.toISOString?.() ?? null,
    sha256: object.customMetadata?.sha256 ?? null,
    filename: object.key.split("/").pop(),
    downloadPath: downloadPath(object.key.split("/")[1], object.key.split("/")[2])
  }));
  return json({ ok: true, artifacts: objects, truncated: result.truncated, cursor: result.cursor ?? null }, 200, cors);
}

async function download(url, env, cors, method) {
  const parts = url.pathname.split("/");
  const id = parts[3];
  let filename;
  try { filename = decodeURIComponent(parts[4] ?? ""); }
  catch { return json({ ok: false, error: "artifact_not_found" }, 404, cors); }
  if (parts.length !== 5 || !filename || filename !== safeFilename(filename) || !UUID.test(id ?? "")) {
    return json({ ok: false, error: "artifact_not_found" }, 404, cors);
  }
  const key = "artifacts/" + id + "/" + filename;
  const object = method === "HEAD" ? await env.ARTIFACTS.head(key) : await env.ARTIFACTS.get(key);
  if (!object) return json({ ok: false, error: "artifact_not_found" }, 404, cors);
  if (!HEX_SHA256.test(object.customMetadata?.sha256 ?? "") ||
      String(object.size) !== object.customMetadata?.bytes) {
    return json({ ok: false, error: "artifact_metadata_unverified" }, 409, cors);
  }
  return new Response(method === "HEAD" ? null : object.body, {
    headers: {
      "content-type": "application/octet-stream",
      "content-length": String(object.size),
      "content-disposition": 'attachment; filename="' + filename + '"',
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "x-tgg-sha256": object.customMetadata?.sha256 ?? "",
      ...cors
    }
  });
}

export default {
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
        accessConfigured: Boolean(env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD && env.ALLOWED_EMAILS),
        uploadLimitBytes: uploadLimit(env)
      }, 200, cors);
    }

    if (!url.pathname.startsWith("/v1/")) return json({ ok: false, error: "not_found" }, 404, cors);
    let actor;
    try {
      actor = await authenticate(request, env);
    } catch {
      return json({ ok: false, error: "access_denied" }, 401, cors);
    }

    if (["/v1/skydrive", "/v1/skydrive.js"].includes(url.pathname) && request.method === "GET") return skyDriveResponse(url.pathname);
    if (url.pathname === "/v1/identity" && request.method === "GET") {
      return json({ ok: true, identity: { email: actor.email, subject: actor.subject } }, 200, cors);
    }
    if (url.pathname === "/v1/artifacts" && request.method === "GET") return listArtifacts(env, cors);
    if (url.pathname === "/v1/artifacts" && request.method === "POST") {
      const response = await upload(request, env, actor);
      return new Response(response.body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
    }
    if (url.pathname.startsWith("/v1/artifacts/") && ["GET", "HEAD"].includes(request.method)) {
      return download(url, env, cors, request.method);
    }
    return json({ ok: false, error: "method_or_route_not_allowed" }, 405, cors);
  }
};
