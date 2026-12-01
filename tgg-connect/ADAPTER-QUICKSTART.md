# TGG CONNECT — FreeBuff and Kilo adapter quickstart

This is the repeatable handoff path for a FreeBuff workspace and a separate Kilo workspace. Both workspaces need Node.js 20+, a copy of the TGG repository or the tgg-connect folder, and network access to the same TGG CONNECT endpoint.

## Important deployment prerequisite

The coordinated TGG local launcher binds the relay to 127.0.0.1:10050. That is correct for local development, but an isolated FreeBuff or Kilo cloud workspace cannot reach your phone or PC's loopback address.

For cross-workspace use, TGG CONNECT must first be hosted on a reachable TGG server with HTTPS, TGG Edge routing, a protected master credential, and scoped adapter credentials. Do not use a public URL until that host and gateway are actually configured. Never substitute localhost for the public TGG CONNECT URL in a remote workspace.

## 1. Issue two separate adapter credentials

On the trusted TGG host, set the actual TGG CONNECT URL and master token, then issue one token for each adapter:

```bash
export TGG_CONNECT_URL="https://connect.your-tgg-domain.example"
export TGG_CONNECT_TOKEN="<master-token-from-the-TGG-host-secret-store>"

node tgg-connect/cli.mjs credential-create freebuff --scopes artifacts:read,artifacts:write --projects tgg-world
node tgg-connect/cli.mjs credential-create kilo --scopes artifacts:read,artifacts:write --projects tgg-world
```

The command returns each bearer token once. Deliver each token only to its matching workspace through that platform's protected secret mechanism. Do not paste either token into source code, GitHub commits, chat logs or ordinary task payloads. If a token is exposed, revoke it and issue a replacement:

```bash
node tgg-connect/cli.mjs credential-revoke <credential-id>
```

## 2. FreeBuff uploads the verified source bundle

In the FreeBuff workspace, set its adapter-specific token:

```bash
export TGG_CONNECT_URL="https://connect.your-tgg-domain.example"
export TGG_CONNECT_TOKEN="<FREEBUFF-SCOPED-TOKEN>"
node tgg-connect/cli.mjs upload /path/to/tgg-HEAD.bundle --project tgg-world --source freebuff --destination kilo
```

Save the returned transfer ID and SHA-256 in the handoff record. The relay resumes interrupted uploads when the same transfer ID is supplied through the Node client API.

## 3. Kilo downloads and verifies

In the Kilo workspace:

```bash
export TGG_CONNECT_URL="https://connect.your-tgg-domain.example"
export TGG_CONNECT_TOKEN="<KILO-SCOPED-TOKEN>"
node tgg-connect/cli.mjs download <transfer-id> /artifacts/tgg-HEAD.bundle
sha256sum /artifacts/tgg-HEAD.bundle
```

The client verifies the download against the relay's SHA-256 response header before publishing the local file.

## 4. Import through the safe Git bridge

In Kilo, verify the expected checksum and inspect the advertised refs:

```bash
node tgg-connect/git-bridge.mjs verify /artifacts/tgg-HEAD.bundle <expected-sha256>
node tgg-connect/git-bridge.mjs inspect /artifacts/tgg-HEAD.bundle
```

Then follow the destination repository's INTEGRATION-PLAN.md. Import into the correct repository and a new integration branch. The bridge refuses non-fast-forward updates and never pushes implicitly. Push only after reviewing the diff and passing the destination tests.

## What this does and does not automate

Once both adapters can reach the hosted TGG CONNECT endpoint and their scoped tokens are installed, the artifact handoff is direct: FreeBuff uploads, Kilo downloads, and both sides verify the same checksum. The remaining platform work is the authenticated hosted endpoint and native adapter installation hooks; the CLI does not bypass workspace isolation or platform permissions.
