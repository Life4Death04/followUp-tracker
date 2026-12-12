import { createContext, PropsWithChildren, use } from 'react';

import { CreateOpportunityInput, makeCreateOpportunity } from '@/application';
import { DrizzleOpportunityRepository, DrizzleTransactionRunner } from '@/infrastructure/db';
import { fileSystemPhotoStorage } from '@/infrastructure/files';
import { cryptoIdGenerator, systemClock } from '@/infrastructure/system';

const opportunities = new DrizzleOpportunityRepository();
const tx = new DrizzleTransactionRunner();
const createOpportunityUseCase = makeCreateOpportunity({
  opportunities,
  photos: fileSystemPhotoStorage,
  tx,
  clock: systemClock,
  ids: cryptoIdGenerator,
});

interface NewOpportunityServices {
  createOpportunity(input: CreateOpportunityInput): ReturnType<typeof createOpportunityUseCase>;
}

const services: NewOpportunityServices = {
  createOpportunity: (input) => createOpportunityUseCase(input),
};

const NewOpportunityContext = createContext<NewOpportunityServices | null>(null);

export function NewOpportunityProvider({ children }: PropsWithChildren) {
  return <NewOpportunityContext value={services}>{children}</NewOpportunityContext>;
}

export function useNewOpportunityServices(): NewOpportunityServices {
  const value = use(NewOpportunityContext);
  if (!value) {
    throw new Error('useNewOpportunityServices must be used within NewOpportunityProvider.');
  }
  return value;
}
