# Cloudflare Pages adapter — first connection

This adapter is intentionally **read-only**. It lists Pages projects and deployments and returns a strict metadata projection. It does not create, retry, promote, roll back, delete, change DNS, or change production settings.

## Server-only configuration

Set these variables in the trusted TGG Cloud server runtime (never in a browser, `NEXT_PUBLIC_*`, Git-tracked file, issue, or chat):

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`

Use a Cloudflare API token scoped to the one intended account with **Pages Read** and/or **Pages Metadata Read** permissions. Do not use a Global API Key. Keep the token in the hosting platform's encrypted secret manager and grant it only to the TGG Cloud server process.

Cloudflare's Pages API documents account-scoped project and deployment list/read endpoints. The API currently limits the list-projects `per_page` parameter to 10; the adapter enforces that limit.

## Local test

```bash
node --test tgg-cloud/test/cloudflare-pages.test.mjs
```

## Enablement gates

1. Configure the two server-only values in a non-production test runtime.
2. Confirm the token has read-only Pages permissions.
3. Verify the returned account and project inventory against the Cloudflare dashboard.
4. Add a TGG Cloud server route that calls this adapter and applies TGG user authorization before exposing the projected metadata.
5. Add integration tests using an authorized test account.
6. Only then consider separately reviewed deployment-write capabilities.

No Cloudflare account has been connected by this code change. No external deployment or production change is performed.
