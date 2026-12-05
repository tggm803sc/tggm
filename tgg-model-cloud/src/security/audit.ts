import path from "node:path";
import { appendFile, mkdir } from "node:fs/promises";
import { newId, nowIso, readJsonLines } from "../core/fsx.ts";
import { redactValue } from "../core/redact.ts";

export type AuditOutcome = "success" | "denied" | "failure";

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  role: string;
  action: string;
  target?: string;
  outcome: AuditOutcome;
  ip?: string;
  meta?: Record<string, unknown>;
}

export interface AuditInput {
  actor: string;
  role: string;
  action: string;
  target?: string;
  outcome?: AuditOutcome;
  ip?: string;
  meta?: Record<string, unknown>;
}

/** Append-only JSONL audit history. Never stores tokens: values are redacted first. */
export class AuditLog {
  private readonly file: string;
  private readonly dir: string;

  constructor(dataDir: string) {
    this.dir = path.join(dataDir, "audit");
    this.file = path.join(this.dir, "audit.jsonl");
  }

  async init(): Promise<void> {
    await mkdir(this.dir, { recursive: true });
  }

  async append(input: AuditInput): Promise<AuditEntry> {
    const entry: AuditEntry = {
      id: newId("aud"),
      at: nowIso(),
      actor: input.actor,
      role: input.role,
      action: input.action,
      target: input.target,
      outcome: input.outcome ?? "success",
      ip: input.ip,
      meta: input.meta === undefined ? undefined : (redactValue(input.meta) as Record<string, unknown>),
    };
    await mkdir(this.dir, { recursive: true });
    await appendFile(this.file, `${JSON.stringify(entry)}\n`, { mode: 0o600 });
    return entry;
  }

  async list(options: { limit?: number; action?: string; actor?: string } = {}): Promise<AuditEntry[]> {
    const limit = Math.min(Math.max(options.limit ?? 100, 1), 1000);
    const entries = await readJsonLines<AuditEntry>(this.file, 5000);
    return entries
      .filter((entry) => (options.action ? entry.action.startsWith(options.action) : true))
      .filter((entry) => (options.actor ? entry.actor === options.actor : true))
      .slice(-limit)
      .reverse();
  }

  get filePath(): string {
    return this.file;
  }
}
