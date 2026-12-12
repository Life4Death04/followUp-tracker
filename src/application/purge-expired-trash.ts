/**
 * Purge opportunities whose trash retention window has elapsed.
 *
 * For each expired opportunity (deletedAt older than 7 days):
 *  1. Delete its photo file FIRST, tolerating failure (log + swallow) so an
 *     orphan/missing file never blocks record cleanup.
 *  2. Hard-delete its follow-up history and the opportunity row in a
 *     transaction. (In the real DB the FK cascade also removes follow-ups; we
 *     delete them explicitly so in-memory fakes behave identically.)
 *
 * Intended to run on app start/resume (wiring into AppState happens in the app
 * layer; this use case is the pure, testable core).
 */

import { isTrashExpired } from '@/domain/dates';
import type { Clock } from '@/domain/ports';
import type {
  FollowUpRepository,
  OpportunityRepository,
  PhotoStorage,
  TransactionRunner,
} from './ports';

export interface PurgeExpiredTrashDeps {
  readonly opportunities: OpportunityRepository;
  readonly followUps: FollowUpRepository;
  readonly photos: PhotoStorage;
  readonly tx: TransactionRunner;
  readonly clock: Clock;
  /** Optional logger for photo-deletion failures; defaults to console.warn. */
  readonly logger?: (message: string, error: unknown) => void;
}

export interface PurgeExpiredTrashResult {
  /** Ids of the opportunities that were hard-deleted. */
  readonly purgedIds: string[];
}

export function makePurgeExpiredTrash(deps: PurgeExpiredTrashDeps) {
  const log =
    deps.logger ?? ((message: string, error: unknown) => console.warn(message, error));

  return async function purgeExpiredTrash(): Promise<PurgeExpiredTrashResult> {
    const now = deps.clock.now();

    const expired = deps.opportunities
      .list()
      .filter((o) => o.deletedAt !== null && isTrashExpired(o.deletedAt, now));

    const purgedIds: string[] = [];

    for (const opportunity of expired) {
      // 1. Best-effort photo deletion (never blocks the record cleanup).
      if (opportunity.comparisonImageKey) {
        try {
          await deps.photos.delete(opportunity.comparisonImageKey);
        } catch (error) {
          log(
            `Failed to delete photo for purged opportunity ${opportunity.id}`,
            error,
          );
        }
      }

      // 2. Hard delete history + row atomically.
      await deps.tx.run(() => {
        deps.followUps.deleteByOpportunity(opportunity.id);
        deps.opportunities.delete(opportunity.id);
      });

      purgedIds.push(opportunity.id);
    }

    return { purgedIds };
  };
}
