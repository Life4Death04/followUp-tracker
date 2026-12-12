import { createOpportunitySchema } from './validation';

describe('createOpportunitySchema', () => {
  const valid = {
    phoneNumber: '000 000 000',
    customerName: '',
    initialNotes: '',
    comparisonImageTempUri: 'file:///picker/photo.heic',
    capturedAt: Date.now(),
    nextFollowUpAt: Date.now() + 60_000,
    isPhoneContactAllowed: false,
    isWhatsAppContactAllowed: false,
  };

  it('normalizes exactly nine national digits to the Spanish E.164 value', () => {
    expect(createOpportunitySchema.parse(valid).phoneNumber).toBe('+34000000000');
  });

  it('allows zero authorized contact channels', () => {
    const result = createOpportunitySchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it('returns the exact photo and phone errors', () => {
    const result = createOpportunitySchema.safeParse({
      ...valid,
      phoneNumber: '60012',
      comparisonImageTempUri: '',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.message)).toEqual(
        expect.arrayContaining([
          'Introduce un número de teléfono válido.',
          'Añade la foto de la comparativa para poder registrar.',
        ]),
      );
    }
  });
});
