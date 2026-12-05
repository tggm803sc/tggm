import { createReadStream, createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { payloadTooLarge, badRequest } from "../core/errors.ts";
import { ensureDir } from "../core/fsx.ts";

export function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  if (res.writableEnded) return;
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload).toString(),
    ...headers,
  });
  res.end(payload);
}

export function ipFrom(req: IncomingMessage): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0]?.trim() ?? "unknown";
  }
  return req.socket.remoteAddress ?? "unknown";
}

export async function readJsonBody<T>(req: IncomingMessage, limitBytes: number): Promise<T> {
  const contentLength = Number.parseInt(String(req.headers["content-length"] ?? ""), 10);
  if (Number.isFinite(contentLength) && contentLength > limitBytes) {
    throw payloadTooLarge(`Request body exceeds ${limitBytes} bytes`);
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > limitBytes) throw payloadTooLarge(`Request body exceeds ${limitBytes} bytes`);
    chunks.push(buffer);
  }
  if (size === 0) return {} as T;
  const text = Buffer.concat(chunks).toString("utf8");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw badRequest("Request body must be valid JSON");
  }
}

export async function readRawBody(req: IncomingMessage, limitBytes: number): Promise<Buffer> {
  const contentLength = Number.parseInt(String(req.headers["content-length"] ?? ""), 10);
  if (Number.isFinite(contentLength) && contentLength > limitBytes) {
    throw payloadTooLarge(`Payload exceeds ${limitBytes} bytes`);
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > limitBytes) throw payloadTooLarge(`Payload exceeds ${limitBytes} bytes`);
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

export async function streamBodyToFile(req: IncomingMessage, file: string, limitBytes: number): Promise<{ sizeBytes: number }> {
  const contentLength = Number.parseInt(String(req.headers["content-length"] ?? ""), 10);
  if (Number.isFinite(contentLength) && contentLength > limitBytes) {
    throw payloadTooLarge(`Artifact exceeds ${limitBytes} bytes`);
  }
  await ensureDir(path.dirname(file));
  let sizeBytes = 0;
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      sizeBytes += chunk.byteLength;
      if (sizeBytes > limitBytes) {
        callback(payloadTooLarge(`Artifact exceeds ${limitBytes} bytes`));
        return;
      }
      callback(null, chunk);
    },
  });
  await pipeline(req, counter, createWriteStream(file, { mode: 0o600 }));
  return { sizeBytes };
}

export async function serveFile(
  res: ServerResponse,
  file: string,
  options: { contentType: string; cacheControl: string; status?: number; method?: string },
): Promise<void> {
  const stat = await fs.stat(file);
  res.writeHead(options.status ?? 200, {
    "content-type": options.contentType,
    "content-length": stat.size.toString(),
    "cache-control": options.cacheControl,
  });
  if (options.method === "HEAD") {
    res.end();
    return;
  }
  const content = await fs.readFile(file);
  res.end(content);
}

export async function sendFileDownload(
  res: ServerResponse,
  file: string,
  filename: string,
  contentType = "application/octet-stream",
): Promise<void> {
  const stat = await fs.stat(file);
  const safe = filename.replace(/["\r\n]/g, "_").slice(0, 180) || "artifact.bin";
  res.writeHead(200, {
    "content-type": contentType,
    "content-length": stat.size.toString(),
    "content-disposition": `attachment; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(safe)}`,
    "cache-control": "no-store",
  });
  await pipeline(createReadStream(file), res);
}

export function contentTypeFor(file: string): string {
  if (file.endsWith(".html")) return "text/html; charset=utf-8";
  if (file.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (file.endsWith(".css")) return "text/css; charset=utf-8";
  if (file.endsWith(".json")) return "application/json; charset=utf-8";
  if (file.endsWith(".svg")) return "image/svg+xml";
  if (file.endsWith(".png")) return "image/png";
  if (file.endsWith(".ico")) return "image/x-icon";
  if (file.endsWith(".woff2")) return "font/woff2";
  return "application/octet-stream";
}
