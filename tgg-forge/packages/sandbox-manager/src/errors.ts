/**
 * TGG Sandbox Manager — typed failure handling.
 *
 * All operational failures surface as {@link SandboxError} with a stable
 * machine-readable `code`, so callers can branch on failure kind without
 * parsing messages.
 */

export type SandboxErrorCode =
  | 'NOT_FOUND'
  | 'ALREADY_EXISTS'
  | 'CHECKSUM_MISMATCH'
  | 'VERSION_MISMATCH'
  | 'INVALID_ARGUMENT'
  | 'PROVIDER_ERROR'
  | 'PARTIAL_FAILURE'
  | 'STATE_OWNERSHIP_MISMATCH';

export class SandboxError extends Error {
  readonly code: SandboxErrorCode;
  readonly detail?: unknown;

  constructor(code: SandboxErrorCode, message: string, detail?: unknown) {
    super(message);
    this.name = 'SandboxError';
    this.code = code;
    this.detail = detail;
    // Restore prototype chain for instanceof across transpilation targets.
    Object.setPrototypeOf(this, SandboxError.prototype);
  }
}

export function isSandboxError(e: unknown): e is SandboxError {
  return e instanceof SandboxError;
}