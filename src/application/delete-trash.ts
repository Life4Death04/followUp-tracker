import type {
  FollowUpRepository,
  OpportunityRepository,
  PhotoStorage,
  TransactionRunner,
} from './ports';

export interface DeleteTrashDeps {
  readonly opportunities: OpportunityRepository;
  readonly followUps: FollowUpRepository;
  readonly photos: PhotoStorage;
  readonly tx: TransactionRunner;
}

export interface DeleteTrashOutcome {
  readonly id: string;
  readonly recordDeleted: boolean;
  readonly photo: 'not-present' | 'deleted' | 'failed';
  readonly error: unknown | null;
}

export function makeDeleteTrashOpportunity(deps: DeleteTrashDeps) {
  return async function deleteTrashOpportunity(id: string): Promise<DeleteTrashOutcome> {
    const opportunity = deps.opportunities.findById(id);
    if (!opportunity || opportunity.deletedAt === null) {
      return { id, recordDeleted: false, photo: 'not-present', error: new Error('Trash opportunity not found.') };
    }

    let photo: DeleteTrashOutcome['photo'] = 'not-present';
    if (opportunity.comparisonImageKey) {
      try {
        await deps.photos.delete(opportunity.comparisonImageKey);
        photo = 'deleted';
      } catch {
        photo = 'failed';
      }
    }

    try {
      await deps.tx.run(() => {
        deps.followUps.deleteByOpportunity(id);
        deps.opportunities.delete(id);
      });
      return { id, recordDeleted: true, photo, error: null };
    } catch (error) {
      return { id, recordDeleted: false, photo, error };
    }
  };
}

export interface EmptyTrashOutcome {
  readonly outcomes: DeleteTrashOutcome[];
  readonly deletedIds: string[];
  readonly failedIds: string[];
}

export function makeEmptyTrash(deps: DeleteTrashDeps) {
  const deleteOne = makeDeleteTrashOpportunity(deps);
  return async function emptyTrash(): Promise<EmptyTrashOutcome> {
    const ids = deps.opportunities
      .list()
      .filter((opportunity) => opportunity.deletedAt !== null)
      .map((opportunity) => opportunity.id);
    const outcomes: DeleteTrashOutcome[] = [];
    for (const id of ids) outcomes.push(await deleteOne(id));
    return {
      outcomes,
      deletedIds: outcomes.filter((outcome) => outcome.recordDeleted).map((outcome) => outcome.id),
      failedIds: outcomes.filter((outcome) => !outcome.recordDeleted).map((outcome) => outcome.id),
    };
  };
}
