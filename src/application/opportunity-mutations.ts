/**
 * Small opportunity mutation use cases that do not involve the follow-up state
 * machine: edit details, mark CRM-registered, mark do-not-contact, manual
 * discard (to trash), and restore from trash.
 *
 * All DB writes run inside a transaction and stamp `updatedAt`.
 */

import { DomainError } from '@/domain/errors';
import { isTrashExpired } from '@/domain/dates';
import { Opportunity, OpportunityStatus } from '@/domain/opportunity';
import type { Clock } from '@/domain/ports';
import type { OpportunityRepository, TransactionRunner } from './ports';

export interface OpportunityMutationDeps {
  readonly opportunities: OpportunityRepository;
  readonly tx: TransactionRunner;
  readonly clock: Clock;
}

function requireOpportunity(
  repo: OpportunityRepository,
  id: string,
): Opportunity {
  const found = repo.findById(id);
  if (!found) {
    throw new DomainError('NOT_FOUND', 'Opportunity not found.');
  }
  return found;
}

// ---------------------------------------------------------------------------
// updateOpportunity: edit the user-editable details.
// ---------------------------------------------------------------------------

export interface UpdateOpportunityInput {
  readonly id: string;
  readonly phoneNumber?: string;
  readonly customerName?: string | null;
  readonly initialNotes?: string | null;
  /** Replace the comparison photo key (caller handles old-photo cleanup). */
  readonly comparisonImageKey?: string | null;
  readonly isPhoneContactAllowed?: boolean;
  readonly isWhatsAppContactAllowed?: boolean;
}

export function makeUpdateOpportunity(deps: OpportunityMutationDeps) {
  return async function updateOpportunity(
    input: UpdateOpportunityInput,
  ): Promise<Opportunity> {
    const now = deps.clock.now();
    const current = requireOpportunity(deps.opportunities, input.id);
    if (
      current.deletedAt !== null ||
      current.status === OpportunityStatus.CONVERTED ||
      current.status === OpportunityStatus.DISCARDED
    ) {
      throw new DomainError('INVALID_STATE', 'This opportunity cannot be edited.');
    }

    const updated: Opportunity = {
      ...current,
      phoneNumber: input.phoneNumber ?? current.phoneNumber,
      customerName:
        input.customerName !== undefined
          ? input.customerName
          : current.customerName,
      initialNotes:
        input.initialNotes !== undefined
          ? input.initialNotes
          : current.initialNotes,
      comparisonImageKey:
        input.comparisonImageKey !== undefined
          ? input.comparisonImageKey
          : current.comparisonImageKey,
      isPhoneContactAllowed:
        input.isPhoneContactAllowed ?? current.isPhoneContactAllowed,
      isWhatsAppContactAllowed:
        input.isWhatsAppContactAllowed ?? current.isWhatsAppContactAllowed,
      updatedAt: now,
    };

    await deps.tx.run(() => deps.opportunities.update(updated));
    return updated;
  };
}

// ---------------------------------------------------------------------------
// markCrmRegistered: local bookkeeping flag; NO external integration.
// ---------------------------------------------------------------------------

export function makeMarkCrmRegistered(deps: OpportunityMutationDeps) {
  return async function markCrmRegistered(id: string): Promise<Opportunity> {
    const now = deps.clock.now();
    const current = requireOpportunity(deps.opportunities, id);
    if (
      current.status !== OpportunityStatus.CONVERTED ||
      current.deletedAt !== null
    ) {
      throw new DomainError(
        'INVALID_STATE',
        'Only a converted opportunity can be marked as registered in CRM.',
      );
    }

    if (current.crmRegisteredAt !== null) return current;

    const updated: Opportunity = {
      ...current,
      crmRegisteredAt: now,
      updatedAt: now,
    };

    await deps.tx.run(() => deps.opportunities.update(updated));
    return updated;
  };
}

// ---------------------------------------------------------------------------
// rescheduleOpportunity: update the single next-contact date without inventing
// contact history. Only open, contactable opportunities can be rescheduled.
// ---------------------------------------------------------------------------

export function makeRescheduleOpportunity(deps: OpportunityMutationDeps) {
  return async function rescheduleOpportunity(
    id: string,
    nextFollowUpAt: number,
  ): Promise<Opportunity> {
    const now = deps.clock.now();
    const current = requireOpportunity(deps.opportunities, id);
    if (
      current.deletedAt !== null ||
      (current.status !== OpportunityStatus.NEW &&
        current.status !== OpportunityStatus.IN_PROGRESS) ||
      current.doNotContactAt !== null
    ) {
      throw new DomainError('INVALID_STATE', 'This opportunity cannot be rescheduled.');
    }
    if (!Number.isFinite(nextFollowUpAt) || nextFollowUpAt <= now) {
      throw new DomainError('INVALID_DATE', 'The next follow-up must be in the future.');
    }

    const updated: Opportunity = { ...current, nextFollowUpAt, updatedAt: now };
    await deps.tx.run(() => deps.opportunities.update(updated));
    return updated;
  };
}

// ---------------------------------------------------------------------------
// markDoNotContact: set the "do not contact" marker. ORTHOGONAL to status:
// clears the next follow-up date and removes the opportunity from the agenda,
// but leaves `status` unchanged. Contact guards live in the contact use cases.
// ---------------------------------------------------------------------------

export function makeMarkDoNotContact(deps: OpportunityMutationDeps) {
  return async function markDoNotContact(id: string): Promise<Opportunity> {
    const now = deps.clock.now();
    const current = requireOpportunity(deps.opportunities, id);
    if (
      current.deletedAt !== null ||
      current.status === OpportunityStatus.DISCARDED ||
      current.status === OpportunityStatus.CONVERTED
    ) {
      throw new DomainError('INVALID_STATE', 'This opportunity cannot be blocked.');
    }

    const updated: Opportunity = {
      ...current,
      doNotContactAt: now,
      nextFollowUpAt: null,
      updatedAt: now,
    };

    await deps.tx.run(() => deps.opportunities.update(updated));
    return updated;
  };
}

// ---------------------------------------------------------------------------
// discardOpportunity: manual discard -> DISCARDED + trash (same shape as a
// REJECTED follow-up, but without a follow-up row).
// ---------------------------------------------------------------------------

export function makeDiscardOpportunity(deps: OpportunityMutationDeps) {
  return async function discardOpportunity(id: string): Promise<Opportunity> {
    const now = deps.clock.now();
    const current = requireOpportunity(deps.opportunities, id);

    if (
      current.deletedAt !== null ||
      current.status === OpportunityStatus.DISCARDED ||
      current.status === OpportunityStatus.CONVERTED
    ) {
      throw new DomainError('INVALID_STATE', 'This opportunity cannot be discarded.');
    }

    const updated: Opportunity = {
      ...current,
      status: OpportunityStatus.DISCARDED,
      statusBeforeDiscard: current.status,
      deletedAt: now,
      nextFollowUpAt: null,
      updatedAt: now,
    };

    await deps.tx.run(() => deps.opportunities.update(updated));
    return updated;
  };
}

// ---------------------------------------------------------------------------
// restoreFromTrash: recover a trashed opportunity within the retention window.
//
// Restores `statusBeforeDiscard` and assigns the explicitly selected next date.
// This does not append synthetic contact history.
// ---------------------------------------------------------------------------

export function makeRestoreFromTrash(deps: OpportunityMutationDeps) {
  return async function restoreFromTrash(
    id: string,
    nextFollowUpAt: number,
  ): Promise<Opportunity> {
    const now = deps.clock.now();
    const current = requireOpportunity(deps.opportunities, id);

    if (current.deletedAt === null) {
      throw new DomainError(
        'INVALID_STATE',
        'Opportunity is not in trash, nothing to restore.',
      );
    }

    if (isTrashExpired(current.deletedAt, now)) {
      throw new DomainError('INVALID_STATE', 'The trash retention period has expired.');
    }
    if (current.doNotContactAt !== null) {
      throw new DomainError('CONTACT_BLOCKED', 'This opportunity cannot be restored while contact is blocked.');
    }
    if (current.statusBeforeDiscard === null) {
      throw new DomainError('INVALID_STATE', 'The previous opportunity status is unavailable.');
    }
    if (!Number.isFinite(nextFollowUpAt) || nextFollowUpAt <= now) {
      throw new DomainError('INVALID_DATE', 'The next follow-up must be in the future.');
    }

    const restoredStatus = current.statusBeforeDiscard;

    const updated: Opportunity = {
      ...current,
      status: restoredStatus,
      statusBeforeDiscard: null,
      deletedAt: null,
      nextFollowUpAt,
      updatedAt: now,
    };

    await deps.tx.run(() => deps.opportunities.update(updated));
    return updated;
  };
}
