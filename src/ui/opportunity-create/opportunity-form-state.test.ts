import {
  contactAuthorizationValues,
  defaultFirstFollowUp,
  followUpAtDayOffset,
  followUpAtSelectedDate,
  isContactAuthorized,
} from './opportunity-form-state';

describe('opportunity form state', () => {
  const now = new Date(2026, 11, 11, 9, 37, 42, 123).getTime();

  it('initializes the first follow-up for tomorrow at 16:00 local time', () => {
    const result = new Date(defaultFirstFollowUp(now));

    expect(result.getFullYear()).toBe(2026);
    expect(result.getMonth()).toBe(11);
    expect(result.getDate()).toBe(12);
    expect([result.getHours(), result.getMinutes(), result.getSeconds(), result.getMilliseconds()]).toEqual([16, 0, 0, 0]);
  });

  it('sets quick follow-up dates to the requested day at 16:00', () => {
    const result = new Date(followUpAtDayOffset(now, 2));

    expect(result.getDate()).toBe(13);
    expect([result.getHours(), result.getMinutes()]).toEqual([16, 0]);
  });

  it('sets a selected follow-up date to 16:00 instead of the selected clock time', () => {
    const selected = new Date(2027, 0, 4, 10, 23).getTime();
    const result = new Date(followUpAtSelectedDate(selected));

    expect([result.getFullYear(), result.getMonth(), result.getDate()]).toEqual([2027, 0, 4]);
    expect([result.getHours(), result.getMinutes()]).toEqual([16, 0]);
  });

  it.each([
    [true, true, true],
    [true, false, false],
    [false, true, false],
    [false, false, false],
  ])('derives conservative master consent from phone=%s and WhatsApp=%s', (phone, whatsApp, expected) => {
    expect(isContactAuthorized(phone, whatsApp)).toBe(expected);
  });

  it.each([true, false])('maps master consent %s to both persisted permissions', (authorized) => {
    expect(contactAuthorizationValues(authorized)).toEqual({
      isPhoneContactAllowed: authorized,
      isWhatsAppContactAllowed: authorized,
    });
  });
});
