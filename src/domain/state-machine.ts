/**
 * Opportunity state machine. PURE: no react-native / expo imports.
 *
 * Given the current opportunity and a new follow-up outcome, it computes the
 * resulting opportunity fields. This is the single source of truth for how a
 * follow-up changes an opportunity; use cases apply the returned patch inside a
 * transaction and never re-implement these rules.
 */

import { DomainError } from './errors';
import {
  FollowUpOutcome,
  isOpenKeepingOutcome,
} from './follow-up';
import { Opportunity, OpportunityStatus } from './opportunity';

export interface FollowUpTransitionInput {
  readonly outcome: FollowUpOutcome;
  /** Required for open-keeping outcomes; ignored for CONTRACTED / REJECTED. */
  readonly nextFollowUpAt?: number | null;
}

/**
 * The subset of Opportunity fields the state machine owns and may change.
 * Use cases merge this patch onto the existing opportunity.
 */
export interface OpportunityTransition {
  readonly status: OpportunityStatus;
  readonly nextFollowUpAt: number | null;
  readonly deletedAt: number | null;
  readonly statusBeforeDiscard: OpportunityStatus | null;
}

/**
 * Compute the opportunity transition for a newly registered follow-up.
 *
 * Rules:
 * - Open-keeping outcomes (NO_ANSWER, AWAITING_RESPONSE, CONSIDERING,
 *   RESCHEDULE_REQUESTED, ACCEPTED) -> status IN_PROGRESS and `nextFollowUpAt`
 *   is MANDATORY. A missing date throws DomainError('RESCHEDULE_REQUIRED').
 *   NOTE: ACCEPTED keeps the opportunity OPEN (it is NOT a conversion).
 * - CONTRACTED -> status CONVERTED, next date cleared.
 * - REJECTED   -> status DISCARDED, sent to trash: `deletedAt = now`,
 *   `statusBeforeDiscard = prior status`, next date cleared.
 *
 * @param current the opportunity before the follow-up.
 * @param input   the follow-up outcome and optional reschedule date.
 * @param now     current time (epoch ms, UTC) — injected for determinism.
 */
export function applyFollowUpOutcome(
  current: Opportunity,
  input: FollowUpTransitionInput,
  now: number,
): OpportunityTransition {
  const { outcome, nextFollowUpAt } = input;

  if (isOpenKeepingOutcome(outcome)) {
    if (nextFollowUpAt === undefined || nextFollowUpAt === null) {
      throw new DomainError(
        'RESCHEDULE_REQUIRED',
        'A next follow-up date is mandatory for this outcome (reschedule is mandatory).',
      );
    }
    return {
      status: OpportunityStatus.IN_PROGRESS,
      nextFollowUpAt,
      deletedAt: null,
      statusBeforeDiscard: null,
    };
  }

  if (outcome === FollowUpOutcome.CONTRACTED) {
    return {
      status: OpportunityStatus.CONVERTED,
      nextFollowUpAt: null,
      deletedAt: null,
      statusBeforeDiscard: null,
    };
  }

  // outcome === REJECTED
  return {
    status: OpportunityStatus.DISCARDED,
    nextFollowUpAt: null,
    deletedAt: now,
    statusBeforeDiscard: current.status,
  };
}
