import { createContext, type PropsWithChildren, use } from 'react';

import { makeGetOpportunityDetail, makeRegisterFollowUp, type RegisterFollowUpInput } from '@/application';
import { DrizzleFollowUpRepository, DrizzleOpportunityRepository, DrizzleTransactionRunner } from '@/infrastructure/db';
import { fileSystemPhotoStorage } from '@/infrastructure/files';
import { cryptoIdGenerator, systemClock } from '@/infrastructure/system';

const opportunities = new DrizzleOpportunityRepository();
const followUps = new DrizzleFollowUpRepository();
const getDetail = makeGetOpportunityDetail({ opportunities, followUps });
const register = makeRegisterFollowUp({
  opportunities,
  followUps,
  tx: new DrizzleTransactionRunner(),
  clock: systemClock,
  ids: cryptoIdGenerator,
});

export interface FollowUpDetailModel {
  readonly opportunity: Awaited<ReturnType<typeof getDetail>>['opportunity'];
  readonly photoUri: string | null;
}

interface FollowUpServices {
  loadOpportunity(id: string): Promise<FollowUpDetailModel>;
  registerFollowUp(input: RegisterFollowUpInput): ReturnType<typeof register>;
}

const services: FollowUpServices = {
  async loadOpportunity(id) {
    const detail = await getDetail(id);
    return {
      opportunity: detail.opportunity,
      photoUri: detail.opportunity.comparisonImageKey
        ? fileSystemPhotoStorage.resolveUri(detail.opportunity.comparisonImageKey)
        : null,
    };
  },
  registerFollowUp: (input) => register(input),
};

const FollowUpContext = createContext<FollowUpServices | null>(null);

export function FollowUpProvider({ children }: PropsWithChildren) {
  return <FollowUpContext value={services}>{children}</FollowUpContext>;
}

export function useFollowUpServices(): FollowUpServices {
  const value = use(FollowUpContext);
  if (!value) throw new Error('useFollowUpServices must be used within FollowUpProvider.');
  return value;
}
