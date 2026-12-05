import http from "node:http";
import path from "node:path";
import { promises as fs } from "node:fs";
import { pathToFileURL } from "node:url";
import { createApp } from "./app.ts";
import type { AppContext } from "./app.ts";
import { Router } from "./http/router.ts";
import type { RequestContext } from "./http/router.ts";
import { registerRoutes } from "./http/api.ts";
import { hasRole } from "./security/auth.ts";
import type { Principal, Role } from "./security/auth.ts";
import { HttpError, badRequest } from "./core/errors.ts";
import { newId, nowIso, resolveWithin } from "./core/fsx.ts";
import { redactString } from "./core/redact.ts";
import { contentTypeFor, ipFrom, readJsonBody, sendJson, serveFile, streamBodyToFile } from "./http/io.ts";
import { logger as rootLogger } from "./core/logger.ts";

const JSON_LIMIT = 2 * 1024 * 1024;

export function buildServer(app: AppContext): http.Server {
  const router = new Router();
  registerRoutes(router);

  return http.createServer((req, res) => {
    void handleRequest(app, router, req, res).catch((error) => {
      rootLogger.error("Request handler crashed", { message: (error as Error).message });
      if (!res.writableEnded) {
        if (res.headersSent) res.end();
        else sendJson(res, 500, { error: { code: "internal_error", message: "Internal error" } });
      }
    });
  });
}

async function handleRequest(
  app: AppContext,
  router: Router,
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<void> {
  const requestId = newId("http");
  const started = Date.now();
  const ip = ipFrom(req);
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  let principal: Principal | null = null;

  res.setHeader("x-request-id", requestId);
  res.setHeader("x-content-type-options", "nosniff");
  res.setHeader("referrer-policy", "no-referrer");
  res.setHeader("x-tgg-service", "tgg-model-cloud");
  res.setHeader("cross-origin-resource-policy", "same-origin");

  try {
    const match = router.match(req.method ?? "GET", url.pathname);
    if (!match) {
      if (req.method === "GET" || req.method === "HEAD") {
        const served = await serveStatic(app, req, res, url);
        if (served) return;
      }
      sendJson(res, 404, { error: { code: "not_found", message: `No route for ${req.method ?? "GET"} ${url.pathname}` } });
      return;
    }

    const authorization = req.headers.authorization;
    const bearer = typeof authorization === "string" && authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
    principal = bearer ? await app.auth.authenticate(bearer) : null;

    const required = match.route.auth;
    if (required !== "public") {
      if (!principal) {
        if (!app.config.authRequired) {
          principal = { tokenId: "anonymous-dev", name: "anonymous-dev", role: "admin" };
        } else {
          await app.audit.append({
            actor: "anonymous",
            role: "anonymous",
            action: "http.denied",
            target: url.pathname,
            outcome: "denied",
            ip,
            meta: { reason: "missing or invalid bearer token", requestId },
          });
          throw new HttpError(401, "unauthorized", "A valid bearer token is required");
        }
      }
      if (required !== "authenticated" && principal && !hasRole(principal, required as Role)) {
        await app.audit.append({
          actor: principal.name,
          role: principal.role,
          action: "http.denied",
          target: url.pathname,
          outcome: "denied",
          ip,
          meta: { reason: `requires ${required}`, requestId },
        });
        throw new HttpError(403, "forbidden", `This action requires the ${required} role`);
      }
    }

    const context: RequestContext = {
      app,
      req,
      res,
      url,
      params: match.params,
      principal,
      ip,
      requestId,
      body: <T>(limitBytes = JSON_LIMIT) => readJsonBody<T>(req, limitBytes),
      streamTo: (file: string, limitBytes: number) => streamBodyToFile(req, file, limitBytes),
      query: (key: string) => url.searchParams.get(key),
    };

    const result = await match.route.handler(context);
    if (!res.writableEnded) {
      // A streaming handler finishes its own response; never append JSON after it.
      if (res.headersSent) res.end();
      else sendJson(res, 200, result ?? { ok: true });
    }
    app.logger.info("http", {
      requestId,
      method: req.method,
      path: url.pathname,
      status: res.statusCode,
      actor: principal?.name ?? "public",
      durationMs: Date.now() - started,
    });
  } catch (error) {
    if (res.writableEnded) return;
    if (res.headersSent) {
      res.end();
      return;
    }
    if (error instanceof HttpError) {
      const retryAfter: Record<string, string> = error.status === 429 ? { "retry-after": "60" } : {};
      sendJson(res, error.status, { ...error.toJSON(), requestId }, retryAfter);
      app.logger.warn("request rejected", { requestId, path: url.pathname, code: error.code, status: error.status });
      return;
    }
    app.logger.error("unhandled request error", {
      requestId,
      path: url.pathname,
      message: redactString((error as Error).message),
      stack: redactString((error as Error).stack ?? ""),
    });
    sendJson(res, 500, {
      error: { code: "internal_error", message: redactString((error as Error).message) || "Internal error" },
      requestId,
    });
  }
}

async function serveStatic(
  app: AppContext,
  req: http.IncomingMessage,
  res: http.ServerResponse,
  url: URL,
): Promise<boolean> {
  if (url.pathname.startsWith("/v1") || url.pathname === "/healthz") return false;
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    throw badRequest("Malformed path");
  }
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const target = resolveWithin(app.config.webDir, relative);
  if (!target) return false;
  let stat;
  try {
    stat = await fs.stat(target);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  if (target.endsWith(".html")) {
    res.setHeader(
      "content-security-policy",
      "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; form-action 'self'",
    );
  }
  await serveFile(res, target, {
    contentType: contentTypeFor(target),
    cacheControl: target.endsWith(".html") ? "no-store" : "no-cache",
    method: req.method,
  });
  return true;
}

export interface RunningServer {
  server: http.Server;
  port: number;
  url: string;
  close: () => Promise<void>;
}

export async function startServer(app: AppContext, overrides: { port?: number; host?: string } = {}): Promise<RunningServer> {
  const server = buildServer(app);
  const port = overrides.port ?? app.config.port;
  const host = overrides.host ?? app.config.host;
  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error) => {
      server.off("error", onError);
      reject(error);
    };
    server.once("error", onError);
    server.listen(port, host, () => {
      server.off("error", onError);
      resolve();
    });
  });
  const address = server.address();
  const actualPort = typeof address === "object" && address ? address.port : port;
  return {
    server,
    port: actualPort,
    url: `http://127.0.0.1:${actualPort}`,
    close: async () => {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
      await app.shutdown();
    },
  };
}

async function main(): Promise<void> {
  const app = createApp();
  await app.init();
  const running = await startServer(app);
  app.logger.info("TGG Model Cloud is listening", {
    url: running.url,
    bind: `${app.config.host}:${running.port}`,
    dataDir: app.config.dataDir,
    authRequired: app.config.authRequired,
    simulatedOutputEnabled: app.config.enableSimulated,
    bootstrapTokenFile: "data/auth/bootstrap-token.txt (0600)",
  });
  process.stdout.write(
    [
      "",
      "TGG MODEL CLOUD",
      `  url        ${running.url}`,
      `  data       ${app.config.dataDir}`,
      `  auth       ${app.config.authRequired ? "bearer token required" : "OPEN (TGG_AUTH_REQUIRED=0)"}`,
      `  simulated  ${app.config.enableSimulated ? "ENABLED (TGG_ENABLE_SIMULATED=1)" : "off"}`,
      `  token      see data/auth/bootstrap-token.txt or the warning logged on first boot`,
      "",
    ].join("\n"),
  );

  const shutdown = async (signal: string) => {
    app.logger.info("Shutting down", { signal, at: nowIso() });
    await running.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

const entry = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === entry) {
  void main().catch((error) => {
    rootLogger.error("Failed to start", { message: (error as Error).message, stack: (error as Error).stack });
    process.exit(1);
  });
}
