import { DomainError } from '@/domain/errors';
import { Opportunity, isOpenStatus } from '@/domain/opportunity';

export type ContactChannel = 'phone' | 'whatsapp';

export function assertContactAllowed(
  opportunity: Opportunity,
  channel: ContactChannel,
): void {
  const channelAllowed = channel === 'phone'
    ? opportunity.isPhoneContactAllowed
    : opportunity.isWhatsAppContactAllowed;
  if (
    opportunity.deletedAt !== null ||
    !isOpenStatus(opportunity.status) ||
    opportunity.doNotContactAt !== null ||
    !channelAllowed
  ) {
    throw new DomainError('CONTACT_BLOCKED', 'This contact action is not permitted.');
  }
}
