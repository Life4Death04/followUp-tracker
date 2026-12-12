/**
 * Date / time utilities. PURE: no react-native / expo imports.
 *
 * CONVENTION
 * ----------
 * - All timestamps are epoch milliseconds (UTC).
 * - Agenda buckets ("overdue" / "today" / "upcoming") are computed in the DEVICE
 *   LOCAL timezone, because the salesperson thinks in their own day. We derive
 *   local day boundaries with the JS `Date` local getters/setters, which honor
 *   the host timezone (and DST) automatically.
 * - Every function takes an injectable `now` (epoch ms) so logic is deterministic
 *   and unit-testable without mocking the system clock.
 */

/** Trash retention window: discarded opportunities are kept for 7 days. */
export const TRASH_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Start-of-today in the device LOCAL timezone, as epoch ms. */
export function startOfTodayLocal(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Start-of-tomorrow in the device LOCAL timezone, as epoch ms. Computed via
 * `setDate(+1)` so it stays correct across DST transitions (a local day is not
 * always exactly 24h).
 */
export function startOfTomorrowLocal(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** A date strictly before the start of today (local) is overdue. */
export function isOverdue(dateMs: number, now: number): boolean {
  return dateMs < startOfTodayLocal(now);
}

/** A date within today (local): [startOfToday, startOfTomorrow). */
export function isToday(dateMs: number, now: number): boolean {
  return dateMs >= startOfTodayLocal(now) && dateMs < startOfTomorrowLocal(now);
}

/** A date at or after the start of tomorrow (local) is upcoming. */
export function isUpcoming(dateMs: number, now: number): boolean {
  return dateMs >= startOfTomorrowLocal(now);
}

/**
 * Whether a soft-deleted record is past its retention window and should be
 * hard-deleted. Pure ms arithmetic (NOT timezone-sensitive): purge when
 * `now - deletedAt >= 7 days`.
 */
export function isTrashExpired(deletedAt: number, now: number): boolean {
  return now - deletedAt >= TRASH_RETENTION_MS;
}

/**
 * Whole days left before a trashed record is purged. Clamped to >= 0. Uses
 * ceil so "a few hours left" still reports as 1 day remaining to the user.
 */
export function daysLeftInTrash(deletedAt: number, now: number): number {
  const remainingMs = deletedAt + TRASH_RETENTION_MS - now;
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / MS_PER_DAY);
}
