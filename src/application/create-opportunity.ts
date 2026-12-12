/**
 * Create a new opportunity from a captured photo + minimal details.
 *
 * Consistency rule (TESTED): the photo is copied into app storage FIRST, then
 * the row is inserted inside a transaction. If the insert fails, the already
 * copied photo is deleted (compensating cleanup) so no orphan file is left.
 */

import { Opportunity, OpportunityStatus } from '@/domain/opportunity';
import { DomainError } from '@/domain/errors';
import type { Clock, IdGenerator } from '@/domain/ports';
import type { OpportunityRepository, PhotoStorage, TransactionRunner } from './ports';

export interface CreateOpportunityInput {
  readonly phoneNumber: string;
  readonly customerName?: string | null;
  /** Temporary URI from the image picker; copied into app storage. */
  readonly comparisonImageTempUri: string;
  readonly initialNotes?: string | null;
  readonly capturedAt: number;
  /** Required first reminder. Creation does not append a follow-up history row. */
  readonly nextFollowUpAt: number;
  readonly isPhoneContactAllowed: boolean;
  readonly isWhatsAppContactAllowed: boolean;
}

export interface CreateOpportunityDeps {
  readonly opportunities: OpportunityRepository;
  readonly photos: PhotoStorage;
  readonly tx: TransactionRunner;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export function makeCreateOpportunity(deps: CreateOpportunityDeps) {
  return async function createOpportunity(
    input: CreateOpportunityInput,
  ): Promise<Opportunity> {
    const now = deps.clock.now();

    if (input.nextFollowUpAt <= now) {
      throw new DomainError(
        'INVALID_DATE',
        'The first follow-up must be scheduled in the future.',
      );
    }

    // 1. Copy the photo FIRST (outside the transaction — file I/O is async).
    const comparisonImageKey = await deps.photos.persistFromUri(
      input.comparisonImageTempUri,
    );

    const opportunity: Opportunity = {
      id: deps.ids.newId(),
      phoneNumber: input.phoneNumber,
      customerName: input.customerName ?? null,
      comparisonImageKey,
      initialNotes: input.initialNotes ?? null,
      isPhoneContactAllowed: input.isPhoneContactAllowed,
      isWhatsAppContactAllowed: input.isWhatsAppContactAllowed,
      capturedAt: input.capturedAt,
      status: OpportunityStatus.NEW,
      nextFollowUpAt: input.nextFollowUpAt,
      crmRegisteredAt: null,
      doNotContactAt: null,
      deletedAt: null,
      statusBeforeDiscard: null,
      createdAt: now,
      updatedAt: now,
    };

    // 2. Insert in a transaction; on failure, delete the copied photo.
    try {
      await deps.tx.run(() => deps.opportunities.insert(opportunity));
    } catch (error) {
      await deps.photos.delete(comparisonImageKey);
      throw error;
    }

    return opportunity;
  };
}
