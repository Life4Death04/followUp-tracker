/**
 * IdGenerator implementation backed by expo-crypto's randomUUID().
 *
 * Crypto.randomUUID() is available in Expo Go and generates RFC 4122 v4 UUIDs
 * synchronously. Touches a native module; NOT importable by Jest tests.
 */

import * as Crypto from 'expo-crypto';

import type { IdGenerator } from '@/domain/ports';

export class CryptoIdGenerator implements IdGenerator {
  newId(): string {
    return Crypto.randomUUID();
  }
}

export const cryptoIdGenerator = new CryptoIdGenerator();
