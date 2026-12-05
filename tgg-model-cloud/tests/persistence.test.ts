import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { test } from "node:test";
import { createApp } from "../src/app.ts";
import { startServer } from "../src/server.ts";
import { makeHarness } from "./helpers.ts";

test("deployments and auth survive a full server restart", async () => {
  const first = await makeHarness();
  let firstClosed = false;
  try {
    const created = await first.call("POST", "/v1/registry/models", {
      json: { name: "restart-embedder", kind: "embedding", title: "Restart embedder" },
    });
    assert.equal(created.status, 200);
    const modelId = created.data.model.id as string;

    const uploaded = await first.call(
      "PUT",
      `/v1/registry/models/${modelId}/versions/1.0.0?filename=restart.bin&runtimeHint=builtin-embedding`,
      { body: new Uint8Array(Buffer.from("restart-persistence")) },
    );
    assert.equal(uploaded.status, 200);
    assert.equal(uploaded.data.version.version, "1.0.0");

    const promoted = await first.call("POST", "/v1/deployments/lab/promote", {
      json: { model: "restart-embedder", version: "1.0.0" },
    });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.data.deployment.status, "active");
    assert.equal(promoted.data.deployment.health.ok, true);

    const operator = await first.app.auth.createToken("restart-operator", "operator");

    // Tear the process down completely: HTTP listener, sockets and runtimes.
    await first.server.close();
    firstClosed = true;

    // A fresh AppContext over the same data directory is the restart boundary.
    const secondApp = createApp({ ...first.app.config, port: 0, host: "127.0.0.1" });
    await secondApp.init();
    assert.equal(secondApp.bootstrapToken, null, "a restart must not mint a second bootstrap token");

    const secondServer = await startServer(secondApp, { port: 0, host: "127.0.0.1" });
    try {
      const me = await fetch(`${secondServer.url}/v1/auth/me`, {
        headers: { authorization: `Bearer ${operator.token}` },
      });
      assert.equal(me.status, 200);
      const meBody = (await me.json()) as Record<string, any>;
      const principal = meBody.principal ?? meBody;
      assert.equal(principal.name, "restart-operator", "the operator token issued before restart still authenticates");
      assert.equal(principal.role, "operator");

      const deployments = await fetch(`${secondServer.url}/v1/deployments`, {
        headers: { authorization: `Bearer ${operator.token}` },
      });
      assert.equal(deployments.status, 200);
      const deploymentBody = (await deployments.json()) as Record<string, any>;
      const lab = deploymentBody.deployments.find((entry: any) => entry.environment === "lab");
      assert.ok(lab, "lab deployment record survived the restart");
      assert.equal(lab.status, "active");
      assert.equal(lab.model.modelName, "restart-embedder");
      assert.equal(lab.model.version, "1.0.0");
      assert.equal(lab.health.ok, true);
      assert.ok(lab.history.some((entry: any) => entry.action === "promote"), "promotion history survived");

      const models = await fetch(`${secondServer.url}/v1/registry/models`, {
        headers: { authorization: `Bearer ${operator.token}` },
      });
      assert.equal(models.status, 200);
      const modelBody = (await models.json()) as Record<string, any>;
      assert.ok(modelBody.models.some((model: any) => model.id === modelId));
    } finally {
      await secondServer.close();
    }
  } finally {
    if (!firstClosed) await first.server.close().catch(() => undefined);
    await rm(first.dir, { recursive: true, force: true });
  }
});
