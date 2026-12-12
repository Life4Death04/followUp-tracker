import { Channel, Direction, FollowUp, FollowUpOutcome } from '@/domain/follow-up';
import { OpportunityStatus } from '@/domain/opportunity';
import { makeOpportunity } from '@/test-support/factories';
import { buildOpportunityDetailModel } from './opportunity-detail-model';

const NOW = new Date(2026, 11, 6, 12).getTime();

function followUp(overrides: Partial<FollowUp> = {}): FollowUp {
  return {
    id: 'fu-1', opportunityId: 'opp-1', channel: Channel.PHONE,
    direction: Direction.OUTBOUND, outcome: FollowUpOutcome.NO_ANSWER,
    contactedAt: NOW - 1_000, notes: null, createdAt: NOW - 1_000, ...overrides,
  };
}

describe('opportunity detail presentation model', () => {
  it('uses the phone as title for unnamed opportunities without duplicating it', () => {
    const model = buildOpportunityDetailModel(makeOpportunity({
      customerName: '  ', phoneNumber: '+10000000000', capturedAt: NOW,
    }), [], NOW);
    expect(model.title).toBe('+10000000000');
    expect(model.subtitle).toBe('Sin nombre');
    expect(model.capturedSummary).toContain('Sin seguimientos');
  });

  it('sorts history newest first and ends with the generated capture origin', () => {
    const model = buildOpportunityDetailModel(makeOpportunity({ capturedAt: NOW - 10_000 }), [
      followUp({ id: 'new', contactedAt: NOW - 1_000, outcome: FollowUpOutcome.ACCEPTED }),
      followUp({ id: 'old', contactedAt: NOW - 5_000, outcome: FollowUpOutcome.CONSIDERING }),
    ], NOW);
    expect(model.timeline.map((row) => row.id)).toEqual(['new', 'old', 'captured-opp-1']);
    expect(model.latestOutcome).toBe(FollowUpOutcome.ACCEPTED);
    expect(model.acceptedGuidance).toContain('aún sin contratar');
  });

  it('classifies overdue only from a previous local calendar day', () => {
    const earlierToday = new Date(2026, 11, 6, 8).getTime();
    const yesterday = new Date(2026, 11, 5, 23).getTime();
    expect(buildOpportunityDetailModel(makeOpportunity({ nextFollowUpAt: earlierToday }), [], NOW).schedule.kind)
      .toBe('today');
    expect(buildOpportunityDetailModel(makeOpportunity({ nextFollowUpAt: yesterday }), [], NOW).schedule)
      .toMatchObject({ kind: 'overdue', title: 'Atrasado desde ayer' });
  });

  it('derives conversion date from CONTRACTED history and CRM state independently', () => {
    const contractedAt = NOW - 2_000;
    const model = buildOpportunityDetailModel(makeOpportunity({
      status: OpportunityStatus.CONVERTED, crmRegisteredAt: null,
    }), [followUp({ outcome: FollowUpOutcome.CONTRACTED, contactedAt: contractedAt })], NOW);
    expect(model.convertedAt).toBe(contractedAt);
    expect(model.schedule).toMatchObject({ kind: 'converted', registered: false, title: 'Pendiente de registrar en CRM' });
    expect(model.isEditable).toBe(false);
  });

  it('exposes trash retention and read-only contact state', () => {
    const model = buildOpportunityDetailModel(makeOpportunity({
      status: OpportunityStatus.DISCARDED, deletedAt: NOW - 2 * 86_400_000,
    }), [], NOW);
    expect(model.isTrashed).toBe(true);
    expect(model.trashDaysLeft).toBe(5);
    expect(model.schedule.kind).toBe('trash');
    expect(model.canCall).toBe(false);
    expect(model.canWhatsApp).toBe(false);
  });

  it('explains independent permissions and global do-not-contact', () => {
    expect(buildOpportunityDetailModel(makeOpportunity({
      isPhoneContactAllowed: false, isWhatsAppContactAllowed: true,
    }), [], NOW).contactExplanation).toBe('Llamada no autorizada por el cliente.');
    expect(buildOpportunityDetailModel(makeOpportunity({
      isPhoneContactAllowed: true, isWhatsAppContactAllowed: true, doNotContactAt: NOW - 1,
    }), [], NOW).contactExplanation).toBe('Contacto bloqueado para llamadas y WhatsApp.');
  });
});
