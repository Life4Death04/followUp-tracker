import { Channel, Direction, FollowUpOutcome, isOpenKeepingOutcome } from '@/domain/follow-up';

export const DEFAULT_SCHEDULE_HOUR = 16;
export const NOTES_LIMIT = 2_000;

export type FollowUpMode = 'convert' | 'reschedule' | null;

export interface FollowUpRouteParams {
  readonly outcome: FollowUpOutcome | null;
  readonly mode: FollowUpMode;
  readonly channel: Channel;
  readonly direction: Direction;
}

export interface FollowUpFormState {
  readonly channel: Channel;
  readonly direction: Direction;
  readonly outcome: FollowUpOutcome | null;
  readonly notes: string;
  readonly contactedAt: number;
  readonly nextFollowUpAt: number | null;
  readonly contractedConfirmed: boolean;
  readonly markDoNotContact: boolean;
}

export interface FollowUpValidation {
  outcome?: string;
  nextFollowUpAt?: string;
  contractedConfirmed?: string;
}

const values = <T extends Record<string, string>>(record: T) => Object.values(record) as T[keyof T][];
const outcomes = values(FollowUpOutcome);

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseFollowUpRouteParams(params: {
  outcome?: string | string[];
  mode?: string | string[];
  channel?: string | string[];
  direction?: string | string[];
}): FollowUpRouteParams {
  const rawChannel = first(params.channel);
  const rawDirection = first(params.direction);
  const rawMode = first(params.mode);
  const rawOutcome = first(params.outcome);
  const channel = rawChannel === Channel.WHATSAPP ? Channel.WHATSAPP : Channel.PHONE;
  const direction = rawDirection === Direction.INBOUND ? Direction.INBOUND : Direction.OUTBOUND;
  const mode: FollowUpMode = rawMode === 'convert' || rawMode === 'reschedule' ? rawMode : null;
  let outcome: FollowUpOutcome | null = outcomes.includes(rawOutcome as FollowUpOutcome)
    ? rawOutcome as FollowUpOutcome
    : null;
  if (!outcome && mode === 'convert') outcome = FollowUpOutcome.CONTRACTED;
  if (!outcome && mode === 'reschedule') outcome = FollowUpOutcome.RESCHEDULE_REQUESTED;
  if (outcome && !availableOutcomes(channel, direction).includes(outcome)) outcome = null;
  return { outcome, mode, channel, direction };
}

export function availableOutcomes(channel: Channel, direction: Direction): readonly FollowUpOutcome[] {
  const contextual = direction === Direction.INBOUND
    ? []
    : channel === Channel.PHONE
      ? [FollowUpOutcome.NO_ANSWER]
      : [FollowUpOutcome.AWAITING_RESPONSE];
  return [
    ...contextual,
    FollowUpOutcome.CONSIDERING,
    FollowUpOutcome.RESCHEDULE_REQUESTED,
    FollowUpOutcome.ACCEPTED,
    FollowUpOutcome.CONTRACTED,
    FollowUpOutcome.REJECTED,
  ];
}

export function reconcileOutcome(
  outcome: FollowUpOutcome | null,
  channel: Channel,
  direction: Direction,
): FollowUpOutcome | null {
  return outcome && availableOutcomes(channel, direction).includes(outcome) ? outcome : null;
}

export function createInitialFollowUpState(
  params: FollowUpRouteParams,
  now: number,
  existingSchedule: number | null,
): FollowUpFormState {
  return {
    channel: params.channel,
    direction: params.direction,
    outcome: params.outcome,
    notes: '',
    contactedAt: now,
    nextFollowUpAt: isFutureTimestamp(existingSchedule, now)
      ? existingSchedule
      : scheduleAtDayOffset(now, 1, existingSchedule),
    contractedConfirmed: false,
    markDoNotContact: false,
  };
}

export function isFollowUpDirty(initial: FollowUpFormState, current: FollowUpFormState): boolean {
  return Object.keys(initial).some((key) => initial[key as keyof FollowUpFormState] !== current[key as keyof FollowUpFormState]);
}

export function validateFollowUp(state: FollowUpFormState, now: number): FollowUpValidation {
  const errors: FollowUpValidation = {};
  if (!state.outcome) errors.outcome = 'Selecciona el resultado del seguimiento.';
  if (state.outcome && isOpenKeepingOutcome(state.outcome) && !isFutureTimestamp(state.nextFollowUpAt, now)) {
    errors.nextFollowUpAt = 'Selecciona una fecha futura para el próximo seguimiento.';
  }
  if (state.outcome === FollowUpOutcome.CONTRACTED && !state.contractedConfirmed) {
    errors.contractedConfirmed = 'Falta confirmar la contratación.';
  }
  return errors;
}

export function validationCount(validation: FollowUpValidation): number {
  return Object.keys(validation).length;
}

export function ctaForOutcome(outcome: FollowUpOutcome | null): {
  readonly label: string;
  readonly tone: 'brand' | 'success' | 'danger';
} {
  if (outcome === FollowUpOutcome.CONTRACTED) return { label: 'Guardar y convertir', tone: 'success' };
  if (outcome === FollowUpOutcome.REJECTED) return { label: 'Guardar y descartar', tone: 'danger' };
  return { label: 'Guardar seguimiento', tone: 'brand' };
}

export function isFutureTimestamp(value: number | null | undefined, now: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > now;
}

export function scheduleAtDayOffset(now: number, days: number, clockSource: number | null): number {
  const source = isFiniteTimestamp(clockSource) ? new Date(clockSource) : null;
  const date = new Date(now);
  date.setDate(date.getDate() + days);
  date.setHours(source?.getHours() ?? DEFAULT_SCHEDULE_HOUR, source?.getMinutes() ?? 0, 0, 0);
  return date.getTime();
}

export function scheduleOnLocalDate(selectedDay: number, clockSource: number | null): number {
  const day = new Date(selectedDay);
  const source = isFiniteTimestamp(clockSource) ? new Date(clockSource) : null;
  day.setHours(source?.getHours() ?? DEFAULT_SCHEDULE_HOUR, source?.getMinutes() ?? 0, 0, 0);
  return day.getTime();
}

function isFiniteTimestamp(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function withLocalTime(dateTimestamp: number, timeTimestamp: number): number {
  const date = new Date(dateTimestamp);
  const time = new Date(timeTimestamp);
  date.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return date.getTime();
}

export function normalizedForSubmission(state: FollowUpFormState): FollowUpFormState {
  const terminal = state.outcome === FollowUpOutcome.CONTRACTED || state.outcome === FollowUpOutcome.REJECTED;
  return {
    ...state,
    notes: state.notes.trim(),
    nextFollowUpAt: terminal ? null : state.nextFollowUpAt,
    contractedConfirmed: state.outcome === FollowUpOutcome.CONTRACTED && state.contractedConfirmed,
    markDoNotContact: state.outcome === FollowUpOutcome.REJECTED && state.markDoNotContact,
  };
}

export type PostSaveKind = 'registered' | 'converted' | 'discarded';

export function postSaveKind(outcome: FollowUpOutcome): PostSaveKind {
  if (outcome === FollowUpOutcome.CONTRACTED) return 'converted';
  if (outcome === FollowUpOutcome.REJECTED) return 'discarded';
  return 'registered';
}
