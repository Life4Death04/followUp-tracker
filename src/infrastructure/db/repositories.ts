/**
 * Drizzle-backed repository implementations and the transaction runner.
 *
 * Touches native expo-sqlite via the Drizzle client; NOT importable by tests.
 *
 * All operations use the SYNCHRONOUS Drizzle expo-sqlite API (`.run()`,
 * `.get()`, `.all()`), which is required for atomic transactions (see
 * src/application/ports.ts for the sync/async rationale).
 */

import { eq } from 'drizzle-orm';

import type { FollowUp } from '@/domain/follow-up';
import type { Opportunity } from '@/domain/opportunity';
import type {
  FollowUpRepository,
  FollowUpSummary,
  OpportunityRepository,
  TransactionRunner,
} from '@/application/ports';

import { db } from './client';
import {
  toFollowUp,
  toFollowUpRow,
  toOpportunity,
  toOpportunityRow,
} from './mappers';
import { followUps, opportunities } from './schema';

export class DrizzleOpportunityRepository implements OpportunityRepository {
  insert(opportunity: Opportunity): void {
    db.insert(opportunities).values(toOpportunityRow(opportunity)).run();
  }

  update(opportunity: Opportunity): void {
    db.update(opportunities)
      .set(toOpportunityRow(opportunity))
      .where(eq(opportunities.id, opportunity.id))
      .run();
  }

  findById(id: string): Opportunity | null {
    const row = db
      .select()
      .from(opportunities)
      .where(eq(opportunities.id, id))
      .get();
    return row ? toOpportunity(row) : null;
  }

  list(): Opportunity[] {
    return db.select().from(opportunities).all().map(toOpportunity);
  }

  delete(id: string): void {
    db.delete(opportunities).where(eq(opportunities.id, id)).run();
  }
}

export class DrizzleFollowUpRepository implements FollowUpRepository {
  insert(followUp: FollowUp): void {
    db.insert(followUps).values(toFollowUpRow(followUp)).run();
  }

  listByOpportunity(opportunityId: string): FollowUp[] {
    return db
      .select()
      .from(followUps)
      .where(eq(followUps.opportunityId, opportunityId))
      .all()
      .map(toFollowUp);
  }

  summarizeByOpportunity(): ReadonlyMap<string, FollowUpSummary> {
    const summaries = new Map<string, FollowUpSummary & { latestAt: number }>();
    for (const followUp of db.select().from(followUps).all().map(toFollowUp)) {
      const current = summaries.get(followUp.opportunityId);
      summaries.set(followUp.opportunityId, {
        contactCount: (current?.contactCount ?? 0) + 1,
        latestOutcome:
          !current || followUp.contactedAt >= current.latestAt
            ? followUp.outcome
            : current.latestOutcome,
        latestAt: Math.max(current?.latestAt ?? Number.NEGATIVE_INFINITY, followUp.contactedAt),
      });
    }
    return summaries;
  }

  deleteByOpportunity(opportunityId: string): void {
    db.delete(followUps).where(eq(followUps.opportunityId, opportunityId)).run();
  }
}

/**
 * Wraps a synchronous unit of work in a Drizzle transaction. The callback must
 * stay synchronous (no await) so the whole unit commits atomically. The result
 * is surfaced as a Promise to match the port contract.
 */
export class DrizzleTransactionRunner implements TransactionRunner {
  run<T>(work: () => T): Promise<T> {
    try {
      const result = db.transaction(() => work());
      return Promise.resolve(result);
    } catch (error) {
      return Promise.reject(error);
    }
  }
}
