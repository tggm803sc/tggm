import assert from "node:assert/strict";
import { test } from "node:test";
import { makeHarness } from "./helpers.ts";
import { CONTRACTS, INTEGRATION_APPS } from "../src/integrations/contracts.ts";

test("every TGG surface has a contract with honest capability availability", async () => {
  const harness = await makeHarness();
  try {
    const views = await harness.app.integrations.list();
    assert.equal(views.length, INTEGRATION_APPS.length);
    const world = views.find((entry) => entry.contract.app === "tgg-world");
    assert.ok(world);
    const generate = world.availability.capabilities.find((entry) => entry.capability === "text.generate");
    const embed = world.availability.capabilities.find((entry) => entry.capability === "text.embed");
    assert.equal(generate?.ready, false);
    assert.equal(embed?.ready, true);
    assert.equal(world.availability.mode, "partial");

    const studio = views.find((entry) => entry.contract.app === "graphics-studio");
    assert.equal(studio?.availability.capabilities.find((entry) => entry.capability === "image.generate")?.ready, false);
  } finally {
    await harness.cleanup();
  }
});

test("handshakes are Ed25519 signed and tampering is detected", async () => {
  const harness = await makeHarness();
  try {
    const handshake = await harness.app.integrations.handshake("autopilot");
    const { signature, ...unsigned } = handshake;
    assert.equal(handshake.algorithm, "ed25519");
    assert.equal(handshake.keyId, harness.app.integrations.signingKeyId);
    assert.ok(handshake.publicKey.includes("BEGIN PUBLIC KEY"));
    assert.equal(harness.app.integrations.verify(unsigned, signature), true);

    const tampered = { ...unsigned, contract: { ...unsigned.contract, description: "tampered" } };
    assert.equal(harness.app.integrations.verify(tampered, signature), false);
    assert.equal(harness.app.integrations.verify(unsigned, "not-a-signature"), false);
  } finally {
    await harness.cleanup();
  }
});

test("integration endpoints enforce auth and expose the verification key publicly", async () => {
  const harness = await makeHarness();
  try {
    const publicKey = await harness.call("GET", "/v1/integrations/public-key", { token: null });
    assert.equal(publicKey.status, 200);
    assert.equal(publicKey.data.algorithm, "ed25519");

    const anonymous = await harness.call("POST", "/v1/integrations/tgg-os/handshake", { token: null });
    assert.equal(anonymous.status, 401);

    const operator = await harness.call("POST", "/v1/integrations/tgg-os/handshake");
    assert.equal(operator.status, 200);
    assert.ok(operator.data.handshake.signature.length > 50);

    const verify = await harness.call("POST", "/v1/integrations/tgg-os/verify", {
      json: {
        payload: Object.fromEntries(Object.entries(operator.data.handshake).filter(([key]) => key !== "signature")),
        signature: operator.data.handshake.signature,
      },
    });
    assert.equal(verify.status, 200);
    assert.equal(verify.data.valid, true);

    const unknown = await harness.call("POST", "/v1/integrations/unknown-app/handshake");
    assert.equal(unknown.status, 404);
  } finally {
    await harness.cleanup();
  }
});

test("film production and concept design supervisors receive scoped signed contracts", async () => {
  const harness = await makeHarness();
  try {
    const production = await harness.app.integrations.view("film-production-supervisor");
    assert.deepEqual(production.contract.requiredCapabilities, ["text.generate", "text.embed"]);
    assert.deepEqual(production.contract.optionalCapabilities, ["text.classify"]);
    assert.equal(production.availability.totalCapabilities, production.contract.requiredCapabilities.length);
    assert.equal(production.availability.capabilities.length, production.contract.requiredCapabilities.length + production.contract.optionalCapabilities.length);
    assert.ok(production.contract.scopes.includes("inference:text"));
    const concept = await harness.app.integrations.handshake("concept-designer-supervisor");
    assert.equal(concept.app, "concept-designer-supervisor");
    assert.ok(concept.contract.optionalCapabilities?.includes("image.generate"));
    const optionalImage = concept.availability.capabilities.find((entry) => entry.capability === "image.generate");
    assert.equal(optionalImage?.required, false);
    assert.equal(optionalImage?.ready, false);
    const { signature, ...unsigned } = concept;
    assert.equal(harness.app.integrations.verify(unsigned, signature), true);
  } finally {
    await harness.cleanup();
  }
});

test("game production and game concept supervisors receive scoped signed contracts", async () => {
  const harness = await makeHarness();
  try {
    const production = await harness.app.integrations.view("game-production-supervisor");
    assert.deepEqual(production.contract.requiredCapabilities, ["text.generate", "text.embed"]);
    assert.deepEqual(production.contract.optionalCapabilities, ["text.classify"]);
    assert.ok(production.contract.scopes.includes("inference:classification"));
    const optionalClassifier = production.availability.capabilities.find((entry) => entry.capability === "text.classify");
    assert.equal(optionalClassifier?.required, false);
    const concept = await harness.app.integrations.handshake("game-concept-designer-supervisor");
    assert.equal(concept.app, "game-concept-designer-supervisor");
    assert.ok(concept.contract.optionalCapabilities?.includes("image.generate"));
    const { signature, ...unsigned } = concept;
    assert.equal(harness.app.integrations.verify(unsigned, signature), true);
  } finally {
    await harness.cleanup();
  }
});

test("every required and optional capability has its matching contract scope", () => {
  const scopes: Record<string, string> = {
    "text.generate": "inference:text",
    "text.embed": "inference:embeddings",
    "text.classify": "inference:classification",
    "image.generate": "inference:image",
    "audio.transcribe": "inference:audio",
    "audio.synthesize": "inference:audio",
    "multimodal.understand": "inference:multimodal",
  };
  for (const app of INTEGRATION_APPS) {
    const contract = CONTRACTS[app];
    for (const capability of [...contract.requiredCapabilities, ...(contract.optionalCapabilities ?? [])]) {
      assert.ok(contract.scopes.includes(scopes[capability]), app + " is missing scope for " + capability);
    }
  }
});
