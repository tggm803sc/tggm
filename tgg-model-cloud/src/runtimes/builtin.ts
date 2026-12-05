import type { RuntimeDescriptor } from "./types.ts";

export const EMBEDDING_DIMENSIONS = 256;

const WORD_PATTERN = /[a-z0-9]+/g;

export function tokenize(text: string): string[] {
  const words = text.toLowerCase().match(WORD_PATTERN) ?? [];
  const tokens = [...words];
  for (let index = 0; index < words.length - 1; index += 1) {
    tokens.push(`${words[index]}~${words[index + 1]}`);
  }
  return tokens;
}

/** FNV-1a 32-bit, stable across processes and platforms. */
export function fnv1a(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function normalizeVector(vector: number[]): number[] {
  let magnitude = 0;
  for (const value of vector) magnitude += value * value;
  magnitude = Math.sqrt(magnitude);
  if (magnitude === 0) return vector.slice();
  return vector.map((value) => value / magnitude);
}

/**
 * Deterministic hashed bag-of-words embedding. This is real local computation,
 * not a neural model: it is labelled as lexical wherever it is reported.
 */
export function embedText(text: string, dimensions = EMBEDDING_DIMENSIONS): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  const tokens = tokenize(text);
  if (tokens.length === 0) return vector;
  const weight = 1 / Math.sqrt(tokens.length);
  for (const token of tokens) {
    const hash = fnv1a(token);
    const index = hash % dimensions;
    const sign = ((hash >>> 16) & 1) === 1 ? 1 : -1;
    vector[index] = (vector[index] ?? 0) + sign * weight;
  }
  return normalizeVector(vector);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < length; index += 1) {
    const left = a[index] ?? 0;
    const right = b[index] ?? 0;
    dot += left * right;
    normA += left * left;
    normB += right * right;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / Math.sqrt(normA * normB);
}

export interface LabeledExample {
  text: string;
  label: string;
}

export interface ClassifierPrediction {
  label: string;
  confidence: number;
  scores: Array<{ label: string; score: number }>;
  trainingRows: number;
  labels: string[];
}

/**
 * Hashed-feature nearest-centroid classifier trained locally on a registered
 * dataset. No network, no model weights, no simulated output: the returned
 * label comes from arithmetic over the training rows.
 */
export class HashedCentroidClassifier {
  private readonly centroids = new Map<string, number[]>();
  private readonly counts = new Map<string, number>();
  private trainingRows = 0;
  private labels: string[] = [];
  private readonly dimensions: number;

  constructor(dimensions = EMBEDDING_DIMENSIONS) {
    this.dimensions = dimensions;
  }

  train(examples: LabeledExample[]): this {
    if (examples.length === 0) throw new Error("Cannot train on zero examples");
    const sums = new Map<string, number[]>();
    for (const example of examples) {
      const vector = embedText(example.text, this.dimensions);
      const current = sums.get(example.label) ?? new Array<number>(this.dimensions).fill(0);
      for (let index = 0; index < vector.length; index += 1) {
        current[index] = (current[index] ?? 0) + (vector[index] ?? 0);
      }
      sums.set(example.label, current);
      this.counts.set(example.label, (this.counts.get(example.label) ?? 0) + 1);
      this.trainingRows += 1;
    }
    for (const [label, vector] of sums) {
      this.centroids.set(label, normalizeVector(vector));
    }
    this.labels = [...this.centroids.keys()].sort();
    return this;
  }

  predict(text: string): ClassifierPrediction {
    if (this.centroids.size === 0) throw new Error("Classifier has not been trained");
    const vector = embedText(text, this.dimensions);
    const raw = this.labels.map((label) => ({
      label,
      score: cosineSimilarity(vector, this.centroids.get(label) ?? []),
    }));
    const temperature = 0.15;
    const max = Math.max(...raw.map((entry) => entry.score / temperature));
    const exps = raw.map((entry) => ({ label: entry.label, value: Math.exp(entry.score / temperature - max) }));
    const total = exps.reduce((sum, entry) => sum + entry.value, 0) || 1;
    const scores = raw
      .map((entry, index) => ({ label: entry.label, score: (exps[index]?.value ?? 0) / total }))
      .sort((a, b) => b.score - a.score);
    const best = scores[0] ?? { label: "unknown", score: 0 };
    return {
      label: best.label,
      confidence: Number(best.score.toFixed(6)),
      scores,
      trainingRows: this.trainingRows,
      labels: [...this.labels],
    };
  }

  get trainedRows(): number {
    return this.trainingRows;
  }
}

export const builtinEmbeddingDescriptor: RuntimeDescriptor = {
  id: "builtin-embedding",
  label: "Built-in lexical embedding",
  status: "available",
  capabilities: ["text.embed"],
  reason: "Deterministic 256-dimension hashed lexical embedding. Real local computation, not a neural model.",
  checkedAt: new Date(0).toISOString(),
  install: undefined,
};

export const builtinClassifierDescriptor: RuntimeDescriptor = {
  id: "builtin-classifier",
  label: "Built-in hashed-centroid classifier",
  status: "available",
  capabilities: ["text.classify"],
  reason: "Trains locally on a registered JSONL/CSV dataset with a label field. No network calls.",
  checkedAt: new Date(0).toISOString(),
};
