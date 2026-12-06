let jwksCache = null;
let jwksCacheUntil = 0;
let jwksCacheDomain = "";

const encoder = new TextEncoder();
const RETRYABLE_HTTP = new Set([429, 500, 502, 503, 504]);

export function safeFilename(value) {
  const raw = String(value ?? "").split(/[\\/]/).pop() ?? "";
  const safe = raw.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\\.+/, "").slice(0, 100);
  return safe && safe !== "." && safe !== ".." ? safe : "artifact.bin";
}

export function parseAllowedEmails(value) {
  return new Set(String(value ?? "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
}

export function decodeBase64Url(value) {
  const normalized = String(value).replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function decodeJsonPart(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

// Retry only the idempotent JWKS GET. Never automatically retry artifact writes.
export async function fetchWithRetry(url, options = {}, attempts = 3) {
  const maxAttempts = Math.max(1, Math.min(3, Number(attempts) || 1));
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(5000)
      });
      if (!RETRYABLE_HTTP.has(response.status) || attempt === maxAttempts - 1) return response;
    } catch (error) {
      if (attempt === maxAttempts - 1) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 150 * (2 ** attempt)));
  }
  throw new Error("access_jwks_unavailable");
}

async function getJwks(teamDomain) {
  const now = Date.now();
  if (jwksCache && jwksCacheDomain === teamDomain && jwksCacheUntil > now) return jwksCache;
  const response = await fetchWithRetry("https://" + teamDomain + "/cdn-cgi/access/certs", {
    headers: { accept: "application/json" }
  });
  if (!response.ok) throw new Error("access_jwks_unavailable");
  const payload = await response.json();
  if (!Array.isArray(payload.keys)) throw new Error("access_jwks_invalid");
  jwksCache = payload.keys;
  jwksCacheDomain = teamDomain;
  jwksCacheUntil = Date.now() + 5 * 60 * 1000;
  return jwksCache;
}

export async function verifyAccessAssertion(token, env) {
  if (!token) throw new Error("access_assertion_missing");
  const teamDomain = String(env.ACCESS_TEAM_DOMAIN ?? "").trim().replace(/^https?:\\/\\//, "").replace(/\\/$/, "");
  const audience = String(env.ACCESS_AUD ?? "").trim();
  const allowedEmails = parseAllowedEmails(env.ALLOWED_EMAILS);
  if (!teamDomain || !audience || allowedEmails.size === 0) throw new Error("access_configuration_incomplete");

  const parts = String(token).split(".");
  if (parts.length !== 3) throw new Error("access_assertion_malformed");
  const encodedHeader = parts[0];
  const encodedPayload = parts[1];
  const encodedSignature = parts[2];
  const header = decodeJsonPart(encodedHeader);
  const claims = decodeJsonPart(encodedPayload);
  if (header.alg !== "RS256" || typeof header.kid !== "string") throw new Error("access_assertion_algorithm_invalid");

  const issuer = "https://" + teamDomain;
  if (claims.iss !== issuer) throw new Error("access_assertion_issuer_invalid");
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(audience)) throw new Error("access_assertion_audience_invalid");
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(claims.exp) || claims.exp <= nowSeconds) throw new Error("access_assertion_expired");
  if (Number.isFinite(claims.nbf) && claims.nbf > nowSeconds + 30) throw new Error("access_assertion_not_yet_valid");

  const jwks = await getJwks(teamDomain);
  const jwk = jwks.find((key) => key.kid === header.kid && key.kty === "RSA");
  if (!jwk) {
    jwksCache = null;
    jwksCacheUntil = 0;
    jwksCacheDomain = "";
    throw new Error("access_signing_key_not_found");
  }
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    decodeBase64Url(encodedSignature),
    encoder.encode(encodedHeader + "." + encodedPayload)
  );
  if (!valid) throw new Error("access_assertion_signature_invalid");

  const email = String(claims.email ?? "").trim().toLowerCase();
  if (!email || !allowedEmails.has(email)) throw new Error("access_identity_not_allowed");
  return { email, subject: String(claims.sub ?? "") };
}
