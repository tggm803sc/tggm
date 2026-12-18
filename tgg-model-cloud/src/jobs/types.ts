import type { AppContext } from "../app.ts";

export const WORKFLOW_KINDS = [
  "registry.verify",
  "registry.import",
  "model.evaluate",
  "model.compare",
  "deploy.promote",
] as const;
export type WorkflowKind = (typeof WORKFLOW_KINDS)[number];

export type JobStatus = "queued" | "running" | "completed" | "failed" | "cancelled" | "interrupted";
export type StepStatus = "pending" | "running" | "completed" | "failed" | "skipped";

export interface JobStep {
  id: string;
  label: string;
  status: StepStatus;
  attempts: number;
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  result?: unknown;
}

export interface JobRecord {
  id: string;
  workflow: WorkflowKind;
  input: Record<string, unknown>;
  status: JobStatus;
  progress: number;
  steps: JobStep[];
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
  requestedBy: { actor: string; role: string };
  error?: string;
  result?: unknown;
  resumeCount: number;
}

export interface JobLogLine {
  at: string;
  level: "info" | "warn" | "error";
  message: string;
  meta?: Record<string, unknown>;
}

export interface WorkflowContext {
  app: AppContext;
  jobId: string;
  input: Record<string, unknown>;
  attempt: number;
  actor: { actor: string; role: string };
  log: (message: string, meta?: Record<string, unknown>) => Promise<void>;
  throwIfCancelled: () => void;
}

export interface StepDefinition {
  id: string;
  label: string;
  run: (context: WorkflowContext, previous: Record<string, unknown>) => Promise<unknown>;
}

export interface WorkflowDefinition {
  kind: WorkflowKind;
  description: string;
  /** Normalize and validate the request; throws a 400 on bad input. */
  validate: (input: Record<string, unknown>) => Record<string, unknown>;
  steps: StepDefinition[];
}
