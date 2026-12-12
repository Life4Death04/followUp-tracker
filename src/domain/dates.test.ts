import {
  TRASH_RETENTION_MS,
  daysLeftInTrash,
  isOverdue,
  isToday,
  isTrashExpired,
  isUpcoming,
  startOfTodayLocal,
} from '@/domain/dates';

describe('date utilities (local timezone)', () => {
  // A fixed "now": use a mid-day local time derived from start-of-today.
  const now = startOfTodayLocal(Date.now()) + 12 * 60 * 60 * 1000;

  it('classifies a time earlier today as overdue, not today-upcoming', () => {
    const earlierToday = startOfTodayLocal(now) + 1_000;
    expect(isOverdue(earlierToday, now)).toBe(false);
    expect(isToday(earlierToday, now)).toBe(true);
    expect(isUpcoming(earlierToday, now)).toBe(false);
  });

  it('classifies yesterday as overdue', () => {
    const yesterday = startOfTodayLocal(now) - 1;
    expect(isOverdue(yesterday, now)).toBe(true);
    expect(isToday(yesterday, now)).toBe(false);
  });

  it('classifies tomorrow as upcoming', () => {
    const tomorrow = startOfTodayLocal(now) + 24 * 60 * 60 * 1000 + 1_000;
    expect(isUpcoming(tomorrow, now)).toBe(true);
    expect(isToday(tomorrow, now)).toBe(false);
  });

  describe('trash arithmetic (pure ms, not timezone-sensitive)', () => {
    it('is expired exactly at the 7-day boundary', () => {
      const deletedAt = 0;
      expect(isTrashExpired(deletedAt, TRASH_RETENTION_MS)).toBe(true);
      expect(isTrashExpired(deletedAt, TRASH_RETENTION_MS - 1)).toBe(false);
    });

    it('reports days left, clamped to >= 0', () => {
      const deletedAt = 0;
      expect(daysLeftInTrash(deletedAt, 0)).toBe(7);
      expect(daysLeftInTrash(deletedAt, TRASH_RETENTION_MS)).toBe(0);
      expect(daysLeftInTrash(deletedAt, TRASH_RETENTION_MS + 1_000)).toBe(0);
    });
  });
});
