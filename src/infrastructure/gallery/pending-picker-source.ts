import { File, Paths } from 'expo-file-system';

import { PhotoSource } from '@/application/photo-acquisition';

interface PendingPickerSource {
  readonly owner: string;
  readonly source: PhotoSource;
}

const pendingSourceFile = new File(Paths.cache, 'pending-photo-picker-source.json');

export async function rememberPendingPickerSource(owner: string, source: PhotoSource): Promise<void> {
  await pendingSourceFile.write(JSON.stringify({ owner, source }));
}

export async function readPendingPickerSource(owner: string): Promise<PhotoSource | null> {
  if (!pendingSourceFile.exists) return null;
  try {
    const pending = JSON.parse(await pendingSourceFile.text()) as Partial<PendingPickerSource>;
    if (pending.owner !== owner) return null;
    return pending.source === 'camera' || pending.source === 'library' ? pending.source : null;
  } catch {
    return null;
  }
}

export async function clearPendingPickerSource(owner: string): Promise<void> {
  if (!pendingSourceFile.exists) return;
  try {
    const pending = JSON.parse(await pendingSourceFile.text()) as Partial<PendingPickerSource>;
    if (pending.owner === owner && pendingSourceFile.exists) pendingSourceFile.delete();
  } catch {
    if (pendingSourceFile.exists) pendingSourceFile.delete();
  }
}
