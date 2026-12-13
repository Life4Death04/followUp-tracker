import { FollowUpOutcome } from '@/domain/follow-up';
import type { PostSaveKind } from './follow-up-form-state';

const date = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
const time = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false });

export function formatFollowUpDate(value: number): string {
  const result = date.format(value);
  return result.charAt(0).toUpperCase() + result.slice(1);
}

export function formatFollowUpTime(value: number): string { return time.format(value); }
export function formatFollowUpDateTime(value: number): string { return `${formatFollowUpDate(value)}, ${formatFollowUpTime(value)}`; }

export function formatScheduleRelative(value: number, now: number): string {
  const target = new Date(value);
  const today = new Date(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const same = (left: Date, right: Date) => left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate();
  if (same(target, today)) return `hoy, ${formatFollowUpTime(value)}`;
  if (same(target, tomorrow)) return `mañana, ${formatFollowUpTime(value)}`;
  return formatFollowUpDateTime(value);
}

export const outcomeContent: Record<FollowUpOutcome, { label: string; description?: string }> = {
  NO_ANSWER: { label: 'No contesta' },
  AWAITING_RESPONSE: { label: 'Pendiente de respuesta' },
  CONSIDERING: { label: 'En consideración' },
  RESCHEDULE_REQUESTED: { label: 'Solicita otro contacto' },
  ACCEPTED: { label: 'Oferta aceptada' },
  CONTRACTED: { label: 'Contratado', description: 'Cierra y convierte' },
  REJECTED: { label: 'Oferta rechazada', description: 'Cierra y descarta' },
};

export function postSaveNotice(kind: PostSaveKind, nextFollowUpAt: number | null, now: number): { message: string; action: string } {
  if (kind === 'converted') return { message: 'Seguimiento registrado. Oportunidad convertida.', action: 'Ver' };
  if (kind === 'discarded') return { message: 'Seguimiento registrado. Oportunidad descartada.', action: 'Ver papelera' };
  return { message: `Seguimiento registrado. Próximo: ${nextFollowUpAt ? formatScheduleRelative(nextFollowUpAt, now) : ''}.`, action: 'Ver' };
}
