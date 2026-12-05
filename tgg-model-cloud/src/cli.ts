import { createApp } from "./app.ts";
import { startServer } from "./server.ts";
import { ENVIRONMENTS } from "./deployment/service.ts";
import { WORKFLOW_LIST } from "./jobs/workflows.ts";
import { INTEGRATION_APPS } from "./integrations/contracts.ts";

async function main(): Promise<void> {
  const [command = "help", ...args] = process.argv.slice(2);
  if (command === "serve") {
    const app = createApp();
    await app.init();
    const running = await startServer(app);
    app.logger.info("TGG Model Cloud is listening", { url: running.url });
    const shutdown = async () => {
      await running.close();
      process.exit(0);
    };
    process.on("SIGINT", () => void shutdown());
    process.on("SIGTERM", () => void shutdown());
    return;
  }

  const app = createApp();
  await app.init();

  switch (command) {
    case "models": {
      const models = await app.gateway.inventory();
      print(models.map((model) => ({
        name: model.name,
        kind: model.kind,
        versions: model.versions.map((version) => ({
          version: version.version,
          status: version.status,
          format: version.format,
          runtime: version.runtime?.runtime ?? null,
          ready: version.runtime?.ready ?? false,
        })),
      })));
      break;
    }
    case "runtimes": {
      print(await app.runtimes.descriptors(true));
      break;
    }
    case "datasets": {
      print(app.registry.listDatasets());
      break;
    }
    case "jobs": {
      print(app.jobs.list({ limit: 20 }));
      break;
    }
    case "workflows": {
      print(WORKFLOW_LIST);
      break;
    }
    case "deployments": {
      print(app.deployments.list());
      break;
    }
    case "integrations": {
      print(
        (await app.integrations.list()).map((entry) => ({
          app: entry.contract.app,
          availability: entry.availability.mode,
          capabilities: entry.availability.capabilities.map((capability) => `${capability.capability}:${capability.ready ? "ready" : "awaiting"}`),
        })),
      );
      break;
    }
    case "verify": {
      const ref = args[0];
      if (!ref) throw new Error("usage: npm run cli -- verify <model[@version]>");
      const { model, version } = app.registry.resolve(ref);
      print({ model: model.name, version: version.version, sha256: version.sha256 });
      print(await app.registry.verify(model.id, version.version));
      break;
    }
    case "eval": {
      const datasetId = args[0];
      if (!datasetId) throw new Error("usage: npm run cli -- eval <datasetId> [classify|embed]");
      const { evaluateDataset } = await import("./jobs/evaluate.ts");
      const mode = args[1] === "embed" ? "embed" : "classify";
      print(await evaluateDataset(app.registry, { datasetId, mode }));
      break;
    }
    case "deploy": {
      const [environment, ref] = args;
      if (!environment || !ref) throw new Error(`usage: npm run cli -- deploy <${ENVIRONMENTS.join("|")}> <model[@version]>`);
      print(await app.deployments.promote(environment, ref, { actor: "cli-operator", role: "operator" }));
      break;
    }
    case "health": {
      print(await app.deployments.health(args[0] ?? "lab", { actor: "cli-operator", role: "operator" }));
      break;
    }
    case "tokens": {
      print(app.auth.list());
      break;
    }
    case "bootstrap-token-path": {
      print({ path: `${app.config.dataDir}/auth/bootstrap-token.txt`, note: "Read it with your file browser; it is not printed by the CLI." });
      break;
    }
    case "integrations-list":
    case "check": {
      const [models, runtimes, deployments, jobs] = await Promise.all([
        app.gateway.inventory(),
        app.runtimes.descriptors(true),
        Promise.resolve(app.deployments.list()),
        Promise.resolve(app.jobs.stats()),
      ]);
      print({
        models: models.length,
        datasets: app.registry.stats().datasets,
        runtimes: runtimes.map((runtime) => ({ id: runtime.id, status: runtime.status, reason: runtime.reason })),
        deployments: deployments.map((deployment) => ({ environment: deployment.environment, status: deployment.status, model: deployment.model?.modelName ?? null })),
        jobs,
        integrations: INTEGRATION_APPS.length,
      });
      break;
    }
    default: {
      process.stdout.write(
        [
          "TGG MODEL CLOUD CLI",
          "",
          "Commands:",
          "  serve                     Start the HTTP server",
          "  check                     Summarize models, runtimes, deployments and jobs",
          "  models                    List registered models and runtime readiness",
          "  runtimes                  Probe Ollama, llama.cpp and built-in runtimes",
          "  datasets                  List datasets",
          "  workflows                 List available durable workflows",
          "  jobs                      List jobs",
          "  deployments               List environment deployments",
          "  integrations              Integration contract availability",
          "  verify <model[@ver]>      Recompute an artifact checksum",
          "  eval <datasetId> [mode]   Run a local evaluation",
          `  deploy <env> <ref>        Promote (envs: ${ENVIRONMENTS.join(", ")})`,
          "  health <env>              Probe a deployment",
          "  tokens                    List token metadata (never token values)",
          "  bootstrap-token-path      Show where the one-time admin token lives",
          "",
        ].join("\n"),
      );
    }
  }
  await app.shutdown();
}

function print(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

void main().catch((error) => {
  process.stderr.write(`error: ${(error as Error).message}\n`);
  process.exit(1);
});
