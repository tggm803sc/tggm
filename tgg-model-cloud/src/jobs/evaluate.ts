import { badRequest } from "../core/errors.ts";
import type { ModelRegistry } from "../registry/store.ts";
import { HashedCentroidClassifier, cosineSimilarity, embedText } from "../runtimes/builtin.ts";

export type EvalMode = "classify" | "embed";

export interface EvalOptions {
  datasetId: string;
  mode: EvalMode;
  /** Optional holdout fraction override, clamped to 0.1-0.9. */
  holdout?: number;
}

export interface EvalResult {
  mode: EvalMode;
  dataset: { id: string; name: string; rows: number; labels: string[] };
  split: { strategy: "holdout" | "train-on-all"; trainRows: number; evalRows: number };
  metrics: Record<string, number>;
  perLabel: Array<{ label: string; support: number; correct: number; accuracy: number }>;
  samples: Array<{ text: string; expected: string; predicted: string; correct: boolean }>;
  note: string;
}

interface LabeledRow {
  text: string;
  label: string;
}

export async function evaluateDataset(registry: ModelRegistry, options: EvalOptions): Promise<EvalResult> {
  const { dataset, rows } = await registry.readDataset(options.datasetId, 5000);
  const labeled = rows
    .map((row) => ({
      text: String(row.text ?? row.input ?? row.prompt ?? row.sentence ?? ""),
      label: String(row.label ?? row.class ?? row.target ?? ""),
    }))
    .filter((row) => row.text.trim().length > 0 && row.label.trim().length > 0) as LabeledRow[];
  if (labeled.length < 4) throw badRequest("Evaluation needs at least 4 labeled rows with `text` and `label` fields");
  const distinctLabels = [...new Set(labeled.map((row) => row.label))];
  if (distinctLabels.length < 2) throw badRequest("Evaluation needs at least two distinct labels");

  const holdout = clamp(options.holdout ?? 0.2, 0.1, 0.9);
  const useHoldout = labeled.length >= 20;
  const splitAt = useHoldout ? Math.max(1, Math.floor(labeled.length * (1 - holdout))) : labeled.length;
  const trainRows = labeled.slice(0, splitAt);
  const evalRows = useHoldout ? labeled.slice(splitAt) : labeled;
  const classifier = new HashedCentroidClassifier().train(trainRows);

  if (options.mode === "classify") {
    const predictions = evalRows.map((row) => {
      const predicted = classifier.predict(row.text).label;
      return { text: row.text.slice(0, 240), expected: row.label, predicted, correct: predicted === row.label };
    });
    const correct = predictions.filter((prediction) => prediction.correct).length;
    const perLabel = distinctLabels.map((label) => {
      const support = predictions.filter((prediction) => prediction.expected === label);
      const hits = support.filter((prediction) => prediction.correct).length;
      return { label, support: support.length, correct: hits, accuracy: support.length === 0 ? 0 : round(hits / support.length) };
    });
    return {
      mode: "classify",
      dataset: { id: dataset.id, name: dataset.name, rows: dataset.rows, labels: dataset.labels },
      split: { strategy: useHoldout ? "holdout" : "train-on-all", trainRows: trainRows.length, evalRows: evalRows.length },
      metrics: {
        accuracy: round(correct / Math.max(predictions.length, 1)),
        evalRows: predictions.length,
        trainRows: trainRows.length,
        labels: distinctLabels.length,
      },
      perLabel,
      samples: predictions.slice(0, 12),
      note: useHoldout
        ? `Deterministic ${Math.round((1 - holdout) * 100)}/${Math.round(holdout * 100)} split in dataset order. Local inference only.`
        : "Fewer than 20 rows: every row was used for training and evaluation (train-on-all). Treat the score as a sanity check, not a benchmark.",
    };
  }

  const vectors = evalRows.map((row) => ({ label: row.label, vector: embedText(row.text) }));
  let sameTotal = 0;
  let sameCount = 0;
  let diffTotal = 0;
  let diffCount = 0;
  for (let left = 0; left < vectors.length; left += 1) {
    for (let right = left + 1; right < vectors.length; right += 1) {
      const a = vectors[left];
      const b = vectors[right];
      if (!a || !b) continue;
      const similarity = cosineSimilarity(a.vector, b.vector);
      if (a.label === b.label) {
        sameTotal += similarity;
        sameCount += 1;
      } else {
        diffTotal += similarity;
        diffCount += 1;
      }
    }
  }
  const sameLabel = sameCount === 0 ? 0 : sameTotal / sameCount;
  const crossLabel = diffCount === 0 ? 0 : diffTotal / diffCount;
  return {
    mode: "embed",
    dataset: { id: dataset.id, name: dataset.name, rows: dataset.rows, labels: dataset.labels },
    split: { strategy: useHoldout ? "holdout" : "train-on-all", trainRows: trainRows.length, evalRows: evalRows.length },
    metrics: {
      sameLabelSimilarity: round(sameLabel),
      crossLabelSimilarity: round(crossLabel),
      separation: round(sameLabel - crossLabel),
      evalRows: evalRows.length,
      trainRows: trainRows.length,
    },
    perLabel: [],
    samples: [],
    note: "Pairwise cosine separation of the built-in lexical embedding over labeled rows. Not a neural retrieval benchmark.",
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number): number {
  return Number(value.toFixed(4));
}
