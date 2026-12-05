import type { IncomingMessage, ServerResponse } from "node:http";
import type { AppContext } from "../app.ts";
import type { Principal, Role } from "../security/auth.ts";

export type RouteAuth = "public" | "authenticated" | Role;

export interface RequestContext {
  app: AppContext;
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: Record<string, string>;
  principal: Principal | null;
  ip: string;
  requestId: string;
  body: <T = Record<string, unknown>>(limitBytes?: number) => Promise<T>;
  raw: (limitBytes: number) => Promise<Buffer>;
  streamTo: (file: string, limitBytes: number) => Promise<{ sizeBytes: number }>;
  query: (key: string) => string | null;
}

export type Handler = (context: RequestContext) => Promise<unknown>;

interface CompiledRoute {
  method: string;
  segments: string[];
  handler: Handler;
  auth: RouteAuth;
}

export class Router {
  private readonly routes: CompiledRoute[] = [];

  add(method: string, pattern: string, handler: Handler, auth: RouteAuth = "viewer"): void {
    this.routes.push({
      method: method.toUpperCase(),
      segments: splitPath(pattern),
      handler,
      auth,
    });
  }

  match(method: string, pathname: string): { route: CompiledRoute; params: Record<string, string> } | null {
    const upper = method.toUpperCase() === "HEAD" ? "GET" : method.toUpperCase();
    const segments = splitPath(pathname);
    for (const route of this.routes) {
      if (route.method !== upper) continue;
      if (route.segments.length !== segments.length) continue;
      const params: Record<string, string> = {};
      let matched = true;
      for (let index = 0; index < route.segments.length; index += 1) {
        const expected = route.segments[index] as string;
        const actual = segments[index] as string;
        if (expected.startsWith(":")) {
          params[expected.slice(1)] = decodeURIComponent(actual);
        } else if (expected !== actual) {
          matched = false;
          break;
        }
      }
      if (matched) return { route, params };
    }
    return null;
  }

  listRoutes(): Array<{ method: string; path: string; auth: RouteAuth }> {
    return this.routes.map((route) => ({
      method: route.method,
      path: `/${route.segments.map((segment) => (segment.startsWith(":") ? `:${segment.slice(1)}` : segment)).join("/")}`,
      auth: route.auth,
    }));
  }
}

function splitPath(value: string): string[] {
  return value.split("/").filter((segment) => segment.length > 0);
}
