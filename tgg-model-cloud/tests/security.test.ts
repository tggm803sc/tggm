import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { makeHarness } from "./helpers.ts";
import { redactString, redactValue, scanForSecrets } from "../src/core/redact.ts";
import { AuthService } from "../src/security/auth.ts";

test("secret-looking values are redacted and scanned without echoing them", () => {
  // Built at runtime so no credential-shaped literal lands in Git history.
  const fakeKey = ["sk", "test", "0123456789abcdefghijklmnop"].join("-");
  const redacted = redactValue({ name: "visible", token: "secret-value", nested: { apiKey: fakeKey } }) as Record<string, any>;
  assert.equal(redacted.name, "visible");
  assert.equal(redacted.token, "[REDACTED]");
  assert.equal(redacted.nested.apiKey, "[REDACTED]");

  const text = `Authorization: Bearer ${fakeKey}`;
  assert.ok(!redactString(text).includes(fakeKey));
  const findings = scanForSecrets(`key=${fakeKey}`);
  assert.ok(findings.some((finding) => finding.rule === "openai_style_key"));
  assert.ok(!JSON.stringify(findings).includes(fakeKey), "scan results must not contain the secret");
});

test("the last admin token cannot be revoked", async () => {
  const harness = await makeHarness();
  try {
    const tokens = harness.app.auth.list();
    const bootstrap = tokens.find((token) => token.role === "admin");
    assert.ok(bootstrap);
    const extra = await harness.app.auth.createToken("second-admin", "admin");
    assert.equal(await harness.app.auth.revoke(extra.record.id), true);
    await assert.rejects(() => harness.app.auth.revoke(bootstrap.id), /last admin/i);
    assert.equal(await harness.app.auth.revoke("tok_missing"), false);
  } finally {
    await harness.cleanup();
  }
});

test("tokens are stored hashed and authenticate with the pepper", async () => {
  const harness = await makeHarness();
  try {
    const created = await harness.app.auth.createToken("operator-two", "operator");
    assert.ok(created.token.startsWith("tgg_"));
    const raw = await import("node:fs/promises").then((fs) => fs.readFile(path.join(harness.dir, "auth", "tokens.json"), "utf8"));
    assert.ok(!raw.includes(created.token));
    const principal = await harness.app.auth.authenticate(created.token);
    assert.equal(principal?.role, "operator");
    assert.equal(await harness.app.auth.authenticate("tgg_wrong"), null);
    assert.ok(harness.app.auth.list().some((token) => token.name === "operator-two"));
    const service = new AuthService(harness.dir);
    await service.init();
    assert.equal(await service.authenticate(created.token) !== null, true, "tokens survive a restart");
  } finally {
    await harness.cleanup();
  }
});

test("security scan reports planted credential patterns without leaking them", async () => {
  const harness = await makeHarness();
  try {
    const planted = ["sk", "test", "not", "a", "real", "credential", "0000"].join("-");
    await writeFile(
      harness.app.config.providerConfigPath,
      JSON.stringify({ providers: [{ id: "fixture", baseUrl: "https://example.invalid", apiKeyEnv: "FIXTURE_KEY", enabled: false, models: [], capabilities: [], apiKey: planted }] }, null, 2),
    );
    const scan = await harness.call("POST", "/v1/security/scan");
    assert.equal(scan.status, 200);
    assert.equal(scan.data.clean, false);
    assert.ok(scan.data.findings.length > 0);
    assert.ok(!JSON.stringify(scan.data).includes(planted));
    assert.ok(scan.data.findings.some((finding: any) => finding.rule === "openai_style_key"));

    const summary = await harness.call("GET", "/v1/security");
    assert.equal(summary.status, 200);
    assert.equal(summary.data.externalProviders.length, 1);
  } finally {
    await harness.cleanup();
  }
});

test("audit history is append-only, newest-first and redacted", async () => {
  const harness = await makeHarness();
  try {
    await harness.app.audit.append({ actor: "tester", role: "admin", action: "test.first", meta: { token: "should-not-appear" } });
    await harness.app.audit.append({ actor: "tester", role: "admin", action: "test.second", outcome: "denied" });
    const entries = await harness.app.audit.list({ limit: 10 });
    assert.equal(entries[0]?.action, "test.second");
    assert.equal(entries[1]?.action, "test.first");
    assert.equal(entries[1]?.meta?.token, "[REDACTED]");
    const filtered = await harness.app.audit.list({ action: "test.first" });
    assert.equal(filtered.length, 1);
  } finally {
    await harness.cleanup();
  }
});
