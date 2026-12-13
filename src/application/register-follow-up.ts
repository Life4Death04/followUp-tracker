/**
 * Register a follow-up for an opportunity.
 *
 * Atomic transaction: append the FollowUp row AND apply the state-machine patch
 * to the opportunity (status + nextFollowUpAt + trash fields) together.
 *
 * Guards:
 * - Rejects with DomainError('NOT_FOUND') if the opportunity is missing.
 * - Rejects with DomainError('CONTACT_BLOCKED') if `doNotContactAt` is set.
 * - Enforces the mandatory reschedule via the state machine
 *   (DomainError('RESCHEDULE_REQUIRED')).
 */

import { DomainError } from '@/domain/errors';
import { Channel, Direction, FollowUp, FollowUpOutcome, isOpenKeepingOutcome } from '@/domain/follow-up';
import { isOpenStatus, Opportunity } from '@/domain/opportunity';
import type { Clock, IdGenerator } from '@/domain/ports';
import { applyFollowUpOutcome } from '@/domain/state-machine';
import type {
  FollowUpRepository,
  OpportunityRepository,
  TransactionRunner,
} from './ports';

export interface RegisterFollowUpInput {
  readonly opportunityId: string;
  readonly channel: Channel;
  readonly direction: Direction;
  readonly outcome: FollowUpOutcome;
  readonly notes?: string | null;
  /** When the contact happened; defaults to now. */
  readonly contactedAt?: number;
  /** Required for open-keeping outcomes; otherwise ignored. */
  readonly nextFollowUpAt?: number | null;
  /** Accepted only when rejecting the opportunity. */
  readonly markDoNotContact?: boolean;
}

export interface RegisterFollowUpResult {
  readonly opportunity: Opportunity;
  readonly followUp: FollowUp;
}

export interface RegisterFollowUpDeps {
  readonly opportunities: OpportunityRepository;
  readonly followUps: FollowUpRepository;
  readonly tx: TransactionRunner;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export function makeRegisterFollowUp(deps: RegisterFollowUpDeps) {
  return async function registerFollowUp(
    input: RegisterFollowUpInput,
  ): Promise<RegisterFollowUpResult> {
    const now = deps.clock.now();

    return deps.tx.run(() => {
      const current = deps.opportunities.findById(input.opportunityId);
      if (!current) throw new DomainError('NOT_FOUND', 'Opportunity not found.');
      if (current.doNotContactAt !== null) throw new DomainError('CONTACT_BLOCKED', 'This opportunity is marked as "do not contact"; follow-ups are blocked.');
      if (current.deletedAt !== null || !isOpenStatus(current.status)) throw new DomainError('INVALID_STATE', 'Follow-ups can only be registered for active opportunities.');
      if (input.markDoNotContact && input.outcome !== FollowUpOutcome.REJECTED) throw new DomainError('INVALID_STATE', 'Do not contact can only be set when rejecting an opportunity.');
      const next = input.nextFollowUpAt;
      if (isOpenKeepingOutcome(input.outcome) && (next === undefined || next === null)) throw new DomainError('RESCHEDULE_REQUIRED', 'Select the next follow-up date.');
      if (isOpenKeepingOutcome(input.outcome) && (typeof next !== 'number' || !Number.isFinite(next) || next <= now)) throw new DomainError('INVALID_DATE', 'The next follow-up must be a valid future date.');
      const transition = applyFollowUpOutcome(current, { outcome: input.outcome, nextFollowUpAt: next }, now);
      const followUp: FollowUp = { id: deps.ids.newId(), opportunityId: current.id, channel: input.channel, direction: input.direction, outcome: input.outcome, contactedAt: input.contactedAt ?? now, notes: input.notes ?? null, createdAt: now };
      const updated: Opportunity = { ...current, status: transition.status, nextFollowUpAt: transition.nextFollowUpAt, deletedAt: transition.deletedAt, statusBeforeDiscard: transition.statusBeforeDiscard, doNotContactAt: input.markDoNotContact ? now : current.doNotContactAt, updatedAt: now };
      deps.followUps.insert(followUp);
      deps.opportunities.update(updated);
      return { opportunity: updated, followUp };
    });
  };
}
