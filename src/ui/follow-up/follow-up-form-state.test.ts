import { Channel, Direction, FollowUpOutcome } from '@/domain/follow-up';
import {
  availableOutcomes, createInitialFollowUpState, ctaForOutcome, isFollowUpDirty,
  normalizedForSubmission, parseFollowUpRouteParams, reconcileOutcome, scheduleAtDayOffset,
  scheduleOnLocalDate, validateFollowUp, validationCount,
} from './follow-up-form-state';
import { postSaveNotice } from './formatters';

const NOW = new Date(2026, 2, 28, 12).getTime();

describe('follow-up form state', () => {
  it('parses safe defaults and mode preselection', () => {
    expect(parseFollowUpRouteParams({ channel: 'bad', direction: 'bad', outcome: 'bad' })).toMatchObject({ channel: Channel.PHONE, direction: Direction.OUTBOUND, outcome: null });
    expect(parseFollowUpRouteParams({ mode: 'convert' }).outcome).toBe(FollowUpOutcome.CONTRACTED);
    expect(parseFollowUpRouteParams({ mode: 'reschedule' }).outcome).toBe(FollowUpOutcome.RESCHEDULE_REQUESTED);
  });

  it('limits contextual outcomes by channel and direction and clears incompatible selection', () => {
    expect(availableOutcomes(Channel.PHONE, Direction.OUTBOUND)).toContain(FollowUpOutcome.NO_ANSWER);
    expect(availableOutcomes(Channel.PHONE, Direction.OUTBOUND)).not.toContain(FollowUpOutcome.AWAITING_RESPONSE);
    expect(availableOutcomes(Channel.WHATSAPP, Direction.OUTBOUND)).toContain(FollowUpOutcome.AWAITING_RESPONSE);
    expect(availableOutcomes(Channel.WHATSAPP, Direction.OUTBOUND)).not.toContain(FollowUpOutcome.NO_ANSWER);
    expect(availableOutcomes(Channel.PHONE, Direction.INBOUND)).toEqual(expect.not.arrayContaining([FollowUpOutcome.NO_ANSWER, FollowUpOutcome.AWAITING_RESPONSE]));
    expect(reconcileOutcome(FollowUpOutcome.NO_ANSWER, Channel.WHATSAPP, Direction.OUTBOUND)).toBeNull();
  });

  it('creates defaults, tracks dirtiness and validates outcome, schedule and confirmation', () => {
    const params = parseFollowUpRouteParams({});
    const initial = createInitialFollowUpState(params, NOW, null);
    expect(initial.contactedAt).toBe(NOW);
    expect(isFollowUpDirty(initial, initial)).toBe(false);
    expect(isFollowUpDirty(initial, { ...initial, notes: 'x' })).toBe(true);
    expect(validateFollowUp(initial, NOW)).toMatchObject({ outcome: 'Selecciona el resultado del seguimiento.' });
    expect(validateFollowUp({ ...initial, outcome: FollowUpOutcome.CONSIDERING, nextFollowUpAt: NOW }, NOW)).toHaveProperty('nextFollowUpAt');
    const contracted = validateFollowUp({ ...initial, outcome: FollowUpOutcome.CONTRACTED }, NOW);
    expect(contracted).toHaveProperty('contractedConfirmed', 'Falta confirmar la contratación.');
    expect(validationCount(contracted)).toBe(1);
  });

  it('normalizes terminal-only modifiers and CTA tone', () => {
    const initial = createInitialFollowUpState(parseFollowUpRouteParams({}), NOW, null);
    expect(normalizedForSubmission({ ...initial, outcome: FollowUpOutcome.REJECTED, notes: '  no  ', markDoNotContact: true })).toMatchObject({ notes: 'no', nextFollowUpAt: null, markDoNotContact: true });
    expect(normalizedForSubmission({ ...initial, outcome: FollowUpOutcome.CONSIDERING, markDoNotContact: true })).toMatchObject({ markDoNotContact: false });
    expect(ctaForOutcome(FollowUpOutcome.CONTRACTED)).toEqual({ label: 'Guardar y convertir', tone: 'success' });
    expect(ctaForOutcome(FollowUpOutcome.REJECTED)).toEqual({ label: 'Guardar y descartar', tone: 'danger' });
  });

  it('uses local calendar arithmetic and preserves an existing clock', () => {
    const existing = new Date(2026, 2, 30, 17, 30).getTime();
    const quick = new Date(scheduleAtDayOffset(NOW, 3, existing));
    expect(quick.getDate()).toBe(new Date(NOW).getDate() + 3);
    expect([quick.getHours(), quick.getMinutes()]).toEqual([17, 30]);
    const defaultClock = new Date(scheduleOnLocalDate(new Date(2026, 3, 3).getTime(), null));
    expect([defaultClock.getHours(), defaultClock.getMinutes()]).toEqual([16, 0]);
  });

  it('preserves the local clock from an overdue existing schedule', () => {
    const overdue = new Date(2026, 2, 20, 18, 45).getTime();
    const initial = createInitialFollowUpState(parseFollowUpRouteParams({}), NOW, overdue);
    const quick = new Date(scheduleAtDayOffset(NOW, 7, overdue));

    expect(initial.nextFollowUpAt).toBeGreaterThan(NOW);
    expect([new Date(initial.nextFollowUpAt!).getHours(), new Date(initial.nextFollowUpAt!).getMinutes()]).toEqual([18, 45]);
    expect([quick.getHours(), quick.getMinutes()]).toEqual([18, 45]);
  });

  it('projects a schedule that expires while editing into one visible error', () => {
    const initial = createInitialFollowUpState(parseFollowUpRouteParams({}), NOW, NOW + 60_000);
    const state = { ...initial, outcome: FollowUpOutcome.CONSIDERING };

    expect(validateFollowUp(state, NOW)).toEqual({});
    const currentErrors = validateFollowUp(state, NOW + 60_001);
    expect(currentErrors).toEqual({ nextFollowUpAt: 'Selecciona una fecha futura para el próximo seguimiento.' });
    expect(validationCount(currentErrors)).toBe(1);
  });

  it('builds the three post-save notices', () => {
    expect(postSaveNotice('registered', scheduleAtDayOffset(NOW, 1, null), NOW)).toMatchObject({ message: expect.stringContaining('Próximo: mañana'), action: 'Ver' });
    expect(postSaveNotice('converted', null, NOW)).toEqual({ message: 'Seguimiento registrado. Oportunidad convertida.', action: 'Ver' });
    expect(postSaveNotice('discarded', null, NOW)).toEqual({ message: 'Seguimiento registrado. Oportunidad descartada.', action: 'Ver papelera' });
  });
});
