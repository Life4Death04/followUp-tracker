import { z } from 'zod';

import {
  Channel,
  Direction,
  FollowUpOutcome,
  OPEN_KEEPING_OUTCOMES,
} from '@/domain/follow-up';

const channelValues = Object.values(Channel) as [Channel, ...Channel[]];
const directionValues = Object.values(Direction) as [Direction, ...Direction[]];
const outcomeValues = Object.values(FollowUpOutcome) as [
  FollowUpOutcome,
  ...FollowUpOutcome[],
];

const PHONE_ERROR = 'Introduce un número de teléfono válido.';

function normalizedNationalDigits(value: string): string {
  return value.replace(/\D/g, '');
}

const spanishPhoneSchema = z
  .string()
  .refine((value) => normalizedNationalDigits(value).length === 9, PHONE_ERROR)
  .transform((value) => `+34${normalizedNationalDigits(value)}`);

const editableSpanishPhoneSchema = z
  .string()
  .refine((value) => {
    const digits = normalizedNationalDigits(value);
    return digits.length === 9 || (digits.length === 11 && digits.startsWith('34'));
  }, PHONE_ERROR)
  .transform((value) => {
    const digits = normalizedNationalDigits(value);
    return digits.length === 9 ? `+34${digits}` : `+${digits}`;
  });

const optionalName = z
  .string()
  .trim()
  .max(120, 'El nombre no puede superar 120 caracteres.')
  .optional()
  .transform((value) => (value ? value : null));

const optionalNotes = z
  .string()
  .trim()
  .max(2000, 'Las observaciones no pueden superar 2000 caracteres.')
  .optional()
  .transform((value) => (value ? value : null));

export const createOpportunitySchema = z
  .object({
    phoneNumber: spanishPhoneSchema,
    customerName: optionalName,
    initialNotes: optionalNotes,
    comparisonImageTempUri: z
      .string()
      .trim()
      .min(1, 'Añade la foto de la comparativa para poder registrar.'),
    capturedAt: z.number().int().positive('Selecciona la fecha de captación.'),
    nextFollowUpAt: z.number().int().positive('Selecciona el primer seguimiento.'),
    isPhoneContactAllowed: z.boolean(),
    isWhatsAppContactAllowed: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.nextFollowUpAt <= Date.now()) {
      ctx.addIssue({
        code: 'custom',
        path: ['nextFollowUpAt'],
        message: 'El primer seguimiento debe ser una fecha futura.',
      });
    }
  });

export type CreateOpportunityFormValues = z.input<typeof createOpportunitySchema>;
export type CreateOpportunityValues = z.output<typeof createOpportunitySchema>;

export const editOpportunitySchema = z.object({
  phoneNumber: editableSpanishPhoneSchema,
  customerName: optionalName,
  initialNotes: optionalNotes,
  comparisonImageKey: z.string().trim().min(1).optional(),
  isPhoneContactAllowed: z.boolean().optional(),
  isWhatsAppContactAllowed: z.boolean().optional(),
});

export type EditOpportunityFormValues = z.input<typeof editOpportunitySchema>;
export type EditOpportunityValues = z.output<typeof editOpportunitySchema>;

export const registerFollowUpSchema = z
  .object({
    channel: z.enum(channelValues),
    direction: z.enum(directionValues),
    outcome: z.enum(outcomeValues),
    notes: optionalNotes,
    nextFollowUpAt: z.number().int().positive().nullable().optional(),
  })
  .superRefine((value, ctx) => {
    const isOpenKeeping = OPEN_KEEPING_OUTCOMES.includes(value.outcome);
    if (
      isOpenKeeping &&
      (value.nextFollowUpAt === null || value.nextFollowUpAt === undefined)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['nextFollowUpAt'],
        message: 'A next follow-up date is required for this outcome',
      });
    }
  });

export type RegisterFollowUpFormValues = z.input<typeof registerFollowUpSchema>;
export type RegisterFollowUpValues = z.output<typeof registerFollowUpSchema>;
