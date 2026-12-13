import { daysLeftInTrash, isOverdue, isToday, startOfTomorrowLocal } from '@/domain/dates';
import { Channel, Direction, FollowUp, FollowUpOutcome } from '@/domain/follow-up';
import { Opportunity, OpportunityStatus, isOpenStatus } from '@/domain/opportunity';

const outcomeLabels: Record<FollowUpOutcome, string> = {
  [FollowUpOutcome.NO_ANSWER]: 'No contesta',
  [FollowUpOutcome.AWAITING_RESPONSE]: 'Pendiente de respuesta',
  [FollowUpOutcome.CONSIDERING]: 'En consideración',
  [FollowUpOutcome.RESCHEDULE_REQUESTED]: 'Solicita reprogramar',
  [FollowUpOutcome.ACCEPTED]: 'Oferta aceptada',
  [FollowUpOutcome.CONTRACTED]: 'Contratado',
  [FollowUpOutcome.REJECTED]: 'Oferta rechazada',
};

const statusLabels: Record<OpportunityStatus, string> = {
  [OpportunityStatus.NEW]: 'Nueva',
  [OpportunityStatus.IN_PROGRESS]: 'En seguimiento',
  [OpportunityStatus.CONVERTED]: 'Convertida',
  [OpportunityStatus.DISCARDED]: 'Descartada',
};

export type ScheduleModel =
  | { readonly kind: 'none' }
  | { readonly kind: 'today' | 'tomorrow' | 'future'; readonly title: string; readonly detail: string }
  | { readonly kind: 'overdue'; readonly title: string; readonly detail: string }
  | { readonly kind: 'converted'; readonly registered: boolean; readonly title: string; readonly detail: string }
  | { readonly kind: 'trash'; readonly title: string; readonly detail: string };

export interface TimelineRow {
  readonly id: string;
  readonly kind: 'follow-up' | 'captured';
  readonly timestamp: number;
  readonly title: string;
  readonly meta: string;
  readonly notes: string | null;
  readonly channel: Channel | null;
  readonly outcome: FollowUpOutcome | null;
}

export interface OpportunityDetailModel {
  readonly opportunity: Opportunity;
  readonly title: string;
  readonly subtitle: string | null;
  readonly phoneNumber: string;
  readonly statusLabel: string;
  readonly latestOutcome: FollowUpOutcome | null;
  readonly latestOutcomeLabel: string | null;
  readonly followUpCount: number;
  readonly capturedSummary: string;
  readonly acceptedGuidance: string | null;
  readonly convertedAt: number | null;
  readonly isTrashed: boolean;
  readonly isEditable: boolean;
  readonly isOpen: boolean;
  readonly trashDaysLeft: number | null;
  readonly trashSummary: string | null;
  readonly canCall: boolean;
  readonly canWhatsApp: boolean;
  readonly contactExplanation: string | null;
  readonly notes: string | null;
  readonly schedule: ScheduleModel;
  readonly timeline: TimelineRow[];
}

export function buildOpportunityDetailModel(
  opportunity: Opportunity,
  followUps: readonly FollowUp[],
  now: number,
): OpportunityDetailModel {
  const sorted = followUps.slice().sort((a, b) => b.contactedAt - a.contactedAt);
  const latestOutcome = sorted[0]?.outcome ?? null;
  const isTrashed = opportunity.deletedAt !== null;
  const open = isOpenStatus(opportunity.status) && !isTrashed;
  const blocked = opportunity.doNotContactAt !== null || !open;
  const canCall = !blocked && opportunity.isPhoneContactAllowed;
  const canWhatsApp = !blocked && opportunity.isWhatsAppContactAllowed;
  const convertedAt = sorted.find((item) => item.outcome === FollowUpOutcome.CONTRACTED)?.contactedAt ?? null;
  const name = opportunity.customerName?.trim() || null;
  const trashDaysLeft = opportunity.deletedAt === null
    ? null
    : daysLeftInTrash(opportunity.deletedAt, now);

  return {
    opportunity,
    title: name ?? opportunity.phoneNumber,
    subtitle: name ? opportunity.phoneNumber : 'Sin nombre',
    phoneNumber: opportunity.phoneNumber,
    statusLabel: statusLabels[opportunity.status],
    latestOutcome,
    latestOutcomeLabel: latestOutcome ? outcomeLabels[latestOutcome] : null,
    followUpCount: sorted.length,
    capturedSummary: `Captada ${formatRelativeDateTime(opportunity.capturedAt, now)} · ${formatFollowUpCount(sorted.length)}`,
    acceptedGuidance: latestOutcome === FollowUpOutcome.ACCEPTED && open
      ? 'Oferta aceptada, aún sin contratar. Márcala como convertida al firmar.'
      : null,
    convertedAt,
    isTrashed,
    isEditable: open,
    isOpen: open,
    trashDaysLeft,
    trashSummary: opportunity.deletedAt === null
      ? null
      : `Descartada ${formatRelativeDate(opportunity.deletedAt, now)} · se eliminará ${formatRetention(trashDaysLeft ?? 0)}`,
    canCall,
    canWhatsApp,
    contactExplanation: buildContactExplanation(opportunity, open),
    notes: opportunity.initialNotes?.trim() || null,
    schedule: buildSchedule(opportunity, convertedAt, now),
    timeline: [
      ...sorted.map(toTimelineRow),
      {
        id: `captured-${opportunity.id}`,
        kind: 'captured' as const,
        timestamp: opportunity.capturedAt,
        title: 'Oportunidad captada',
        meta: formatDateTime(opportunity.capturedAt),
        notes: null,
        channel: null,
        outcome: null,
      },
    ],
  };
}

function buildSchedule(opportunity: Opportunity, convertedAt: number | null, now: number): ScheduleModel {
  if (opportunity.deletedAt !== null) {
    return {
      kind: 'trash',
      title: `Cancelado al descartar (${formatShortDate(opportunity.deletedAt)})`,
      detail: 'La oportunidad está en la Papelera.',
    };
  }
  if (opportunity.status === OpportunityStatus.CONVERTED) {
    return {
      kind: 'converted',
      registered: opportunity.crmRegisteredAt !== null,
      title: opportunity.crmRegisteredAt ? 'Registrada en CRM' : 'Pendiente de registrar en CRM',
      detail: convertedAt
        ? `Contrato completado ${formatRelativeDate(convertedAt, now)}`
        : 'Oportunidad convertida',
    };
  }
  if (opportunity.nextFollowUpAt === null) return { kind: 'none' };
  const scheduled = opportunity.nextFollowUpAt;
  if (isOverdue(scheduled, now)) {
    const yesterday = new Date(now);
    yesterday.setHours(0, 0, 0, 0);
    yesterday.setDate(yesterday.getDate() - 1);
    return {
      kind: 'overdue',
      title: scheduled >= yesterday.getTime() ? 'Atrasado desde ayer' : `Atrasado desde ${formatShortDate(scheduled)}`,
      detail: formatDateTime(scheduled),
    };
  }
  if (isToday(scheduled, now)) {
    return { kind: 'today', title: `Hoy, ${formatTime(scheduled)}`, detail: formatDateTime(scheduled) };
  }
  const dayAfterTomorrow = new Date(startOfTomorrowLocal(now));
  dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 1);
  if (scheduled < dayAfterTomorrow.getTime()) {
    return { kind: 'tomorrow', title: `Mañana, ${formatTime(scheduled)}`, detail: formatDateTime(scheduled) };
  }
  return { kind: 'future', title: formatDateTime(scheduled), detail: 'Próximo seguimiento' };
}

function buildContactExplanation(opportunity: Opportunity, open: boolean): string | null {
  if (opportunity.deletedAt !== null) return 'En la Papelera: las acciones de contacto están desactivadas.';
  if (!open) return 'Las acciones de contacto no están disponibles en este estado.';
  if (opportunity.doNotContactAt !== null) return 'Contacto bloqueado para llamadas y WhatsApp.';
  if (!opportunity.isPhoneContactAllowed && !opportunity.isWhatsAppContactAllowed) {
    return 'Sin canales autorizados: no hay acciones de contacto.';
  }
  if (!opportunity.isPhoneContactAllowed) return 'Llamada no autorizada por el cliente.';
  if (!opportunity.isWhatsAppContactAllowed) return 'WhatsApp no autorizado por el cliente.';
  return null;
}

function toTimelineRow(followUp: FollowUp): TimelineRow {
  const channel = followUp.channel === Channel.PHONE ? 'Llamada' : 'WhatsApp';
  const direction = followUp.direction === Direction.INBOUND ? 'entrante' : 'saliente';
  return {
    id: followUp.id,
    kind: 'follow-up',
    timestamp: followUp.contactedAt,
    title: outcomeLabels[followUp.outcome],
    meta: `${formatDateTime(followUp.contactedAt)} · ${channel} ${direction}`,
    notes: followUp.notes?.trim() || null,
    channel: followUp.channel,
    outcome: followUp.outcome,
  };
}

function formatFollowUpCount(count: number): string {
  if (count === 0) return 'Sin seguimientos';
  return `${count} ${count === 1 ? 'seguimiento' : 'seguimientos'}`;
}

function formatRetention(days: number): string {
  if (days === 0) return 'hoy';
  return `en ${days} ${days === 1 ? 'día' : 'días'}`;
}

export function formatDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  }).format(timestamp).replace('.', '');
}

export function formatShortDate(timestamp: number): string {
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })
    .format(timestamp).replace('.', '');
}

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(timestamp);
}

function formatRelativeDate(timestamp: number, now: number): string {
  if (isToday(timestamp, now)) return 'hoy';
  const yesterday = new Date(now);
  yesterday.setHours(0, 0, 0, 0);
  yesterday.setDate(yesterday.getDate() - 1);
  if (timestamp >= yesterday.getTime() && timestamp < new Date(now).setHours(0, 0, 0, 0)) return 'ayer';
  return `el ${formatShortDate(timestamp)}`;
}

function formatRelativeDateTime(timestamp: number, now: number): string {
  return `${formatRelativeDate(timestamp, now)}, ${formatTime(timestamp)}`;
}
