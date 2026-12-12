/**
 * Agenda classification helpers. PURE: no react-native / expo imports.
 *
 * The "agenda" is the list of opportunities the salesperson still needs to
 * contact: open status, has a scheduled next date, is contactable, and is not
 * in trash.
 */

import { isOverdue, isToday, isUpcoming } from './dates';
import { Opportunity, isOpenStatus } from './opportunity';

export type AgendaBucket = 'overdue' | 'today' | 'upcoming';

/**
 * Whether an opportunity belongs on the pending-contact agenda.
 *
 * Excluded: CONVERTED and DISCARDED (not open), trashed (`deletedAt` set),
 * "do not contact" (`doNotContactAt` set), and anything without a scheduled
 * `nextFollowUpAt`.
 */
export function isPendingContact(opportunity: Opportunity): boolean {
  return (
    opportunity.deletedAt === null &&
    opportunity.doNotContactAt === null &&
    opportunity.nextFollowUpAt !== null &&
    isOpenStatus(opportunity.status)
  );
}

/**
 * Bucket for an opportunity's `nextFollowUpAt` relative to the local day, or
 * null if it is not pending contact (so it should not appear on the agenda).
 */
export function classifyAgenda(
  opportunity: Opportunity,
  now: number,
): AgendaBucket | null {
  if (!isPendingContact(opportunity) || opportunity.nextFollowUpAt === null) {
    return null;
  }
  const at = opportunity.nextFollowUpAt;
  if (isOverdue(at, now)) return 'overdue';
  if (isToday(at, now)) return 'today';
  if (isUpcoming(at, now)) return 'upcoming';
  return null;
}
