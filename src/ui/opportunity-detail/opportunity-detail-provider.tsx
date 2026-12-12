import { createContext, PropsWithChildren, use } from 'react';

import {
  makeDiscardOpportunity,
  makeGetOpportunityDetail,
  makeMarkCrmRegistered,
  makeMarkDoNotContact,
  makeReplaceOpportunityPhoto,
  makeRescheduleOpportunity,
  makeRestoreFromTrash,
  assertContactAllowed,
} from '@/application';
import { DomainError } from '@/domain/errors';
import {
  DrizzleFollowUpRepository,
  DrizzleOpportunityRepository,
  DrizzleTransactionRunner,
} from '@/infrastructure/db';
import { clipboardService, linkingService, LinkResult } from '@/infrastructure/device';
import { fileSystemPhotoStorage } from '@/infrastructure/files';
import { systemClock } from '@/infrastructure/system';
import { buildOpportunityDetailModel, OpportunityDetailModel } from './opportunity-detail-model';

export interface OpportunityDetailUiModel extends OpportunityDetailModel {
  readonly photoUri: string | null;
}

interface OpportunityDetailServices {
  load(id: string): Promise<OpportunityDetailUiModel>;
  dial(id: string): Promise<LinkResult>;
  openWhatsApp(id: string): Promise<LinkResult>;
  copyNumber(id: string): Promise<boolean>;
  confirmCrm(id: string): Promise<void>;
  block(id: string): Promise<void>;
  discard(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  reschedule(id: string, timestamp: number): Promise<void>;
  replacePhoto(id: string, temporaryUri: string): Promise<void>;
}

const opportunities = new DrizzleOpportunityRepository();
const followUps = new DrizzleFollowUpRepository();
const tx = new DrizzleTransactionRunner();
const mutationDeps = { opportunities, tx, clock: systemClock };
const getDetail = makeGetOpportunityDetail({ opportunities, followUps });
const markCrm = makeMarkCrmRegistered(mutationDeps);
const block = makeMarkDoNotContact(mutationDeps);
const discard = makeDiscardOpportunity(mutationDeps);
const restore = makeRestoreFromTrash(mutationDeps);
const reschedule = makeRescheduleOpportunity(mutationDeps);
const replacePhoto = makeReplaceOpportunityPhoto({ ...mutationDeps, photos: fileSystemPhotoStorage });

function requireContactable(id: string, channel: 'phone' | 'whatsapp') {
  const opportunity = opportunities.findById(id);
  if (!opportunity) throw new DomainError('NOT_FOUND', 'Opportunity not found.');
  assertContactAllowed(opportunity, channel);
  return opportunity;
}

const services: OpportunityDetailServices = {
  async load(id) {
    const detail = await getDetail(id);
    return {
      ...buildOpportunityDetailModel(detail.opportunity, detail.followUps, systemClock.now()),
      photoUri: detail.opportunity.comparisonImageKey
        ? fileSystemPhotoStorage.resolveUri(detail.opportunity.comparisonImageKey)
        : null,
    };
  },
  dial: (id) => linkingService.openDialer(requireContactable(id, 'phone').phoneNumber),
  openWhatsApp: (id) => linkingService.openWhatsApp(requireContactable(id, 'whatsapp').phoneNumber),
  async copyNumber(id) {
    const opportunity = opportunities.findById(id);
    if (!opportunity) throw new DomainError('NOT_FOUND', 'Opportunity not found.');
    return clipboardService.copyText(opportunity.phoneNumber);
  },
  async confirmCrm(id) { await markCrm(id); },
  async block(id) { await block(id); },
  async discard(id) { await discard(id); },
  async restore(id) { await restore(id); },
  async reschedule(id, timestamp) { await reschedule(id, timestamp); },
  async replacePhoto(id, temporaryUri) { await replacePhoto({ id, temporaryUri }); },
};

const OpportunityDetailContext = createContext<OpportunityDetailServices | null>(null);

export function OpportunityDetailProvider({ children }: PropsWithChildren) {
  return <OpportunityDetailContext value={services}>{children}</OpportunityDetailContext>;
}

export function useOpportunityDetailServices(): OpportunityDetailServices {
  const value = use(OpportunityDetailContext);
  if (!value) throw new Error('useOpportunityDetailServices must be used within OpportunityDetailProvider.');
  return value;
}
