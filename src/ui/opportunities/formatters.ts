import { FollowUpOutcome } from '@/domain/follow-up';

const DAY_MS = 86_400_000;

function calendarIndex(value: number): number {
  const date = new Date(value);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

export function formatCapturedAt(value: number, now: number): string {
  const days = calendarIndex(now) - calendarIndex(value);
  if (days === 0) return 'Captada hoy';
  if (days === 1) return 'Captada ayer';
  const date = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })
    .format(value)
    .replace('.', '');
  return `Captada el ${date}`;
}

export function formatShortDate(value: number): string {
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })
    .format(value)
    .replace('.', '');
}

export function formatSchedule(value: number, now: number): string {
  const day = calendarIndex(value) - calendarIndex(now);
  const time = new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(value);
  if (day === 0) return `Hoy, ${time}`;
  if (day === 1) return `Mañana, ${time}`;
  return `${formatShortDate(value)}, ${time}`;
}

export function formatOverdue(value: number, now: number): string {
  const days = Math.max(1, calendarIndex(now) - calendarIndex(value));
  return days === 1 ? 'Atrasado desde ayer' : `Atrasado desde el ${formatShortDate(value)}`;
}

export const outcomeLabels: Record<FollowUpOutcome, string> = {
  NO_ANSWER: 'No contesta',
  AWAITING_RESPONSE: 'Pendiente de respuesta',
  CONSIDERING: 'En consideración',
  RESCHEDULE_REQUESTED: 'Solicita otro contacto',
  ACCEPTED: 'Oferta aceptada',
  CONTRACTED: 'Contrato completado',
  REJECTED: 'Rechazada',
};
