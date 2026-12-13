import {
  makeDeleteTrashOpportunity,
  makeEmptyTrash,
} from '@/application/delete-trash';
import {
  makeCreateOpportunity,
} from '@/application/create-opportunity';
import {
  makeDiscardOpportunity,
  makeMarkCrmRegistered,
  makeMarkDoNotContact,
  makeRescheduleOpportunity,
  makeRestoreFromTrash,
  makeUpdateOpportunity,
} from '@/application/opportunity-mutations';
import { makeReplaceOpportunityPhoto } from '@/application/replace-opportunity-photo';
import { assertContactAllowed } from '@/application/contact-permission';
import { makePurgeExpiredTrash } from '@/application/purge-expired-trash';
import {
  CrmRegistrationFilter,
  makeListAgenda,
  makeLoadAgenda,
  makeLoadOpportunities,
  makeListTrash,
  OpportunityOrder,
  OpportunityScope,
} from '@/application/queries';
import { makeRegisterFollowUp } from '@/application/register-follow-up';
import { TRASH_RETENTION_MS, startOfTodayLocal } from '@/domain/dates';
import { DomainError } from '@/domain/errors';
import { Channel, Direction, FollowUpOutcome } from '@/domain/follow-up';
import { OpportunityStatus } from '@/domain/opportunity';
import { makeOpportunity } from '@/test-support/factories';
import {
  FakeClock,
  FakeFollowUpRepository,
  FakeIdGenerator,
  FakeOpportunityRepository,
  FakePhotoStorage,
  FakeTransactionRunner,
} from '@/test-support/fakes';

// Mid-day local "now" so today-boundary math is unambiguous.
const NOW = startOfTodayLocal(Date.now()) + 12 * 60 * 60 * 1000;

function buildDeps(overrides: { txFails?: boolean; photoDeleteFails?: boolean } = {}) {
  const opportunities = new FakeOpportunityRepository();
  const followUps = new FakeFollowUpRepository();
  const tx = new FakeTransactionRunner({
    failOnRun: overrides.txFails,
    rollbackTargets: [opportunities, followUps],
  });
  const clock = new FakeClock(NOW);
  const ids = new FakeIdGenerator();
  const photos = new FakePhotoStorage({ failDelete: overrides.photoDeleteFails });
  return { opportunities, followUps, tx, clock, ids, photos };
}

function validCreateInput() {
  return {
    phoneNumber: '+34000000000',
    comparisonImageTempUri: 'file:///tmp/original-picker.jpg',
    capturedAt: NOW,
    nextFollowUpAt: NOW + 86_400_000,
    isPhoneContactAllowed: false,
    isWhatsAppContactAllowed: false,
  };
}

describe('createOpportunity', () => {
  it('copies the photo and inserts the opportunity (happy path)', async () => {
    const deps = buildDeps();
    const createOpportunity = makeCreateOpportunity(deps);

    const created = await createOpportunity(validCreateInput());

    expect(deps.photos.copied).toHaveLength(1);
    expect(created.comparisonImageKey).toBe(deps.photos.copied[0]);
    expect(deps.opportunities.findById(created.id)).not.toBeNull();
    expect(created.status).toBe(OpportunityStatus.NEW);
    expect(created.nextFollowUpAt).toBe(NOW + 86_400_000);
    expect(created.isPhoneContactAllowed).toBe(false);
    expect(created.isWhatsAppContactAllowed).toBe(false);
  });

  it('persists independent contact permissions without creating follow-up history', async () => {
    const deps = buildDeps();
    const created = await makeCreateOpportunity(deps)({
      ...validCreateInput(),
      isPhoneContactAllowed: true,
    });

    expect(created.isPhoneContactAllowed).toBe(true);
    expect(created.isWhatsAppContactAllowed).toBe(false);
    expect(deps.followUps.all()).toHaveLength(0);
  });

  it('rejects a first follow-up that is not in the future before copying the photo', async () => {
    const deps = buildDeps();

    await expect(
      makeCreateOpportunity(deps)({ ...validCreateInput(), nextFollowUpAt: NOW }),
    ).rejects.toMatchObject({ code: 'INVALID_DATE' } satisfies Partial<DomainError>);

    expect(deps.photos.copied).toHaveLength(0);
    expect(deps.opportunities.list()).toHaveLength(0);
  });

  it('deletes the copied photo if the insert transaction fails (consistency)', async () => {
    const deps = buildDeps({ txFails: true });
    const createOpportunity = makeCreateOpportunity(deps);

    await expect(
      createOpportunity(validCreateInput()),
    ).rejects.toThrow();

    // The copied photo must be cleaned up, leaving no orphan file.
    expect(deps.photos.copied).toHaveLength(1);
    expect(deps.photos.deleted).toEqual(deps.photos.copied);
    expect(deps.photos.sourceUris).toEqual(['file:///tmp/original-picker.jpg']);
    expect(deps.opportunities.list()).toHaveLength(0);
  });
});

describe('registerFollowUp', () => {
  const outcomes = Object.values(FollowUpOutcome);

  it('rejects a missing opportunity without appending history', async () => {
    const deps = buildDeps();
    await expect(makeRegisterFollowUp(deps)({ opportunityId: 'missing', channel: Channel.PHONE, direction: Direction.OUTBOUND, outcome: FollowUpOutcome.CONTRACTED })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(deps.followUps.all()).toHaveLength(0);
  });

  it.each(outcomes)('persists %s and applies its transition', async (outcome) => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'opp-1', nextFollowUpAt: NOW + 1_000 }));
    const open = outcome !== FollowUpOutcome.CONTRACTED && outcome !== FollowUpOutcome.REJECTED;
    const result = await makeRegisterFollowUp(deps)({
      opportunityId: 'opp-1', channel: Channel.PHONE, direction: Direction.OUTBOUND,
      outcome, nextFollowUpAt: NOW + 86_400_000, contactedAt: NOW - 500,
      notes: '  preserved notes  ',
    });

    expect(result.followUp).toMatchObject({ channel: Channel.PHONE, direction: Direction.OUTBOUND, outcome, contactedAt: NOW - 500, notes: '  preserved notes  ' });
    expect(result.opportunity.nextFollowUpAt).toBe(open ? NOW + 86_400_000 : null);
    expect(result.opportunity.status).toBe(outcome === FollowUpOutcome.CONTRACTED ? OpportunityStatus.CONVERTED : outcome === FollowUpOutcome.REJECTED ? OpportunityStatus.DISCARDED : OpportunityStatus.IN_PROGRESS);
    expect(deps.followUps.listByOpportunity('opp-1')).toHaveLength(1);
  });

  it('is rejected with RESCHEDULE_REQUIRED when open-keeping outcome lacks a date', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'opp-1' }));
    const registerFollowUp = makeRegisterFollowUp(deps);

    await expect(
      registerFollowUp({
        opportunityId: 'opp-1',
        channel: Channel.PHONE,
        direction: Direction.OUTBOUND,
        outcome: FollowUpOutcome.NO_ANSWER,
      }),
    ).rejects.toMatchObject({ code: 'RESCHEDULE_REQUIRED' } satisfies Partial<DomainError>);

    // No row should have been appended.
    expect(deps.followUps.listByOpportunity('opp-1')).toHaveLength(0);
  });

  it('is blocked for a "do not contact" opportunity', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(
      makeOpportunity({ id: 'opp-1', doNotContactAt: NOW - 1_000 }),
    );
    const registerFollowUp = makeRegisterFollowUp(deps);

    await expect(
      registerFollowUp({
        opportunityId: 'opp-1',
        channel: Channel.WHATSAPP,
        direction: Direction.OUTBOUND,
        outcome: FollowUpOutcome.CONTRACTED,
      }),
    ).rejects.toMatchObject({ code: 'CONTACT_BLOCKED' } satisfies Partial<DomainError>);

    expect(deps.followUps.listByOpportunity('opp-1')).toHaveLength(0);
  });

  it.each([
    makeOpportunity({ id: 'deleted', deletedAt: NOW - 1 }),
    makeOpportunity({ id: 'discarded', status: OpportunityStatus.DISCARDED }),
    makeOpportunity({ id: 'converted', status: OpportunityStatus.CONVERTED }),
  ])('rejects a non-open opportunity ($id)', async (opportunity) => {
    const deps = buildDeps();
    deps.opportunities.seed(opportunity);
    await expect(makeRegisterFollowUp(deps)({ opportunityId: opportunity.id, channel: Channel.PHONE, direction: Direction.INBOUND, outcome: FollowUpOutcome.CONTRACTED })).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(deps.followUps.all()).toHaveLength(0);
  });

  it.each([NOW, NOW - 1, Number.NaN, Number.POSITIVE_INFINITY])('rejects invalid open schedule %s', async (nextFollowUpAt) => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'opp-1' }));
    await expect(makeRegisterFollowUp(deps)({ opportunityId: 'opp-1', channel: Channel.PHONE, direction: Direction.OUTBOUND, outcome: FollowUpOutcome.CONSIDERING, nextFollowUpAt })).rejects.toMatchObject({ code: 'INVALID_DATE' });
    expect(deps.followUps.all()).toHaveLength(0);
  });

  it('marks do-not-contact atomically only with REJECTED', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'opp-1' }));
    const result = await makeRegisterFollowUp(deps)({ opportunityId: 'opp-1', channel: Channel.WHATSAPP, direction: Direction.INBOUND, outcome: FollowUpOutcome.REJECTED, markDoNotContact: true });
    expect(result.opportunity.doNotContactAt).toBe(NOW);

    const other = buildDeps();
    other.opportunities.seed(makeOpportunity({ id: 'opp-2' }));
    await expect(makeRegisterFollowUp(other)({ opportunityId: 'opp-2', channel: Channel.PHONE, direction: Direction.OUTBOUND, outcome: FollowUpOutcome.CONTRACTED, markDoNotContact: true })).rejects.toMatchObject({ code: 'INVALID_STATE' });
  });

  it('rolls back the appended row when the opportunity update fails', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'opp-1' }));
    const originalUpdate = deps.opportunities.update.bind(deps.opportunities);
    deps.opportunities.update = () => { throw new Error('simulated update failure'); };

    await expect(makeRegisterFollowUp(deps)({ opportunityId: 'opp-1', channel: Channel.PHONE, direction: Direction.OUTBOUND, outcome: FollowUpOutcome.NO_ANSWER, nextFollowUpAt: NOW + 1_000 })).rejects.toThrow('simulated update failure');
    expect(deps.followUps.all()).toHaveLength(0);
    expect(deps.opportunities.findById('opp-1')?.status).toBe(OpportunityStatus.NEW);
    deps.opportunities.update = originalUpdate;
  });
});

describe('markDoNotContact', () => {
  it('clears the next date and removes the opportunity from the agenda', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(
      makeOpportunity({
        id: 'opp-1',
        status: OpportunityStatus.IN_PROGRESS,
        nextFollowUpAt: NOW,
      }),
    );
    const markDoNotContact = makeMarkDoNotContact(deps);
    const listAgenda = makeListAgenda(deps);

    const beforeAgenda = await listAgenda();
    expect(beforeAgenda.today).toHaveLength(1);

    const updated = await markDoNotContact('opp-1');
    expect(updated.doNotContactAt).toBe(NOW);
    expect(updated.nextFollowUpAt).toBeNull();
    // Status itself is unchanged (orthogonal field).
    expect(updated.status).toBe(OpportunityStatus.IN_PROGRESS);

    const afterAgenda = await listAgenda();
    expect(afterAgenda.today).toHaveLength(0);
    expect(afterAgenda.overdue).toHaveLength(0);
    expect(afterAgenda.upcoming).toHaveLength(0);
  });
});

describe('listAgenda exclusions', () => {
  it('excludes CONVERTED, DISCARDED, and do-not-contact opportunities', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(
      makeOpportunity({ id: 'open', status: OpportunityStatus.IN_PROGRESS, nextFollowUpAt: NOW }),
    );
    deps.opportunities.seed(
      makeOpportunity({ id: 'converted', status: OpportunityStatus.CONVERTED, nextFollowUpAt: NOW }),
    );
    deps.opportunities.seed(
      makeOpportunity({
        id: 'discarded',
        status: OpportunityStatus.DISCARDED,
        deletedAt: NOW,
        nextFollowUpAt: NOW,
      }),
    );
    deps.opportunities.seed(
      makeOpportunity({ id: 'dnc', status: OpportunityStatus.IN_PROGRESS, nextFollowUpAt: NOW, doNotContactAt: NOW }),
    );

    const agenda = await makeListAgenda(deps)();
    const ids = [...agenda.overdue, ...agenda.today, ...agenda.upcoming].map((o) => o.id);

    expect(ids).toEqual(['open']);
  });
});

describe('loadAgenda read model', () => {
  it('enriches and orders items with one batch summary read', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'later', nextFollowUpAt: NOW + 2_000 }));
    deps.opportunities.seed(makeOpportunity({
      id: 'sooner',
      nextFollowUpAt: NOW + 1_000,
      isPhoneContactAllowed: true,
      isWhatsAppContactAllowed: false,
    }));
    deps.followUps.insert({
      id: 'fu-old', opportunityId: 'sooner', channel: Channel.PHONE,
      direction: Direction.OUTBOUND, outcome: FollowUpOutcome.NO_ANSWER,
      contactedAt: NOW - 2_000, notes: null, createdAt: NOW - 2_000,
    });
    deps.followUps.insert({
      id: 'fu-new', opportunityId: 'sooner', channel: Channel.WHATSAPP,
      direction: Direction.OUTBOUND, outcome: FollowUpOutcome.CONSIDERING,
      contactedAt: NOW - 1_000, notes: null, createdAt: NOW - 1_000,
    });

    const agenda = await makeLoadAgenda(deps)();
    expect(agenda.today.map((item) => item.opportunity.id)).toEqual(['sooner', 'later']);
    expect(agenda.today[0]).toMatchObject({
      latestOutcome: FollowUpOutcome.CONSIDERING,
      contactCount: 2,
      canCall: true,
      canWhatsApp: false,
    });
  });

  it('applies the global contact block before channel permissions', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({
      id: 'blocked',
      nextFollowUpAt: NOW,
      isPhoneContactAllowed: true,
      isWhatsAppContactAllowed: true,
      doNotContactAt: NOW - 1,
    }));

    const agenda = await makeLoadAgenda(deps)();
    expect([...agenda.overdue, ...agenda.today, ...agenda.upcoming]).toHaveLength(0);
  });

  it('distinguishes a truly empty database from filtered agenda items', async () => {
    const emptyDeps = buildDeps();
    expect((await makeLoadAgenda(emptyDeps)()).nonDeletedOpportunityCount).toBe(0);

    const filteredDeps = buildDeps();
    filteredDeps.opportunities.seed(makeOpportunity({ id: 'unscheduled' }));
    const filtered = await makeLoadAgenda(filteredDeps)();
    expect(filtered.nonDeletedOpportunityCount).toBe(1);
    expect([...filtered.overdue, ...filtered.today, ...filtered.upcoming]).toHaveLength(0);
  });
});

describe('restoreFromTrash', () => {
  it('recovers statusBeforeDiscard with a selected date and no synthetic history', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(
      makeOpportunity({
        id: 'opp-1',
        status: OpportunityStatus.DISCARDED,
        statusBeforeDiscard: OpportunityStatus.IN_PROGRESS,
        deletedAt: NOW - 1_000,
        nextFollowUpAt: null,
      }),
    );

    const restored = await makeRestoreFromTrash(deps)('opp-1', NOW + 86_400_000);

    expect(restored.status).toBe(OpportunityStatus.IN_PROGRESS);
    expect(restored.deletedAt).toBeNull();
    expect(restored.statusBeforeDiscard).toBeNull();
    expect(restored.nextFollowUpAt).toBe(NOW + 86_400_000);
    expect(deps.followUps.all()).toHaveLength(0);
  });

  it.each([
    ['active', { deletedAt: null }],
    ['expired', { deletedAt: NOW - TRASH_RETENTION_MS }],
    ['do-not-contact', { deletedAt: NOW - 1, doNotContactAt: NOW - 2 }],
    ['missing prior status', { deletedAt: NOW - 1, statusBeforeDiscard: null }],
  ])('rejects %s records', async (_label, overrides) => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({
      id: 'opp-1',
      status: OpportunityStatus.DISCARDED,
      statusBeforeDiscard: OpportunityStatus.NEW,
      ...overrides,
    }));
    await expect(makeRestoreFromTrash(deps)('opp-1', NOW + 1)).rejects.toBeInstanceOf(DomainError);
  });

  it('rejects a non-future selected date', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({
      id: 'opp-1', status: OpportunityStatus.DISCARDED,
      statusBeforeDiscard: OpportunityStatus.NEW, deletedAt: NOW - 1,
    }));
    await expect(makeRestoreFromTrash(deps)('opp-1', NOW)).rejects.toMatchObject({ code: 'INVALID_DATE' });
  });
});

describe('trash read model', () => {
  it('returns exact expiry/remaining values, inferred reasons, restrictions, and precise ordering', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({
      id: 'manual', status: OpportunityStatus.DISCARDED,
      statusBeforeDiscard: OpportunityStatus.NEW, deletedAt: NOW - 24 * 60 * 60 * 1000,
    }));
    deps.opportunities.seed(makeOpportunity({
      id: 'rejected', status: OpportunityStatus.DISCARDED,
      statusBeforeDiscard: OpportunityStatus.IN_PROGRESS,
      deletedAt: NOW - TRASH_RETENTION_MS + 24 * 60 * 60 * 1000,
      doNotContactAt: NOW - 2,
    }));
    deps.followUps.insert({
      id: 'fu-rejected', opportunityId: 'rejected', channel: Channel.PHONE,
      direction: Direction.OUTBOUND, outcome: FollowUpOutcome.REJECTED,
      contactedAt: NOW - TRASH_RETENTION_MS + 24 * 60 * 60 * 1000,
      createdAt: NOW - TRASH_RETENTION_MS + 24 * 60 * 60 * 1000, notes: null,
    });

    const items = await makeListTrash(deps)();
    expect(items.map((item) => item.opportunity.id)).toEqual(['rejected', 'manual']);
    expect(items[0]).toMatchObject({
      remainingMs: 24 * 60 * 60 * 1000,
      daysLeft: 1,
      discardReason: 'REJECTED',
      canRestore: false,
    });
    expect(items[1]).toMatchObject({
      remainingMs: 6 * 24 * 60 * 60 * 1000,
      discardReason: 'MANUAL',
      canRestore: true,
    });
  });

  it('reports the exact under-24-hour boundary', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({
      id: 'urgent', status: OpportunityStatus.DISCARDED,
      statusBeforeDiscard: OpportunityStatus.NEW,
      deletedAt: NOW - TRASH_RETENTION_MS + 24 * 60 * 60 * 1000 - 1,
    }));
    const [item] = await makeListTrash(deps)();
    expect(item.remainingMs).toBe(24 * 60 * 60 * 1000 - 1);
    expect(item.daysLeft).toBe(1);
  });
});

describe('permanent trash deletion', () => {
  it('best-effort deletes the photo, then history and only the trashed record', async () => {
    const deps = buildDeps({ photoDeleteFails: true });
    deps.opportunities.seed(makeOpportunity({ id: 'trash', deletedAt: NOW - 1 }));
    deps.opportunities.seed(makeOpportunity({ id: 'active', deletedAt: null }));
    deps.followUps.insert({ id: 'fu', opportunityId: 'trash', channel: Channel.PHONE,
      direction: Direction.OUTBOUND, outcome: FollowUpOutcome.NO_ANSWER,
      contactedAt: NOW - 2, createdAt: NOW - 2, notes: null });

    const outcome = await makeDeleteTrashOpportunity(deps)('trash');
    expect(outcome).toMatchObject({ id: 'trash', recordDeleted: true, photo: 'failed', error: null });
    expect(deps.opportunities.findById('trash')).toBeNull();
    expect(deps.followUps.listByOpportunity('trash')).toHaveLength(0);
    expect(deps.opportunities.findById('active')).not.toBeNull();
  });

  it('empty trash preserves active records and reports failures for retry', async () => {
    const successDeps = buildDeps();
    successDeps.opportunities.seed(makeOpportunity({ id: 'trash-a', deletedAt: NOW - 1 }));
    successDeps.opportunities.seed(makeOpportunity({ id: 'trash-b', deletedAt: NOW - 2 }));
    successDeps.opportunities.seed(makeOpportunity({ id: 'active', deletedAt: null }));
    const success = await makeEmptyTrash(successDeps)();
    expect(success.deletedIds).toEqual(['trash-a', 'trash-b']);
    expect(successDeps.opportunities.list().map((item) => item.id)).toEqual(['active']);

    const failedDeps = buildDeps({ txFails: true });
    failedDeps.opportunities.seed(makeOpportunity({ id: 'still-there', deletedAt: NOW - 1 }));
    const failed = await makeEmptyTrash(failedDeps)();
    expect(failed.failedIds).toEqual(['still-there']);
    expect(failedDeps.opportunities.findById('still-there')).not.toBeNull();
  });
});

describe('discardOpportunity', () => {
  it('sends an open opportunity to trash capturing its prior status', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(
      makeOpportunity({ id: 'opp-1', status: OpportunityStatus.IN_PROGRESS, nextFollowUpAt: NOW }),
    );

    const discarded = await makeDiscardOpportunity(deps)('opp-1');

    expect(discarded.status).toBe(OpportunityStatus.DISCARDED);
    expect(discarded.statusBeforeDiscard).toBe(OpportunityStatus.IN_PROGRESS);
    expect(discarded.deletedAt).toBe(NOW);
    expect(discarded.nextFollowUpAt).toBeNull();
  });
});

describe('opportunities read model', () => {
  it('searches, scopes, filters and orders with one batch follow-up summary', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({
      id: 'new', customerName: 'Marta Díaz', phoneNumber: '+34111', capturedAt: 3,
      nextFollowUpAt: NOW + 3_000, isPhoneContactAllowed: true,
    }));
    deps.opportunities.seed(makeOpportunity({
      id: 'progress', customerName: 'Carlos Martínez', phoneNumber: '+34222',
      status: OpportunityStatus.IN_PROGRESS, capturedAt: 2, nextFollowUpAt: NOW + 1_000,
    }));
    deps.opportunities.seed(makeOpportunity({
      id: 'converted', customerName: 'Miguel Torres', status: OpportunityStatus.CONVERTED,
      capturedAt: 1, crmRegisteredAt: null,
    }));
    deps.followUps.insert({
      id: 'fu', opportunityId: 'progress', channel: Channel.PHONE,
      direction: Direction.OUTBOUND, outcome: FollowUpOutcome.NO_ANSWER,
      contactedAt: NOW - 1, notes: null, createdAt: NOW - 1,
    });

    const load = makeLoadOpportunities(deps);
    const active = await load({
      scope: OpportunityScope.ACTIVE,
      search: 'ar',
      outcomes: [FollowUpOutcome.NO_ANSWER],
      order: OpportunityOrder.NEXT_FOLLOW_UP,
    });
    expect(active.items.map((item) => item.opportunity.id)).toEqual(['progress']);
    expect(active.counts).toEqual({ active: 2, new: 1, inProgress: 1, converted: 1, all: 3 });
    expect(active.crmCounts).toEqual({ pending: 1, registered: 0 });

    const pendingCrm = await load({
      scope: OpportunityScope.CONVERTED,
      crmRegistration: CrmRegistrationFilter.PENDING,
    });
    expect(pendingCrm.items.map((item) => item.opportunity.id)).toEqual(['converted']);
  });
});

describe('opportunity list mutations', () => {
  it('allows CRM registration only for converted opportunities', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'open' }));
    deps.opportunities.seed(makeOpportunity({ id: 'converted', status: OpportunityStatus.CONVERTED }));
    const mark = makeMarkCrmRegistered(deps);

    await expect(mark('open')).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect((await mark('converted')).crmRegisteredAt).toBe(NOW);
  });

  it('reschedules an open opportunity without adding synthetic history', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'open', nextFollowUpAt: NOW + 1_000 }));
    const updated = await makeRescheduleOpportunity(deps)('open', NOW + 9_000);

    expect(updated.nextFollowUpAt).toBe(NOW + 9_000);
    expect(deps.followUps.all()).toHaveLength(0);
    await expect(makeRescheduleOpportunity(deps)('open', NOW)).rejects.toMatchObject({ code: 'INVALID_DATE' });
  });

  it('rejects edit, block, and discard operations for trashed records', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({
      id: 'trashed', status: OpportunityStatus.DISCARDED, deletedAt: NOW - 1,
    }));

    await expect(makeUpdateOpportunity(deps)({ id: 'trashed', customerName: 'Changed' }))
      .rejects.toMatchObject({ code: 'INVALID_STATE' });
    await expect(makeMarkDoNotContact(deps)('trashed'))
      .rejects.toMatchObject({ code: 'INVALID_STATE' });
    await expect(makeDiscardOpportunity(deps)('trashed'))
      .rejects.toMatchObject({ code: 'INVALID_STATE' });
  });

  it.each([
    ['converted', OpportunityStatus.CONVERTED],
    ['discarded', OpportunityStatus.DISCARDED],
  ])('rejects edits for a non-deleted %s opportunity', async (_label, status) => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'terminal', status, deletedAt: null }));

    await expect(makeUpdateOpportunity(deps)({ id: 'terminal', customerName: 'Changed' }))
      .rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(deps.opportunities.findById('terminal')?.customerName).toBe('Test Customer');
  });

  it('rejects block and discard operations for converted records', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'converted', status: OpportunityStatus.CONVERTED }));
    await expect(makeMarkDoNotContact(deps)('converted')).rejects.toMatchObject({ code: 'INVALID_STATE' });
    await expect(makeDiscardOpportunity(deps)('converted')).rejects.toMatchObject({ code: 'INVALID_STATE' });
  });
});

describe('replaceOpportunityPhoto', () => {
  it('commits the new photo before deleting the old photo', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'opp-1', comparisonImageKey: 'photos/old.jpg' }));

    const updated = await makeReplaceOpportunityPhoto(deps)({
      id: 'opp-1', temporaryUri: 'file:///tmp/new.jpg',
    });

    expect(updated.comparisonImageKey).toBe('photos/fake-1.jpg');
    expect(deps.opportunities.findById('opp-1')?.comparisonImageKey).toBe('photos/fake-1.jpg');
    expect(deps.photos.deleted).toEqual(['photos/old.jpg']);
  });

  it('deletes the newly persisted photo and preserves the record when the transaction fails', async () => {
    const deps = buildDeps({ txFails: true });
    deps.opportunities.seed(makeOpportunity({ id: 'opp-1', comparisonImageKey: 'photos/old.jpg' }));

    await expect(makeReplaceOpportunityPhoto(deps)({
      id: 'opp-1', temporaryUri: 'file:///tmp/new.jpg',
    })).rejects.toThrow('simulated transaction failure');

    expect(deps.opportunities.findById('opp-1')?.comparisonImageKey).toBe('photos/old.jpg');
    expect(deps.photos.deleted).toEqual(['photos/fake-1.jpg']);
  });

  it('rejects replacement before persisting for non-editable records', async () => {
    const deps = buildDeps();
    deps.opportunities.seed(makeOpportunity({ id: 'opp-1', status: OpportunityStatus.CONVERTED }));
    await expect(makeReplaceOpportunityPhoto(deps)({ id: 'opp-1', temporaryUri: 'file:///tmp/new.jpg' }))
      .rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(deps.photos.copied).toHaveLength(0);
  });
});

describe('contact permission boundary', () => {
  it('enforces each channel independently', () => {
    const opportunity = makeOpportunity({
      isPhoneContactAllowed: true,
      isWhatsAppContactAllowed: false,
    });
    expect(() => assertContactAllowed(opportunity, 'phone')).not.toThrow();
    expect(() => assertContactAllowed(opportunity, 'whatsapp'))
      .toThrow(expect.objectContaining({ code: 'CONTACT_BLOCKED' }));
  });

  it.each([
    ['do-not-contact', { isPhoneContactAllowed: true, doNotContactAt: NOW - 1 }],
    ['trash', { isPhoneContactAllowed: true, deletedAt: NOW - 1 }],
    ['converted', { isPhoneContactAllowed: true, status: OpportunityStatus.CONVERTED }],
  ])('blocks links for %s records', (_label, state) => {
    expect(() => assertContactAllowed(makeOpportunity(state), 'phone'))
      .toThrow(expect.objectContaining({ code: 'CONTACT_BLOCKED' }));
  });
});

describe('purgeExpiredTrash', () => {
  function seedTrashed(deps: ReturnType<typeof buildDeps>) {
    deps.opportunities.seed(
      makeOpportunity({
        id: 'expired',
        status: OpportunityStatus.DISCARDED,
        deletedAt: NOW - TRASH_RETENTION_MS - 1,
        comparisonImageKey: 'photos/expired.jpg',
      }),
    );
    deps.opportunities.seed(
      makeOpportunity({
        id: 'recent',
        status: OpportunityStatus.DISCARDED,
        deletedAt: NOW - 1_000,
        comparisonImageKey: 'photos/recent.jpg',
      }),
    );
    deps.followUps.insert({
      id: 'fu-1',
      opportunityId: 'expired',
      channel: Channel.PHONE,
      direction: Direction.OUTBOUND,
      outcome: FollowUpOutcome.NO_ANSWER,
      contactedAt: NOW - TRASH_RETENTION_MS,
      notes: null,
      createdAt: NOW - TRASH_RETENTION_MS,
    });
  }

  it('purges only items older than the retention window, deleting their photo + history', async () => {
    const deps = buildDeps();
    seedTrashed(deps);

    const result = await makePurgeExpiredTrash(deps)();

    expect(result.purgedIds).toEqual(['expired']);
    expect(deps.opportunities.findById('expired')).toBeNull();
    expect(deps.opportunities.findById('recent')).not.toBeNull();
    expect(deps.followUps.listByOpportunity('expired')).toHaveLength(0);
    expect(deps.photos.deleted).toContain('photos/expired.jpg');
    expect(deps.photos.deleted).not.toContain('photos/recent.jpg');
  });

  it('still purges the record when photo deletion fails (no orphan blocks cleanup)', async () => {
    const deps = buildDeps({ photoDeleteFails: true });
    seedTrashed(deps);
    const logged: unknown[] = [];

    const purge = makePurgeExpiredTrash({
      ...deps,
      logger: (message, error) => logged.push([message, error]),
    });

    const result = await purge();

    expect(result.purgedIds).toEqual(['expired']);
    expect(deps.opportunities.findById('expired')).toBeNull();
    expect(logged).toHaveLength(1);
  });
});
