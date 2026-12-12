/**
 * Entity factories for tests. PURE. Uses obviously-fake data only
 * (e.g. "+10000000000") — never real phone numbers or personal data.
 */

import { Opportunity, OpportunityStatus } from '@/domain/opportunity';

export const FAKE_PHONE = '+10000000000';

export function makeOpportunity(
  overrides: Partial<Opportunity> = {},
): Opportunity {
  const base: Opportunity = {
    id: 'opp-1',
    phoneNumber: FAKE_PHONE,
    customerName: 'Test Customer',
    comparisonImageKey: 'photos/fake-1.jpg',
    initialNotes: null,
    isPhoneContactAllowed: false,
    isWhatsAppContactAllowed: false,
    capturedAt: 1_000,
    status: OpportunityStatus.NEW,
    nextFollowUpAt: null,
    crmRegisteredAt: null,
    doNotContactAt: null,
    deletedAt: null,
    statusBeforeDiscard: null,
    createdAt: 1_000,
    updatedAt: 1_000,
  };
  return { ...base, ...overrides };
}
