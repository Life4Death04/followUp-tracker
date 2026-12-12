/**
 * Opportunity domain entity.
 *
 * PURE domain code: this file MUST NOT import react-native, expo-*, expo-sqlite,
 * or any I/O library. It only describes data and is safe to run under plain Node
 * (Jest). Infrastructure maps database rows to/from these types.
 *
 * Timestamp convention (see ./dates.ts): every timestamp is stored as epoch
 * milliseconds in UTC (an integer). "Today"/"overdue"/"upcoming" are derived in
 * the DEVICE LOCAL timezone at read time, never baked into stored values.
 */

/**
 * Lifecycle status of an opportunity.
 *
 * - NEW:         captured, no follow-up registered yet.
 * - IN_PROGRESS: at least one open-keeping follow-up registered; still working it.
 * - CONVERTED:   the deal closed (CONTRACTED outcome). Terminal (success).
 * - DISCARDED:   rejected or manually discarded; lives in trash for a retention
 *                window before being hard-deleted.
 */
export const OpportunityStatus = {
  NEW: 'NEW',
  IN_PROGRESS: 'IN_PROGRESS',
  CONVERTED: 'CONVERTED',
  DISCARDED: 'DISCARDED',
} as const;

export type OpportunityStatus =
  (typeof OpportunityStatus)[keyof typeof OpportunityStatus];

/** Statuses that represent an opportunity still open for contact/work. */
export const OPEN_STATUSES: readonly OpportunityStatus[] = [
  OpportunityStatus.NEW,
  OpportunityStatus.IN_PROGRESS,
];

export function isOpenStatus(status: OpportunityStatus): boolean {
  return status === OpportunityStatus.NEW || status === OpportunityStatus.IN_PROGRESS;
}

export interface Opportunity {
  readonly id: string;
  /** E.164-ish phone string, normalized on input (e.g. "+10000000000"). */
  readonly phoneNumber: string;
  readonly customerName: string | null;
  /**
   * Relative storage key of the comparison photo (e.g. "photos/<uuid>.jpg").
   * Nullable in the database, but REQUIRED by create-time validation. The
   * absolute file URI is never stored; it is rebuilt from the key at read time.
   */
  readonly comparisonImageKey: string | null;
  readonly initialNotes: string | null;
  /** Explicit consent for phone calls. Independent from WhatsApp consent. */
  readonly isPhoneContactAllowed: boolean;
  /** Explicit consent for WhatsApp messages. Independent from phone consent. */
  readonly isWhatsAppContactAllowed: boolean;
  /** When the opportunity was captured (epoch ms, UTC). */
  readonly capturedAt: number;
  readonly status: OpportunityStatus;
  /**
   * The single scheduled next contact date (epoch ms, UTC) or null.
   * There is AT MOST ONE next follow-up per opportunity and it lives ONLY here,
   * never duplicated on FollowUp rows.
   */
  readonly nextFollowUpAt: number | null;
  /**
   * When the opportunity was marked as registered in the external CRM
   * (epoch ms, UTC) or null. No external integration is performed; this is a
   * local bookkeeping flag. Among CONVERTED opportunities, null means "pending
   * CRM registration" and non-null means "already registered".
   */
  readonly crmRegisteredAt: number | null;
  /**
   * "Do not contact again" marker (epoch ms, UTC) or null.
   *
   * ORTHOGONAL to status: null means the customer is contactable; a timestamp
   * means contact actions (call / WhatsApp / register-follow-up) must be blocked
   * by a guard and the opportunity is excluded from the pending-contact agenda.
   * Setting it does NOT change `status`.
   */
  readonly doNotContactAt: number | null;
  /** Soft-delete marker (epoch ms, UTC) or null. Non-null => lives in trash. */
  readonly deletedAt: number | null;
  /** Status the opportunity had right before being discarded, for restore. */
  readonly statusBeforeDiscard: OpportunityStatus | null;
  readonly createdAt: number;
  readonly updatedAt: number;
}
