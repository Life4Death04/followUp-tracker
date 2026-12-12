import { DomainError } from '@/domain/errors';
import { Opportunity, isOpenStatus } from '@/domain/opportunity';
import type { Clock } from '@/domain/ports';
import type { OpportunityRepository, PhotoStorage, TransactionRunner } from './ports';

export interface ReplaceOpportunityPhotoDeps {
  readonly opportunities: OpportunityRepository;
  readonly photos: PhotoStorage;
  readonly tx: TransactionRunner;
  readonly clock: Clock;
}

export interface ReplaceOpportunityPhotoInput {
  readonly id: string;
  readonly temporaryUri: string;
}

export function makeReplaceOpportunityPhoto(deps: ReplaceOpportunityPhotoDeps) {
  return async function replaceOpportunityPhoto(
    input: ReplaceOpportunityPhotoInput,
  ): Promise<Opportunity> {
    const current = deps.opportunities.findById(input.id);
    if (!current) throw new DomainError('NOT_FOUND', 'Opportunity not found.');
    if (current.deletedAt !== null || !isOpenStatus(current.status)) {
      throw new DomainError('INVALID_STATE', 'The photo cannot be changed in this state.');
    }

    const newKey = await deps.photos.persistFromUri(input.temporaryUri);
    const updated: Opportunity = {
      ...current,
      comparisonImageKey: newKey,
      updatedAt: deps.clock.now(),
    };

    try {
      await deps.tx.run(() => deps.opportunities.update(updated));
    } catch (error) {
      try {
        await deps.photos.delete(newKey);
      } catch {
        // Preserve the database failure as the actionable error.
      }
      throw error;
    }

    if (current.comparisonImageKey) {
      try {
        await deps.photos.delete(current.comparisonImageKey);
      } catch {
        // The new photo is already committed; stale-file cleanup is best effort.
      }
    }
    return updated;
  };
}
