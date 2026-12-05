import { redactValue } from "./redact.ts";

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;
export type LogLevel = keyof typeof LEVELS;

export interface LogEntry {
  at: string;
  level: LogLevel;
  message: string;
  fields?: Record<string, unknown>;
}

export class Logger {
  private level: LogLevel;
  private readonly ring: LogEntry[] = [];
  private readonly maxRing = 500;
  private bindings: Record<string, unknown>;

  constructor(level: string = "info", bindings: Record<string, unknown> = {}) {
    this.level = (level in LEVELS ? level : "info") as LogLevel;
    this.bindings = bindings;
  }

  setLevel(level: string): void {
    if (level in LEVELS) this.level = level as LogLevel;
  }

  child(bindings: Record<string, unknown>): Logger {
    const child = new Logger(this.level, { ...this.bindings, ...bindings });
    child.ringRef = this.ring;
    return child;
  }

  private ringRef: LogEntry[] = this.ring;

  log(level: LogLevel, message: string, fields?: Record<string, unknown>): void {
    if (LEVELS[level] < LEVELS[this.level]) return;
    const entry: LogEntry = {
      at: new Date().toISOString(),
      level,
      message,
      fields: redactValue({ ...this.bindings, ...(fields ?? {}) }) as Record<string, unknown>,
    };
    this.ringRef.push(entry);
    if (this.ringRef.length > this.maxRing) this.ringRef.splice(0, this.ringRef.length - this.maxRing);
    const line = JSON.stringify(entry);
    if (level === "error") process.stderr.write(`${line}\n`);
    else process.stdout.write(`${line}\n`);
  }

  debug(message: string, fields?: Record<string, unknown>): void {
    this.log("debug", message, fields);
  }

  info(message: string, fields?: Record<string, unknown>): void {
    this.log("info", message, fields);
  }

  warn(message: string, fields?: Record<string, unknown>): void {
    this.log("warn", message, fields);
  }

  error(message: string, fields?: Record<string, unknown>): void {
    this.log("error", message, fields);
  }

  recent(limit = 100): LogEntry[] {
    return this.ringRef.slice(-limit);
  }
}

export const logger = new Logger(process.env.TGG_LOG_LEVEL ?? "info", { service: "tgg-model-cloud" });
