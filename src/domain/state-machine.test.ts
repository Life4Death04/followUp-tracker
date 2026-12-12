import { DomainError, isDomainError } from '@/domain/errors';
import { FollowUpOutcome } from '@/domain/follow-up';
import { OpportunityStatus } from '@/domain/opportunity';
import { applyFollowUpOutcome } from '@/domain/state-machine';
import { makeOpportunity } from '@/test-support/factories';

const NOW = 10_000;
const NEXT = 20_000;

describe('applyFollowUpOutcome', () => {
  describe('the key distinction: ACCEPTED vs CONTRACTED', () => {
    it('ACCEPTED keeps the opportunity OPEN (IN_PROGRESS) and requires a next date', () => {
      const current = makeOpportunity({ status: OpportunityStatus.NEW });

      const transition = applyFollowUpOutcome(
        current,
        { outcome: FollowUpOutcome.ACCEPTED, nextFollowUpAt: NEXT },
        NOW,
      );

      expect(transition.status).toBe(OpportunityStatus.IN_PROGRESS);
      expect(transition.status).not.toBe(OpportunityStatus.CONVERTED);
      expect(transition.nextFollowUpAt).toBe(NEXT);
      expect(transition.deletedAt).toBeNull();
    });

    it('ACCEPTED without a next date is rejected (reschedule is mandatory)', () => {
      const current = makeOpportunity();

      expect(() =>
        applyFollowUpOutcome(current, { outcome: FollowUpOutcome.ACCEPTED }, NOW),
      ).toThrow(DomainError);
    });

    it('CONTRACTED converts to CONVERTED and clears the next date', () => {
      const current = makeOpportunity({
        status: OpportunityStatus.IN_PROGRESS,
        nextFollowUpAt: NEXT,
      });

      const transition = applyFollowUpOutcome(
        current,
        { outcome: FollowUpOutcome.CONTRACTED },
        NOW,
      );

      expect(transition.status).toBe(OpportunityStatus.CONVERTED);
      expect(transition.nextFollowUpAt).toBeNull();
      expect(transition.deletedAt).toBeNull();
    });
  });

  describe('mandatory reschedule for open-keeping outcomes', () => {
    const openKeeping = [
      FollowUpOutcome.NO_ANSWER,
      FollowUpOutcome.AWAITING_RESPONSE,
      FollowUpOutcome.CONSIDERING,
      FollowUpOutcome.RESCHEDULE_REQUESTED,
      FollowUpOutcome.ACCEPTED,
    ] as const;

    it.each(openKeeping)(
      '%s without nextFollowUpAt throws RESCHEDULE_REQUIRED',
      (outcome) => {
        const current = makeOpportunity();
        try {
          applyFollowUpOutcome(current, { outcome }, NOW);
          throw new Error('expected a DomainError to be thrown');
        } catch (error) {
          expect(isDomainError(error)).toBe(true);
          expect((error as DomainError).code).toBe('RESCHEDULE_REQUIRED');
        }
      },
    );

    it.each(openKeeping)(
      '%s with nextFollowUpAt moves to IN_PROGRESS',
      (outcome) => {
        const current = makeOpportunity();
        const transition = applyFollowUpOutcome(
          current,
          { outcome, nextFollowUpAt: NEXT },
          NOW,
        );
        expect(transition.status).toBe(OpportunityStatus.IN_PROGRESS);
        expect(transition.nextFollowUpAt).toBe(NEXT);
      },
    );
  });

  describe('REJECTED sends the opportunity to trash', () => {
    it('sets DISCARDED, deletedAt, and captures statusBeforeDiscard', () => {
      const current = makeOpportunity({
        status: OpportunityStatus.IN_PROGRESS,
        nextFollowUpAt: NEXT,
      });

      const transition = applyFollowUpOutcome(
        current,
        { outcome: FollowUpOutcome.REJECTED },
        NOW,
      );

      expect(transition.status).toBe(OpportunityStatus.DISCARDED);
      expect(transition.deletedAt).toBe(NOW);
      expect(transition.statusBeforeDiscard).toBe(OpportunityStatus.IN_PROGRESS);
      expect(transition.nextFollowUpAt).toBeNull();
    });
  });
});
