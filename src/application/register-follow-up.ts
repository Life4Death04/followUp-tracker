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
import { Channel, Direction, FollowUp, FollowUpOutcome } from '@/domain/follow-up';
import { Opportunity, OpportunityStatus } from '@/domain/opportunity';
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

    const current = deps.opportunities.findById(input.opportunityId);
    if (!current) {
      throw new DomainError('NOT_FOUND', 'Opportunity not found.');
    }
    if (
      current.deletedAt !== null ||
      current.status === OpportunityStatus.DISCARDED ||
      current.status === OpportunityStatus.CONVERTED
    ) {
      throw new DomainError(
        'INVALID_STATE',
        'Follow-ups can only be registered for active opportunities.',
      );
    }
    if (current.doNotContactAt !== null) {
      throw new DomainError(
        'CONTACT_BLOCKED',
        'This opportunity is marked as "do not contact"; follow-ups are blocked.',
      );
    }

    // Throws RESCHEDULE_REQUIRED for open-keeping outcomes without a next date.
    const transition = applyFollowUpOutcome(
      current,
      { outcome: input.outcome, nextFollowUpAt: input.nextFollowUpAt },
      now,
    );

    const followUp: FollowUp = {
      id: deps.ids.newId(),
      opportunityId: current.id,
      channel: input.channel,
      direction: input.direction,
      outcome: input.outcome,
      contactedAt: input.contactedAt ?? now,
      notes: input.notes ?? null,
      createdAt: now,
    };

    const updated: Opportunity = {
      ...current,
      status: transition.status,
      nextFollowUpAt: transition.nextFollowUpAt,
      deletedAt: transition.deletedAt,
      statusBeforeDiscard: transition.statusBeforeDiscard,
      updatedAt: now,
    };

    await deps.tx.run(() => {
      deps.followUps.insert(followUp);
      deps.opportunities.update(updated);
    });

    return { opportunity: updated, followUp };
  };
}
