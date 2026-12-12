/**
 * Typed domain errors. PURE: no react-native / expo imports.
 *
 * Use these instead of plain Error so callers (use cases, UI) can branch on a
 * stable `code` rather than parsing messages.
 */

export type DomainErrorCode =
  /** An open-keeping outcome was registered without the mandatory next date. */
  | 'RESCHEDULE_REQUIRED'
  /** A contact action was attempted on a "do not contact" opportunity. */
  | 'CONTACT_BLOCKED'
  /** The referenced opportunity does not exist. */
  | 'NOT_FOUND'
  /** The operation is not valid for the opportunity's current state. */
  | 'INVALID_STATE'
  /** A required timestamp is not valid for the requested transition. */
  | 'INVALID_DATE';

export class DomainError extends Error {
  readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode, message: string) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    // Restore prototype chain for instanceof checks under transpilation.
    Object.setPrototypeOf(this, DomainError.prototype);
  }
}

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError;
}
