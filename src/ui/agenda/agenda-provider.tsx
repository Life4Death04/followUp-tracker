import { createContext, PropsWithChildren, use } from 'react';

import { AgendaItem, AgendaReadModel, makeLoadAgenda } from '@/application';
import { DrizzleFollowUpRepository, DrizzleOpportunityRepository } from '@/infrastructure/db';
import { linkingService, LinkResult } from '@/infrastructure/device';
import { fileSystemPhotoStorage } from '@/infrastructure/files';
import { systemClock } from '@/infrastructure/system';

export interface AgendaUiItem extends AgendaItem {
  readonly photoUri: string | null;
}

export interface AgendaUiModel extends Omit<AgendaReadModel, 'overdue' | 'today' | 'upcoming'> {
  readonly overdue: AgendaUiItem[];
  readonly today: AgendaUiItem[];
  readonly upcoming: AgendaUiItem[];
}

interface AgendaServices {
  loadAgenda(): Promise<AgendaUiModel>;
  openDialer(phoneNumber: string): Promise<LinkResult>;
  openWhatsApp(phoneNumber: string): Promise<LinkResult>;
}

const opportunities = new DrizzleOpportunityRepository();
const followUps = new DrizzleFollowUpRepository();
const loadAgendaReadModel = makeLoadAgenda({ opportunities, followUps, clock: systemClock });

function resolveItem(item: AgendaItem): AgendaUiItem {
  return {
    ...item,
    photoUri: item.opportunity.comparisonImageKey
      ? fileSystemPhotoStorage.resolveUri(item.opportunity.comparisonImageKey)
      : null,
  };
}

const services: AgendaServices = {
  async loadAgenda() {
    const model = await loadAgendaReadModel();
    return {
      ...model,
      overdue: model.overdue.map(resolveItem),
      today: model.today.map(resolveItem),
      upcoming: model.upcoming.map(resolveItem),
    };
  },
  openDialer: (phoneNumber) => linkingService.openDialer(phoneNumber),
  openWhatsApp: (phoneNumber) => linkingService.openWhatsApp(phoneNumber),
};

const AgendaContext = createContext<AgendaServices | null>(null);

export function AgendaProvider({ children }: PropsWithChildren) {
  return <AgendaContext value={services}>{children}</AgendaContext>;
}

export function useAgendaServices(): AgendaServices {
  const value = use(AgendaContext);
  if (!value) throw new Error('useAgendaServices must be used within AgendaProvider.');
  return value;
}
