/**
 * TGG Cloud capacity and cost calculator.
 *
 * Two different numbers live here and they must never be confused:
 *
 * 1. the **reference plan** — slices → storage, memory, CPU, transfer. This is
 *    arithmetic on the benchmark model the product brief supplied.
 * 2. the **cost estimate** — what a slice might cost to operate, from explicit
 *    assumptions that have not been verified against real hardware, bandwidth,
 *    redundancy or support costs.
 *
 * Neither is a TGG price. `benchmarkUsd` is labelled a competitor reference and
 * every estimate carries `verified: false` plus the assumption list that
 * produced it, so a page can show the arithmetic instead of a promise.
 */
import { CLOUD_SLICE_MAX, CLOUD_SLICE_MIN, CloudContractError, normalizePlan } from './contracts.js';
import { SLICE_REFERENCE } from './catalog.js';

/** Illustrative operating assumptions. Replace with measured figures. */
export const DEFAULT_COST_ASSUMPTIONS = Object.freeze({
  storageCostPerTbMonth: 12,
  /** Capacity held for replication or parity, as a multiplier of raw storage. */
  redundancyFactor: 1.5,
  computeCostPerCoreMonth: 6,
  memoryCostPerGbMonth: 1.2,
  transferCostPerTb: 1.5,
  backupCostPerTbMonth: 3,
  supportPerServiceMonth: 4,
  paymentFeePercent: 2.9,
  paymentFeeFixedUsd: 0.3,
  targetMarginPercent: 35,
});

function cents(value) {
  return Math.round(Number(value) * 100) / 100;
}

/** CPU follows the published tiers: one core, then one more per two slices. */
export function coresForSlices(slices) {
  return Math.max(1, Math.ceil(normalizePlan(slices) / 2));
}

/**
 * Reference plan for a slice count. `benchmarkUsd` is the competitor's model at
 * their published per-slice figure — a comparison point, never a TGG quote.
 */
export function buildStoragePlan(slices) {
  const count = normalizePlan(slices);
  const storageGb = count * SLICE_REFERENCE.storageGb;
  const memoryGb = count * SLICE_REFERENCE.memoryGb;
  const transferGb = count * SLICE_REFERENCE.transferGb;

  return {
    slices: count,
    storageGb,
    storageTb: storageGb / 1000,
    memoryGb,
    cpuCores: coresForSlices(count),
    transferGb,
    transferTb: transferGb / 1000,
    network: {
      sharedPortGbps: SLICE_REFERENCE.network.sharedPortGbps,
      dedicatedMbps: SLICE_REFERENCE.network.dedicatedMbps,
      note: 'Shared capacity, not a guaranteed dedicated throughput.',
    },
    benchmark: {
      monthlyUsd: cents(count * SLICE_REFERENCE.benchmarkUsdPerMonth),
      currency: SLICE_REFERENCE.currency,
      perSliceUsd: SLICE_REFERENCE.benchmarkUsdPerMonth,
      basis: SLICE_REFERENCE.source,
      isTggPrice: false,
    },
    access: { ssh: true, root: true, note: 'Administrative access applies only once a real node exists.' },
    purchasable: false,
  };
}

/** Every sellable increment, 1…32 slices, each with its reference plan. */
export function sliceTiers() {
  const tiers = [];
  for (let slices = CLOUD_SLICE_MIN; slices <= CLOUD_SLICE_MAX; slices += 1) {
    tiers.push(buildStoragePlan(slices));
  }
  return tiers;
}

function positiveNumber(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new CloudContractError('invalid_assumption', `${field} must be a non-negative number.`);
  }
  return number;
}

/**
 * Estimated operating cost for one reference plan.
 *
 * The result is arithmetic over assumptions, not measured cost. `verified`
 * stays false until real invoices, bandwidth bills and failure-domain costs
 * replace the defaults.
 */
export function estimateOperatingCost({ slices, assumptions = {}, at = null } = {}) {
  const plan = buildStoragePlan(slices);
  const merged = { ...DEFAULT_COST_ASSUMPTIONS, ...assumptions };
  const margin = positiveNumber(merged.targetMarginPercent, 'targetMarginPercent');
  if (margin >= 100) {
    throw new CloudContractError('invalid_margin', 'targetMarginPercent must be below 100.');
  }
  for (const field of Object.keys(DEFAULT_COST_ASSUMPTIONS)) {
    positiveNumber(merged[field], field);
  }

  const lines = {
    storage: cents(plan.storageTb * merged.storageCostPerTbMonth * merged.redundancyFactor),
    compute: cents(plan.cpuCores * merged.computeCostPerCoreMonth),
    memory: cents(plan.memoryGb * merged.memoryCostPerGbMonth),
    transfer: cents(plan.transferTb * merged.transferCostPerTb),
    backup: cents(plan.storageTb * merged.backupCostPerTbMonth),
    support: cents(merged.supportPerServiceMonth),
  };
  const subtotal = cents(Object.values(lines).reduce((total, value) => total + value, 0));
  const paymentFee = cents((subtotal * merged.paymentFeePercent) / 100 + merged.paymentFeeFixedUsd);
  const monthlyCostUsd = cents(subtotal + paymentFee);
  const recommendedFloorUsd = cents(monthlyCostUsd / (1 - margin / 100));

  return {
    slices: plan.slices,
    plan,
    lines,
    subtotal,
    paymentFee,
    monthlyCostUsd,
    targetMarginPercent: margin,
    recommendedFloorUsd,
    benchmarkUsd: plan.benchmark.monthlyUsd,
    benchmarkDeltaUsd: cents(plan.benchmark.monthlyUsd - monthlyCostUsd),
    assumptions: { ...merged },
    verified: false,
    basis: 'assumption',
    currency: 'USD',
    disclaimer:
      'Estimated from unverified assumptions. Not a TGG price, quote or guarantee, and not a substitute for measured infrastructure cost.',
    at: at == null ? null : new Date(at).toISOString(),
  };
}

/**
 * Compare the competitor benchmark against the estimated cost. A negative
 * margin means matching their price would lose money on these assumptions —
 * worth knowing before publishing anything.
 */
export function compareBenchmark({ slices, assumptions = {} } = {}) {
  const estimate = estimateOperatingCost({ slices, assumptions });
  const benchmark = estimate.benchmarkUsd;
  const cost = estimate.monthlyCostUsd;
  const marginUsd = cents(benchmark - cost);
  return {
    slices: estimate.slices,
    benchmarkUsd: benchmark,
    monthlyCostUsd: cost,
    marginUsd,
    marginPercentOfBenchmark: benchmark > 0 ? cents((marginUsd / benchmark) * 100) : null,
    verdict: marginUsd >= 0 ? 'at-or-above-estimated-cost' : 'below-estimated-cost',
    verified: false,
    note: marginUsd >= 0
      ? 'The benchmark price covers the assumed cost; it is still not a TGG price.'
      : 'Matching the benchmark on these assumptions would sell below assumed cost.',
  };
}

/** A short, honest summary a page can render without recomputing anything. */
export function calculatorSummary({ slices }) {
  const plan = buildStoragePlan(slices);
  const estimate = estimateOperatingCost({ slices });
  const comparison = compareBenchmark({ slices });
  return {
    plan,
    estimate,
    comparison,
    purchasable: false,
    reason: 'No infrastructure is provisioned in this build, so no plan can be ordered.',
  };
}
