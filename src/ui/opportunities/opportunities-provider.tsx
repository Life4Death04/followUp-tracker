import { createContext, PropsWithChildren, use } from 'react';

import {
  LoadOpportunitiesInput,
  makeDiscardOpportunity,
  makeLoadOpportunities,
  makeMarkCrmRegistered,
  makeMarkDoNotContact,
  makeRescheduleOpportunity,
  OpportunitiesReadModel,
  OpportunityListItem,
} from '@/application';
import {
  DrizzleFollowUpRepository,
  DrizzleOpportunityRepository,
  DrizzleTransactionRunner,
} from '@/infrastructure/db';
import { linkingService, LinkResult } from '@/infrastructure/device';
import { fileSystemPhotoStorage } from '@/infrastructure/files';
import { systemClock } from '@/infrastructure/system';

export interface OpportunityUiItem extends OpportunityListItem {
  readonly photoUri: string | null;
}

export interface OpportunitiesUiModel extends Omit<OpportunitiesReadModel, 'items'> {
  readonly items: OpportunityUiItem[];
}

interface OpportunitiesServices {
  load(input?: LoadOpportunitiesInput): Promise<OpportunitiesUiModel>;
  openDialer(phoneNumber: string): Promise<LinkResult>;
  openWhatsApp(phoneNumber: string): Promise<LinkResult>;
  markCrmRegistered(id: string): Promise<unknown>;
  blockContact(id: string): Promise<unknown>;
  discard(id: string): Promise<unknown>;
  reschedule(id: string, nextFollowUpAt: number): Promise<unknown>;
}

const opportunities = new DrizzleOpportunityRepository();
const followUps = new DrizzleFollowUpRepository();
const tx = new DrizzleTransactionRunner();
const mutationDeps = { opportunities, tx, clock: systemClock };
const loadReadModel = makeLoadOpportunities({ opportunities, followUps });
const markCrmRegistered = makeMarkCrmRegistered(mutationDeps);
const blockContact = makeMarkDoNotContact(mutationDeps);
const discard = makeDiscardOpportunity(mutationDeps);
const reschedule = makeRescheduleOpportunity(mutationDeps);

const services: OpportunitiesServices = {
  async load(input) {
    const model = await loadReadModel(input);
    return {
      ...model,
      items: model.items.map((item) => ({
        ...item,
        photoUri: item.opportunity.comparisonImageKey
          ? fileSystemPhotoStorage.resolveUri(item.opportunity.comparisonImageKey)
          : null,
      })),
    };
  },
  openDialer: (phoneNumber) => linkingService.openDialer(phoneNumber),
  openWhatsApp: (phoneNumber) => linkingService.openWhatsApp(phoneNumber),
  markCrmRegistered,
  blockContact,
  discard,
  reschedule,
};

const OpportunitiesContext = createContext<OpportunitiesServices | null>(null);

export function OpportunitiesProvider({ children }: PropsWithChildren) {
  return <OpportunitiesContext value={services}>{children}</OpportunitiesContext>;
}

export function useOpportunitiesServices(): OpportunitiesServices {
  const value = use(OpportunitiesContext);
  if (!value) {
    throw new Error('useOpportunitiesServices must be used within OpportunitiesProvider.');
  }
  return value;
}
