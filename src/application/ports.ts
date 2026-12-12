/**
 * Application ports (interfaces). PURE: no react-native / expo imports.
 *
 * Use cases depend only on these interfaces; infrastructure supplies the
 * concrete implementations. Tests inject in-memory fakes.
 *
 * SYNC vs ASYNC — IMPORTANT
 * -------------------------
 * The real database is Drizzle over expo-sqlite, whose transaction API is
 * SYNCHRONOUS (`transaction<T>(fn: (tx) => T): T`). To keep transactions truly
 * atomic, the repository, Clock, IdGenerator and the `TransactionRunner.run`
 * callback are all SYNCHRONOUS — the work inside a transaction must never
 * `await`, or it would commit before the async continuation runs.
 *
 * `TransactionRunner.run` still RETURNS a Promise (to match the port contract
 * and give callers a uniform async surface), but its `work` callback is sync.
 *
 * `PhotoStorage` is the only genuinely async port because it performs file I/O.
 * Use cases therefore perform photo work OUTSIDE the transaction boundary.
 */

import type { FollowUp, FollowUpOutcome } from '@/domain/follow-up';
import type { Opportunity } from '@/domain/opportunity';

export type { Clock, IdGenerator } from '@/domain/ports';

/** Persistence for opportunities. Synchronous (see file header). */
export interface OpportunityRepository {
  insert(opportunity: Opportunity): void;
  update(opportunity: Opportunity): void;
  findById(id: string): Opportunity | null;
  /** Returns ALL opportunities (including trashed); callers filter. */
  list(): Opportunity[];
  /** Hard delete. In the real DB this cascades follow-ups via FK. */
  delete(id: string): void;
}

/** Persistence for follow-ups (append-only history). Synchronous. */
export interface FollowUpRepository {
  insert(followUp: FollowUp): void;
  listByOpportunity(opportunityId: string): FollowUp[];
  /** One batch read for Agenda; avoids one history query per opportunity. */
  summarizeByOpportunity(): ReadonlyMap<string, FollowUpSummary>;
  deleteByOpportunity(opportunityId: string): void;
}

export interface FollowUpSummary {
  readonly latestOutcome: FollowUpOutcome | null;
  readonly contactCount: number;
}

/**
 * Photo persistence. ASYNC (file I/O).
 *
 * - persistFromUri: copies a temporary picker URI into app storage and returns
 *   a RELATIVE key (e.g. "photos/<uuid>.jpg"). The absolute URI is never stored.
 * - delete: removes a stored photo; tolerates a missing file (no throw).
 * - resolveUri: rebuilds the absolute file URI from a key at read time (sync).
 */
export interface PhotoStorage {
  persistFromUri(tempUri: string): Promise<string>;
  delete(key: string): Promise<void>;
  resolveUri(key: string): string;
}

/**
 * Runs a unit of work inside a single database transaction. The callback MUST
 * be synchronous (see file header) so the transaction stays atomic. The result
 * is surfaced as a Promise for a uniform async API.
 */
export interface TransactionRunner {
  run<T>(work: () => T): Promise<T>;
}
