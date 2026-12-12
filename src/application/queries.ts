/**
 * Read-only query use cases: detail view, agenda, opportunity list with
 * filter/search, and the trash list with days-left.
 *
 * These are synchronous reads wrapped in Promises for a uniform async surface.
 */

import { classifyAgenda, AgendaBucket } from '@/domain/agenda';
import { daysLeftInTrash, TRASH_RETENTION_MS } from '@/domain/dates';
import { DomainError } from '@/domain/errors';
import { FollowUp, FollowUpOutcome } from '@/domain/follow-up';
import { isOpenStatus, Opportunity, OpportunityStatus } from '@/domain/opportunity';
import type { Clock } from '@/domain/ports';
import type { FollowUpRepository, OpportunityRepository } from './ports';

// ---------------------------------------------------------------------------
// getOpportunityDetail: opportunity + full follow-up history (newest first).
// ---------------------------------------------------------------------------

export interface OpportunityDetail {
  readonly opportunity: Opportunity;
  readonly followUps: FollowUp[];
}

export interface GetOpportunityDetailDeps {
  readonly opportunities: OpportunityRepository;
  readonly followUps: FollowUpRepository;
}

export function makeGetOpportunityDetail(deps: GetOpportunityDetailDeps) {
  return async function getOpportunityDetail(
    id: string,
  ): Promise<OpportunityDetail> {
    const opportunity = deps.opportunities.findById(id);
    if (!opportunity) {
      throw new DomainError('NOT_FOUND', 'Opportunity not found.');
    }
    const followUps = deps.followUps
      .listByOpportunity(id)
      .slice()
      .sort((a, b) => b.contactedAt - a.contactedAt);
    return { opportunity, followUps };
  };
}

// ---------------------------------------------------------------------------
// listAgenda: pending-contact opportunities grouped by overdue/today/upcoming,
// each group sorted by nextFollowUpAt ascending (soonest first).
// ---------------------------------------------------------------------------

export interface Agenda {
  readonly overdue: Opportunity[];
  readonly today: Opportunity[];
  readonly upcoming: Opportunity[];
}

export interface ListAgendaDeps {
  readonly opportunities: OpportunityRepository;
  readonly clock: Clock;
}

export function makeListAgenda(deps: ListAgendaDeps) {
  return async function listAgenda(): Promise<Agenda> {
    const now = deps.clock.now();
    const groups: Agenda = { overdue: [], today: [], upcoming: [] };

    for (const opportunity of deps.opportunities.list()) {
      const bucket: AgendaBucket | null = classifyAgenda(opportunity, now);
      if (bucket) {
        groups[bucket].push(opportunity);
      }
    }

    const bySoonest = (a: Opportunity, b: Opportunity) =>
      (a.nextFollowUpAt ?? 0) - (b.nextFollowUpAt ?? 0);
    groups.overdue.sort(bySoonest);
    groups.today.sort(bySoonest);
    groups.upcoming.sort(bySoonest);

    return groups;
  };
}

export interface AgendaItem {
  readonly opportunity: Opportunity;
  readonly latestOutcome: FollowUp['outcome'] | null;
  readonly contactCount: number;
  readonly canCall: boolean;
  readonly canWhatsApp: boolean;
}

export interface AgendaReadModel {
  readonly overdue: AgendaItem[];
  readonly today: AgendaItem[];
  readonly upcoming: AgendaItem[];
  readonly nonDeletedOpportunityCount: number;
}

export interface LoadAgendaDeps extends ListAgendaDeps {
  readonly followUps: FollowUpRepository;
}

/** Agenda read model enriched in one follow-up batch query. */
export function makeLoadAgenda(deps: LoadAgendaDeps) {
  return async function loadAgenda(): Promise<AgendaReadModel> {
    const now = deps.clock.now();
    const opportunities = deps.opportunities.list();
    const summaries = deps.followUps.summarizeByOpportunity();
    const groups: AgendaReadModel = {
      overdue: [],
      today: [],
      upcoming: [],
      nonDeletedOpportunityCount: opportunities.filter((item) => item.deletedAt === null).length,
    };

    for (const opportunity of opportunities) {
      const bucket = classifyAgenda(opportunity, now);
      if (!bucket) continue;
      const summary = summaries.get(opportunity.id);
      groups[bucket].push({
        opportunity,
        latestOutcome: summary?.latestOutcome ?? null,
        contactCount: summary?.contactCount ?? 0,
        canCall:
          opportunity.doNotContactAt === null &&
          opportunity.isPhoneContactAllowed,
        canWhatsApp:
          opportunity.doNotContactAt === null &&
          opportunity.isWhatsAppContactAllowed,
      });
    }

    const bySoonest = (a: AgendaItem, b: AgendaItem) =>
      (a.opportunity.nextFollowUpAt ?? 0) - (b.opportunity.nextFollowUpAt ?? 0);
    groups.overdue.sort(bySoonest);
    groups.today.sort(bySoonest);
    groups.upcoming.sort(bySoonest);
    return groups;
  };
}

// ---------------------------------------------------------------------------
// listOpportunities: filter by status + search by phone/name. Excludes trash.
// ---------------------------------------------------------------------------

export interface ListOpportunitiesInput {
  readonly status?: OpportunityStatus;
  /** Case-insensitive substring match on phoneNumber or customerName. */
  readonly search?: string;
}

export interface ListOpportunitiesDeps {
  readonly opportunities: OpportunityRepository;
}

export function makeListOpportunities(deps: ListOpportunitiesDeps) {
  return async function listOpportunities(
    input: ListOpportunitiesInput = {},
  ): Promise<Opportunity[]> {
    const term = input.search?.trim().toLowerCase();

    return deps.opportunities
      .list()
      .filter((o) => o.deletedAt === null)
      .filter((o) => (input.status ? o.status === input.status : true))
      .filter((o) => {
        if (!term) return true;
        const name = o.customerName?.toLowerCase() ?? '';
        return o.phoneNumber.toLowerCase().includes(term) || name.includes(term);
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  };
}

export const OpportunityScope = {
  ACTIVE: 'ACTIVE',
  NEW: 'NEW',
  IN_PROGRESS: 'IN_PROGRESS',
  CONVERTED: 'CONVERTED',
  ALL: 'ALL',
} as const;
export type OpportunityScopeValue = (typeof OpportunityScope)[keyof typeof OpportunityScope];

export const OpportunityOrder = {
  CAPTURED_DESC: 'CAPTURED_DESC',
  CAPTURED_ASC: 'CAPTURED_ASC',
  NEXT_FOLLOW_UP: 'NEXT_FOLLOW_UP',
  UPDATED_DESC: 'UPDATED_DESC',
} as const;
export type OpportunityOrderValue = (typeof OpportunityOrder)[keyof typeof OpportunityOrder];

export const CrmRegistrationFilter = {
  ALL: 'ALL',
  PENDING: 'PENDING',
  REGISTERED: 'REGISTERED',
} as const;
export type CrmRegistrationFilterValue =
  (typeof CrmRegistrationFilter)[keyof typeof CrmRegistrationFilter];

export interface OpportunityListItem {
  readonly opportunity: Opportunity;
  readonly latestOutcome: FollowUpOutcome | null;
  readonly contactCount: number;
  readonly canCall: boolean;
  readonly canWhatsApp: boolean;
}

export interface OpportunityScopeCounts {
  readonly active: number;
  readonly new: number;
  readonly inProgress: number;
  readonly converted: number;
  readonly all: number;
}

export interface OpportunitiesReadModel {
  readonly items: OpportunityListItem[];
  readonly counts: OpportunityScopeCounts;
  readonly crmCounts: {
    readonly pending: number;
    readonly registered: number;
  };
}

export interface LoadOpportunitiesInput {
  readonly scope?: OpportunityScopeValue;
  readonly search?: string;
  readonly outcomes?: readonly (FollowUpOutcome | null)[];
  readonly crmRegistration?: CrmRegistrationFilterValue;
  readonly order?: OpportunityOrderValue;
}

export interface LoadOpportunitiesDeps {
  readonly opportunities: OpportunityRepository;
  readonly followUps: FollowUpRepository;
}

/** Complete list read model. It uses one opportunity read and one follow-up summary read. */
export function makeLoadOpportunities(deps: LoadOpportunitiesDeps) {
  return async function loadOpportunities(
    input: LoadOpportunitiesInput = {},
  ): Promise<OpportunitiesReadModel> {
    const scope = input.scope ?? OpportunityScope.ACTIVE;
    const order = input.order ?? OpportunityOrder.CAPTURED_DESC;
    const crmFilter = input.crmRegistration ?? CrmRegistrationFilter.ALL;
    const term = input.search?.trim().toLocaleLowerCase('es') ?? '';
    const opportunities = deps.opportunities.list().filter((item) => item.deletedAt === null);
    const summaries = deps.followUps.summarizeByOpportunity();
    const counts: OpportunityScopeCounts = {
      active: opportunities.filter((item) => isOpenStatus(item.status)).length,
      new: opportunities.filter((item) => item.status === OpportunityStatus.NEW).length,
      inProgress: opportunities.filter((item) => item.status === OpportunityStatus.IN_PROGRESS).length,
      converted: opportunities.filter((item) => item.status === OpportunityStatus.CONVERTED).length,
      all: opportunities.length,
    };

    const items = opportunities
      .filter((item) => matchesScope(item, scope))
      .map((opportunity): OpportunityListItem => {
        const summary = summaries.get(opportunity.id);
        return {
          opportunity,
          latestOutcome: summary?.latestOutcome ?? null,
          contactCount: summary?.contactCount ?? 0,
          canCall: opportunity.doNotContactAt === null && opportunity.isPhoneContactAllowed,
          canWhatsApp:
            opportunity.doNotContactAt === null && opportunity.isWhatsAppContactAllowed,
        };
      })
      .filter((item) => {
        if (!term) return true;
        const opportunity = item.opportunity;
        return (
          opportunity.phoneNumber.toLocaleLowerCase('es').includes(term) ||
          (opportunity.customerName?.toLocaleLowerCase('es').includes(term) ?? false)
        );
      })
      .filter((item) =>
        input.outcomes?.length ? input.outcomes.includes(item.latestOutcome) : true,
      )
      .filter((item) => {
        if (crmFilter === CrmRegistrationFilter.ALL) return true;
        if (item.opportunity.status !== OpportunityStatus.CONVERTED) return false;
        return crmFilter === CrmRegistrationFilter.REGISTERED
          ? item.opportunity.crmRegisteredAt !== null
          : item.opportunity.crmRegisteredAt === null;
      })
      .sort((a, b) => compareOpportunityItems(a, b, order));

    const converted = opportunities.filter(
      (item) => item.status === OpportunityStatus.CONVERTED,
    );
    const crmCounts = {
      pending: converted.filter((item) => item.crmRegisteredAt === null).length,
      registered: converted.filter((item) => item.crmRegisteredAt !== null).length,
    };
    return { items, counts, crmCounts };
  };
}

function matchesScope(opportunity: Opportunity, scope: OpportunityScopeValue): boolean {
  if (scope === OpportunityScope.ALL) return true;
  if (scope === OpportunityScope.ACTIVE) return isOpenStatus(opportunity.status);
  return opportunity.status === scope;
}

function compareOpportunityItems(
  a: OpportunityListItem,
  b: OpportunityListItem,
  order: OpportunityOrderValue,
): number {
  if (order === OpportunityOrder.CAPTURED_ASC) {
    return a.opportunity.capturedAt - b.opportunity.capturedAt;
  }
  if (order === OpportunityOrder.UPDATED_DESC) {
    return b.opportunity.updatedAt - a.opportunity.updatedAt;
  }
  if (order === OpportunityOrder.NEXT_FOLLOW_UP) {
    const aDate = a.opportunity.nextFollowUpAt ?? Number.POSITIVE_INFINITY;
    const bDate = b.opportunity.nextFollowUpAt ?? Number.POSITIVE_INFINITY;
    return aDate - bDate || b.opportunity.capturedAt - a.opportunity.capturedAt;
  }
  return b.opportunity.capturedAt - a.opportunity.capturedAt;
}

// ---------------------------------------------------------------------------
// listTrash: trashed opportunities with days-left before purge (soonest-to-
// purge first).
// ---------------------------------------------------------------------------

export interface TrashItem {
  readonly opportunity: Opportunity;
  readonly daysLeft: number;
  readonly expiresAt: number;
  readonly remainingMs: number;
  readonly discardReason: 'REJECTED' | 'MANUAL';
  readonly canRestore: boolean;
}

export interface ListTrashDeps {
  readonly opportunities: OpportunityRepository;
  readonly followUps: FollowUpRepository;
  readonly clock: Clock;
}

export function makeListTrash(deps: ListTrashDeps) {
  return async function listTrash(): Promise<TrashItem[]> {
    const now = deps.clock.now();
    return deps.opportunities
      .list()
      .filter((o): o is Opportunity & { deletedAt: number } => o.deletedAt !== null)
      .map((o): TrashItem => {
        const expiresAt = o.deletedAt + TRASH_RETENTION_MS;
        const latestFollowUp = deps.followUps
          .listByOpportunity(o.id)
          .slice()
          .sort((a, b) => b.contactedAt - a.contactedAt || b.createdAt - a.createdAt)[0];
        return {
          opportunity: o,
          daysLeft: daysLeftInTrash(o.deletedAt, now),
          expiresAt,
          remainingMs: Math.max(0, expiresAt - now),
          discardReason:
            latestFollowUp?.outcome === FollowUpOutcome.REJECTED &&
            latestFollowUp.contactedAt === o.deletedAt
              ? 'REJECTED'
              : 'MANUAL',
          canRestore:
            expiresAt > now &&
            o.doNotContactAt === null &&
            o.statusBeforeDiscard !== null,
        };
      })
      .sort(
        (a, b) =>
          a.expiresAt - b.expiresAt ||
          a.opportunity.id.localeCompare(b.opportunity.id),
      );
  };
}
