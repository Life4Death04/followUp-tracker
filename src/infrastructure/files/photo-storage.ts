/**
 * PhotoStorage implementation using the NEW expo-file-system API
 * (File / Directory / Paths).
 *
 * Photos live under `<documentDirectory>/photos/`. The stored KEY is always the
 * RELATIVE path `photos/<uuid>.jpg` — never the absolute URI, because the
 * document directory's absolute path can change between app installs/updates.
 * `resolveUri()` rebuilds the absolute URI from the key at read time.
 *
 * Touches native expo-file-system; NOT importable by Jest tests.
 */

import { Directory, File, Paths } from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import type { PhotoStorage } from '@/application/ports';

const PHOTOS_DIR = 'photos';

export class FileSystemPhotoStorage implements PhotoStorage {
  /** Normalize to JPEG, then copy into app storage and return a relative key. */
  async persistFromUri(tempUri: string): Promise<string> {
    const photosDir = new Directory(Paths.document, PHOTOS_DIR);
    if (!photosDir.exists) {
      photosDir.create();
    }

    const fileName = `${Crypto.randomUUID()}.jpg`;
    const destination = new File(photosDir, fileName);
    let normalized: File | null = null;
    try {
      const result = await manipulateAsync(tempUri, [], {
        compress: 0.9,
        format: SaveFormat.JPEG,
      });
      normalized = new File(result.uri);
      await normalized.copy(destination);
      return `${PHOTOS_DIR}/${fileName}`;
    } catch (error) {
      if (destination.exists) {
        try {
          destination.delete();
        } catch {
          // Keep the original persistence error as the actionable failure.
        }
      }
      throw error;
    } finally {
      // The picker URI belongs to the form and must remain available for retry.
      // Only remove the cache file created by ImageManipulator.
      if (normalized?.exists) {
        try {
          normalized.delete();
        } catch {
          // Cache cleanup must not turn a successful permanent copy into failure.
        }
      }
    }
  }

  /** Delete a stored photo by key. Tolerates a missing file (no throw). */
  async delete(key: string): Promise<void> {
    const file = new File(Paths.document, key);
    if (file.exists) {
      file.delete();
    }
  }

  /** Rebuild the absolute file URI from a relative key. */
  resolveUri(key: string): string {
    return new File(Paths.document, key).uri;
  }
}

export const fileSystemPhotoStorage = new FileSystemPhotoStorage();
