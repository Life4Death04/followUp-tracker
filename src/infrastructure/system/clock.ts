/**
 * System Clock implementation backed by Date.now().
 * Trivial, but isolated so the pure layers never call Date.now() directly.
 */

import type { Clock } from '@/domain/ports';

export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }
}

export const systemClock = new SystemClock();
