export const DEFAULT_FOLLOW_UP_HOUR = 16;

export function followUpAtDayOffset(now: number, days: number): number {
  const date = new Date(now);
  date.setDate(date.getDate() + days);
  date.setHours(DEFAULT_FOLLOW_UP_HOUR, 0, 0, 0);
  return date.getTime();
}

export function defaultFirstFollowUp(now = Date.now()): number {
  return followUpAtDayOffset(now, 1);
}

export function followUpAtSelectedDate(selectedDate: number): number {
  const date = new Date(selectedDate);
  date.setHours(DEFAULT_FOLLOW_UP_HOUR, 0, 0, 0);
  return date.getTime();
}

export function isContactAuthorized(
  isPhoneContactAllowed: boolean,
  isWhatsAppContactAllowed: boolean,
): boolean {
  return isPhoneContactAllowed && isWhatsAppContactAllowed;
}

export function contactAuthorizationValues(authorized: boolean) {
  return {
    isPhoneContactAllowed: authorized,
    isWhatsAppContactAllowed: authorized,
  };
}
