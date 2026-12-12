import { createContext, PropsWithChildren, use, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  DeleteTrashOutcome,
  EmptyTrashOutcome,
  makeDeleteTrashOpportunity,
  makeEmptyTrash,
  makeListTrash,
  makePurgeExpiredTrash,
  makeRestoreFromTrash,
  TrashItem,
} from '@/application';
import {
  DrizzleFollowUpRepository,
  DrizzleOpportunityRepository,
  DrizzleTransactionRunner,
} from '@/infrastructure/db';
import { fileSystemPhotoStorage } from '@/infrastructure/files';
import { systemClock } from '@/infrastructure/system';

export interface TrashUiItem extends TrashItem {
  readonly photoUri: string | null;
}

interface TrashContextValue {
  readonly isCleaning: boolean;
  readonly revision: number;
  load(): Promise<TrashUiItem[]>;
  restore(id: string, nextFollowUpAt: number): Promise<void>;
  deletePermanently(id: string): Promise<DeleteTrashOutcome>;
  empty(): Promise<EmptyTrashOutcome>;
  cleanup(): Promise<void>;
}

const opportunities = new DrizzleOpportunityRepository();
const followUps = new DrizzleFollowUpRepository();
const tx = new DrizzleTransactionRunner();
const deps = { opportunities, followUps, tx, photos: fileSystemPhotoStorage };
const listTrash = makeListTrash({ opportunities, followUps, clock: systemClock });
const restoreFromTrash = makeRestoreFromTrash({ opportunities, tx, clock: systemClock });
const deleteTrashRecord = makeDeleteTrashOpportunity(deps);
const emptyTrash = makeEmptyTrash(deps);
const purgeExpired = makePurgeExpiredTrash({ ...deps, clock: systemClock });

const TrashContext = createContext<TrashContextValue | null>(null);

export function TrashProvider({ children }: PropsWithChildren) {
  const [isCleaning, setIsCleaning] = useState(false);
  const [revision, setRevision] = useState(0);
  const cleanupPromise = useRef<Promise<void> | null>(null);

  const cleanup = () => {
    if (cleanupPromise.current) return cleanupPromise.current;
    setIsCleaning(true);
    const operation = purgeExpired()
      .then((result) => {
        if (result.purgedIds.length > 0) setRevision((value) => value + 1);
      })
      .finally(() => {
        cleanupPromise.current = null;
        setIsCleaning(false);
      });
    cleanupPromise.current = operation;
    return operation;
  };

  useEffect(() => {
    void cleanup().catch(() => undefined);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void cleanup().catch(() => undefined);
    });
    return () => subscription.remove();
  }, []);

  const value: TrashContextValue = {
    isCleaning,
    revision,
    async load() {
      const items = await listTrash();
      return items.map((item) => ({
        ...item,
        photoUri: item.opportunity.comparisonImageKey
          ? fileSystemPhotoStorage.resolveUri(item.opportunity.comparisonImageKey)
          : null,
      }));
    },
    async restore(id, nextFollowUpAt) {
      await restoreFromTrash(id, nextFollowUpAt);
      setRevision((current) => current + 1);
    },
    async deletePermanently(id) {
      const result = await deleteTrashRecord(id);
      if (result.recordDeleted) setRevision((current) => current + 1);
      return result;
    },
    async empty() {
      const result = await emptyTrash();
      if (result.deletedIds.length > 0) setRevision((current) => current + 1);
      return result;
    },
    cleanup,
  };

  return <TrashContext value={value}>{children}</TrashContext>;
}

export function useTrashServices(): TrashContextValue {
  const value = use(TrashContext);
  if (!value) throw new Error('useTrashServices must be used within TrashProvider.');
  return value;
}
