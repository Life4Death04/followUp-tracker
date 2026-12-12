/**
 * FollowUp domain entity.
 *
 * PURE domain code: no react-native / expo imports.
 *
 * FollowUp rows are APPEND-ONLY: registering a new follow-up never mutates or
 * deletes prior rows, preserving the full contact history for an opportunity.
 * The scheduled next date is NOT stored here; it lives only on Opportunity.
 */

/** Communication channel used for the contact. */
export const Channel = {
  PHONE: 'PHONE',
  WHATSAPP: 'WHATSAPP',
} as const;

export type Channel = (typeof Channel)[keyof typeof Channel];

/**
 * Who initiated the contact.
 *
 * - OUTBOUND: the salesperson reached out to the customer.
 * - INBOUND:  the customer reached out to the salesperson.
 */
export const Direction = {
  OUTBOUND: 'OUTBOUND',
  INBOUND: 'INBOUND',
} as const;

export type Direction = (typeof Direction)[keyof typeof Direction];

/**
 * Result of a contact attempt. Drives the opportunity state machine
 * (see ./state-machine.ts).
 *
 * Open-keeping outcomes (keep the opportunity open, require a next date):
 * - NO_ANSWER
 * - AWAITING_RESPONSE
 * - CONSIDERING
 * - RESCHEDULE_REQUESTED
 * - ACCEPTED           (customer accepted but the deal is NOT closed yet)
 *
 * Terminal outcomes:
 * - CONTRACTED         (deal closed -> CONVERTED)
 * - REJECTED           (customer declined -> DISCARDED / trash)
 */
export const FollowUpOutcome = {
  NO_ANSWER: 'NO_ANSWER',
  AWAITING_RESPONSE: 'AWAITING_RESPONSE',
  CONSIDERING: 'CONSIDERING',
  RESCHEDULE_REQUESTED: 'RESCHEDULE_REQUESTED',
  ACCEPTED: 'ACCEPTED',
  CONTRACTED: 'CONTRACTED',
  REJECTED: 'REJECTED',
} as const;

export type FollowUpOutcome =
  (typeof FollowUpOutcome)[keyof typeof FollowUpOutcome];

/** Outcomes that keep the opportunity open and REQUIRE a next follow-up date. */
export const OPEN_KEEPING_OUTCOMES: readonly FollowUpOutcome[] = [
  FollowUpOutcome.NO_ANSWER,
  FollowUpOutcome.AWAITING_RESPONSE,
  FollowUpOutcome.CONSIDERING,
  FollowUpOutcome.RESCHEDULE_REQUESTED,
  FollowUpOutcome.ACCEPTED,
];

export function isOpenKeepingOutcome(outcome: FollowUpOutcome): boolean {
  return OPEN_KEEPING_OUTCOMES.includes(outcome);
}

export interface FollowUp {
  readonly id: string;
  readonly opportunityId: string;
  readonly channel: Channel;
  readonly direction: Direction;
  readonly outcome: FollowUpOutcome;
  /** When the contact actually happened (epoch ms, UTC). */
  readonly contactedAt: number;
  readonly notes: string | null;
  readonly createdAt: number;
}
