import { approveForWorld, getAsset, saveVersion } from './library.js';
import { createWorkshopReviewLibrary } from './workshop-snapshot.js';

export const REVIEW_ROUTE = '/builder-api/scene-review';
export const APPROVAL_ROUTE = '/builder-api/scene-approval';
const DIGEST = /^[0-9a-f]{64}$/;
const REVIEW_ID = /^[0-9a-f]{32}$/;
export const REVIEW_FIELDS = Object.freeze({
  'transform.lift': [0, 2],
  'transform.scale': [0.2, 3],
  'transform.rotateY': [0, 2 * Math.PI],
  'material.baseColor': null,
  'material.roughness': [0, 1],
  'material.metalness': [0, 1],
});

function normaliseValue(field, value) {
  if (!Object.hasOwn(REVIEW_FIELDS, field)) throw new Error('That field cannot be reviewed.');
  const bounds = REVIEW_FIELDS[field];
  if (bounds === null && typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  if (bounds && typeof value === 'number' && Number.isFinite(value) && value >= bounds[0] && value <= bounds[1]) return value;
  throw new Error('Enter a valid value within the allowed range.');
}

export function prepareWorkshopReview(asset, field, value) {
  const raw = createWorkshopReviewLibrary(asset);
  if (!raw) throw new Error('Open a saved procedural scene first.');
  const library = JSON.parse(raw);
  const [saved] = library.assets;
  const result = normaliseValue(field, value);
  const [group, key] = field.split('.');
  const before = saved.payload[group][key];
  if (before === result) throw new Error('The proposed value matches the saved scene.');
  return {
    library,
    proposal: { assetId: saved.id, expectedVersion: saved.version, edits: { [group]: { [key]: result } } },
    expected: { field, before, after: result },
    sourceJSON: raw,
  };
}

function matchesChanges(receipt, spec) {
  const value = receipt?.changes;
  return Array.isArray(value) && value.length === 1 &&
    ['field', 'before', 'after'].every(key => value[0]?.[key] === spec.expected[key]);
}

export function verifyWorkshopReview(receipt, spec) {
  if (receipt?.schema !== 'tgg.ai-studio.builder-dry-review.v1' ||
      receipt.status !== 'preview_only' || receipt.sourceFormat !== spec.library.format ||
      !REVIEW_ID.test(receipt.reviewId || '') || receipt.assetId !== spec.proposal.assetId ||
      receipt.expectedVersion !== spec.proposal.expectedVersion ||
      receipt.primitive !== spec.library.assets[0].payload.primitive ||
      !DIGEST.test(receipt.baseProjectionSha256 || '') || !DIGEST.test(receipt.candidateProjectionSha256 || '') ||
      receipt.baseProjectionSha256 === receipt.candidateProjectionSha256 ||
      receipt.filesChanged !== false || receipt.approvalGranted !== false || receipt.modelInvoked !== false ||
      !matchesChanges(receipt, spec)) {
    throw new Error('The reviewer did not return evidence for this exact saved edit.');
  }
  return receipt;
}

export function approvalRequest(review) {
  const { reviewId, assetId, expectedVersion, baseProjectionSha256, candidateProjectionSha256 } = review;
  return { reviewId, assetId, expectedVersion, baseProjectionSha256, candidateProjectionSha256, confirmed: true };
}

export function workshopReviewIsCurrent(library, spec) {
  const asset = getAsset(library, spec.proposal.assetId);
  return Boolean(asset && createWorkshopReviewLibrary(asset) === spec.sourceJSON);
}

export function applyWorkshopApproval(library, spec, review, approval) {
  verifyWorkshopReview(review, spec);
  const expected = approvalRequest(review);
  if (approval?.schema !== 'tgg.ai-studio.builder-approval.v1' ||
      approval.status !== 'approved_for_local_builder_apply' || approval.filesChanged !== false ||
      approval.approvalGranted !== true || approval.modelInvoked !== false || approval.sourceFormat !== spec.library.format ||
      !['reviewId','assetId','expectedVersion','baseProjectionSha256','candidateProjectionSha256']
        .every(key => approval[key] === expected[key]) || !matchesChanges(approval, spec)) {
    throw new Error('This exact change was not approved.');
  }
  if (!workshopReviewIsCurrent(library, spec)) throw new Error('The saved scene changed. Request a fresh review.');
  const asset = getAsset(library, review.assetId);
  const [group,key] = spec.expected.field.split('.');
  const payload = { ...asset.payload, [group]: { ...asset.payload[group], [key]: spec.expected.after } };
  return approveForWorld(saveVersion(library, asset.id, payload, 'Reviewed local edit'), asset.id, { approved: false });
}

/** Undo retains the applied revision in history; it never rolls the revision number back. */
export function undoWorkshopApproval(library, {assetId, appliedVersion, priorPayload, appliedSnapshot}) {
  const asset = getAsset(library, assetId);
  if (!asset || asset.version !== appliedVersion || createWorkshopReviewLibrary(asset) !== appliedSnapshot) {
    throw new Error('The saved scene changed. This undo is stale.');
  }
  return approveForWorld(saveVersion(library, assetId, priorPayload, 'Undo reviewed local edit'), assetId, { approved: false });
}
