/**
 * Pure mapping between domain entities and Drizzle rows.
 *
 * The schema column names already match the domain field names 1:1, but we map
 * explicitly so a future column rename is caught by the compiler and so the
 * mapping stays the single place that knows the row shape.
 */

import { FollowUp } from '@/domain/follow-up';
import { Opportunity } from '@/domain/opportunity';

import type {
  FollowUpRow,
  NewFollowUpRow,
  NewOpportunityRow,
  OpportunityRow,
} from './schema';

export function toOpportunity(row: OpportunityRow): Opportunity {
  return {
    id: row.id,
    phoneNumber: row.phoneNumber,
    customerName: row.customerName,
    comparisonImageKey: row.comparisonImageKey,
    initialNotes: row.initialNotes,
    isPhoneContactAllowed: row.isPhoneContactAllowed,
    isWhatsAppContactAllowed: row.isWhatsAppContactAllowed,
    capturedAt: row.capturedAt,
    status: row.status,
    nextFollowUpAt: row.nextFollowUpAt,
    crmRegisteredAt: row.crmRegisteredAt,
    doNotContactAt: row.doNotContactAt,
    deletedAt: row.deletedAt,
    statusBeforeDiscard: row.statusBeforeDiscard,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toOpportunityRow(opportunity: Opportunity): NewOpportunityRow {
  return {
    id: opportunity.id,
    phoneNumber: opportunity.phoneNumber,
    customerName: opportunity.customerName,
    comparisonImageKey: opportunity.comparisonImageKey,
    initialNotes: opportunity.initialNotes,
    isPhoneContactAllowed: opportunity.isPhoneContactAllowed,
    isWhatsAppContactAllowed: opportunity.isWhatsAppContactAllowed,
    capturedAt: opportunity.capturedAt,
    status: opportunity.status,
    nextFollowUpAt: opportunity.nextFollowUpAt,
    crmRegisteredAt: opportunity.crmRegisteredAt,
    doNotContactAt: opportunity.doNotContactAt,
    deletedAt: opportunity.deletedAt,
    statusBeforeDiscard: opportunity.statusBeforeDiscard,
    createdAt: opportunity.createdAt,
    updatedAt: opportunity.updatedAt,
  };
}

export function toFollowUp(row: FollowUpRow): FollowUp {
  return {
    id: row.id,
    opportunityId: row.opportunityId,
    channel: row.channel,
    direction: row.direction,
    outcome: row.outcome,
    contactedAt: row.contactedAt,
    notes: row.notes,
    createdAt: row.createdAt,
  };
}

export function toFollowUpRow(followUp: FollowUp): NewFollowUpRow {
  return {
    id: followUp.id,
    opportunityId: followUp.opportunityId,
    channel: followUp.channel,
    direction: followUp.direction,
    outcome: followUp.outcome,
    contactedAt: followUp.contactedAt,
    notes: followUp.notes,
    createdAt: followUp.createdAt,
  };
}
