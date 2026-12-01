# TGG FORGE — security model

## Authentication

- Every FORGE API call carries the caller's own engine access token
  (`Authorization: Bearer <token>` or `X-TGG-Token`).
- The server resolves the token to an engine user (`GET /user`) and acts **as
  that user** for the rest of the request. There is no shared super-token on the
  request path, so FORGE cannot exceed the engine's permissions.
- The optional `FORGE_SERVICE_TOKEN` is used only by the health probe.
- The browser keeps the token in `sessionStorage`, never in a cookie, so there is
  no ambient authority and therefore no CSRF surface. Closing the tab clears it.
- Tokens are never written to the audit log or to any response.

## Authorization

- Repository read/write: decided by Forgejo (collaborators, teams, visibility).
  Verified by `refuses writes from a user without access` in the suite.
- Anonymous push: refused. Verified by `rejects an anonymous git push`, which
  pushes with a credential-free URL.
- Branch protection: enforced by the engine's pre-receive hook; direct pushes to
  a protected branch fail even for the owner. Verified by
  `protects a branch from direct pushes`.
- Audit log: `auth + admin` only. Verified by `anonymous callers cannot read the
  audit log`.

## Transport and headers

- Static responses set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer` and a CSP that forbids inline script and
  third-party origins.
- API responses are `Cache-Control: no-store`.
- The client escapes all interpolated data; the UI has no `innerHTML` sink for
  unescaped engine text.

## Audit

Every API call appends one JSONL line: timestamp, user (or `anonymous`), method,
path, status, duration. Refusals are recorded, so a probing account leaves a
trail. The file is created `0600` and is intentionally not rotated by FORGE —
ship it to your log pipeline and rotate there.

## Known gaps (not claimed as solved)

1. **TLS** is not terminated by FORGE. Run it behind a TLS terminator; plain HTTP
   exposes tokens in transit.
2. **Rate limiting** is not implemented in FORGE. Put it at the terminator or
   use the engine's own limits.
3. **2FA / SSO** policy is the engine's (`[service]` and OAuth2 settings in
   `app.ini`); FORGE does not add a second factor.
4. **Audit tamper-evidence**: the log is append-only by convention, not signed.
   Hash-chaining is a follow-up, not a current property.
5. **Secret scanning** of pushed content is not enabled by FORGE; the engine has
   its own hooks if you configure them.
6. **Teams UI** does not exist yet, so team membership is managed through the
   engine API directly.
