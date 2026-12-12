/**
 * In-memory fakes for the application ports. PURE — no expo/RN/expo-sqlite.
 *
 * Used by the business-rule tests so use cases can run under plain Node. These
 * mirror the real repositories' observable behavior (including FK-cascade-like
 * deletion done explicitly by the purge use case).
 */

import type { FollowUp } from '@/domain/follow-up';
import type { Opportunity } from '@/domain/opportunity';
import type { Clock, IdGenerator } from '@/domain/ports';
import type {
  FollowUpRepository,
  FollowUpSummary,
  OpportunityRepository,
  PhotoStorage,
  TransactionRunner,
} from '@/application/ports';

export class FakeOpportunityRepository implements OpportunityRepository {
  private readonly store = new Map<string, Opportunity>();

  insert(opportunity: Opportunity): void {
    if (this.store.has(opportunity.id)) {
      throw new Error(`duplicate opportunity id: ${opportunity.id}`);
    }
    this.store.set(opportunity.id, opportunity);
  }

  update(opportunity: Opportunity): void {
    this.store.set(opportunity.id, opportunity);
  }

  findById(id: string): Opportunity | null {
    return this.store.get(id) ?? null;
  }

  list(): Opportunity[] {
    return [...this.store.values()];
  }

  delete(id: string): void {
    this.store.delete(id);
  }

  /** Test helper: seed a row directly. */
  seed(opportunity: Opportunity): void {
    this.store.set(opportunity.id, opportunity);
  }

  snapshot(): Map<string, Opportunity> { return new Map(this.store); }
  restore(snapshot: Map<string, Opportunity>): void {
    this.store.clear();
    for (const [id, value] of snapshot) this.store.set(id, value);
  }
}

export class FakeFollowUpRepository implements FollowUpRepository {
  private readonly store = new Map<string, FollowUp>();

  insert(followUp: FollowUp): void {
    this.store.set(followUp.id, followUp);
  }

  listByOpportunity(opportunityId: string): FollowUp[] {
    return [...this.store.values()].filter(
      (f) => f.opportunityId === opportunityId,
    );
  }

  summarizeByOpportunity(): ReadonlyMap<string, FollowUpSummary> {
    const result = new Map<string, FollowUpSummary>();
    const grouped = new Map<string, FollowUp[]>();
    for (const followUp of this.store.values()) {
      grouped.set(followUp.opportunityId, [
        ...(grouped.get(followUp.opportunityId) ?? []),
        followUp,
      ]);
    }
    for (const [opportunityId, followUps] of grouped) {
      const latest = followUps.slice().sort((a, b) => b.contactedAt - a.contactedAt)[0];
      result.set(opportunityId, {
        latestOutcome: latest?.outcome ?? null,
        contactCount: followUps.length,
      });
    }
    return result;
  }

  deleteByOpportunity(opportunityId: string): void {
    for (const [id, f] of this.store) {
      if (f.opportunityId === opportunityId) {
        this.store.delete(id);
      }
    }
  }

  all(): FollowUp[] {
    return [...this.store.values()];
  }

  snapshot(): Map<string, FollowUp> { return new Map(this.store); }
  restore(snapshot: Map<string, FollowUp>): void {
    this.store.clear();
    for (const [id, value] of snapshot) this.store.set(id, value);
  }
}

/**
 * Runs the sync work immediately. `shouldFail` makes the "transaction" throw
 * AFTER running the work and rolling back, to test compensating cleanup.
 */
export class FakeTransactionRunner implements TransactionRunner {
  constructor(private readonly options: {
    failOnRun?: boolean;
    rollbackTargets?: readonly { snapshot(): unknown; restore(value: never): void }[];
  } = {}) {}

  async run<T>(work: () => T): Promise<T> {
    if (this.options.failOnRun) {
      // Simulate a transaction that aborts before committing: do not run work.
      throw new Error('simulated transaction failure');
    }
    const snapshots = this.options.rollbackTargets?.map((target) => target.snapshot()) ?? [];
    try {
      return work();
    } catch (error) {
      this.options.rollbackTargets?.forEach((target, index) => target.restore(snapshots[index] as never));
      throw error;
    }
  }
}

/** Deterministic clock. */
export class FakeClock implements Clock {
  constructor(private current: number) {}

  now(): number {
    return this.current;
  }

  set(value: number): void {
    this.current = value;
  }
}

/** Sequential id generator for predictable test assertions. */
export class FakeIdGenerator implements IdGenerator {
  private counter = 0;

  constructor(private readonly prefix = 'id') {}

  newId(): string {
    this.counter += 1;
    return `${this.prefix}-${this.counter}`;
  }
}

/** Records copied/deleted keys so tests can assert cleanup behavior. */
export class FakePhotoStorage implements PhotoStorage {
  readonly copied: string[] = [];
  readonly sourceUris: string[] = [];
  readonly deleted: string[] = [];
  private seq = 0;

  constructor(private readonly options: { failDelete?: boolean } = {}) {}

  async persistFromUri(tempUri: string): Promise<string> {
    this.sourceUris.push(tempUri);
    this.seq += 1;
    const key = `photos/fake-${this.seq}.jpg`;
    this.copied.push(key);
    return key;
  }

  async delete(key: string): Promise<void> {
    if (this.options.failDelete) {
      throw new Error('simulated photo delete failure');
    }
    this.deleted.push(key);
  }

  resolveUri(key: string): string {
    return `file:///fake/document/${key}`;
  }
}
