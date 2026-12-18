# TGG Playtest Studio

This is an opt-in testing workflow inside the existing World and TGG Cloud. It does not deploy a build, create test accounts on a live service, or write to GitHub by itself.

## Tester flow

1. Open a disposable World build. Use **Pause → TGG Playtest**, or **F9** while playing.
2. Start a capture explicitly. Play the bug again, then stop. Add a short title and steps to reproduce. Screenshots and microphone clips are separate actions. Review or discard the capture before export.
3. Download the beta report JSON. An offline browser export is **unsigned**, not a trusted receipt.
4. On an operator-configured beta portal with report signing enabled, sign a reviewed export. The operator can also use the offline signer below. Opening GitHub Issues is a distinct action: paste only the reviewed text or attachments you intend to disclose. Do not post the whole signed private evidence file to a public issue by default.

The report records supported game **actions**, not arbitrary key text, saved careers, gamepad serials, chat, exact real-world location, or credentials. FPS is measured in the game. Heap data is present only when the browser exposes it; missing values are not zero. Browser keyboard/controller emulation is not evidence that an Android phone, Samsung TV, or physical Xbox controller passed.

## Operator: sign and verify locally

Use an owner-controlled Ed25519 key pair, private to the host/operator. Do not commit it, put it in a URL, or send it to a tester. Set `TGG_BETA_REPORT_KEY_FILE` for the offline signer (or the local beta portal), `TGG_BETA_REPORT_KEY_ID` for its public label, and `TGG_BETA_REPORT_PUBLIC_KEY_FILE` for the verifier. Distribute the public key over a trusted channel; a report cannot supply its own trust anchor.

```sh
node tgg-cloud/beta/report-cli.mjs seal report.json signed-report.json
node tgg-cloud/beta/report-cli.mjs verify signed-report.json
node tgg-cloud/beta/report-cli.mjs issue-draft signed-report.json issue-review.md
```

The signature covers canonical report content and attachments. It confirms that the configured key sealed those bytes, not that the operator witnessed the playtest. Keep private media in the reviewed evidence file. Written outputs use create-new semantics rather than overwriting an existing report.

### Register a receipt in TGG Projects

Set the same trusted public key and set the operator-only `TGG_PROJECTS_URL` (loopback) and `TGG_PROJECTS_INTERNAL_TOKEN`. An explicit command registers the signed report's ID, digest and signature as a TGG Projects asset; it does **not** upload the captured footage, raw trace or notes. This is deliberate because the current Projects asset listing is not a private media vault. Retain the signed evidence JSON separately.

```sh
node tgg-cloud/beta/report-cli.mjs projects signed-report.json tgg-world --confirm
```

There is no automated GitHub issue submission. The issue-draft command creates a local, redacted template without reproducing private feedback or media.
